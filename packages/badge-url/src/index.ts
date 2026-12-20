import {
  decodeProcessorConfig,
  type ProcessorConfig,
  type ProcessorDatasource,
} from "./processor-config";

export {
  decodeProcessorConfig,
  encodeProcessorConfig,
  MAX_CODE_LENGTH,
  MAX_DATASOURCES,
  MAX_EXPRESSION_LENGTH,
  MAX_PROCESSOR_JSON_BYTES,
  PROCESSOR_NAME_PATTERN,
  validProcessorUrl,
  type ProcessorConfig,
  type ProcessorDatasource,
} from "./processor-config";

export type BadgeFormat = "png" | "webp" | "gif";

export const DEFAULT_FORMAT: BadgeFormat = "png";
export const DEFAULT_HEIGHT = 60;
export const MAX_HEIGHT = 1000;
export const EDITOR_LINK_MAX_LENGTH = 8192;

export interface ParsedParam {
  name: string;
  value: string;
}

export interface ParsedLinkStats {
  template: string;
  format: BadgeFormat;
  height: number;
  animation: string;
  params: ParsedParam[];
  datasources: ProcessorDatasource[];
  hasCode: boolean;
  hasExpressionMode: boolean;
  hasExpressions: boolean;
}

export interface ParsedBadgeLink {
  url: string;
  template: string;
  format: BadgeFormat;
  height: number;
  animation: string;
  values: Record<string, string>;
  processor: ProcessorConfig | null;
  stats: ParsedLinkStats;
  errors: string[];
}

export interface TemplateParameterLike {
  name: string;
}

export interface AnimationProfileLike {
  slug: string;
  parameters?: TemplateParameterLike[];
}

export interface TemplateLike {
  id: string;
  parameters: TemplateParameterLike[];
  animations?: AnimationProfileLike[];
}

export interface ValidatedParsedLink {
  values: Record<string, string>;
  animation: string;
  processor: ProcessorConfig | null;
  errors: string[];
}

const RESERVED = new Set([
  "template",
  "format",
  "height",
  "animation",
  "_",
  "_processor",
]);

function isGeneratePath(pathname: string): boolean {
  return pathname === "/api/v1/generate" || pathname.endsWith("/api/v1/generate");
}

export function parseGenerateUrl(raw: string): ParsedBadgeLink {
  const errors: string[] = [];
  const trimmed = raw.trim();
  let url: URL;
  try {
    if (trimmed.startsWith("/")) {
      url = new URL(trimmed, "http://relative.invalid");
    } else {
      url = new URL(trimmed);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("unsupported protocol");
      }
    }
  } catch {
    return {
      url: trimmed,
      template: "",
      format: DEFAULT_FORMAT,
      height: DEFAULT_HEIGHT,
      animation: "",
      values: {},
      processor: null,
      stats: {
        template: "",
        format: DEFAULT_FORMAT,
        height: DEFAULT_HEIGHT,
        animation: "",
        params: [],
        datasources: [],
        hasCode: false,
        hasExpressionMode: false,
        hasExpressions: false,
      },
      errors: ["invalid URL: expected a /api/v1/generate link"],
    };
  }

  if (!isGeneratePath(url.pathname)) {
    errors.push("not a generate URL: expected path /api/v1/generate");
  }

  const params = new URLSearchParams(url.search);
  const seen = new Set<string>();
  for (const key of new Set(params.keys())) {
    if (params.getAll(key).length > 1) {
      errors.push(`${key}: must be a single string value`);
    }
  }

  const first = (key: string): string | undefined => params.get(key) ?? undefined;

  const template = first("template") ?? "";
  if (!template) errors.push("template: is required");

  let format: BadgeFormat = DEFAULT_FORMAT;
  const rawFormat = first("format");
  if (rawFormat !== undefined) {
    if (rawFormat === "png" || rawFormat === "webp" || rawFormat === "gif") {
      format = rawFormat;
    } else {
      errors.push("format: must be png, webp or gif");
    }
  }

  let height = DEFAULT_HEIGHT;
  const rawHeight = first("height");
  if (rawHeight !== undefined) {
    if (!/^\d+$/.test(rawHeight)) {
      errors.push("height: must be an integer");
    } else {
      const value = Number(rawHeight);
      if (value < 1 || value > MAX_HEIGHT) {
        errors.push(`height: must be between 1 and ${MAX_HEIGHT}`);
      } else {
        height = value;
      }
    }
  }

  const animation = first("animation") ?? "";

  let processor: ProcessorConfig | null = null;
  const rawProcessor = first("_processor");
  if (rawProcessor !== undefined) {
    processor = decodeProcessorConfig(rawProcessor);
    if (!processor) errors.push("_processor: invalid processor config");
  }

  const values: Record<string, string> = {};
  const parsedParams: ParsedParam[] = [];
  for (const [key, value] of params.entries()) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (RESERVED.has(key)) continue;
    values[key] = value;
    parsedParams.push({ name: key, value });
  }

  const stats: ParsedLinkStats = {
    template,
    format,
    height,
    animation,
    params: parsedParams,
    datasources: processor?.datasources ?? [],
    hasCode: !!processor && processor.code.trim() !== "",
    hasExpressionMode:
      !!processor && Object.values(processor.expressionMode).some(Boolean),
    hasExpressions:
      !!processor &&
      Object.values(processor.expressions).some((value) => value.trim() !== ""),
  };

  return {
    url: url.toString(),
    template,
    format,
    height,
    animation,
    values,
    processor,
    stats,
    errors,
  };
}

export function validateParsedLink(
  parsed: ParsedBadgeLink,
  template: TemplateLike,
): ValidatedParsedLink {
  const errors = [...parsed.errors];
  const baseNames = new Set(template.parameters.map((item) => item.name));
  const animations = template.animations ?? [];
  const defaultSlug =
    animations.find((item) => item.slug === "none")?.slug ??
    animations[0]?.slug ??
    "";

  let animation = defaultSlug;
  if (parsed.animation) {
    if (animations.some((item) => item.slug === parsed.animation)) {
      animation = parsed.animation;
    } else {
      errors.push(`animation: unknown animation slug "${parsed.animation}"`);
    }
  }

  const profile = animations.find((item) => item.slug === animation);
  const animationNames = new Set(
    (profile?.parameters ?? []).map((item) => item.name),
  );

  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.values)) {
    if (baseNames.has(key) || animationNames.has(key)) {
      values[key] = value;
    } else {
      errors.push(`${key}: unknown parameter`);
    }
  }

  return {
    values,
    animation,
    processor: parsed.processor,
    errors,
  };
}

export function buildEditorLink(generateUrl: string, base: string): string {
  const url = new URL(base);
  url.search = "";
  url.hash = "";
  url.searchParams.set("url", generateUrl);
  return url.toString();
}

export function isEditorLinkTooLong(link: string): boolean {
  return link.length > EDITOR_LINK_MAX_LENGTH;
}
