import type {
  BadgeFormat,
  ParameterValues,
  TemplateMetadata,
} from "@/types/template";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";

const SAMPLE_VALUES: ParameterValues = { left: "Hawoo", right: "Wovd" };

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) {
    throw new Error(`API request failed (${response.status}): ${path}`);
  }
  return (await response.json()) as T;
}

export function listTemplates(signal?: AbortSignal): Promise<string[]> {
  return fetchJson<string[]>("/api/v1/templates", signal);
}

export function getTemplate(
  id: string,
  signal?: AbortSignal,
): Promise<TemplateMetadata> {
  return fetchJson<TemplateMetadata>(
    `/api/v1/templates/${encodeURIComponent(id)}`,
    signal,
  );
}

export function defaultValues(meta: TemplateMetadata): ParameterValues {
  const values: ParameterValues = {};

  for (const parameter of meta.parameters) {
    if (parameter.type === "float") {
      values[parameter.name] =
        parameter.default !== undefined
          ? String(parameter.default)
          : String(parameter.min ?? 0);
      continue;
    }
    if (parameter.type === "boolean") {
      values[parameter.name] = String(parameter.default ?? "false");
      continue;
    }
    if (parameter.type === "select") {
      values[parameter.name] =
        String(parameter.default ?? parameter.options?.[0]?.value ?? "");
      continue;
    }
    if (parameter.default !== undefined) {
      values[parameter.name] = String(parameter.default);
    } else if (parameter.required) {
      values[parameter.name] =
        SAMPLE_VALUES[parameter.name] ?? parameter.name;
    } else {
      values[parameter.name] = "";
    }
  }

  return values;
}

export function defaultAnimation(meta: TemplateMetadata): string {
  const animations = meta.animations;
  if (!animations?.length) return "";
  return (
    animations.find((profile) => profile.slug === "none")?.slug ??
    animations[0].slug
  );
}

export function defaultAnimationValues(
  meta: TemplateMetadata,
  slug: string,
): ParameterValues {
  const profile = meta.animations?.find((item) => item.slug === slug);
  if (!profile?.parameters?.length) return {};
  return defaultValues({ id: meta.id, parameters: profile.parameters });
}

function clampHeight(height: number): number {
  if (!Number.isFinite(height)) return 60;
  return Math.max(1, Math.min(1000, Math.round(height)));
}

export function buildGenerateSearch({
  template,
  format,
  height,
  values,
  animation,
  processor,
}: {
  template: string;
  format: BadgeFormat;
  height: number;
  values: ParameterValues;
  animation?: string;
  processor?: string;
}): string {
  const all: ParameterValues = {
    template,
    format,
    height: String(clampHeight(height)),
    ...values,
  };
  if (animation) all.animation = animation;
  if (processor) all._processor = processor;

  const params = new URLSearchParams();
  for (const key of Object.keys(all).sort()) {
    params.set(key, all[key]);
  }

  return params.toString();
}

export function buildAbsoluteGenerateUrl(search: string): string {
  return `${API_BASE_URL}/api/v1/generate?${search}`;
}

export function buildAbsoluteHtmlUrl(search: string): string {
  return `${API_BASE_URL}/api/v1/generate/html?${search}`;
}

export function buildThumbnailUrl(id: string, meta: TemplateMetadata): string {
  const animation = defaultAnimation(meta);
  const search = buildGenerateSearch({
    template: id,
    format: "png",
    height: 40,
    values: {
      ...defaultValues(meta),
      ...defaultAnimationValues(meta, animation),
    },
    animation,
  });

  return buildAbsoluteGenerateUrl(search);
}
