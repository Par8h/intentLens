import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fetchPage, type FetchOptions, type Resolver } from "@/pipeline/fetchPage";
import { config } from "./helpers";

const base: FetchOptions = config.app.fetch;
const publicResolver: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];
const neverConnect = { resolve: publicResolver, isBlocked: () => true };

describe("fetchPage refuses unsafe URLs before connecting", () => {
  it.each([
    ["file scheme", "file:///etc/passwd"],
    ["ftp scheme", "ftp://example.com/a"],
    ["credentials", "http://user:pass@example.com/"],
    ["non-web port", "http://example.com:22/"],
    ["localhost", "http://localhost/"],
    ["*.localhost", "http://api.localhost/"],
    ["loopback IP", "http://127.0.0.1/"],
    ["decimal loopback", "http://2130706433/"],
    ["IPv6 loopback", "http://[::1]/"],
    ["metadata IP", "http://169.254.169.254/latest/meta-data/"],
    ["private IP", "https://10.0.0.8/"],
    ["not a URL", "nonsense"],
  ])("%s", async (_label, url) => {
    await expect(fetchPage(url, base, { resolve: publicResolver })).rejects.toMatchObject({ code: "BAD_INPUT" });
  });

  it("refuses a name that resolves to a private address", async () => {
    const resolve: Resolver = async () => [{ address: "10.0.0.5", family: 4 }];
    await expect(fetchPage("http://intranet.example.com/", base, { resolve })).rejects.toMatchObject({
      code: "BAD_INPUT",
      message: expect.stringContaining("not allowed"),
    });
  });

  it("refuses a name when any of its addresses is private", async () => {
    const resolve: Resolver = async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "::1", family: 6 },
    ];
    await expect(fetchPage("http://mixed.example.com/", base, { resolve })).rejects.toMatchObject({ code: "BAD_INPUT" });
  });

  it("reports an unknown host as FETCH_FAILED", async () => {
    const resolve: Resolver = async () => {
      throw Object.assign(new Error("nope"), { code: "ENOTFOUND" });
    };
    await expect(fetchPage("http://no-such-host.example/", base, { resolve })).rejects.toMatchObject({ code: "FETCH_FAILED" });
  });

  it("applies the address policy to every resolved name", async () => {
    await expect(fetchPage("http://example.com/", base, neverConnect)).rejects.toMatchObject({ code: "BAD_INPUT" });
  });
});

// A local server stands in for the web. Its address is loopback, so these tests
// relax the policy to allow exactly 127.0.0.1 and nothing else.
describe("fetchPage against a local server", () => {
  let server: http.Server;
  let origin: string;
  let options: FetchOptions;
  const html = `<html lang="en"><head><title>T</title></head><body><p>${"word ".repeat(50)}</p></body></html>`;
  const deps = {
    resolve: (async () => [{ address: "127.0.0.1", family: 4 }]) as Resolver,
    isBlocked: (a: string) => a !== "127.0.0.1",
  };

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const path = req.url ?? "/";
      if (path === "/page") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
      } else if (path === "/gzip") {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end(zlib.gzipSync(html));
      } else if (path.startsWith("/hop/")) {
        const n = Number(path.slice(5));
        res.writeHead(302, { location: n > 0 ? `/hop/${n - 1}` : "/page" }).end();
      } else if (path === "/to-private") {
        res.writeHead(301, { location: "http://10.0.0.1/admin" }).end();
      } else if (path === "/to-internal-name") {
        res.writeHead(301, { location: `http://internal.example:${(server.address() as AddressInfo).port}/page` }).end();
      } else if (path === "/big") {
        res.writeHead(200, { "content-type": "text/html" }).end("x".repeat(5000));
      } else if (path === "/json") {
        res.writeHead(200, { "content-type": "application/json" }).end("{}");
      } else if (path === "/drip") {
        // Headers at once, then a body that never finishes: the deadline must cover the body too.
        res.writeHead(200, { "content-type": "text/html" });
        res.write("<html><body>");
      } else if (path === "/drip-gzip") {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        const gz = zlib.createGzip();
        gz.pipe(res);
        gz.write("<html><body>");
        gz.flush();
      } else if (path === "/slow") {
        setTimeout(() => res.writeHead(200, { "content-type": "text/html" }).end(html), 2000);
      } else {
        res.writeHead(404, { "content-type": "text/html" }).end("missing");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    origin = `http://test.example:${port}`;
    options = { ...base, allowedPorts: [port], maxBytes: 4000, timeoutMs: 1000 };
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it("fetches an HTML page", async () => {
    const page = await fetchPage(`${origin}/page`, options, deps);
    expect(page.html).toContain("<title>T</title>");
    expect(page.contentType).toContain("text/html");
  });

  it("decompresses gzip", async () => {
    expect((await fetchPage(`${origin}/gzip`, options, deps)).html).toContain("<title>T</title>");
  });

  it("follows up to maxRedirects and reports the final URL", async () => {
    const page = await fetchPage(`${origin}/hop/2`, options, deps);
    expect(page.url).toBe(`${origin}/page`);
  });

  it("stops after maxRedirects", async () => {
    await expect(fetchPage(`${origin}/hop/3`, options, deps)).rejects.toMatchObject({
      code: "FETCH_FAILED",
      message: expect.stringContaining("redirects"),
    });
  });

  it("re-checks a redirect to a private IP", async () => {
    await expect(fetchPage(`${origin}/to-private`, options, deps)).rejects.toMatchObject({ code: "BAD_INPUT" });
  });

  it("re-checks a redirect to a name that resolves privately", async () => {
    const resolve: Resolver = async (host) =>
      host === "internal.example" ? [{ address: "192.168.0.10", family: 4 }] : [{ address: "127.0.0.1", family: 4 }];
    await expect(fetchPage(`${origin}/to-internal-name`, options, { ...deps, resolve })).rejects.toMatchObject({ code: "BAD_INPUT" });
  });

  it("caps the body size", async () => {
    await expect(fetchPage(`${origin}/big`, options, deps)).rejects.toMatchObject({
      code: "FETCH_FAILED",
      message: expect.stringContaining("larger"),
    });
  });

  it("rejects non-HTML content", async () => {
    await expect(fetchPage(`${origin}/json`, options, deps)).rejects.toMatchObject({
      code: "FETCH_FAILED",
      message: expect.stringContaining("Not a web page"),
    });
  });

  it("reports HTTP errors", async () => {
    await expect(fetchPage(`${origin}/nope`, options, deps)).rejects.toMatchObject({ message: expect.stringContaining("404") });
  });

  it.each(["/drip", "/drip-gzip"])("times out on a body that never ends (%s)", async (path) => {
    await expect(fetchPage(`${origin}${path}`, { ...options, timeoutMs: 200 }, deps)).rejects.toMatchObject({
      code: "FETCH_FAILED",
      message: expect.stringContaining("did not respond"),
    });
  });

  it("times out", async () => {
    await expect(fetchPage(`${origin}/slow`, { ...options, timeoutMs: 200 }, deps)).rejects.toMatchObject({
      code: "FETCH_FAILED",
      message: expect.stringContaining("did not respond"),
    });
  });
});
