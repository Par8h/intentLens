import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { FetchError } from "./fetchPage";

export type ExtractedPage = { title: string; text: string; language: string };

function collapse(text: string): string {
  return text
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * Main article text, title and language from raw HTML. Readability first; if it
 * finds no article, the body text without scripts, styles and navigation.
 * Too little text usually means a paywall or a page built by JavaScript, and
 * that is reported as FETCH_FAILED rather than classified as noise.
 */
export function extractArticle(html: string, url: string, minWords: number): ExtractedPage {
  const { document } = parseHTML(html);
  const language = (document.documentElement?.getAttribute("lang") ?? "").split("-")[0].toLowerCase() || "en";
  const pageTitle = collapse(document.querySelector("title")?.textContent ?? "");

  let title = pageTitle;
  let text = "";
  try {
    // Readability mutates the document it reads, so it gets its own copy.
    const article = new Readability(parseHTML(html).document as unknown as Document, { charThreshold: 200 }).parse();
    if (article?.textContent) {
      text = collapse(article.textContent);
      title = collapse(article.title ?? "") || pageTitle;
    }
  } catch {
    // Fall through to the plain body text below.
  }
  if (wordCount(text) < minWords) {
    for (const el of document.querySelectorAll("script, style, noscript, nav, header, footer, aside, form")) el.remove();
    const bodyText = collapse(document.body?.textContent ?? "");
    if (wordCount(bodyText) > wordCount(text)) text = bodyText;
  }

  if (wordCount(text) < minWords) {
    throw new FetchError(
      "FETCH_FAILED",
      `Found too little readable text on ${new URL(url).hostname} (it may be paywalled or built with JavaScript). Paste the text instead.`,
    );
  }
  return { title: title || new URL(url).hostname, text, language };
}
