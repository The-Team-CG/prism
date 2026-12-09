import { createLibrary, createParser, createStreamingParser, defineComponent, isElementNode, jsonToOpenUI, type ParseResult, type StreamParser } from '@openuidev/lang-core';
import { PRISM_CHAT_MAX_PARTS, PRISM_CHAT_ROOT, prismChatRootSchema } from '@prism/types';
type PartSchema = { _zod: { output: unknown }; safeParse(value: unknown): { success: true; data: unknown } | { success: false } };
type PartSchemas = Record<string, PartSchema>;
type PropsOf<S extends PartSchema> = S['_zod']['output'];

export type AnswerPart<S extends PartSchemas> = {
  [K in keyof S & string]: { name: K; props: PropsOf<S[K]> };
}[keyof S & string];

export type ProgramPart<S extends PartSchemas> = { part: AnswerPart<S>; partial: boolean };

type AnswerProgramConfig<M extends PartSchemas, D extends PartSchemas> = {
  model: M;
  modelDescriptions: Record<keyof M & string, string>;
  display: D;
  displayDescriptions: Record<keyof D & string, string>;
  example: readonly string[];
  rules: readonly string[];
  partText: (part: AnswerPart<D>) => string;
};

function answerLibrary(schemas: PartSchemas, descriptions: Record<string, string>) {
  const parts = Object.keys(schemas).map((name) => defineComponent({ name, props: schemas[name] as never, description: descriptions[name], component: null }));
  const [first, second, ...rest] = parts.map((part) => part.ref);
  const root = defineComponent({
    name: PRISM_CHAT_ROOT,
    props: prismChatRootSchema([first, second, ...rest]),
    description: `The whole answer: up to ${PRISM_CHAT_MAX_PARTS} parts in reading order.`,
    component: null,
  });
  return createLibrary({ components: [root, ...parts], root: PRISM_CHAT_ROOT });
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

export type ProgramDraft<S extends PartSchemas> = {
  restart(): void;
  append(text: string): void;
  program(): string;
  parts(): ProgramPart<S>[] | null;
};

export function answerProgram<M extends PartSchemas, D extends PartSchemas>(config: AnswerProgramConfig<M, D>) {
  const modelLibrary = answerLibrary(config.model, config.modelDescriptions);
  const displayLibrary = answerLibrary(config.display, config.displayDescriptions);
  const modelSchema = modelLibrary.toJSONSchema();
  const displaySchema = displayLibrary.toJSONSchema();

  const prompt = modelLibrary.prompt({
    toolCalls: false,
    bindings: false,
    builtinFunctions: false,
    examples: [[...config.example].join('\n')],
    additionalRules: [
      `Start with a Text part. Use at most ${PRISM_CHAT_MAX_PARTS} parts.`,
      ...config.rules,
      'Write only the components listed above. Never use Query, Mutation, $variables or @functions.',
    ],
  });

  const known = <S extends PartSchemas>(schemas: S, name: string): name is keyof S & string => Object.prototype.hasOwnProperty.call(schemas, name);

  function modelPart(node: unknown): ProgramPart<M> | null {
    if (!isElementNode(node) || node.hasDynamicProps || !known(config.model, node.typeName)) return null;
    const name = node.typeName;
    const props = config.model[name].safeParse(node.props);
    return props.success ? { part: { name, props: props.data } as AnswerPart<M>, partial: node.partial } : null;
  }

  function programParts(result: ParseResult): ProgramPart<M>[] | null {
    if (result.queryStatements.length || result.mutationStatements.length || Object.keys(result.stateDeclarations).length) return null;
    const root = result.root;
    if (!root || root.typeName !== PRISM_CHAT_ROOT || !Array.isArray(root.props.blocks)) return [];
    return root.props.blocks.flatMap((node) => modelPart(node) ?? []).slice(0, PRISM_CHAT_MAX_PARTS);
  }

  return {
    prompt,
    readProgram(program: string): AnswerPart<M>[] | null {
      return programParts(createParser(modelSchema, PRISM_CHAT_ROOT).parse(program))?.map(({ part }) => part) ?? null;
    },
    draft(): ProgramDraft<M> {
      let parser: StreamParser = createStreamingParser(modelSchema, PRISM_CHAT_ROOT);
      let raw = '';
      return {
        restart() {
          parser = createStreamingParser(modelSchema, PRISM_CHAT_ROOT);
          raw = '';
        },
        append(text) {
          raw += text;
        },
        program: () => draftedProgram(raw),
        parts: () => programParts(parser.set(draftedProgram(raw))),
      };
    },
    displayProgram(parts: readonly AnswerPart<D>[]): string {
      return jsonToOpenUI({
        type: 'element',
        typeName: PRISM_CHAT_ROOT,
        partial: false,
        props: { blocks: parts.map((part) => ({ type: 'element', typeName: part.name, partial: false, props: part.props })) },
      }, displayLibrary);
    },
    displayParts(program: string): AnswerPart<D>[] {
      const root = createParser(displaySchema, PRISM_CHAT_ROOT).parse(program).root;
      const blocks = root && Array.isArray(root.props.blocks) ? root.props.blocks : [];
      return blocks.flatMap((node) => {
        if (!isElementNode(node) || !known(config.display, node.typeName)) return [];
        const name = node.typeName;
        const props = config.display[name].safeParse(node.props);
        return props.success ? [{ name, props: props.data } as AnswerPart<D>] : [];
      });
    },
    summary(parts: readonly AnswerPart<D>[], maxChars: number): string {
      return parts.map(config.partText).filter(Boolean).join('\n').slice(0, maxChars);
    },
  };
}
