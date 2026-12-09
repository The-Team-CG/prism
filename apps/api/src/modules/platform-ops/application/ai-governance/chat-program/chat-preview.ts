import type { AiDraftEvent } from '../../../contracts/ai-governance/ai-gateway.port';
import { containsPii } from '../gateway/pii-redaction';

const PREVIEW_GAP_MS = 120;

type TextPart = { name: 'Text' | 'Alert'; props: { text: string } };
type PreviewablePart = { name: string; props: unknown };

export type PreviewDraft<P> = {
  restart(): void;
  append(text: string): void;
  program(): string;
  parts(): Array<{ part: P; partial: boolean }> | null;
};

function wholeWords(text: string) {
  return text.slice(0, Math.max(0, text.lastIndexOf(' '))).trimEnd();
}

function isTextPart(part: PreviewablePart): part is TextPart {
  return part.name === 'Text' || part.name === 'Alert';
}

export function previewPart<P extends PreviewablePart>({ part, partial }: { part: P; partial: boolean }): P | null {
  if (!partial) return part;
  if (!isTextPart(part)) return null;
  const text = wholeWords(part.props.text);
  return text ? ({ ...part, props: { ...part.props, text } } as P) : null;
}

export class ChatPreview<P extends PreviewablePart> {
  private running: Promise<void> | null = null;
  private dirty = false;
  private closed = false;
  private shown = '';

  constructor(
    private readonly draft: PreviewDraft<P>,
    private readonly render: (parts: P[]) => Promise<string | null>,
    private readonly show: (program: string) => void,
  ) {}

  onDraft(event: AiDraftEvent) {
    if (this.closed) return;
    if (event.type === 'start') this.draft.restart();
    else this.draft.append(event.text);
    this.dirty = true;
    this.running ??= this.flush().finally(() => {
      this.running = null;
    });
  }

  async close() {
    this.closed = true;
    await this.running;
  }

  private async flush() {
    while (this.dirty && !this.closed) {
      this.dirty = false;
      const parts = containsPii(this.draft.program()) ? null : this.draft.parts();
      if (!parts) {
        this.closed = true;
        return;
      }
      const program = await this.render(parts.flatMap((part) => previewPart(part) ?? []));
      if (!program || program === this.shown || this.closed) continue;
      this.shown = program;
      this.show(program);
      await new Promise((resolve) => setTimeout(resolve, PREVIEW_GAP_MS));
    }
  }
}
