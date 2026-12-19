import type { SamplePage } from "@/core/contracts";
import { domainOf, normalizeUrl } from "@/core/url";
import type { ClassifyInput } from "./classify/types";

/** Classifier input for a sample page. Shared by the API path and the fixtures script. */
export function sampleToInput(sample: SamplePage): ClassifyInput {
  return {
    url: sample.url,
    normalizedUrl: normalizeUrl(sample.url),
    domain: domainOf(sample.url),
    title: sample.title,
    text: sample.body,
    language: sample.language,
    section: sample.section,
  };
}
