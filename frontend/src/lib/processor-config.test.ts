import { describe, expect, it } from "vitest";
import {
  EMPTY_PROCESSOR_CONFIG,
  encodeProcessorConfig,
  hasProcessorConfig,
} from "@/lib/processor-config";
import type { ProcessorConfig } from "@/types/params-processor";

function decode(raw: string): unknown {
  const base64 = raw.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

describe("encodeProcessorConfig", () => {
  it("encodes the versioned backend schema as base64url JSON", () => {
    const config: ProcessorConfig = {
      datasources: [
        { id: "local-id", name: "shields", url: "https://img.shields.io/badge.svg" },
      ],
      code: "let color = '#123456';",
      expressionMode: { borderColor: true, animation: true },
      expressions: { borderColor: "color", animation: "'hue'" },
    };

    const encoded = encodeProcessorConfig(config);

    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decode(encoded)).toEqual({
      version: 1,
      datasources: [{ name: "shields", url: "https://img.shields.io/badge.svg" }],
      code: "let color = '#123456';",
      expressionMode: { borderColor: true, animation: true },
      expressions: { borderColor: "color", animation: "'hue'" },
    });
  });

  it("round-trips unicode content", () => {
    const config: ProcessorConfig = {
      ...EMPTY_PROCESSOR_CONFIG,
      code: "let label = 'привет';",
    };

    const decoded = decode(encodeProcessorConfig(config)) as {
      code: string;
      datasources: unknown[];
    };

    expect(decoded.code).toBe("let label = 'привет';");
    expect(decoded.datasources).toEqual([]);
  });

  it("detects meaningful processor config", () => {
    expect(hasProcessorConfig(EMPTY_PROCESSOR_CONFIG)).toBe(false);
    expect(
      hasProcessorConfig({
        ...EMPTY_PROCESSOR_CONFIG,
        expressions: { left: "'x'" },
      }),
    ).toBe(true);
  });
});
