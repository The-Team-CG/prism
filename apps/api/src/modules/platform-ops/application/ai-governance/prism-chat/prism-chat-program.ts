import { prismChatModelPartSchemas, prismChatPartSchemas, type PrismChatPart } from '@prism/types';
import { answerProgram } from '../chat-program/answer-program';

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

const program = answerProgram({
  model: prismChatModelPartSchemas,
  modelDescriptions: {
    Text: 'A short answer in plain words.',
    Alert: 'One line when something needs attention now.',
    Records: 'A title and the refs of the rows that answer the question, taken from tool results. The app shows the names and details.',
    Progress: 'One measure from allowed.measures. The app fills in the numbers.',
    Checklist: 'A title and up to six next steps for people to do.',
    Suggest: 'An action from allowed.actions and the ref of one supplier row: handle_late_supplier for a booked supplier with late true; remind_supplier_to_quote for a supplier in state waiting_for_quote. The app turns it into a suggestion the person says yes or no to.',
    FollowUps: 'Up to three short follow-up questions the person can tap.',
  },
  display: prismChatPartSchemas,
  displayDescriptions: {
    Text: 'Answer text.',
    Alert: 'Something that needs attention now.',
    Limit: 'Why P.R.I.S.M could not answer.',
    Records: 'Rows from the event records.',
    Progress: 'A count or amount out of a total.',
    Checklist: 'Next steps.',
    Suggestion: 'A suggestion waiting for a yes or no.',
    FollowUps: 'Follow-up questions.',
  },
  example: [
    'root = Answer([intro, late, fix, more])',
    'intro = Text("One supplier is not here yet.")',
    'late = Records("Not here yet", ["s1"])',
    'fix = Suggest("handle_late_supplier", "s1")',
    'more = FollowUps(["What is overdue right now?"])',
  ],
  rules: ['Never write a ref, an ID, a status code or JSON inside Text, Alert, Checklist or FollowUps.'],
  partText,
});

export const PRISM_CHAT_PROGRAM_PROMPT = program.prompt;
export const readProgram = program.readProgram;
export const newProgramDraft = program.draft;
export const displayProgram = program.displayProgram;
export const displayParts = program.displayParts;
export const programSummary = program.summary;
