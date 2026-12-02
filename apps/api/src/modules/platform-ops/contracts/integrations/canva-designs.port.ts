import type { CanvaTemplateKey } from '@prism/kernel/shared';

export const CANVA_DESIGNS = Symbol('CANVA_DESIGNS');

export interface CanvaDesigns {
  fillTemplate(template: CanvaTemplateKey, input: { title: string; fields: Record<string, string> }): Promise<{ designId: string; editUrl: string; viewUrl: string }>;
}
