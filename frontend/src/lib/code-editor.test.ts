import type { CompletionContext } from "@codemirror/autocomplete";
import { describe, expect, it } from "vitest";

import { buildCompletions, completionSource } from "@/lib/code-editor";

function contextAt(doc: string, pos: number, explicit = false): CompletionContext {
  return {
    pos,
    explicit,
    matchBefore(regexp: RegExp) {
      const before = doc.slice(0, pos);
      const match = before.match(regexp);
      if (!match) return null;
      return { from: pos - match[0].length, to: pos, text: match[0] };
    },
  } as unknown as CompletionContext;
}

describe("code-editor autocomplete", () => {
  it("deduplicates and trims completion names", () => {
    expect(
      buildCompletions(["datasources", "x", " x ", "", "y"]).map((o) => o.label),
    ).toEqual(["datasources", "x", "y"]);
  });

  it("suggests names for a partial identifier and replaces only that word", () => {
    const source = completionSource(["datasources", "indicatorColor"]);
    const result = source(contextAt("ind", 3));

    expect(result).not.toBeNull();
    expect(result?.from).toBe(0);
    expect(result?.options.map((o) => o.label)).toEqual([
      "datasources",
      "indicatorColor",
    ]);
  });

  it("matches identifiers at the cursor after a longer prefix", () => {
    const source = completionSource(["indicatorColor"]);
    const result = source(contextAt("let x = ind", 11));

    expect(result?.from).toBe(8);
  });

  it("suggests names on explicit request without a prefix", () => {
    const source = completionSource(["datasources", "indicatorColor"]);
    const result = source(contextAt("let x = ", 8, true));

    expect(result).not.toBeNull();
    expect(result?.from).toBe(8);
    expect(result?.options).toHaveLength(2);
  });

  it("stays silent on non-explicit requests without a word", () => {
    const source = completionSource(["datasources"]);
    expect(source(contextAt("let x = ", 8))).toBeNull();
  });

  it("returns null when there are no names", () => {
    const source = completionSource([]);
    expect(source(contextAt("dat", 3, true))).toBeNull();
  });
});
