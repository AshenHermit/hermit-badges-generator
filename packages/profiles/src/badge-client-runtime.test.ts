import { describe, expect, it } from 'vitest';
import { readBadgeConfig } from './badge-client-runtime.js';

function fakeRoot(raw: string): Document {
  return {
    getElementById: (id: string) =>
      id === 'badge-config' ? ({ textContent: raw } as unknown as HTMLElement) : null,
  } as unknown as Document;
}

describe('readBadgeConfig', () => {
  it('unwraps the double-encoded payload emitted by scriptJson', () => {
    const value = { color: '#7EC17E', earsPosition: 'center' };
    const raw = JSON.stringify(JSON.stringify(value)).replace(/</g, '\\u003c');
    expect(readBadgeConfig(fakeRoot(raw))).toEqual(value);
  });

  it('accepts a plainly encoded payload', () => {
    const value = { borderColor: '#000' };
    expect(readBadgeConfig(fakeRoot(JSON.stringify(value)))).toEqual(value);
  });

  it('returns null when the element is missing', () => {
    expect(readBadgeConfig(fakeRoot('{}'), 'not-badge-config')).toBeNull();
  });

  it('returns null for malformed JSON instead of throwing', () => {
    expect(readBadgeConfig(fakeRoot('{oops'))).toBeNull();
  });

  it('rejects non-object payloads', () => {
    expect(readBadgeConfig(fakeRoot(JSON.stringify(JSON.stringify('str'))))).toBeNull();
  });
});
