import { describe, expect, it } from "vitest";
import { extractArticle } from "@/pipeline/extract";

const para = (n: number) => `<p>${"Travellers compare beach stays in Goa for December, weighing price and quiet. ".repeat(n)}</p>`;

describe("extractArticle", () => {
  it("pulls the article text, title and language, leaving navigation out", () => {
    const html = `<html lang="en-GB"><head><title>Goa stays | Site</title></head><body>
      <nav>Home About Contact Subscribe</nav>
      <article><h1>Goa stays compared</h1>${para(6)}${para(6)}</article>
      <footer>Copyright footer text</footer><script>var tracking = 1;</script></body></html>`;
    const page = extractArticle(html, "https://news.example.com/goa", 50);
    expect(page.language).toBe("en");
    expect(page.title).toMatch(/Goa stays/);
    expect(page.text).toContain("Travellers compare beach stays");
    expect(page.text).not.toContain("tracking");
  });

  it("falls back to body text when there is no article markup", () => {
    const html = `<html><body><div>${"Plain words about monsoon recipes and chai. ".repeat(20)}</div></body></html>`;
    const page = extractArticle(html, "https://food.example.com/x", 50);
    expect(page.text).toContain("monsoon recipes");
    expect(page.language).toBe("en");
    expect(page.title).toBe("food.example.com");
  });

  it("fails with FETCH_FAILED on a JavaScript-only or paywalled page", () => {
    const html = `<html><head><title>App</title></head><body><div id="root"></div><script>${"x".repeat(5000)}</script></body></html>`;
    expect(() => extractArticle(html, "https://app.example.com/", 80)).toThrow(
      expect.objectContaining({ code: "FETCH_FAILED", message: expect.stringContaining("too little readable text") }),
    );
  });
});
