import type { ExperimentResult } from "@/core/contracts";
import { count, money, ratePct } from "../format";

/**
 * Why the conversion numbers are noisy, with this run's own counts. Shown on
 * every run rather than behind a threshold: at realistic rates conversions stay
 * sparse at any N the screen allows, and that is the lesson, not a glitch.
 */
export function conversionNote(r: ExperimentResult): string {
  const { treatment: t, control: c } = r.arms;
  const clicks = t.clicks + c.clicks;
  const conversions = t.conversions + c.conversions;
  return (
    `Conversions are rare: ${count(conversions)} in all from ${count(clicks)} clicks ` +
    `(${count(t.conversions)} contextual, ${count(c.conversions)} control). ` +
    "That is too few to test a conversion-rate difference, which is why the intervals are wide. " +
    "A real holdout would need far more traffic or a longer test window (weeks, with advertiser " +
    "conversion pixels) before reading conversion lift; CTR and eCPM can be read much sooner."
  );
}

// Pure chart data, kept out of the SVG component so it can be unit-tested in node.

export type Bar = { arm: "treatment" | "control"; value: number; ci?: [number, number]; label: string };
export type Panel = { metric: string; max: number; bars: [Bar, Bar] };

/** Axis top: the largest value or CI bound plus headroom for the label, never 0. */
export function panelMax(bars: Bar[]): number {
  const top = Math.max(...bars.map((b) => b.ci?.[1] ?? b.value));
  return top > 0 ? top * 1.15 : 1;
}

function panel(metric: string, bars: [Bar, Bar]): Panel {
  return { metric, max: panelMax(bars), bars };
}

/** One panel per headline metric, each on its own scale because the units differ. */
export function experimentPanels(r: ExperimentResult): Panel[] {
  const { treatment: t, control: c } = r.arms;
  return [
    panel("CTR", [
      { arm: "treatment", value: t.ctr.value, ci: t.ctr.ci95, label: ratePct(t.ctr.value) },
      { arm: "control", value: c.ctr.value, ci: c.ctr.ci95, label: ratePct(c.ctr.value) },
    ]),
    panel("Conversion rate", [
      { arm: "treatment", value: t.cvr.value, ci: t.cvr.ci95, label: ratePct(t.cvr.value, 1) },
      { arm: "control", value: c.cvr.value, ci: c.cvr.ci95, label: ratePct(c.cvr.value, 1) },
    ]),
    panel("eCPM", [
      { arm: "treatment", value: t.ecpm, label: money(t.ecpm) },
      { arm: "control", value: c.ecpm, label: money(c.ecpm) },
    ]),
  ];
}
