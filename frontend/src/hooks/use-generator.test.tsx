import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAbsoluteHtmlUrl, defaultValues } from "@/lib/api";
import type { TemplateMetadata } from "@/types/template";
import { useGenerator } from "@/hooks/use-generator";

const template: TemplateMetadata = {
  id: "hermit-frame",
  parameters: [
    { name: "left", type: "string", required: true },
    { name: "right", type: "string", required: true },
    {
      name: "borderColor",
      type: "color",
      required: false,
      default: "#0b0b0b",
    },
  ],
};

const animatedTemplate: TemplateMetadata = {
  ...template,
  animations: [
    {
      slug: "hue",
      fps: 24,
      durationMs: 2000,
      parameters: [
        {
          name: "hueShift",
          type: "integer",
          required: false,
          default: "0",
        },
      ],
    },
    { slug: "none" },
  ],
};

describe("useGenerator", () => {
  it("starts with applied defaults, png format and height 60", () => {
    const { result } = renderHook(() => useGenerator(template));
    expect(result.current.values).toEqual(defaultValues(template));
    expect(result.current.format).toBe("png");
    expect(result.current.height).toBe(60);
    expect(result.current.dirty).toBe(false);
    expect(result.current.search).toContain("height=60");
    expect(new URLSearchParams(result.current.search).has("_processor")).toBe(false);
    expect(result.current.previewUrl).toBe(result.current.linkUrl);
    expect(result.current.iframeUrl).toContain("/api/v1/generate/html?");
    expect(result.current.iframeUrl).toBe(
      buildAbsoluteHtmlUrl(result.current.search),
    );
  });

  it("puts the encoded processor config in applied URLs without baking expression results", () => {
    const { result } = renderHook(() => useGenerator(template));
    const initialUrl = result.current.previewUrl;

    act(() =>
      result.current.setProcessorConfig({
        datasources: [],
        code: "let indicatorColor = 'rgb(166, 255, 125)';",
        expressionMode: { borderColor: true },
        expressions: { borderColor: "indicatorColor" },
      }),
    );

    expect(result.current.dirty).toBe(true);
    expect(result.current.previewUrl).toBe(initialUrl);

    act(() => result.current.apply());

    const params = new URLSearchParams(result.current.search);
    expect(params.get("_processor")).toBeTruthy();
    expect(result.current.previewUrl).toBe(result.current.linkUrl);
    expect(result.current.iframeUrl).toBe(
      buildAbsoluteHtmlUrl(result.current.search),
    );
    expect(result.current.search).not.toContain("indicatorColor");
    expect(result.current.search).not.toContain("rgb(166");
    expect(result.current.values.borderColor).toBe("#0b0b0b");
  });

  it("marks parameter edits dirty but keeps the applied URL until apply", () => {
    const { result } = renderHook(() => useGenerator(template));
    const initialUrl = result.current.previewUrl;
    const initialIframeUrl = result.current.iframeUrl;

    act(() => result.current.setParam("left", "Hi"));

    expect(result.current.dirty).toBe(true);
    expect(result.current.previewUrl).toBe(initialUrl);
    expect(result.current.linkUrl).toBe(initialUrl);
    expect(result.current.iframeUrl).toBe(initialIframeUrl);

    act(() => result.current.apply());

    expect(result.current.dirty).toBe(false);
    expect(result.current.search).toContain("left=Hi");
    expect(result.current.previewUrl).toBe(result.current.linkUrl);
    expect(result.current.previewUrl).not.toBe(initialUrl);
    expect(result.current.iframeUrl).not.toBe(initialIframeUrl);
    expect(result.current.iframeUrl).toBe(
      buildAbsoluteHtmlUrl(result.current.search),
    );
  });

  it("applies height edits only after apply", () => {
    const { result } = renderHook(() => useGenerator(template));
    act(() => result.current.setHeight(140));
    expect(result.current.search).toContain("height=60");
    act(() => result.current.apply());
    expect(result.current.search).toContain("height=140");
    expect(result.current.dirty).toBe(false);
  });

  it("applies format edits and keeps preview equal to link", () => {
    const { result } = renderHook(() => useGenerator(template));
    act(() => result.current.setFormat("webp"));
    expect(result.current.dirty).toBe(true);
    act(() => result.current.apply());
    expect(result.current.search).toContain("format=webp");
    expect(result.current.previewUrl).toBe(result.current.linkUrl);
  });

  it("defaults animation to none when the template declares it", () => {
    const { result } = renderHook(() => useGenerator(animatedTemplate));
    expect(result.current.animation).toBe("none");
    expect(new URLSearchParams(result.current.search).get("animation")).toBe("none");
  });

  it("omits animation when the template has no profiles", () => {
    const { result } = renderHook(() => useGenerator(template));
    expect(result.current.animation).toBe("");
    expect(new URLSearchParams(result.current.search).has("animation")).toBe(false);
  });

  it("applies animation edits only after apply", () => {
    const { result } = renderHook(() => useGenerator(animatedTemplate));
    const initialUrl = result.current.previewUrl;

    act(() => result.current.setAnimation("hue"));

    expect(result.current.dirty).toBe(true);
    expect(result.current.previewUrl).toBe(initialUrl);
    expect(new URLSearchParams(result.current.search).get("animation")).toBe("none");

    act(() => result.current.apply());

    expect(result.current.dirty).toBe(false);
    expect(new URLSearchParams(result.current.search).get("animation")).toBe("hue");
    expect(result.current.previewUrl).toContain("animation=hue");
    expect(result.current.previewUrl).toBe(result.current.linkUrl);
  });

  it("keeps the animation when the format changes to gif", () => {
    const { result } = renderHook(() => useGenerator(animatedTemplate));

    act(() => result.current.setAnimation("hue"));
    act(() => result.current.apply());
    act(() => result.current.setFormat("gif"));
    act(() => result.current.apply());

    expect(result.current.animation).toBe("hue");
    const search = new URLSearchParams(result.current.search);
    expect(search.get("format")).toBe("gif");
    expect(search.get("animation")).toBe("hue");
  });

  it("resets profile values when the animation changes", () => {
    const { result } = renderHook(() => useGenerator(animatedTemplate));

    expect(result.current.values).not.toHaveProperty("hueShift");

    act(() => result.current.setAnimation("hue"));
    expect(result.current.values.hueShift).toBe("0");

    act(() => result.current.setParam("hueShift", "90"));
    act(() => result.current.setAnimation("none"));
    expect(result.current.values).not.toHaveProperty("hueShift");

    act(() => result.current.apply());
    expect(new URLSearchParams(result.current.search).has("hueShift")).toBe(false);
  });

  it("has an empty preview when no template is selected", () => {
    const { result } = renderHook(() => useGenerator(null));
    expect(result.current.previewUrl).toBe("");
    expect(result.current.linkUrl).toBe("");
    expect(result.current.iframeUrl).toBe("");
    expect(result.current.dirty).toBe(false);
  });
});

describe("useGenerator in watch mode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("forces a refreshed URL when Apply is clicked while clean", async () => {
    vi.stubEnv("NEXT_PUBLIC_WATCH", "true");
    vi.resetModules();
    const { useGenerator: watchGenerator } = await import("@/hooks/use-generator");
    const { result } = renderHook(() => watchGenerator(template));
    const initialUrl = result.current.previewUrl;
    const initialIframeUrl = result.current.iframeUrl;
    expect(result.current.watch).toBe(true);
    expect(result.current.dirty).toBe(false);

    act(() => result.current.apply());

    expect(result.current.previewUrl).not.toBe(initialUrl);
    expect(result.current.previewUrl).toContain("_=");
    expect(result.current.linkUrl).toBe(result.current.previewUrl);
    expect(result.current.iframeUrl).not.toBe(initialIframeUrl);
    expect(result.current.iframeUrl).toContain("_=");
  });

  it("keeps the URL unchanged when Apply is clicked while clean without watch", async () => {
    vi.stubEnv("NEXT_PUBLIC_WATCH", "false");
    vi.resetModules();
    const { useGenerator: plainGenerator } = await import("@/hooks/use-generator");
    const { result } = renderHook(() => plainGenerator(template));
    const initialUrl = result.current.previewUrl;

    act(() => result.current.apply());

    expect(result.current.previewUrl).toBe(initialUrl);
  });

  it("applies loadParsed in one batch and resets dirty", () => {
    const { result } = renderHook(() => useGenerator(animatedTemplate));

    act(() =>
      result.current.loadParsed({
        values: { left: "Parsed", right: "Badge", hueShift: "90" },
        format: "gif",
        height: 80,
        animation: "hue",
        processorConfig: {
          datasources: [
            { id: "ds1", name: "deploy", url: "https://img.shields.io/x.svg" },
          ],
          code: "let x = 1;",
          expressionMode: { left: true },
          expressions: { left: "'x'" },
        },
      }),
    );

    expect(result.current.values).toMatchObject({
      left: "Parsed",
      right: "Badge",
      hueShift: "90",
    });
    expect(result.current.format).toBe("gif");
    expect(result.current.height).toBe(80);
    expect(result.current.animation).toBe("hue");
    expect(result.current.processorConfig.datasources).toHaveLength(1);
    expect(result.current.dirty).toBe(false);
    const search = new URLSearchParams(result.current.search);
    expect(search.get("format")).toBe("gif");
    expect(search.get("height")).toBe("80");
    expect(search.get("animation")).toBe("hue");
    expect(search.get("left")).toBe("Parsed");
    expect(search.get("_processor")).toBeTruthy();
  });

  it("supports initialState for ?url startup", () => {
    const { result } = renderHook(() =>
      useGenerator(template, {
        values: { left: "Start", right: "State" },
        format: "webp",
        height: 120,
        animation: "",
        processorConfig: {
          datasources: [],
          code: "",
          expressionMode: {},
          expressions: {},
        },
      }),
    );

    expect(result.current.values).toMatchObject({ left: "Start", right: "State" });
    expect(result.current.format).toBe("webp");
    expect(result.current.height).toBe(120);
    expect(result.current.dirty).toBe(false);
    expect(result.current.search).toContain("format=webp");
  });
});
