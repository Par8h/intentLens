// URL normalisation gives one cache key per article, however it was shared.

const TRACKING_PARAMS = new Set(["gclid", "fbclid"]);

export class InvalidUrlError extends Error {
  constructor(input: string, reason: string) {
    super(`Invalid URL "${input}": ${reason}`);
    this.name = "InvalidUrlError";
  }
}

function parseHttpUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new InvalidUrlError(input, "not a URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidUrlError(input, "only http and https are supported");
  }
  return url;
}

/**
 * Strips utm_*, gclid, fbclid and the fragment, lowercases the host, drops a
 * trailing slash and sorts the remaining query so equivalent URLs collide.
 */
export function normalizeUrl(input: string): string {
  const url = parseHttpUrl(input);
  const kept = [...url.searchParams.entries()]
    .filter(([key]) => !key.toLowerCase().startsWith("utm_") && !TRACKING_PARAMS.has(key.toLowerCase()))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  const query = new URLSearchParams(kept).toString();
  const path = url.pathname.replace(/\/+$/, "");
  // URL already lowercases the host and drops default ports.
  return `${url.protocol}//${url.host}${path}${query ? `?${query}` : ""}`;
}

/** Hostname without a leading "www.", used for site-list targeting. */
export function domainOf(input: string): string {
  return parseHttpUrl(input).hostname.replace(/^www\./, "");
}
