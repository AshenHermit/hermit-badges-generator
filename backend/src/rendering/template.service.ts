import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { TemplateDefinition } from '../templates/template-definition';
import { ResolvedValues } from '../templates/template-params.service';

export { isFreshTemplate } from '../config/env';

@Injectable()
export class TemplateService {
  prepare(template: TemplateDefinition, values: ResolvedValues): string {
    const tempPath = path.join(
      template.assetDir,
      `template-${randomUUID()}.html`,
    );
    fs.writeFileSync(tempPath, this.renderHtml(template, values), 'utf8');
    return tempPath;
  }

  renderHtml(template: TemplateDefinition, values: ResolvedValues): string {
    return template.render(values);
  }

  withBase(html: string, templateId: string): string {
    const base = `<base href="/api/v1/assets/templates/${templateId}/">`;
    const head = /<head\b[^>]*>/i.exec(html);
    if (!head) return base + html;
    const index = head.index + head[0].length;
    return html.slice(0, index) + base + html.slice(index);
  }
}
