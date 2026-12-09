import { portalChatModelPartSchemas, portalChatPartSchemas, type PortalChatPart } from '@prism/types';
import { answerProgram } from '../chat-program/answer-program';

function partText(part: PortalChatPart): string {
  switch (part.name) {
    case 'Text':
    case 'Alert':
    case 'Limit':
      return part.props.text;
    case 'Checklist':
      return `${part.props.title}: ${part.props.items.join('; ')}`;
    case 'Records':
      return `${part.props.title}: ${part.props.rows.map((row) => row.title).join(', ')}`;
    case 'Contact':
      return `Ask PMCM: ${part.props.reason}`;
    case 'FollowUps':
      return '';
  }
}

const program = answerProgram({
  model: portalChatModelPartSchemas,
  modelDescriptions: {
    Text: 'A short answer in plain words.',
    Alert: 'One line when something needs the person\'s attention soon, such as an overdue payment or a quote due today.',
    Records: 'A title and the refs of the rows that answer the question, taken from tool results. The app shows the names and details.',
    Checklist: 'A title and up to six next steps for the person to do.',
    Contact: 'One short reason the person should reach PMCM. The app shows the button for this portal.',
    FollowUps: 'Up to three short follow-up questions the person can tap.',
  },
  display: portalChatPartSchemas,
  displayDescriptions: {
    Text: 'Answer text.',
    Alert: 'Something that needs attention soon.',
    Limit: 'Why P.R.I.S.M could not answer.',
    Records: 'Rows from the person\'s own records.',
    Checklist: 'Next steps.',
    Contact: 'A way to reach PMCM.',
    FollowUps: 'Follow-up questions.',
  },
  example: [
    'root = Answer([intro, due, steps, ask, more])',
    'intro = Text("Your balance payment is due next week.")',
    'due = Records("Still to pay", ["m2"])',
    'steps = Checklist("To pay", ["Open Billing", "Pay using the details on the statement", "Report the payment with your proof"])',
    'ask = Contact("PMCM can confirm if you need more time to pay.")',
    'more = FollowUps(["How do I report a payment?"])',
  ],
  rules: ['Never write a ref, an ID, a status code or JSON inside Text, Alert, Checklist, Contact or FollowUps.'],
  partText,
});

export const PORTAL_CHAT_PROGRAM_PROMPT = program.prompt;
export const readPortalProgram = program.readProgram;
export const newPortalProgramDraft = program.draft;
export const displayPortalProgram = program.displayProgram;
export const displayPortalParts = program.displayParts;
export const portalProgramSummary = program.summary;
