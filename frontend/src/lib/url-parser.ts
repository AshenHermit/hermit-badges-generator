import {
  parseGenerateUrl as parseShared,
  validateParsedLink as validateShared,
  buildEditorLink as buildEditorLinkShared,
  type ParsedBadgeLink,
  type ParsedLinkStats,
} from "@badges/badge-url";
import {
  defaultAnimation,
  defaultAnimationValues,
  defaultValues,
} from "@/lib/api";
import { EMPTY_PROCESSOR_CONFIG } from "@/lib/processor-config";
import type { ProcessorConfig } from "@/types/params-processor";
import type {
  ParameterValues,
  TemplateMetadata,
} from "@/types/template";

export type { ParsedBadgeLink, ParsedLinkStats };

function nextDatasourceId(index: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ds-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`;
}

export function parseGenerateUrl(raw: string): ParsedBadgeLink {
  return parseShared(raw);
}

export interface ValidatedParsedLink {
  values: ParameterValues;
  animation: string;
  processorConfig: ProcessorConfig;
  errors: string[];
}

export function validateParsedLink(
  parsed: ParsedBadgeLink,
  template: TemplateMetadata,
): ValidatedParsedLink {
  const shared = validateShared(parsed, template);
  const errors = [...shared.errors];

  if (!parsed.template) {
    errors.push("template: is required");
  }

  const base = defaultValues(template);
  const animationValues = defaultAnimationValues(template, shared.animation);
  const values: ParameterValues = {
    ...base,
    ...animationValues,
    ...shared.values,
  };

  let processorConfig: ProcessorConfig = EMPTY_PROCESSOR_CONFIG;
  if (shared.processor) {
    processorConfig = {
      datasources: shared.processor.datasources.map((ds, index) => ({
        id: nextDatasourceId(index),
        name: ds.name,
        url: ds.url,
      })),
      code: shared.processor.code,
      expressionMode: { ...shared.processor.expressionMode },
      expressions: { ...shared.processor.expressions },
    };
  }

  return {
    values,
    animation: shared.animation || defaultAnimation(template),
    processorConfig,
    errors,
  };
}

export function buildEditorLink(generateUrl: string, base?: string): string {
  const resolvedBase =
    base ??
    (typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : "");
  return buildEditorLinkShared(generateUrl, resolvedBase);
}

export function isEditorLinkTooLong(link: string): boolean {
  return link.length > 8192;
}
