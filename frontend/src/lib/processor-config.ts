import type { ProcessorConfig } from "@/types/params-processor";

export const EMPTY_PROCESSOR_CONFIG: ProcessorConfig = {
  datasources: [],
  code: "",
  expressionMode: {},
  expressions: {},
};

export interface BackendProcessorConfig {
  version: 1;
  datasources: Array<{ name: string; url: string }>;
  code: string;
  expressionMode: Record<string, boolean>;
  expressions: Record<string, string>;
}

export function hasProcessorConfig(config: ProcessorConfig): boolean {
  return (
    config.datasources.some((ds) => ds.name.trim() !== "" && ds.url.trim() !== "") ||
    config.code.trim() !== "" ||
    Object.values(config.expressionMode).some(Boolean) ||
    Object.values(config.expressions).some((value) => value.trim() !== "")
  );
}

export function toBackendProcessorConfig(
  config: ProcessorConfig,
): BackendProcessorConfig {
  return {
    version: 1,
    datasources: config.datasources
      .filter((ds) => ds.name.trim() !== "" || ds.url.trim() !== "")
      .map(({ name, url }) => ({ name, url })),
    code: config.code,
    expressionMode: config.expressionMode,
    expressions: config.expressions,
  };
}

export function encodeProcessorConfig(config: ProcessorConfig): string {
  const json = JSON.stringify(toBackendProcessorConfig(config));
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
