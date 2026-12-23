import { createHash } from 'node:crypto';
import * as dnsPromises from 'node:dns/promises';
import { XMLParser } from 'fast-xml-parser';
import type { ProcessorConfig } from './processor-config';

export interface XmlNode {
  name: string;
  textContent: string;
  attributes: Record<string, string>;
  children: XmlNode[];
  getAttribute(name: string): string | null;
  getElementsByTagName(tag: string): XmlNode[];
}

export interface DatasourceFetchResult {
  sources: Record<string, XmlNode>;
  fingerprint: string;
  failed: boolean;
}

export interface FetcherDeps {
  lookup?: typeof dnsPromises.lookup;
  fetch?: typeof global.fetch;
}

const FETCH_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 5;
const parser = new XMLParser({
  ignoreAttributes: false,
  preserveOrder: true,
  trimValues: false,
});

function textNode(text: string): XmlNode {
  return {
    name: '#text',
    textContent: text,
    attributes: {},
    children: [],
    getAttribute: () => null,
    getElementsByTagName: () => [],
  };
}

function extractAttributes(entry: unknown): Record<string, string> {
  if (!entry || typeof entry !== 'object') return {};
  const attributes: Record<string, string> = {};
  for (const [key, value] of Object.entries(entry as Record<string, unknown>)) {
    if (key.startsWith('@_')) {
      attributes[key.slice(2)] = String(value ?? '');
    }
  }
  return attributes;
}

function toNodes(value: unknown, fallbackName = ''): XmlNode[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.flatMap((item) => toNodes(item, fallbackName));
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [textNode(String(value))];
  }
  if (typeof value !== 'object') return [];

  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
    if (key.startsWith('@_')) return [];
    if (key === ':@') return [];
    if (key === '#text') return [textNode(String(child ?? ''))];
    const attributes = extractAttributes(
      (value as Record<string, unknown>)[':@'],
    );
    const children = toNodes(child, key);
    return [{
      name: key,
      textContent: children.map((item) => item.textContent).join(''),
      attributes,
      children,
      getAttribute(name: string): string | null {
        return Object.prototype.hasOwnProperty.call(this.attributes, name)
          ? this.attributes[name]
          : null;
      },
      getElementsByTagName(tag: string): XmlNode[] {
        const found: XmlNode[] = [];
        const visit = (node: XmlNode) => {
          for (const candidate of node.children) {
            if (candidate.name === tag) found.push(candidate);
            visit(candidate);
          }
        };
        visit(this);
        return found;
      },
    }];
  });
}

function parseXml(body: string): XmlNode | undefined {
  const parsed = parser.parse(body) as unknown;
  return toNodes(parsed)[0];
}

function privateAddress(address: string): boolean {
  const ipv4 = address.includes(':') ? address.replace(/^.*:/, '') : address;
  const parts = ipv4.split('.').map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part))) {
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
  }
  return address === '::1' || address.startsWith('fc') || address.startsWith('fd') || address.startsWith('fe80');
}

async function assertPublicUrl(rawUrl: string, deps: FetcherDeps): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol');
  const lookup = deps.lookup ?? dnsPromises.lookup;
  const result = await lookup(url.hostname, { all: true });
  const addresses = Array.isArray(result) ? result : [result];
  if (addresses.length === 0 || addresses.some((item) => privateAddress(item.address))) {
    throw new Error('private address rejected');
  }
  return url;
}

async function fetchBody(rawUrl: string, deps: FetcherDeps): Promise<string> {
  let url = await assertPublicUrl(rawUrl, deps);
  const doFetch = deps.fetch ?? global.fetch;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await doFetch(url.toString(), {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('redirect without location');
      url = await assertPublicUrl(new URL(location, url).toString(), deps);
      continue;
    }
    if (!response.ok) throw new Error(`datasource responded ${response.status}`);
    return response.text();
  }
  throw new Error('too many redirects');
}

export async function fetchDatasources(
  config: ProcessorConfig | null,
  deps: FetcherDeps = {},
): Promise<DatasourceFetchResult> {
  if (!config || config.datasources.length === 0) {
    return { sources: {}, fingerprint: 'none', failed: false };
  }

  const sources: Record<string, XmlNode> = {};
  const bodies: Array<{ name: string; body: string }> = [];
  let failed = false;

  await Promise.all(
    config.datasources.map(async (datasource) => {
      try {
        const body = await fetchBody(datasource.url, deps);
        const root = parseXml(body);
        if (!root) throw new Error('empty XML document');
        sources[datasource.name] = root;
        bodies.push({ name: datasource.name, body });
      } catch {
        failed = true;
      }
    }),
  );

  const canonical = bodies
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((item) => `${item.name}\0${item.body}`)
    .join('\n');
  const fingerprint = createHash('sha256').update(canonical).digest('hex');

  return { sources, fingerprint, failed };
}
