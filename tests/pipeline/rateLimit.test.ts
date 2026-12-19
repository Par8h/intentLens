import { describe, expect, it } from "vitest";
import { clientIpFrom, FixedWindowLimiter } from "@/pipeline/rateLimit";

describe("FixedWindowLimiter", () => {
  it("allows max hits per window per key, then says when to retry", () => {
    let t = 0;
    const limiter = new FixedWindowLimiter(2, 600, () => t);
    expect(limiter.hit("a").allowed).toBe(true);
    expect(limiter.hit("a").allowed).toBe(true);
    t = 100_000;
    expect(limiter.hit("a")).toEqual({ allowed: false, retryAfterSeconds: 500 });
    expect(limiter.hit("b").allowed).toBe(true);
    t = 600_000;
    expect(limiter.hit("a").allowed).toBe(true);
  });

  it("drops expired windows so memory stays bounded", () => {
    let t = 0;
    const limiter = new FixedWindowLimiter(1, 10, () => t);
    for (let i = 0; i < 50; i++) limiter.hit(`ip-${i}`);
    expect(limiter.size).toBe(50);
    t = 10_000;
    limiter.hit("new");
    expect(limiter.size).toBe(1);
  });
});

describe("clientIpFrom", () => {
  it("uses the first x-forwarded-for entry, then x-real-ip", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIpFrom(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIpFrom(new Headers())).toBe("unknown");
  });
});
