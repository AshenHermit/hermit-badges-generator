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

const MAX_JSON_BYTES = 16 * 1024;
const MAX_DATASOURCES = 8;
const MAX_CODE_LENGTH = 8 * 1024;
const MAX_EXPRESSION_LENGTH = 2 * 1024;
const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'boolean');
}

function validUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function encodeProcessorConfig(config: ProcessorConfig): string {
  return Buffer.from(JSON.stringify(config), 'utf8').toString('base64url');
}

export function decodeProcessorConfig(raw: unknown): ProcessorConfig | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  let decoded: Buffer;
  try {
    decoded = Buffer.from(raw, 'base64url');
  } catch {
    return null;
  }
  if (decoded.length === 0 || decoded.length > MAX_JSON_BYTES) return null;

  let value: unknown;
  try {
    value = JSON.parse(decoded.toString('utf8'));
  } catch {
    return null;
  }
  if (!isRecord(value) || value.version !== 1) return null;
  if (!Array.isArray(value.datasources) || value.datasources.length > MAX_DATASOURCES) return null;
  for (const item of value.datasources) {
    if (!isRecord(item)) return null;
    if (typeof item.name !== 'string' || !NAME_PATTERN.test(item.name)) return null;
    if (typeof item.url !== 'string' || !validUrl(item.url)) return null;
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
