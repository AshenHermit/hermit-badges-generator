import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  RenderOptions,
  TemplateDefinition,
} from '../templates/template-definition';
import { ResolvedValues } from '../templates/template-params.service';
import { describeError } from './describe-error';

@Injectable()
export class TemplateService {
  prepare(
    template: TemplateDefinition,
    values: ResolvedValues,
    options?: RenderOptions,
  ): string {
    const tempPath = path.join(
      template.assetDir,
      `template-${randomUUID()}.html`,
    );
    try {
      fs.mkdirSync(template.assetDir, { recursive: true });
      fs.writeFileSync(tempPath, this.renderHtml(template, values, options), 'utf8');
    } catch (error) {
      throw new Error(
        `badge HTML prepare failed: template "${template.id}": ${describeError(error)} (target: ${tempPath})`,
      );
    }
    return tempPath;
  }


  renderHtml(
    template: TemplateDefinition,
    values: ResolvedValues,
    options?: RenderOptions,
  ): string {
    return template.render(values, options);
  }

  withBase(html: string, templateId: string): string {
    const base = `<base href="/api/v1/assets/templates/${templateId}/">`;
    const head = /<head\b[^>]*>/i.exec(html);
    if (!head) return base + html;
    const index = head.index + head[0].length;
    return html.slice(0, index) + base + html.slice(index);
  }
}
