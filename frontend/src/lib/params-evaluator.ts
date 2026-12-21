import type {
  CodeResult,
  DatasourceDefinition,
  DatasourceMap,
  ParameterEvaluation,
  ProcessorConfig,
} from "@/types/params-processor";

export type { DatasourceMap, ProcessorConfig } from "@/types/params-processor";

const DECLARATION_PATTERN = /\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g;

export function declareNames(code: string): string[] {
  const names: string[] = [];
  for (const match of code.matchAll(DECLARATION_PATTERN)) {
    if (!names.includes(match[1])) names.push(match[1]);
  }
  return names;
}

export function runCode(code: string, datasources: DatasourceMap): CodeResult {
  const names = declareNames(code);
  try {
    const factory = new Function(
      "datasources",
      `${code}\nreturn {${names.join(",")}};`,
    ) as (datasources: DatasourceMap) => Record<string, unknown>;
    return { variables: factory(datasources), error: null };
  } catch (error) {
    return { variables: {}, error: String(error) };
  }
}

export function evaluateExpression(
  expression: string,
  variables: Record<string, unknown>,
  datasources: DatasourceMap,
): string {
  const names = Object.keys(variables);
  const factory = new Function(
    ...names,
    "datasources",
    `return (${expression});`,
  ) as (...args: unknown[]) => unknown;
  const result = factory(...names.map((name) => variables[name]), datasources);
  return result === null || result === undefined ? "" : String(result);
}

export type DatasourceResult =
  | { root: Document }
  | { error: string };

export async function fetchDatasource(
  definition: DatasourceDefinition,
  signal?: AbortSignal,
): Promise<DatasourceResult> {
  try {
    const response = await fetch(definition.url, { signal });
    if (!response.ok) {
      return { error: `HTTP ${response.status}` };
    }
    const text = await response.text();
    const root = new DOMParser().parseFromString(text, "image/svg+xml");
    if (root.getElementsByTagName("parsererror").length > 0) {
      return { error: "Invalid SVG/XML" };
    }
    return { root };
  } catch (error) {
    return { error: String(error) };
  }
}

export function buildParameterTypes(
  parameters: Array<{ name: string; type: string }> | undefined,
  animationParameters: Array<{ name: string; type: string }> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    [...(parameters ?? []), ...(animationParameters ?? [])].map((parameter) => [
      parameter.name,
      parameter.type,
    ]),
  );
}

export function evaluateParameters(
  config: ProcessorConfig,
  literalValues: Record<string, string>,
  datasources: DatasourceMap,
  parameterTypes?: Record<string, string>,
): ParameterEvaluation {
  const values: Record<string, string> = {};
  const errors: Record<string, string> = {};
  const codeResult = runCode(config.code, datasources);
  if (codeResult.error) errors.__code__ = codeResult.error;

  for (const [name, literal] of Object.entries(literalValues)) {
    if (!config.expressionMode[name]) {
      continue;
    }
    const expression = config.expressions[name]?.trim() ?? "";
    if (!expression) {
      values[name] = literal;
      continue;
    }
    try {
      const result = evaluateExpression(expression, codeResult.variables, datasources);
      if (parameterTypes?.[name] === "boolean") {
        const normalized = result.trim().toLowerCase();
        if (normalized === "") {
          values[name] = result;
        } else if (normalized === "true" || normalized === "false") {
          values[name] = normalized;
        } else {
          throw new Error(`expression must return true or false, got "${result}"`);
        }
      } else {
        values[name] = result;
      }
    } catch (error) {
      values[name] = literal;
      errors[name] = String(error);
    }
  }

  return { values, errors };
}
