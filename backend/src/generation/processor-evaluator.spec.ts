import { evaluateProcessor } from './processor-evaluator';
import type { XmlNode } from './datasource-fetcher';
import type { ProcessorConfig } from './processor-config';

const base: ProcessorConfig = {
  version: 1,
  datasources: [],
  code: '',
  expressionMode: {},
  expressions: {},
};

describe('evaluateProcessor', () => {
  it('returns values unchanged without config', async () => {
    const values = { left: 'Hi' };
    expect(await evaluateProcessor(null, values, {})).toEqual({ values, errors: [] });
  });

  it('resolves expressions using code variables', async () => {
    const config: ProcessorConfig = {
      ...base,
      code: 'let color = "#A6FF7D"; let status = "passing";',
      expressionMode: { left: true, animation: true },
      expressions: { left: 'color', animation: 'status' },
    };

    const result = await evaluateProcessor(config, { left: 'Hi', animation: 'none' }, {});

    expect(result.values.left).toBe('#A6FF7D');
    expect(result.values.animation).toBe('passing');
    expect(result.errors).toEqual([]);
  });

  it('exposes datasource root like browser DOMParser', async () => {
    const textNode = (text: string): XmlNode => ({
      name: '#text',
      textContent: text,
      children: [],
      getElementsByTagName: () => [],
    });
    const makeNode = (name: string, children: XmlNode[]): XmlNode => ({
      name,
      textContent: children.map((child) => child.textContent).join(''),
      children,
      getElementsByTagName(tag: string): XmlNode[] {
        const found: XmlNode[] = [];
        const visit = (node: XmlNode) => {
          for (const child of node.children) {
            if (child.name === tag) found.push(child);
            visit(child);
          }
        };
        visit(this);
        return found;
      },
    });
    const config: ProcessorConfig = {
      ...base,
      code: 'let deployState = datasources["shields"].root.getElementsByTagName("text")[1].textContent;',
      expressionMode: { text: true },
      expressions: { text: 'deployState' },
    };
    const source = makeNode('svg', [
      makeNode('g', [
        makeNode('text', [textNode('deploy')]),
        makeNode('text', [textNode('passing')]),
      ]),
    ]);

    const result = await evaluateProcessor(config, { text: 'text' }, { shields: source });

    expect(result.values.text).toBe('passing');
    expect(result.errors).toEqual([]);
  });

  it('keeps literal for empty or invalid expressions', async () => {
    const config: ProcessorConfig = {
      ...base,
      expressionMode: { left: true, right: true },
      expressions: { left: '', right: '(' },
    };

    const result = await evaluateProcessor(config, { left: 'Hi', right: 'Ok' }, {});

    expect(result.values).toEqual({ left: 'Hi', right: 'Ok' });
    expect(result.errors).toHaveLength(1);
  });

  it('does not expose process to evaluated code', async () => {
    const config: ProcessorConfig = {
      ...base,
      expressionMode: { left: true },
      expressions: { left: 'typeof process' },
    };

    const result = await evaluateProcessor(config, { left: 'Hi' }, {});

    expect(result.values.left).toBe('undefined');
  });

  it('falls back to literals when code times out', async () => {
    const config: ProcessorConfig = {
      ...base,
      code: 'while (true) {}',
      expressionMode: { left: true },
      expressions: { left: '"never"' },
    };

    const result = await evaluateProcessor(config, { left: 'Hi' }, {});

    expect(result.values.left).toBe('Hi');
    expect(result.errors.length).toBeGreaterThan(0);
  }, 10000);
});
