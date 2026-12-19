import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";
import type { AppConfig } from "@/core/configSchemas";
import { isBlockedAddress, type AddressPolicy } from "./ssrf";

export type FetchOptions = AppConfig["fetch"];
export type FetchedPage = { url: string; html: string; contentType: string };
export type ResolvedAddress = { address: string; family: number };
export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

/** BAD_INPUT: the URL itself is not allowed. FETCH_FAILED: the site could not give us a usable page. */
export class FetchError extends Error {
  constructor(
    readonly code: "BAD_INPUT" | "FETCH_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "FetchError";
  }
}

export type FetchDeps = {
  /** Injected so tests can map names to chosen addresses without real DNS. */
  resolve?: Resolver;
  /** Injected so tests can reach a local server; production always uses the default. */
  isBlocked?: AddressPolicy;
};

const defaultResolve: Resolver = (hostname) => dns.promises.lookup(hostname, { all: true, verbatim: true });
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const HTML_TYPES = ["text/html", "application/xhtml+xml"];
const BLOCKED_CODE = "INTENTLENS_BLOCKED_ADDRESS";
const notAllowed = "That address is not allowed: only public web pages can be analyzed";

/** Checks done before any connection: scheme, credentials, port, local names and IP literals. */
function checkUrl(raw: string, options: FetchOptions, isBlocked: AddressPolicy): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchError("BAD_INPUT", "That is not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchError("BAD_INPUT", "Only http and https URLs can be analyzed");
  }
  if (url.username || url.password) throw new FetchError("BAD_INPUT", "URLs with a username or password are not allowed");
  const port = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
  if (!options.allowedPorts.includes(port)) throw new FetchError("BAD_INPUT", `Port ${port} is not allowed`);
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) throw new FetchError("BAD_INPUT", notAllowed);
  // Node skips `lookup` for IP literals, so they are checked here.
  if (net.isIP(host) && isBlocked(host)) throw new FetchError("BAD_INPUT", notAllowed);
  return url;
}

/**
 * The guard sits in the socket's own DNS lookup, so the address checked is the
 * address connected to: a name cannot pass the check and then re-resolve to a
 * private IP (DNS rebinding). Every resolved address must be public.
 */
function guardedLookup(resolve: Resolver, isBlocked: AddressPolicy): net.LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (all) => {
        const wanted = options.family === 4 || options.family === 6 ? all.filter((a) => a.family === options.family) : all;
        if (wanted.length === 0) return callback(Object.assign(new Error(`No address for ${hostname}`), { code: "ENOTFOUND" }), "", 0);
        if (all.some((a) => isBlocked(a.address))) {
          return callback(Object.assign(new Error(notAllowed), { code: BLOCKED_CODE }), "", 0);
        }
        if (options.all) return (callback as unknown as (e: null, a: ResolvedAddress[]) => void)(null, wanted);
        callback(null, wanted[0].address, wanted[0].family);
      },
      (err: NodeJS.ErrnoException) => callback(err, "", 0),
    );
  };
}

type Hop = { status: number; location?: string; contentType: string; body?: Buffer };

function decoded(res: http.IncomingMessage): Readable {
  switch ((res.headers["content-encoding"] ?? "").toLowerCase()) {
    case "gzip":
      return res.pipe(zlib.createGunzip());
    case "deflate":
      return res.pipe(zlib.createInflate());
    case "br":
      return res.pipe(zlib.createBrotliDecompress());
    default:
      return res;
  }
}

function hop(url: URL, options: FetchOptions, lookup: net.LookupFunction, signal: AbortSignal): Promise<Hop> {
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.get(
      url,
      {
        lookup,
        signal,
        headers: {
          "user-agent": options.userAgent,
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (REDIRECTS.has(status) && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType });
        }
        if (status < 200 || status >= 300 || !HTML_TYPES.some((t) => contentType.toLowerCase().includes(t))) {
          res.resume();
          return resolve({ status, contentType });
        }
        if (Number(res.headers["content-length"] ?? 0) > options.maxBytes) {
          res.destroy();
          return reject(new FetchError("FETCH_FAILED", tooLarge(options)));
        }
        // Count bytes after decompression: a small gzip body can expand enormously.
        const chunks: Buffer[] = [];
        let size = 0;
        const body = decoded(res);
        body.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > options.maxBytes) {
            res.destroy();
            body.destroy();
            reject(new FetchError("FETCH_FAILED", tooLarge(options)));
          } else chunks.push(chunk);
        });
        body.on("end", () => resolve({ status, contentType, body: Buffer.concat(chunks) }));
        body.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

function tooLarge(options: FetchOptions): string {
  return `The page is larger than ${Math.round(options.maxBytes / 1_000_000)} MB`;
}

function decodeBody(body: Buffer, contentType: string): string {
  const charset = /charset=([^;]+)/i.exec(contentType)?.[1]?.trim().replace(/"/g, "") ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

function toFetchError(err: unknown, signal: AbortSignal, options: FetchOptions): FetchError {
  if (err instanceof FetchError) return err;
  if (signal.aborted) return new FetchError("FETCH_FAILED", `The site did not respond within ${options.timeoutMs / 1000} s`);
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  if (code === BLOCKED_CODE) return new FetchError("BAD_INPUT", notAllowed);
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return new FetchError("FETCH_FAILED", "That site could not be found");
  return new FetchError("FETCH_FAILED", "The page could not be fetched");
}

/**
 * Safe page fetch (D-006): http(s) only, public addresses only (re-checked on
 * every redirect), one deadline for the whole chain, a byte cap and HTML only.
 */
export async function fetchPage(rawUrl: string, options: FetchOptions, deps: FetchDeps = {}): Promise<FetchedPage> {
  const isBlocked = deps.isBlocked ?? isBlockedAddress;
  const lookup = guardedLookup(deps.resolve ?? defaultResolve, isBlocked);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    let url = checkUrl(rawUrl, options, isBlocked);
    for (let redirects = 0; ; redirects++) {
      const res = await hop(url, options, lookup, controller.signal);
      if (res.location !== undefined) {
        if (redirects >= options.maxRedirects) throw new FetchError("FETCH_FAILED", `Too many redirects (limit ${options.maxRedirects})`);
        url = checkUrl(new URL(res.location, url).toString(), options, isBlocked);
        continue;
      }
      if (res.status < 200 || res.status >= 300) throw new FetchError("FETCH_FAILED", `The site answered with HTTP ${res.status}`);
      if (!res.body) throw new FetchError("FETCH_FAILED", `Not a web page (content type "${res.contentType || "unknown"}")`);
      return { url: url.toString(), html: decodeBody(res.body, res.contentType), contentType: res.contentType };
    }
  } catch (err) {
    throw toFetchError(err, controller.signal, options);
  } finally {
    clearTimeout(timer);
  }
}
