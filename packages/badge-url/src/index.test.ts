import { describe, expect, test } from "vitest";
import {
  buildEditorLink,
  decodeProcessorConfig,
  encodeProcessorConfig,
  EDITOR_LINK_MAX_LENGTH,
  parseGenerateUrl,
  validateParsedLink,
} from "./index";

const validProcessor = {
  version: 1 as const,
  datasources: [{ name: "deploy", url: "https://img.shields.io/example.svg" }],
  code: "let x = 1;",
  expressionMode: { left: true },
  expressions: { left: "x" },
};

const encodedProcessor = encodeProcessorConfig(validProcessor);

const template = {
  id: "hermit-frame",
  parameters: [{ name: "left" }, { name: "right" }],
  animations: [
    { slug: "none" },
    { slug: "hue", parameters: [{ name: "speed" }] },
  ],
};

describe("parseGenerateUrl", () => {
  test("parses a full absolute generate URL", () => {
    const parsed = parseGenerateUrl(
      `http://localhost:3000/api/v1/generate?template=hermit-frame&left=Hello&right=World&format=gif&height=80&animation=hue&speed=2&_processor=${encodedProcessor}`,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.template).toBe("hermit-frame");
    expect(parsed.format).toBe("gif");
    expect(parsed.height).toBe(80);
    expect(parsed.animation).toBe("hue");
    expect(parsed.values).toEqual({ left: "Hello", right: "World", speed: "2" });
    expect(parsed.processor).toEqual(validProcessor);
    expect(parsed.stats).toMatchObject({
      template: "hermit-frame",
      format: "gif",
      height: 80,
      animation: "hue",
      datasources: validProcessor.datasources,
      hasCode: true,
      hasExpressionMode: true,
      hasExpressions: true,
    });
    expect(parsed.stats.params).toEqual([
      { name: "left", value: "Hello" },
      { name: "right", value: "World" },
      { name: "speed", value: "2" },
    ]);
  });

  test("accepts relative generate URLs and defaults", () => {
    const parsed = parseGenerateUrl("/api/v1/generate?template=hermit-frame");
    expect(parsed.errors).toEqual([]);
    expect(parsed.format).toBe("png");
    expect(parsed.height).toBe(60);
    expect(parsed.animation).toBe("");
    expect(parsed.processor).toBeNull();
    expect(parsed.stats.hasCode).toBe(false);
  });

  test("rejects non-generate URLs", () => {
    expect(parseGenerateUrl("https://example.com/foo?template=x").errors[0]).toMatch(/not a generate URL/);
    expect(parseGenerateUrl("http://localhost:3000/api/v1/generate/html?template=x").errors[0]).toMatch(/not a generate URL/);
    expect(parseGenerateUrl("not a url").errors.length).toBeGreaterThan(0);
    expect(parseGenerateUrl("ftp://localhost/api/v1/generate?template=x").errors.length).toBeGreaterThan(0);
  });

  test("requires template but keeps parsing other fields", () => {
    const parsed = parseGenerateUrl("/api/v1/generate?left=Hello&format=webp");
    expect(parsed.template).toBe("");
    expect(parsed.errors.some((e) => /template/.test(e))).toBe(true);
    expect(parsed.format).toBe("webp");
    expect(parsed.values).toEqual({ left: "Hello" });
  });

  test("falls back on invalid format and height", () => {
    const badFormat = parseGenerateUrl("/api/v1/generate?template=t&format=bmp");
    expect(badFormat.format).toBe("png");
    expect(badFormat.errors.some((e) => /format/.test(e))).toBe(true);

    const badHeight = parseGenerateUrl("/api/v1/generate?template=t&height=abc");
    expect(badHeight.height).toBe(60);
    expect(badHeight.errors.some((e) => /height/.test(e))).toBe(true);

    const huge = parseGenerateUrl("/api/v1/generate?template=t&height=1001");
    expect(huge.height).toBe(60);
    expect(huge.errors.some((e) => /height/.test(e))).toBe(true);

    const zero = parseGenerateUrl("/api/v1/generate?template=t&height=0");
    expect(zero.height).toBe(60);
    expect(zero.errors.some((e) => /height/.test(e))).toBe(true);
  });

  test("reports invalid processor config and keeps rest", () => {
    const parsed = parseGenerateUrl(
      "/api/v1/generate?template=t&left=Hello&_processor=%%%bad",
    );
    expect(parsed.processor).toBeNull();
    expect(parsed.values).toEqual({ left: "Hello" });
    expect(parsed.errors.some((e) => /_processor/.test(e))).toBe(true);
  });

  test("reports duplicated query keys", () => {
    const parsed = parseGenerateUrl("/api/v1/generate?template=t&left=A&left=B");
    expect(parsed.errors.some((e) => /left/.test(e))).toBe(true);
    expect(parsed.values.left).toBe("A");
  });

  test("ignores cache-buster _", () => {
    const parsed = parseGenerateUrl("/api/v1/generate?template=t&_=123");
    expect(parsed.errors).toEqual([]);
    expect(parsed.values).toEqual({});
  });
});

describe("validateParsedLink", () => {
  test("keeps known parameters and drops unknown ones", () => {
    const parsed = parseGenerateUrl(
      "/api/v1/generate?template=hermit-frame&left=Hello&bogus=1",
    );
    const validated = validateParsedLink(parsed, template);
    expect(validated.values).toEqual({ left: "Hello" });
    expect(validated.errors.some((e) => /bogus/.test(e))).toBe(true);
    expect(validated.animation).toBe("none");
  });

  test("accepts animation profile parameters and rejects unknown animation", () => {
    const ok = validateParsedLink(
      parseGenerateUrl(
        "/api/v1/generate?template=hermit-frame&animation=hue&speed=3&left=A",
      ),
      template,
    );
    expect(ok.errors).toEqual([]);
    expect(ok.animation).toBe("hue");
    expect(ok.values).toEqual({ speed: "3", left: "A" });

    const bad = validateParsedLink(
      parseGenerateUrl("/api/v1/generate?template=hermit-frame&animation=nope"),
      template,
    );
    expect(bad.animation).toBe("none");
    expect(bad.errors.some((e) => /animation/.test(e))).toBe(true);
  });

  test("does not treat animation-only parameter as base parameter", () => {
    const validated = validateParsedLink(
      parseGenerateUrl("/api/v1/generate?template=hermit-frame&speed=3"),
      template,
    );
    expect(validated.values).toEqual({});
    expect(validated.errors.some((e) => /speed/.test(e))).toBe(true);
  });
});

describe("processor codec", () => {
  test("round-trips unicode and url-safe base64", () => {
    const config = {
      ...validProcessor,
      code: "const x = 'привет';",
    };
    expect(decodeProcessorConfig(encodeProcessorConfig(config))).toEqual(config);
  });

  test("rejects invalid configs", () => {
    expect(decodeProcessorConfig("")).toBeNull();
    expect(decodeProcessorConfig("!!!")).toBeNull();
    expect(decodeProcessorConfig("abc")).toBeNull();
    const bad = { ...validProcessor, datasources: [{ name: "bad-name", url: "https://x" }] };
    expect(decodeProcessorConfig(encodeProcessorConfig(bad))).toBeNull();
  });
});

describe("buildEditorLink", () => {
  test("double-encodes nested generate URL", () => {
    const generate = "http://localhost:3000/api/v1/generate?template=t&left=A%23B";
    const link = buildEditorLink(generate, "http://localhost:3001/");
    const url = new URL(link);
    expect(url.searchParams.get("url")).toBe(generate);
    expect(link).toBe(
      `http://localhost:3001/?url=${encodeURIComponent(generate)}`,
    );
  });

  test("uses the documented limit", () => {
    expect(EDITOR_LINK_MAX_LENGTH).toBe(8192);
  });
});
