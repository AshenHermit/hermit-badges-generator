import {
  decodeProcessorConfig as decodeShared,
  encodeProcessorConfig as encodeShared,
  type ProcessorConfig,
} from '@badges/badge-url';

export type { ProcessorConfig };
export type ProcessorDatasource = ProcessorConfig['datasources'][number];

export function encodeProcessorConfig(config: ProcessorConfig): string {
  return encodeShared(config);
}

export function decodeProcessorConfig(raw: unknown): ProcessorConfig | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  return decodeShared(raw);
}
