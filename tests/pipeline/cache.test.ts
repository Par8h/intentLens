import { describe, expect, it } from "vitest";
import { MemoryLruStore } from "@/pipeline/cache";
import { makeSignal } from "../core/helpers";

const a = makeSignal({ title: "A" });
const b = makeSignal({ title: "B" });
const c = makeSignal({ title: "C" });

describe("MemoryLruStore", () => {
  it("returns what was stored until the TTL passes", async () => {
    let now = 0;
    const store = new MemoryLruStore(10, () => now);
    await store.set("k", a, 60);
    now = 59_999;
    expect(await store.get("k")).toBe(a);
    now = 60_000;
    expect(await store.get("k")).toBeUndefined();
    expect(store.size).toBe(0);
  });

  it("evicts the least recently used entry when full", async () => {
    const store = new MemoryLruStore(2, () => 0);
    await store.set("a", a, 60);
    await store.set("b", b, 60);
    await store.get("a"); // a becomes most recent, so b is now oldest
    await store.set("c", c, 60);
    expect(await store.get("b")).toBeUndefined();
    expect(await store.get("a")).toBe(a);
    expect(await store.get("c")).toBe(c);
  });

  it("overwriting a key refreshes it instead of growing the store", async () => {
    const store = new MemoryLruStore(2, () => 0);
    await store.set("a", a, 60);
    await store.set("a", b, 60);
    expect(store.size).toBe(1);
    expect(await store.get("a")).toBe(b);
  });

  it("misses on an unknown key", async () => {
    expect(await new MemoryLruStore(1).get("nope")).toBeUndefined();
  });
});
