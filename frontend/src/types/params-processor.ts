export interface DatasourceDefinition {
  id: string;
  name: string;
  url: string;
}

export interface DatasourceRuntime {
  root: Document;
}

export type DatasourceMap = Record<string, DatasourceRuntime | undefined>;

export interface CodeResult {
  variables: Record<string, unknown>;
  error: string | null;
}

export interface ProcessorConfig {
  datasources: DatasourceDefinition[];
  code: string;
  expressionMode: Record<string, boolean>;
  expressions: Record<string, string>;
}

export interface ParameterEvaluation {
  values: Record<string, string>;
  errors: Record<string, string>;
}
