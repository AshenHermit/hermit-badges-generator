import { BadRequestException, Injectable } from '@nestjs/common';
import {
  TEMPLATE_ID_PATTERN,
  TemplateDefinition,
} from './template-definition';
import { profilesRegistry } from './profiles-registry';

export { TEMPLATES_DIR } from './profiles-registry';

@Injectable()
export class TemplateManifestService {
  get(id: string): TemplateDefinition {
    if (typeof id !== 'string' || !TEMPLATE_ID_PATTERN.test(id)) {
      throw new BadRequestException('template: invalid id');
    }
    const definition = profilesRegistry.get(id);
    if (!definition) {
      throw new BadRequestException(`template: unknown template "${id}"`);
    }
    return definition;
  }

  list(): string[] {
    return profilesRegistry.list();
  }
}
