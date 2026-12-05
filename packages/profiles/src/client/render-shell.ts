import { scriptJson } from '../define-profile.js';

export interface ShellOptions {
  title: string;
  css: string;
  script: string;
  props: Record<string, string>;
  bodyColor?: string;
  documentStyle?: string;
  rootId?: string;
}

/** String-only HTML document shell; no JSX or server renderer involved. */
export function renderShell(options: ShellOptions): string {
  const {
    title,
    css,
    script,
    props,
    bodyColor,
    documentStyle = 'width: fit-content; height: fit-content',
    rootId = 'badge-root',
  } = options;

  return `<!doctype html><html style="${documentStyle}"><head><title>${title}</title><style>${css}</style></head><body${bodyColor ? ` style="color: ${bodyColor}"` : ''}><div id="${rootId}"></div><script id="badge-props" type="application/json">${scriptJson(JSON.stringify(props))}</script><script type="module">${script}</script></body></html>`;
}
