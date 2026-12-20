import { describe, expect, it } from "vitest";
import {
  buildEditorLink,
  isEditorLinkTooLong,
  parseGenerateUrl,
  validateParsedLink,
} from "@/lib/url-parser";
import { encodeProcessorConfig } from "@/lib/processor-config";
import type { TemplateMetadata } from "@/types/template";

const template: TemplateMetadata = {
  id: "hermit-frame",
  parameters: [
    { name: "left", type: "string", required: true, default: "Default" },
    { name: "right", type: "string", required: false },
  ],
  animations: [
    { slug: "none" },
    {
      slug: "hue",
      parameters: [
        { name: "hueShift", type: "integer", required: false, default: "0" },
      ],
    },
  ],
};

describe("url-parser", () => {
  it("parses a valid absolute link and builds stats", () => {
    const processor = encodeProcessorConfig({
      datasources: [{ id: "1", name: "deploy", url: "https://img.shields.io/x.svg" }],
      code: "let x = 1;",
      expressionMode: { left: true },
      expressions: { left: "'x'" },
    });
    const parsed = parseGenerateUrl(
      `http://localhost:3000/api/v1/generate?template=hermit-frame&left=Hi&format=gif&height=80&animation=hue&hueShift=90&_processor=${processor}`,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.stats).toMatchObject({
      template: "hermit-frame",
      format: "gif",
      height: 80,
      animation: "hue",
      hasCode: true,
      hasExpressionMode: true,
      hasExpressions: true,
    });
    expect(parsed.stats.datasources).toEqual([
      { name: "deploy", url: "https://img.shields.io/x.svg" },
    ]);
    expect(parsed.stats.params).toEqual([
      { name: "left", value: "Hi" },
      { name: "hueShift", value: "90" },
    ]);
  });

  it("accepts relative links and reports invalid fields without throwing", () => {
    const parsed = parseGenerateUrl(
      "/api/v1/generate?template=hermit-frame&format=bmp&height=abc&_processor=bad!",
    );
    expect(parsed.format).toBe("png");
    expect(parsed.height).toBe(60);
    expect(parsed.processor).toBeNull();
    expect(parsed.errors.length).toBeGreaterThanOrEqual(3);
    expect(parseGenerateUrl("not a url").errors.length).toBeGreaterThan(0);
  });

  it("validates against template metadata and applies defaults", () => {
    const parsed = parseGenerateUrl(
      "/api/v1/generate?template=hermit-frame&left=Hi&unknown=1&animation=hue&hueShift=45",
    );
    const validated = validateParsedLink(parsed, template);
    expect(validated.animation).toBe("hue");
    expect(validated.values).toMatchObject({
      left: "Hi",
      hueShift: "45",
    });
    expect(validated.errors.some((e) => e.includes("unknown"))).toBe(true);
  });

  it("falls back to default animation on unknown slug", () => {
    const parsed = parseGenerateUrl(
      "/api/v1/generate?template=hermit-frame&animation=spin",
    );
    const validated = validateParsedLink(parsed, template);
    expect(validated.animation).toBe("none");
    expect(validated.errors.some((e) => e.includes("animation"))).toBe(true);
  });

  it("builds and checks editor link", () => {
    const link = buildEditorLink(
      "http://localhost:3000/api/v1/generate?template=t&left=A%23B",
      "http://localhost:3001/",
    );
    expect(link).toBe(
      "http://localhost:3001/?url=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fv1%2Fgenerate%3Ftemplate%3Dt%26left%3DA%2523B",
    );
    expect(isEditorLinkTooLong(link)).toBe(false);
    expect(isEditorLinkTooLong("x".repeat(9000))).toBe(true);
  });
});
