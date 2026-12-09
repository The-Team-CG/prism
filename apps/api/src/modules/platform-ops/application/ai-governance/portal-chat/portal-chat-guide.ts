import type { PortalChatAudience } from '@prism/types';

type GuideArticle = { topic: string; text: string; for: readonly PortalChatAudience[] };

const EVERYONE: readonly PortalChatAudience[] = ['client', 'supplier', 'guest', 'public'];

const ARTICLES: readonly GuideArticle[] = [
  {
    topic: 'About PMCM and P.R.I.S.M',
    for: EVERYONE,
    text: 'PMCM is an events company that plans and runs events for its clients: corporate events, weddings, celebrations and more. P.R.I.S.M is the system PMCM uses to run each event from the first inquiry to the wrap-up. Clients, suppliers and guests each have their own portal that shows only what is theirs. PMCM staff make the decisions; P.R.I.S.M keeps everyone on the same page.',
  },
  {
    topic: 'What this assistant can and cannot do',
    for: EVERYONE,
    text: 'The assistant explains how things work and reads the facts this portal already shows you. It cannot change anything, approve anything, take payments, book dates or promise prices, discounts, refunds or availability. Only PMCM can confirm those. Questions are not saved.',
  },
  {
    topic: 'How an event comes together',
    for: ['client', 'public'],
    text: 'Steps: 1) You send an inquiry with your event type, date, guest count, budget and venue ideas. 2) PMCM reviews it and may ask you for missing details by email. 3) If PMCM accepts the inquiry, you get a client portal account with a briefing form and, later, a proposal to review. 4) You approve the proposal or ask for changes. 5) After you approve it, PMCM prepares a conforme (the service agreement); you sign it in the portal, then PMCM countersigns. 6) Signing opens the full portal: files, payments, floor plan, messages and the event calendar. 7) PMCM books suppliers, prepares the floor plan and runs the event day. 8) After the event, you review the wrap-up and deliverables and can leave feedback.',
  },
  {
    topic: 'Sending an inquiry',
    for: ['public', 'client'],
    text: 'Use "Send an inquiry" on the P.R.I.S.M home page. You can save a draft and come back to it. You will get an email confirming PMCM received it, with a link to edit it while PMCM has not decided. PMCM reviews every inquiry by hand; there is no automatic approval. If PMCM needs more details, you get an email with a link to answer without signing in.',
  },
  {
    topic: 'Client portal: briefing and proposal',
    for: ['client'],
    text: 'Before the conforme is signed the portal is limited to the briefing and the proposal. The briefing tells PMCM about your event; you can edit it and earlier answers are kept. The proposal shows the plan, the services and the price. You can approve it or request a revision with notes; after a revision request you wait for PMCM to issue a new version before deciding again.',
  },
  {
    topic: 'Client portal: conforme',
    for: ['client'],
    text: 'The conforme is the agreement for your event. PMCM prepares it only after you approve the proposal. You review and sign it in the portal, then PMCM countersigns. A signed version cannot be changed; later changes use an addendum that you also sign. Signing opens the full client portal.',
  },
  {
    topic: 'Client portal: payments',
    for: ['client'],
    text: 'Payments follow the schedule in your approved proposal, usually a down payment and a balance before the event. PMCM sends a billing statement that shows the amount, the due date and PMCM\'s payment details. After paying, report the payment with your proof in Billing. It counts toward your balance once PMCM checks it; until then it shows as being checked. If PMCM cannot accept a payment, you will see the reason.',
  },
  {
    topic: 'Client portal: files, floor plan and messages',
    for: ['client'],
    text: 'Files lists the documents PMCM needs from you and the documents PMCM shares with you, with due dates. The floor plan is drawn by PMCM; you can send layout preferences and comments, and approve or request changes to the official plan PMCM shares. Messages is where you talk to the PMCM team about anything, including questions this assistant cannot answer. Notifications show what changed.',
  },
  {
    topic: 'Client portal: after the event',
    for: ['client'],
    text: 'After the event PMCM opens a wrap-up. You can acknowledge deliverables, leave feedback and choose whether PMCM may use your testimonial. Finished events stay readable in your event history.',
  },
  {
    topic: 'Accounts and privacy',
    for: ['client', 'supplier'],
    text: 'Account lets you change your name, email and password, turn on two-step sign-in and see the devices signed in. Privacy lets you ask PMCM for a copy of your data or ask for it to be removed; PMCM handles the request and tells you the outcome.',
  },
  {
    topic: 'Supplier portal: quote requests',
    for: ['supplier'],
    text: 'PMCM sends you a quote request for a category of work on an event, with a due date. Send your quote before the due date; after it passes the request closes. PMCM may ask you to revise your quote with a note and a new due date. Some requests are confidential bids: the event name stays hidden until PMCM selects your quote. You never see other suppliers\' bids.',
  },
  {
    topic: 'Supplier portal: bookings',
    for: ['supplier'],
    text: 'When PMCM selects your quote, the job becomes a booking. Confirm the assignment, upload your contract (each upload is a new version; PMCM accepts it or asks for changes), and confirm readiness before the event. PMCM sets your ingress (arrival and set-up) and egress (pack-up) times; acknowledge them, or ask for a change with a reason. Revised times need a new acknowledgement.',
  },
  {
    topic: 'Supplier portal: event day and payments',
    for: ['supplier'],
    text: 'On the event day, update your status in order: arrived, set up and ready, then done and leaving. PMCM may also ask you for creative deliverables. PMCM records each payment it releases to you; you see your releases and remaining balance in Payments and can confirm that a payment reached you and attach your receipt.',
  },
  {
    topic: 'Joining PMCM as a supplier',
    for: ['public', 'supplier'],
    text: 'New suppliers apply through the supplier application page and can follow their application on the status page. PMCM reviews each application; approved suppliers get a supplier portal account.',
  },
  {
    topic: 'Guest pass and check-in',
    for: ['guest'],
    text: 'Open your pass with the event access code from your invitation. Check in at the venue by giving your name as it appears on the guest list and agreeing to the privacy notice. If your name is not on the list, the event staff at the registration desk will help you. Your pass also shows the programme for the day.',
  },
  {
    topic: 'Guest games and feedback',
    for: ['guest'],
    text: 'During some events PMCM runs games; join with the PIN shown at the event. After the event you can leave feedback and a photo for a limited time; PMCM reviews feedback before anything is shared.',
  },
];

export function guideFor(audience: PortalChatAudience) {
  return { articles: ARTICLES.filter((article) => article.for.includes(audience)).map(({ topic, text }) => ({ topic, text })) };
}
