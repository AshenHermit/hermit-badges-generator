/** Helpers shared by profiles that build frame images from inline SVG. */

/** Turn SVG markup into a percent-encoded `data:` URL. */
export function svgDataUrl(svgText: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
}

/** Publish a frame data URL as a CSS custom property on the document root. */
export function setCssFrameVar(varId: string, dataUrl: string): void {
  document.documentElement.style.setProperty(varId, `url("${dataUrl}")`);
}
