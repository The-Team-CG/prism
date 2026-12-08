import { createLibrary, createParser, createStreamingParser, defineComponent, isElementNode, jsonToOpenUI, type ParseResult, type StreamParser } from '@openuidev/lang-core';
import {
  PRISM_CHAT_MAX_PARTS,
  PRISM_CHAT_ROOT,
  prismChatRootSchema,
  prismChatModelPartSchemas,
  prismChatPartSchemas,
  type PrismChatModelPart,
  type PrismChatModelPartName,
  type PrismChatPart,
  type PrismChatPartName,
} from '@prism/types';

const MODEL_PARTS: Record<PrismChatModelPartName, string> = {
  Text: 'A short answer in plain words.',
  Alert: 'One line when something needs attention now.',
  Records: 'A title and the refs of the rows that answer the question, taken from tool results. The app shows the names and details.',
  Progress: 'One measure from allowed.measures. The app fills in the numbers.',
  Checklist: 'A title and up to six next steps for people to do.',
  Suggest: 'An action from allowed.actions and the ref of one supplier row: handle_late_supplier for a booked supplier with late true; remind_supplier_to_quote for a supplier in state waiting_for_quote. The app turns it into a suggestion the person says yes or no to.',
  FollowUps: 'Up to three short follow-up questions the person can tap.',
};

const DISPLAY_PARTS: Record<PrismChatPartName, string> = {
  Text: 'Answer text.',
  Alert: 'Something that needs attention now.',
  Limit: 'Why P.R.I.S.M could not answer.',
  Records: 'Rows from the event records.',
  Progress: 'A count or amount out of a total.',
  Checklist: 'Next steps.',
  Suggestion: 'A suggestion waiting for a yes or no.',
  FollowUps: 'Follow-up questions.',
};

type PartSchema = (typeof prismChatModelPartSchemas)[PrismChatModelPartName] | (typeof prismChatPartSchemas)[PrismChatPartName];

function answerLibrary<N extends string>(schemas: Record<N, PartSchema>, descriptions: Record<N, string>) {
  const parts = (Object.keys(schemas) as N[]).map((name) => defineComponent({ name, props: schemas[name], description: descriptions[name], component: null }));
  const [first, second, ...rest] = parts.map((part) => part.ref);
  const root = defineComponent({
    name: PRISM_CHAT_ROOT,
    props: prismChatRootSchema([first, second, ...rest]),
    description: `The whole answer: up to ${PRISM_CHAT_MAX_PARTS} parts in reading order.`,
    component: null,
  });
  return createLibrary({ components: [root, ...parts], root: PRISM_CHAT_ROOT });
}

const modelLibrary = answerLibrary(prismChatModelPartSchemas, MODEL_PARTS);
const displayLibrary = answerLibrary(prismChatPartSchemas, DISPLAY_PARTS);
const modelSchema = modelLibrary.toJSONSchema();
const displaySchema = displayLibrary.toJSONSchema();

export const PRISM_CHAT_PROGRAM_PROMPT = modelLibrary.prompt({
  toolCalls: false,
  bindings: false,
  builtinFunctions: false,
  examples: [[
    'root = Answer([intro, late, fix, more])',
    'intro = Text("One supplier is not here yet.")',
    'late = Records("Not here yet", ["s1"])',
    'fix = Suggest("handle_late_supplier", "s1")',
    'more = FollowUps(["What is overdue right now?"])',
  ].join('\n')],
  additionalRules: [
    'Start with a Text part. Use at most eight parts.',
    'Never write a ref, an ID, a status code or JSON inside Text, Alert, Checklist or FollowUps.',
    'Write only the components listed above. Never use Query, Mutation, $variables or @functions.',
  ],
});

export type ProgramPart = { part: PrismChatModelPart; partial: boolean };

function modelPart(node: unknown): ProgramPart | null {
  if (!isElementNode(node) || node.hasDynamicProps) return null;
  if (!Object.prototype.hasOwnProperty.call(prismChatModelPartSchemas, node.typeName)) return null;
  const name = node.typeName as PrismChatModelPartName;
  const props = prismChatModelPartSchemas[name].safeParse(node.props);
  return props.success ? { part: { name, props: props.data } as PrismChatModelPart, partial: node.partial } : null;
}

function programParts(result: ParseResult): ProgramPart[] | null {
  if (result.queryStatements.length || result.mutationStatements.length || Object.keys(result.stateDeclarations).length) return null;
  const root = result.root;
  if (!root || root.typeName !== PRISM_CHAT_ROOT || !Array.isArray(root.props.blocks)) return [];
  return root.props.blocks.flatMap((node) => modelPart(node) ?? []).slice(0, PRISM_CHAT_MAX_PARTS);
}

export function readProgram(program: string): PrismChatModelPart[] | null {
  return programParts(createParser(modelSchema, PRISM_CHAT_ROOT).parse(program))?.map(({ part }) => part) ?? null;
}

export class ProgramDraft {
  private parser: StreamParser = createStreamingParser(modelSchema, PRISM_CHAT_ROOT);
  private raw = '';

  restart() {
    this.parser = createStreamingParser(modelSchema, PRISM_CHAT_ROOT);
    this.raw = '';
  }

  append(text: string) {
    this.raw += text;
  }

  program() {
    return draftedProgram(this.raw);
  }

  parts(): ProgramPart[] | null {
    return programParts(this.parser.set(this.program()));
  }
}

const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };

export function draftedProgram(raw: string): string {
  const start = /"program"\s*:\s*"/.exec(raw);
  if (!start) return '';
  let program = '';
  for (let index = start.index + start[0].length; index < raw.length; index += 1) {
    const char = raw[index];
    if (char === '"') return program;
    if (char !== '\\') {
      program += char;
      continue;
    }
    const code = raw[index + 1];
    if (code === undefined) return program;
    if (code === 'u') {
      const hex = raw.slice(index + 2, index + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) return program;
      program += String.fromCharCode(Number.parseInt(hex, 16));
      index += 5;
      continue;
    }
    program += ESCAPES[code] ?? code;
    index += 1;
  }
  return program;
}

export function displayProgram(parts: readonly PrismChatPart[]): string {
  return jsonToOpenUI({
    type: 'element',
    typeName: PRISM_CHAT_ROOT,
    partial: false,
    props: { blocks: parts.map((part) => ({ type: 'element', typeName: part.name, partial: false, props: part.props })) },
  }, displayLibrary);
}

export function displayParts(program: string): PrismChatPart[] {
  const root = createParser(displaySchema, PRISM_CHAT_ROOT).parse(program).root;
  const blocks = root && Array.isArray(root.props.blocks) ? root.props.blocks : [];
  return blocks.flatMap((node) => {
    if (!isElementNode(node) || !Object.prototype.hasOwnProperty.call(prismChatPartSchemas, node.typeName)) return [];
    const name = node.typeName as PrismChatPartName;
    const props = prismChatPartSchemas[name].safeParse(node.props);
    return props.success ? [{ name, props: props.data } as PrismChatPart] : [];
  });
}

const pesos = (amount: number) => `₱${Math.round(amount).toLocaleString('en-US')}`;

function partText(part: PrismChatPart): string {
  switch (part.name) {
    case 'Text':
    case 'Alert':
    case 'Limit':
      return part.props.text;
    case 'Checklist':
      return `${part.props.title}: ${part.props.items.join('; ')}`;
    case 'Records':
      return `${part.props.title}: ${part.props.rows.map((row) => row.title).join(', ')}`;
    case 'Progress':
      return part.props.unit === 'peso'
        ? `${part.props.label}: ${pesos(part.props.done)} of ${pesos(part.props.total)}`
        : `${part.props.label}: ${part.props.done} of ${part.props.total}`;
    case 'Suggestion':
      return `Suggested: ${part.props.suggestion.label}`;
    case 'FollowUps':
      return '';
  }
}

export function programSummary(parts: readonly PrismChatPart[], maxChars: number): string {
  return parts.map(partText).filter(Boolean).join('\n').slice(0, maxChars);
}
