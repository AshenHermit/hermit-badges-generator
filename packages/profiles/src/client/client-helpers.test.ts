import { describe, expect, it, vi } from 'vitest';
import { svgDataUrl, setCssFrameVar } from './svg-frame.js';
import { cropToPngDataUrl } from './recolor-image.js';
import { markBadgeDone, markBadgeFailed } from './use-badge-runtime.js';

describe('svgDataUrl', () => {
  it('percent-encodes svg markup', () => {
    expect(svgDataUrl('<svg/>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
  });
});

describe('setCssFrameVar', () => {
  it('writes the frame data url onto documentElement', () => {
    const setProperty = vi.fn();
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { style: { setProperty } } } });
    setCssFrameVar('--left-frame-data', 'data:image/png;base64,AA');
    expect(setProperty).toHaveBeenCalledWith('--left-frame-data', 'url("data:image/png;base64,AA")');
  });
});

describe('cropToPngDataUrl', () => {
  it('clones, crops and returns a PNG data url', async () => {
    const cropped = { getBase64: () => 'AA' };
    const image = {
      clone: vi.fn(() => image),
      crop: vi.fn(() => cropped),
      getBase64: vi.fn(() => 'BB'),
    };
    const result = await cropToPngDataUrl(image as never, { x: 1, y: 2, width: 3, height: 4 });
    expect(image.crop).toHaveBeenCalledWith({ x: 1, y: 2, w: 3, h: 4 });
    expect(result).toBe('data:image/png;base64,AA');
  });
});

describe('badge init flags', () => {
  it('sets done and failed states on window', () => {
    const w: Record<string, unknown> = {};
    Object.defineProperty(globalThis, 'window', { configurable: true, value: w });
    markBadgeDone();
    expect(w.__badgeInit).toBe('done');
    markBadgeFailed(new Error('boom'));
    expect(w.__badgeInit).toBe('failed: boom');
    expect(w.__badgeEffectFailed).toBe(true);
  });
});
