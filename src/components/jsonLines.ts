// Turns a JSON value into indented lines, marking the ones inside chosen paths,
// so the bid request panel can highlight the fields that context adds.

export type JsonLine = { text: string; depth: number; highlight: boolean };

/** Paths use dots, and [] for array items: "site.content", "imp[].pmp". */
function pathMatches(path: string, highlights: string[]): boolean {
  return highlights.some((h) => path === h || path.startsWith(`${h}.`) || path.startsWith(`${h}[`));
}

export function jsonLines(value: unknown, highlights: string[] = []): JsonLine[] {
  const out: JsonLine[] = [];

  const walk = (v: unknown, path: string, depth: number, prefix: string, comma: string): void => {
    const highlight = path !== "" && pathMatches(path, highlights);
    const push = (text: string, d = depth) => {
      out.push({ text, depth: d, highlight });
    };

    if (Array.isArray(v)) {
      if (v.length === 0) {
        push(`${prefix}[]${comma}`);
        return;
      }
      push(`${prefix}[`);
      v.forEach((item, i) => walk(item, `${path}[]`, depth + 1, "", i < v.length - 1 ? "," : ""));
      push(`]${comma}`);
      return;
    }
    if (v !== null && typeof v === "object") {
      const entries = Object.entries(v).filter(([, x]) => x !== undefined);
      if (entries.length === 0) {
        push(`${prefix}{}${comma}`);
        return;
      }
      push(`${prefix}{`);
      entries.forEach(([k, x], i) => {
        const child = path === "" ? k : `${path}.${k}`;
        walk(x, child, depth + 1, `${JSON.stringify(k)}: `, i < entries.length - 1 ? "," : "");
      });
      push(`}${comma}`);
      return;
    }
    push(`${prefix}${JSON.stringify(v)}${comma}`);
  };

  walk(value, "", 0, "", "");
  return out;
}
