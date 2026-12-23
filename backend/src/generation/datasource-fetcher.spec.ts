import { fetchDatasources } from './datasource-fetcher';
import type { ProcessorConfig } from './processor-config';

const svg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text>deploy</text><text>passing</text></g></svg>`;

const config: ProcessorConfig = {
  version: 1,
  datasources: [{ name: 'deploy', url: 'https://img.shields.io/example.svg' }],
  code: '',
  expressionMode: {},
  expressions: {},
};

describe('fetchDatasources', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('parses SVG and exposes getElementsByTagName', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(svg));

    const result = await fetchDatasources(config);

    expect(result.failed).toBe(false);
    expect(result.sources.deploy.getElementsByTagName('text')[1].textContent).toBe('passing');
    expect(result.fingerprint).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps element attributes such as image href', async () => {
    const withImage = `<svg xmlns="http://www.w3.org/2000/svg"><g><image x="5" href="data:image/svg+xml;base64,AAAA"/><text>deploy</text></g></svg>`;
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(withImage));

    const result = await fetchDatasources(config);
    const image = result.sources.deploy.getElementsByTagName('image')[0];

    expect(image.attributes.href).toBe('data:image/svg+xml;base64,AAAA');
    expect(image.attributes.x).toBe('5');
    expect(image.getAttribute('href')).toBe('data:image/svg+xml;base64,AAAA');
    expect(image.getAttribute('missing')).toBeNull();
  });

  it('changes fingerprint when source body changes', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(svg));
    const first = await fetchDatasources(config);
    jest.restoreAllMocks();
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(svg.replace('passing', 'failing')));
    const second = await fetchDatasources(config);

    expect(second.fingerprint).not.toBe(first.fingerprint);
  });

  it('rejects private addresses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(svg));
    const lookup = jest.fn().mockResolvedValue({ address: '127.0.0.1', family: 4 }) as never;

    const result = await fetchDatasources(config, { lookup });

    expect(result.failed).toBe(true);
    expect(result.sources.deploy).toBeUndefined();
  });

  it('marks failed when fetch rejects', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('network down'));

    const result = await fetchDatasources(config);

    expect(result.failed).toBe(true);
    expect(result.sources).toEqual({});
  });
});
