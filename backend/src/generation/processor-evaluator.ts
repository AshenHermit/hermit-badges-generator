import { Worker } from 'node:worker_threads';
import type { XmlNode } from './datasource-fetcher';
import type { ProcessorConfig } from './processor-config';
import { WORKER_SOURCE } from './processor-worker';

export interface EvaluationResult {
  values: Record<string, string>;
  errors: string[];
}

interface PlainNode {
  name: string;
  textContent: string;
  attributes: Record<string, string>;
  children: PlainNode[];
}

const DECLARATION_PATTERN = /\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g;
const WORKER_TIMEOUT_MS = 1000;

function declaredNames(code: string): string[] {
  const names: string[] = [];
  for (const match of code.matchAll(DECLARATION_PATTERN)) {
    const name = match[1];
    if (name !== 'datasources' && !names.includes(name)) names.push(name);
  }
  return names;
}

function serializeNode(node: XmlNode): PlainNode {
  return {
    name: node.name,
    textContent: node.textContent,
    attributes: node.attributes ?? {},
    children: node.children.map(serializeNode),
  };
}

export async function evaluateProcessor(
  config: ProcessorConfig | null,
  values: Record<string, string>,
  sources: Record<string, XmlNode>,
): Promise<EvaluationResult> {
  if (!config) return { values, errors: [] };

  const workerData = {
    code: config.code,
    names: declaredNames(config.code),
    expressionMode: config.expressionMode,
    expressions: config.expressions,
    values,
    sources: Object.fromEntries(
      Object.entries(sources).map(([name, node]) => [name, serializeNode(node)]),
    ),
  };

  return new Promise<EvaluationResult>((resolve) => {
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData,
      resourceLimits: { maxOldGenerationSizeMb: 64, stackSizeMb: 4 },
    });
    let settled = false;
    const finish = (result: EvaluationResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      void worker.terminate();
      finish({ values, errors: ['worker timeout'] });
    }, WORKER_TIMEOUT_MS);

    worker.on('message', (message: EvaluationResult) => finish(message));
    worker.on('error', (error) => finish({ values, errors: [String(error)] }));
    worker.on('exit', (code) => {
      if (code !== 0) finish({ values, errors: [`worker exited with ${code}`] });
    });
  });
}
