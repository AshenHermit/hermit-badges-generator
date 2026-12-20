import { BadRequestException } from '@nestjs/common';
import { DEFAULT_FORMAT, DEFAULT_HEIGHT, MAX_HEIGHT } from '@badges/badge-url';
import { ImageFormat } from '../rendering/image-transformer';
import { TemplateDefinition } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import {
  ResolvedValues,
  TemplateParamsService,
} from '../templates/template-params.service';
import { defaultAnimationSlug, invalid } from '../templates/template-definition';

export { DEFAULT_FORMAT, DEFAULT_HEIGHT } from '@badges/badge-url';

export interface GenerateParams {
  templateId: string;
  format: ImageFormat;
  height: number;
  /** Selected animation slug; '' means the template declares no profiles. */
  animation: string;
  /** Definition with the selected profile's variables merged in. */
  definition: TemplateDefinition;
  variables: ResolvedValues;
  /** Datasource fingerprint used to vary the cache key. */
  fingerprint?: string;
}

export interface ParseOverrides {
  animation?: string;
  variables?: Record<string, string>;
}

function stringParam(raw: Record<string, unknown>, key: string): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw invalid(key, 'must be a single string value');
  }
  return value;
}

export function parseGenerateParams(
  query: Record<string, unknown>,
  manifests: TemplateManifestService,
  params: TemplateParamsService,
  overrides: ParseOverrides = {},
): GenerateParams {
  const templateId = stringParam(query, 'template');
  if (templateId === undefined) {
    throw invalid('template', 'is required');
  }

  const format = stringParam(query, 'format') ?? DEFAULT_FORMAT;
  if (format !== 'png' && format !== 'webp' && format !== 'gif') {
    throw new BadRequestException('format: must be png, webp or gif');
  }

  const rawHeight = stringParam(query, 'height');
  let height = DEFAULT_HEIGHT;
  if (rawHeight !== undefined) {
    if (!/^\d+$/.test(rawHeight)) {
      throw invalid('height', 'must be an integer');
    }
    height = Number(rawHeight);
    if (height < 1 || height > MAX_HEIGHT) {
      throw invalid('height', `must be between 1 and ${MAX_HEIGHT}`);
    }
  }

  const definition = manifests.get(templateId);
  const requestedAnimation = overrides.animation ?? stringParam(query, 'animation');
  if (
    requestedAnimation !== undefined &&
    !(definition.animations ?? []).some(
      (profile) => profile.slug === requestedAnimation,
    )
  ) {
    throw invalid('animation', `unknown animation slug "${requestedAnimation}"`);
  }
  const animation =
    requestedAnimation ?? defaultAnimationSlug(definition.animations) ?? '';

  const profile = (definition.animations ?? []).find(
    (candidate) => candidate.slug === animation,
  );
  const effectiveDefinition = profile?.variables?.length
    ? {
        ...definition,
        variables: [...definition.variables, ...profile.variables],
      }
    : definition;

  const variables: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(query)) {
    if (
      key !== 'template' &&
      key !== 'format' &&
      key !== 'height' &&
      key !== 'animation' &&
      key !== '_' &&
      key !== '_processor'
    ) {
      variables[key] = value;
    }
  }

  const resolvedVariables = { ...variables, ...overrides.variables };
  for (const reserved of ['template', 'format', 'height', 'animation', '_', '_processor']) {
    delete resolvedVariables[reserved];
  }

  return {
    templateId,
    format,
    height,
    animation,
    definition: effectiveDefinition,
    variables: {
      ...params.resolve(effectiveDefinition, resolvedVariables),
      // Reserved params become inert client props, never manifest variables.
      format,
      height: String(height),
      animation,
    },
  };
}
