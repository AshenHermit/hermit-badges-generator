import { Injectable } from '@nestjs/common';
import {
  TemplateDefinition,
  invalid,
  normalizeBoolean,
  normalizeColor,
  normalizeFloat,
  normalizeInteger,
  normalizeSelect,
  normalizeString,
} from './template-definition';

export type ResolvedValues = Record<string, string>;

@Injectable()
export class TemplateParamsService {
  resolve(
    definition: TemplateDefinition,
    raw: Record<string, unknown>,
  ): ResolvedValues {
    const known = new Set(definition.variables.map((variable) => variable.name));
    for (const key of Object.keys(raw)) {
      if (!known.has(key)) {
        throw invalid(key, 'unknown query parameter for this template');
      }
    }

    const values: ResolvedValues = {};
    for (const variable of definition.variables) {
      // Defaults go through the same validation/normalization as query values.
      const supplied = raw[variable.name] ?? variable.default;
      if (supplied === undefined) {
        throw invalid(variable.name, 'is required');
      }
      if (typeof supplied !== 'string' && raw[variable.name] !== undefined) {
        throw invalid(variable.name, 'must be a string');
      }
      const text = String(supplied);

      switch (variable.type) {
        case 'string':
          values[variable.name] = normalizeString(text, variable);
          break;
        case 'color':
          values[variable.name] = normalizeColor(text, variable.name);
          break;
        case 'integer':
          values[variable.name] = String(normalizeInteger(text, variable));
          break;
        case 'float':
          values[variable.name] = normalizeFloat(text, variable);
          break;
        case 'boolean':
          values[variable.name] = normalizeBoolean(text, variable);
          break;
        case 'select':
          values[variable.name] = normalizeSelect(text, variable);
          break;
      }
    }
    return values;
  }
}
