import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import {
  AnimationProfile,
  ProfilePreset,
  TemplateVariable,
} from './template-definition';
import { TemplateManifestService } from './template-manifest.service';

function toParameter(variable: TemplateVariable): Record<string, unknown> {
  return {
    name: variable.name,
    type: variable.type,
    required: variable.required,
    ...(variable.default !== undefined ? { default: variable.default } : {}),
    ...(variable.description !== undefined ? { description: variable.description } : {}),
    ...(variable.maxLength !== undefined ? { maxLength: variable.maxLength } : {}),
    ...(variable.pattern !== undefined ? { pattern: variable.pattern } : {}),
    ...(variable.min !== undefined ? { min: variable.min } : {}),
    ...(variable.max !== undefined ? { max: variable.max } : {}),
    ...(variable.step !== undefined ? { step: variable.step } : {}),
    ...(variable.ui !== undefined ? { ui: variable.ui } : {}),
    ...(variable.options !== undefined ? { options: variable.options } : {}),
  };
}

function toPreset(preset: ProfilePreset): Record<string, unknown> {
  return {
    name: preset.name,
    slug: preset.slug,
    description: preset.description,
    params: preset.params,
  };
}

function toAnimation(profile: AnimationProfile): Record<string, unknown> {
  return {
    slug: profile.slug,
    ...(profile.fps !== undefined ? { fps: profile.fps } : {}),
    ...(profile.durationMs !== undefined ? { durationMs: profile.durationMs } : {}),
    ...(profile.variables
      ? {
          parameters: profile.variables.map(toParameter),
        }
      : {}),
  };
}

@Controller('v1/templates')
export class TemplatesController {
  constructor(private readonly manifests: TemplateManifestService) {}

  @Get()
  @ApiOperation({ summary: 'List available template ids' })
  @ApiResponse({ status: 200, schema: { type: 'array', items: { type: 'string' } } })
  list(): string[] {
    return this.manifests.list();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Query parameters accepted by a template in /api/v1/generate',
  })
  @ApiParam({ name: 'id', description: 'Template id', example: 'mglaroute-badge' })
  @ApiResponse({ status: 200, description: 'Template parameter definitions' })
  @ApiResponse({ status: 400, description: 'Unknown template id' })
  getParameters(@Param('id') id: string): Record<string, unknown> {
    const definition = this.manifests.get(id);
    return {
      id: definition.id,
      version: definition.version,
      ...(definition.animations
        ? { animations: definition.animations.map(toAnimation) }
        : {}),
      presets: (definition.presets ?? []).map(toPreset),
      parameters: definition.variables.map(toParameter),
    };
  }
}
