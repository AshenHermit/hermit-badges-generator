import {
  RenderOptions,
  TemplateDefinition,
} from '../templates/template-definition';
import { ResolvedValues } from '../templates/template-params.service';

export interface RenderInput {
  template: TemplateDefinition;
  values: ResolvedValues;
  /** Reserved params forwarded to the badge client as inert props. */
  options?: RenderOptions;
}

export interface Renderer {
  render(input: RenderInput): Promise<Buffer>;
}
