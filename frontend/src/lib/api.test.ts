import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_BASE_URL,
  buildAbsoluteGenerateUrl,
  buildAbsoluteHtmlUrl,
  buildGenerateSearch,
  buildThumbnailUrl,
  defaultAnimation,
  defaultAnimationValues,
  defaultValues,
  getTemplate,
  listTemplates,
} from "@/lib/api";
import type { TemplateMetadata } from "@/types/template";

const selectMeta: TemplateMetadata = {
  id: "select-badge",
  parameters: [
    {
      name: "theme",
      type: "select",
      required: true,
      options: [
        { value: "dark", label: "Тёмная" },
        { value: "light", label: "Светлая" },
      ],
    },
    {
      name: "density",
      type: "select",
      required: false,
      default: "compact",
      options: [
        { value: "compact", label: "Компактно" },
        { value: "roomy", label: "Свободно" },
      ],
    },
  ],
};

const meta: TemplateMetadata = {
  id: "hermit-frame",
  parameters: [
    {
      name: "left",
      type: "string",
      required: true,
      maxLength: 32,
    },
    { name: "right", type: "string", required: true },
    {
      name: "borderColor",
      type: "color",
      required: false,
      default: "rgb(41,39,45)",
    },
  ],
};

describe("buildGenerateSearch", () => {
  it("sorts keys alphabetically and URL-encodes values", () => {
    const search = buildGenerateSearch({
      template: "hermit-frame",
      format: "webp",
      height: 60,
      values: { left: "Hello World", right: "A&B" },
    });

    expect(search).toContain("left=Hello+World");
    expect(search).toContain("right=A%26B");
    expect([...new URLSearchParams(search).keys()]).toEqual([
      "format",
      "height",
      "left",
      "right",
      "template",
    ]);
  });

  it("includes a non-empty animation and keeps keys sorted", () => {
    const search = buildGenerateSearch({
      template: "hermit-frame",
      format: "gif",
      height: 60,
      values: { left: "Hello" },
      animation: "hue",
    });

    expect(new URLSearchParams(search).get("animation")).toBe("hue");
    expect([...new URLSearchParams(search).keys()]).toEqual([
      "animation",
      "format",
      "height",
      "left",
      "template",
    ]);
  });

  it("provides starter values for float and boolean parameters", () => {
    const meta = {
      id: "demo",
      parameters: [
        { name: "ratio", type: "float", required: false, default: "0.5", min: 0, max: 1, step: 0.1 },
        { name: "threshold", type: "float", required: false, min: 2 },
        { name: "enabled", type: "boolean", required: false, default: "true" },
        { name: "feature", type: "boolean", required: false },
      ],
    } as unknown as TemplateMetadata;

    expect(defaultValues(meta)).toEqual({
      ratio: "0.5",
      threshold: "2",
      enabled: "true",
      feature: "false",
    });
  });

  it("includes animation-scoped variable values", () => {
    const search = buildGenerateSearch({
      template: "animated",
      format: "png",
      height: 60,
      values: { hueShift: "90" },
      animation: "hue",
    });
    expect(new URLSearchParams(search).get("hueShift")).toBe("90");
  });

  it("omits the animation key when absent or empty", () => {
    const withoutAnimation = buildGenerateSearch({
      template: "hermit-frame",
      format: "png",
      height: 60,
      values: {},
    });
    const withEmptyAnimation = buildGenerateSearch({
      template: "hermit-frame",
      format: "png",
      height: 60,
      values: {},
      animation: "",
    });

    expect(new URLSearchParams(withoutAnimation).has("animation")).toBe(false);
    expect(new URLSearchParams(withEmptyAnimation).has("animation")).toBe(false);
  });

  it("clamps height to 1..1000", () => {
    const low = new URLSearchParams(
      buildGenerateSearch({
        template: "hermit-frame",
        format: "png",
        height: -5,
        values: {},
      }),
    );
    const high = new URLSearchParams(
      buildGenerateSearch({
        template: "hermit-frame",
        format: "png",
        height: 5000,
        values: {},
      }),
    );

    expect(low.get("height")).toBe("1");
    expect(high.get("height")).toBe("1000");
  });
});

describe("defaultAnimationValues", () => {
  const withProfile: TemplateMetadata = {
    id: "animated",
    parameters: [
      { name: "left", type: "string", required: true },
    ],
    animations: [
      { slug: "none" },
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
    ],
  };

  it("returns profile defaults for an animated profile", () => {
    expect(defaultAnimationValues(withProfile, "hue")).toEqual({ hueShift: "0" });
  });

  it("returns no values for a profile without parameters", () => {
    expect(defaultAnimationValues(withProfile, "none")).toEqual({});
  });
});

describe("buildAbsoluteGenerateUrl", () => {
  it("uses the default API base from the environment", () => {
    expect(buildAbsoluteGenerateUrl("height=60")).toBe(
      "http://localhost:3000/api/v1/generate?height=60",
    );
  });
});

describe("buildAbsoluteHtmlUrl", () => {
  it("points at the HTML generation endpoint", () => {
    expect(buildAbsoluteHtmlUrl("left=Hello")).toBe(
      `${API_BASE_URL}/api/v1/generate/html?left=Hello`,
    );
  });
});

describe("buildThumbnailUrl", () => {
  it("uses a small height and sample text", () => {
    const search = new URLSearchParams(
      buildThumbnailUrl("hermit-frame", meta).split("?")[1],
    );

    expect(search.get("height")).toBe("40");
    expect(search.get("format")).toBe("png");
    expect(search.get("left")).toBe("Hawoo");
    expect(search.get("right")).toBe("Wovd");
  });
});

describe("defaultValues", () => {
  it("uses manifest defaults and sample text for required params", () => {
    expect(defaultValues(meta)).toEqual({
      left: "Hawoo",
      right: "Wovd",
      borderColor: "rgb(41,39,45)",
    });
  });

  it("falls back to the parameter name when a required param has no sample value", () => {
    const unnamed = {
      id: "hermit-frame",
      parameters: [
        { name: "textColor", type: "color", required: true },
        { name: "left", type: "string", required: true },
      ],
    } as unknown as TemplateMetadata;

    expect(defaultValues(unnamed)).toEqual({
      textColor: "textColor",
      left: "Hawoo",
    });
  });

  it("uses the first option for required selects and the default for optional ones", () => {
    expect(defaultValues(selectMeta)).toEqual({
      theme: "dark",
      density: "compact",
    });
  });

  it("coerces a numeric backend default into a string value", () => {
    // Backend manifests may declare integer defaults as JSON numbers even
    // though the frontend type declares `default?: string`.
    const numericDefault = {
      id: "animated",
      parameters: [
        {
          name: "hueShift",
          type: "integer",
          required: false,
          default: 0,
        },
      ],
    } as unknown as TemplateMetadata;

    expect(defaultValues(numericDefault)).toEqual({ hueShift: "0" });
  });
});

describe("defaultAnimation", () => {
  it("prefers the none profile even when it is not first", () => {
    expect(
      defaultAnimation({
        id: "animated",
        parameters: [],
        animations: [
          { slug: "hue", fps: 24, durationMs: 2000 },
          { slug: "none" },
        ],
      }),
    ).toBe("none");
  });

  it("uses the first profile when none is not declared", () => {
    expect(
      defaultAnimation({
        id: "animated",
        parameters: [],
        animations: [{ slug: "hue", fps: 24, durationMs: 2000 }],
      }),
    ).toBe("hue");
  });

  it("returns an empty string when there are no profiles", () => {
    expect(defaultAnimation(meta)).toBe("");
    expect(defaultAnimation({ id: "animated", parameters: [], animations: [] })).toBe("");
  });
});

describe("template API", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(["hermit-frame"]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it("lists templates from the relative API path", async () => {
    await expect(listTemplates()).resolves.toEqual(["hermit-frame"]);
    expect(fetch).toHaveBeenCalledWith("/api/v1/templates", {
      signal: undefined,
    });
  });

  it("fetches one template with an encoded id", async () => {
    await getTemplate("a b/c");
    expect(fetch).toHaveBeenCalledWith("/api/v1/templates/a%20b%2Fc", {
      signal: undefined,
    });
  });
});
