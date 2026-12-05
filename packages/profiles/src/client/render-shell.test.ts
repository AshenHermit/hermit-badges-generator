import { describe, expect, it } from 'vitest';
import { renderShell } from './render-shell.js';
import { readBadgeProps } from './read-badge-props.js';

const base = { title: 'T', css: 'body{}', script: 'console.log(1)', props: { left: 'Hello' } };

describe('renderShell', () => {
  it('emits a full document with the preserved inline styles', () => {
    const html = renderShell({ ...base, bodyColor: 'red' });
    expect(html.startsWith('<!doctype html><html style="width: fit-content; height: fit-content">')).toBe(true);
    expect(html).toContain('<body style="color: red">');
    expect(html).toContain('<div id="badge-root"></div>');
    expect(html).toContain('<script id="badge-props" type="application/json">');
    expect(html).toContain('<script type="module">console.log(1)</script>');
    expect(html).toContain('<title>T</title>');
  });

  it('escapes </script> in props', () => {
    const html = renderShell({ ...base, props: { left: '</script>' } });
    expect(html).toContain('\\u003c/script>');
    expect(html).not.toContain('"</script>"');
  });
});

describe('readBadgeProps', () => {
  it('reads double-encoded props and returns null for bad data', () => {
    const root = (text: string) => ({ getElementById: () => ({ textContent: text }) });
    const encoded = JSON.stringify(JSON.stringify({ left: 'Hello' }));
    expect(readBadgeProps(root(encoded) as never)).toEqual({ left: 'Hello' });
    expect(readBadgeProps(root('{oops') as never)).toBeNull();
  });
});
