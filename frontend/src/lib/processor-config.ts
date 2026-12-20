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

function nextDatasourceId(index: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ds-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`;
}

export function decodeProcessorConfig(
  encoded: string,
): ProcessorConfig | null {
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  let value: unknown;
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (record.version !== 1) return null;
  if (!Array.isArray(record.datasources) || record.datasources.length > 8) {
    return null;
  }
  const datasources: ProcessorConfig["datasources"] = [];
  for (const item of record.datasources) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }
    const ds = item as Record<string, unknown>;
    if (
      typeof ds.name !== "string" ||
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ds.name) ||
      typeof ds.url !== "string"
    ) {
      return null;
    }
    try {
      const url = new URL(ds.url);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    } catch {
      return null;
    }
    datasources.push({
      id: nextDatasourceId(datasources.length),
      name: ds.name,
      url: ds.url,
    });
  }
  if (typeof record.code !== "string" || record.code.length > 8 * 1024) {
    return null;
  }
  const expressionMode = record.expressionMode;
  if (
    typeof expressionMode !== "object" ||
    expressionMode === null ||
    Array.isArray(expressionMode) ||
    !Object.values(expressionMode).every((v) => typeof v === "boolean")
  ) {
    return null;
  }
  const expressions = record.expressions;
  if (
    typeof expressions !== "object" ||
    expressions === null ||
    Array.isArray(expressions) ||
    !Object.values(expressions).every(
      (v) => typeof v === "string" && v.length <= 2 * 1024,
    )
  ) {
    return null;
  }
  return {
    datasources,
    code: record.code,
    expressionMode: expressionMode as Record<string, boolean>,
    expressions: expressions as Record<string, string>,
  };
}
