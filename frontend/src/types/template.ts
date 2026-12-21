export type ParameterType =
  | "string"
  | "color"
  | "integer"
  | "float"
  | "boolean"
  | "select";

export interface TemplateParameter {
  name: string;
  type: ParameterType;
  required: boolean;
  default?: string | number;
  maxLength?: number;
  pattern?: string;
  min?: number;
  max?: number;
  step?: number;
  ui?: "input" | "slider";
  description?: string;
  options?: { value: string; label: string }[];
}

export interface AnimationProfile {
  slug: string;
  fps?: number;
  durationMs?: number;
  parameters?: TemplateParameter[];
}

export interface Preset {
  name: string;
  slug: string;
  description: string;
  params: string;
}

export interface TemplateMetadata {
  id: string;
  version?: string;
  parameters: TemplateParameter[];
  animations?: AnimationProfile[];
  presets?: Preset[];
}

export type ParameterValues = Record<string, string>;

export type BadgeFormat = "png" | "webp" | "gif";
