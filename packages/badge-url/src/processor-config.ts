export interface ProcessorDatasource {
  name: string;
  url: string;
}

export interface ProcessorConfig {
  version: 1;
  datasources: ProcessorDatasource[];
  code: string;
  expressionMode: Record<string, boolean>;
  expressions: Record<string, string>;
}

export const MAX_PROCESSOR_JSON_BYTES = 16 * 1024;
export const MAX_DATASOURCES = 8;
export const MAX_CODE_LENGTH = 8 * 1024;
export const MAX_EXPRESSION_LENGTH = 2 * 1024;
export const PROCESSOR_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'boolean');
}

export function validProcessorUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(raw: string): Uint8Array {
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeProcessorConfig(config: ProcessorConfig): string {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeProcessorConfig(raw: unknown): ProcessorConfig | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  const padded = raw.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (raw.length % 4)) % 4);
  let decoded: Uint8Array;
  try {
    decoded = base64ToBytes(padded);
  } catch {
    return null;
  }
  if (decoded.length === 0 || decoded.length > MAX_PROCESSOR_JSON_BYTES) return null;

  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(decoded));
  } catch {
    return null;
  }
  if (!isRecord(value) || value.version !== 1) return null;
  if (!Array.isArray(value.datasources) || value.datasources.length > MAX_DATASOURCES) return null;
  for (const item of value.datasources) {
    if (!isRecord(item)) return null;
    if (typeof item.name !== 'string' || !PROCESSOR_NAME_PATTERN.test(item.name)) return null;
    if (typeof item.url !== 'string' || !validProcessorUrl(item.url)) return null;
  }
  if (typeof value.code !== 'string' || value.code.length > MAX_CODE_LENGTH) return null;
  if (!isBooleanRecord(value.expressionMode)) return null;
  if (!isStringRecord(value.expressions)) return null;
  for (const expression of Object.values(value.expressions)) {
    if (expression.length > MAX_EXPRESSION_LENGTH) return null;
  }

  return {
    version: 1,
    datasources: value.datasources.map((item) => ({
      name: item.name as string,
      url: item.url as string,
    })),
    code: value.code,
    expressionMode: value.expressionMode,
    expressions: value.expressions,
  };
}
