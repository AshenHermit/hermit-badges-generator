import {
  decodeProcessorConfig,
  encodeProcessorConfig,
  ProcessorConfig,
} from './processor-config';

const valid: ProcessorConfig = {
  version: 1,
  datasources: [{ name: 'deploy', url: 'https://img.shields.io/example.svg' }],
  code: 'let x = 1;',
  expressionMode: { left: true },
  expressions: { left: 'x' },
};

describe('processor config codec', () => {
  it('round-trips a valid config', () => {
    expect(decodeProcessorConfig(encodeProcessorConfig(valid))).toEqual(valid);
  });

  it('returns null for missing or empty values', () => {
    expect(decodeProcessorConfig(undefined)).toBeNull();
    expect(decodeProcessorConfig('')).toBeNull();
  });

  it('rejects invalid base64, JSON and versions', () => {
    expect(decodeProcessorConfig('!!!')).toBeNull();
    expect(decodeProcessorConfig(Buffer.from('{bad').toString('base64url'))).toBeNull();
    expect(
      decodeProcessorConfig(Buffer.from(JSON.stringify({ ...valid, version: 2 })).toString('base64url')),
    ).toBeNull();
  });

  it('rejects oversized configs', () => {
    const huge = { ...valid, code: 'x'.repeat(9000) };
    expect(
      decodeProcessorConfig(Buffer.from(JSON.stringify(huge)).toString('base64url')),
    ).toBeNull();
  });

  it('rejects invalid datasources', () => {
    const badName = { ...valid, datasources: [{ name: 'bad-name', url: valid.datasources[0].url }] };
    const badUrl = { ...valid, datasources: [{ name: 'ok', url: 'file:///etc/passwd' }] };
    const tooMany = { ...valid, datasources: Array.from({ length: 9 }, () => valid.datasources[0]) };
    for (const config of [badName, badUrl, tooMany]) {
      expect(
        decodeProcessorConfig(Buffer.from(JSON.stringify(config)).toString('base64url')),
      ).toBeNull();
    }
  });

  it('rejects oversized expressions', () => {
    const config = { ...valid, expressions: { left: 'x'.repeat(3000) } };
    expect(
      decodeProcessorConfig(Buffer.from(JSON.stringify(config)).toString('base64url')),
    ).toBeNull();
  });
});
