import { describe, expect, it, vi } from 'vitest';
import { applyFrameData, frameCssValue, spriteFrameIndex } from './frame-data.js';

describe('frameCssValue', () => {
  it('wraps a data URL in a CSS url()', () => {
    expect(frameCssValue('data:image/png;base64,AA')).toBe(
      'url("data:image/png;base64,AA")',
    );
  });
});

describe('spriteFrameIndex', () => {
  it('selects frames at 24 fps with a 50-frame wrap', () => {
    expect(spriteFrameIndex(0, 24, 50)).toBe(0);
    expect(spriteFrameIndex(41, 24, 50)).toBe(0);
    expect(spriteFrameIndex(42, 24, 50)).toBe(1);
    expect(spriteFrameIndex(2041, 24, 50)).toBe(48);
    expect(spriteFrameIndex(2082, 24, 50)).toBe(49);
  });

  it('returns zero for invalid or empty inputs', () => {
    expect(spriteFrameIndex(-1, 24, 50)).toBe(0);
    expect(spriteFrameIndex(Number.NaN, 24, 50)).toBe(0);
    expect(spriteFrameIndex(100, 0, 50)).toBe(0);
    expect(spriteFrameIndex(100, 24, 0)).toBe(0);
  });
});

describe('applyFrameData', () => {
  it('writes the left/right border-image sources onto the badge root', () => {
    const style = {
      setProperty: vi.fn(),
    } as unknown as CSSStyleDeclaration;
    const root = { style } as unknown as HTMLElement;

    applyFrameData(root, {
      left: 'data:image/png;base64,LEFT',
      right: 'data:image/png;base64,RIGHT',
    });

    expect(style.setProperty).toHaveBeenCalledWith(
      '--frame-data-left',
      'url("data:image/png;base64,LEFT")',
    );
    expect(style.setProperty).toHaveBeenCalledWith(
      '--frame-data-right',
      'url("data:image/png;base64,RIGHT")',
    );
  });
});
