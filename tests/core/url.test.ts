import { describe, expect, it } from "vitest";
import { domainOf, InvalidUrlError, normalizeUrl } from "@/core/url";

describe("normalizeUrl", () => {
  it("strips utm_*, gclid, fbclid and the fragment", () => {
    expect(
      normalizeUrl("https://example.com/a/b?utm_source=x&UTM_Medium=y&gclid=1&fbclid=2&id=7#section"),
    ).toBe("https://example.com/a/b?id=7");
  });

  it("lowercases the host but keeps the path's case", () => {
    expect(normalizeUrl("HTTPS://Example.COM/Travel/Goa")).toBe("https://example.com/Travel/Goa");
  });

  it("removes trailing slashes, including on the root", () => {
    expect(normalizeUrl("https://example.com/goa/")).toBe("https://example.com/goa");
    expect(normalizeUrl("https://example.com/")).toBe("https://example.com");
    expect(normalizeUrl("https://example.com")).toBe("https://example.com");
  });

  it("sorts remaining query params so equivalent URLs share a cache key", () => {
    expect(normalizeUrl("https://example.com/p?b=2&a=1")).toBe(normalizeUrl("https://example.com/p?a=1&b=2&utm_x=1"));
  });

  it("drops default ports and keeps others", () => {
    expect(normalizeUrl("https://example.com:443/x")).toBe("https://example.com/x");
    expect(normalizeUrl("http://example.com:8080/x")).toBe("http://example.com:8080/x");
  });

  it("trims whitespace", () => {
    expect(normalizeUrl("  https://example.com/x  ")).toBe("https://example.com/x");
  });

  it("rejects non-http schemes and garbage", () => {
    expect(() => normalizeUrl("ftp://example.com/file")).toThrow(InvalidUrlError);
    expect(() => normalizeUrl("javascript:alert(1)")).toThrow(/only http and https/);
    expect(() => normalizeUrl("not a url")).toThrow(/not a URL/);
  });
});

describe("domainOf", () => {
  it("returns the hostname without www", () => {
    expect(domainOf("https://www.Example-Travelnotes.com/goa?x=1")).toBe("example-travelnotes.com");
    expect(domainOf("http://news.example.com")).toBe("news.example.com");
  });
});
