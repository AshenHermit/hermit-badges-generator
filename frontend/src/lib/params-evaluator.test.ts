import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildParameterTypes,
  declareNames,
  evaluateParameters,
  evaluateExpression,
  fetchDatasource,
  runCode,
  type DatasourceMap,
  type ProcessorConfig,
} from "@/lib/params-evaluator";

const REFERENCE_CODE = `let deployState = datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent;
let animation = "wheel-spin";
let indicatorColor = "#A6FF7D";
if (deployState == "failing"){
	animation = "wheel-spin-glitch";
	indicatorColor = "#C8A875";
}
else if (deployState == "running" || deployState == "pending"){
	animation = "wheel-spin-fast";
	indicatorColor = "#FFE457";
}
else if (deployState == "cancelled" || deployState == "skipped" || deployState == "unknown"){
	animation = "wheel-stop";
	indicatorColor = "#555";
}`;

function mockDatasource(text: string): DatasourceMap {
  const root = {
    getElementsByTagName: (tag: string) =>
      tag === "text" ? [{ textContent: "passing" }, { textContent: text }] : [],
  } as unknown as Document;
  return { named_shields_io_source: { root } };
}

describe("declareNames", () => {
  it("extracts declared names from the reference block", () => {
    expect(declareNames(REFERENCE_CODE)).toEqual([
      "deployState",
      "animation",
      "indicatorColor",
    ]);
  });
});

describe("runCode", () => {
  it("runs the reference block against a datasource and exposes variables", () => {
    const result = runCode(REFERENCE_CODE, mockDatasource("failing"));
    expect(result.error).toBeNull();
    expect(result.variables.animation).toBe("wheel-spin-glitch");
    expect(result.variables.indicatorColor).toBe("#C8A875");
  });
});

describe("evaluateExpression", () => {
  it("evaluates a bare variable name against code variables", () => {
    const variables = { animation: "wheel-spin-glitch", indicatorColor: "#C8A875" };
    expect(evaluateExpression("animation", variables, {})).toBe("wheel-spin-glitch");
    expect(evaluateExpression("indicatorColor", variables, {})).toBe("#C8A875");
  });

  it("coerces null and undefined to empty string", () => {
    expect(evaluateExpression("null", {}, {})).toBe("");
    expect(evaluateExpression("undefined", {}, {})).toBe("");
  });
});

describe("fetchDatasource", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses an SVG response into a Document", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>passing</text></svg>';
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => svg }),
    );
    const result = await fetchDatasource({ id: "1", name: "x", url: "https://example.test" });
    expect("root" in result).toBe(true);
    if ("root" in result) {
      expect(result.root.getElementsByTagName("text")[0].textContent).toBe("passing");
    }
  });

  it("returns an error for parsererror responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => "<parsererror>bad</parsererror>" }),
    );
    const result = await fetchDatasource({ id: "1", name: "x", url: "https://example.test" });
    expect("error" in result).toBe(true);
  });
});

describe("buildParameterTypes", () => {
  it("merges base and animation-scoped parameter types", () => {
    expect(
      buildParameterTypes(
        [{ name: "left", type: "string" }],
        [{ name: "enabled", type: "boolean" }],
      ),
    ).toEqual({ left: "string", enabled: "boolean" });
  });
});

describe("evaluateParameters", () => {
  const emptyConfig: ProcessorConfig = {
    datasources: [],
    code: REFERENCE_CODE,
    expressionMode: {},
    expressions: {},
  };

  it("reports no overrides when no expression mode is set", () => {
    const result = evaluateParameters(emptyConfig, { left: "Hi" }, mockDatasource("failing"));
    expect(result.values).toEqual({});
    expect(Object.keys(result.errors)).toEqual([]);
  });

  it("keeps literal value without error when a new expression field is empty", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      expressionMode: { left: true },
      expressions: { left: "" },
    };
    const result = evaluateParameters(config, { left: "Hi" }, mockDatasource("failing"));
    expect(result.values.left).toBe("Hi");
    expect(result.errors.left).toBeUndefined();
  });

  it("resolves expression fields using code variables", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      expressionMode: { indicatorColor: true, animation: true },
      expressions: { indicatorColor: "indicatorColor", animation: "animation" },
    };
    const result = evaluateParameters(
      config,
      { left: "Hi", indicatorColor: "#000", animation: "none" },
      mockDatasource("failing"),
    );
    expect(result.values).toEqual({
      indicatorColor: "#C8A875",
      animation: "wheel-spin-glitch",
    });
    expect(Object.keys(result.errors)).toEqual([]);
  });

  it("falls back to literal value on invalid expression", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      expressionMode: { left: true },
      expressions: { left: "this is not valid js" },
    };
    const result = evaluateParameters(config, { left: "Hi" }, mockDatasource("failing"));
    expect(result.values.left).toBe("Hi");
    expect(result.errors.left).toBeTruthy();
  });

  it("surfaces code errors under __code__", () => {
    const config: ProcessorConfig = { ...emptyConfig, code: "let = ;" };
    const result = evaluateParameters(config, { left: "Hi" }, mockDatasource("failing"));
    expect(result.values).toEqual({});
    expect(result.errors.__code__).toBeTruthy();
  });

  it("canonicalizes boolean expression results", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      expressionMode: { enabled: true },
      expressions: { enabled: "enabled" },
    };
    const types = { enabled: "boolean" };
    const code = "const enabled = true;";
    const trueResult = evaluateParameters(
      { ...config, code },
      { enabled: "false" },
      mockDatasource("failing"),
      types,
    );
    expect(trueResult.values.enabled).toBe("true");

    const falseResult = evaluateParameters(
      { ...config, code: "const enabled = false;" },
      { enabled: "true" },
      mockDatasource("failing"),
      types,
    );
    expect(falseResult.values.enabled).toBe("false");
  });

  it("canonicalizes boolean expression results case-insensitively", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      code: "const enabled = 'TRUE';",
      expressionMode: { enabled: true },
      expressions: { enabled: "enabled" },
    };
    const result = evaluateParameters(
      config,
      { enabled: "false" },
      mockDatasource("failing"),
      { enabled: "boolean" },
    );
    expect(result.values.enabled).toBe("true");
    expect(result.errors.enabled).toBeUndefined();
  });

  it("rejects non-boolean expression results for boolean parameters", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      code: "const enabled = 1;",
      expressionMode: { enabled: true },
      expressions: { enabled: "enabled" },
    };
    const result = evaluateParameters(
      config,
      { enabled: "false" },
      mockDatasource("failing"),
      { enabled: "boolean" },
    );
    expect(result.values.enabled).toBe("false");
    expect(result.errors.enabled).toBeTruthy();
  });

  it("keeps empty expression results empty for booleans", () => {
    const config: ProcessorConfig = {
      ...emptyConfig,
      code: "const enabled = null;",
      expressionMode: { enabled: true },
      expressions: { enabled: "enabled" },
    };
    const result = evaluateParameters(
      config,
      { enabled: "false" },
      mockDatasource("failing"),
      { enabled: "boolean" },
    );
    expect(result.values.enabled).toBe("");
  });
});
