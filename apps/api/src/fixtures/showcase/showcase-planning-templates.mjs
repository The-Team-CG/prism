const LEAD = 'PMCM account lead';
const FINANCE = 'PMCM finance';
const GC = 'General Coordinator';
const FLOOR = 'Floor Director';
const REGISTRATION = 'Registration Staff';
const CLIENT = 'Client';

const task = (key, title, ownerRole, offsetDays, dependsOn = null, notes = '') => ({ key, title, ownerRole, offsetDays, dependsOn, notes });

const commonClose = [
  task('balance', 'Collect the balance', FINANCE, -5, 'deposit', 'Remind the client two days before if it is still open.'),
  task('wrap-up', 'Send the wrap-up report and photos', LEAD, 3),
  task('feedback', 'Collect client and guest feedback', LEAD, 5, 'wrap-up'),
];

export const SHOWCASE_PLANNING_TEMPLATES = [
  {
    key: 'conference',
    name: 'Corporate conference',
    description: 'One-day conference with speakers, breakouts and registration, from kickoff to feedback.',
    items: [
      task('kickoff', 'Kickoff call with the client', LEAD, -60, null, 'Confirm goals, audience, budget and the decision makers.'),
      task('deposit', 'Collect the deposit', FINANCE, -45, 'kickoff'),
      task('ocular', 'Ocular visit at the venue', GC, -55, 'kickoff', 'Check power, loading access, ceiling height and Wi-Fi.'),
      task('program', 'Draft the program flow', LEAD, -45, 'kickoff'),
      task('speakers', 'Confirm speakers and their AV needs', CLIENT, -35, 'program'),
      task('floorplan', 'Submit the floor plan for approval', LEAD, -35, 'ocular'),
      task('suppliers', 'Book production, catering and registration', LEAD, -30, 'floorplan'),
      task('invitations', 'Send invitations and open registration', CLIENT, -28, 'program'),
      task('materials', 'Approve printed materials and LED content', CLIENT, -14, 'speakers', 'Final files for print by this date.'),
      task('guest-list', 'Lock the guest list and print badges', REGISTRATION, -5, 'invitations'),
      task('run-sheet', 'Finalise the run sheet', GC, -7, 'materials'),
      task('briefing', 'Brief the coordinators', GC, -3, 'run-sheet'),
      task('rehearsal', 'Technical rehearsal with speakers', FLOOR, -1, 'briefing'),
      ...commonClose,
    ],
  },
  {
    key: 'gala',
    name: 'Year-end party or gala dinner',
    description: 'Seated dinner with a program, entertainment, raffle and awards.',
    items: [
      task('kickoff', 'Kickoff call and theme direction', LEAD, -75),
      task('deposit', 'Collect the deposit', FINANCE, -60, 'kickoff'),
      task('ocular', 'Ocular visit at the venue', GC, -60, 'kickoff'),
      task('moodboard', 'Approve the theme and styling moodboard', CLIENT, -50, 'kickoff'),
      task('entertainment', 'Book hosts, band and performers', LEAD, -45, 'moodboard'),
      task('menu', 'Menu tasting and final menu', CLIENT, -30, 'deposit'),
      task('floorplan', 'Submit the seating floor plan', LEAD, -30, 'ocular'),
      task('raffle', 'Collect raffle prizes and award list', CLIENT, -21, 'kickoff'),
      task('seating', 'Assign guests to tables', CLIENT, -10, 'floorplan', 'Use the Guests tab in the floor plan editor.'),
      task('av-content', 'Collect videos and slides for the program', CLIENT, -7, 'entertainment'),
      task('run-sheet', 'Finalise the run sheet and cue list', GC, -5, 'av-content'),
      task('rehearsal', 'Program run-through with the hosts', FLOOR, -1, 'run-sheet'),
      ...commonClose,
    ],
  },
  {
    key: 'wedding',
    name: 'Wedding reception',
    description: 'Ceremony to reception, with family coordination, styling and the couple’s program.',
    items: [
      task('kickoff', 'First planning meeting with the couple', LEAD, -180),
      task('deposit', 'Collect the reservation deposit', FINANCE, -170, 'kickoff'),
      task('ocular', 'Ocular visit at the ceremony and reception venues', GC, -150, 'kickoff'),
      task('suppliers', 'Book catering, styling, photo and video', LEAD, -120, 'ocular'),
      task('entourage', 'Confirm the entourage list', CLIENT, -90, 'kickoff'),
      task('invitations', 'Send invitations and track RSVPs', CLIENT, -75, 'entourage'),
      task('tasting', 'Food tasting', CLIENT, -60, 'suppliers'),
      task('floorplan', 'Submit the reception floor plan', LEAD, -30, 'ocular'),
      task('seating', 'Assign guests to tables', CLIENT, -14, 'floorplan'),
      task('program', 'Finalise the program and song cues', GC, -10, 'entourage'),
      task('rehearsal', 'Ceremony rehearsal with the entourage', GC, -1, 'program'),
      ...commonClose,
    ],
  },
  {
    key: 'launch',
    name: 'Product launch',
    description: 'Press and partner launch with a reveal moment, demo stations and media handling.',
    items: [
      task('kickoff', 'Kickoff call and launch brief', LEAD, -50),
      task('deposit', 'Collect the deposit', FINANCE, -40, 'kickoff'),
      task('ocular', 'Ocular visit at the venue', GC, -45, 'kickoff'),
      task('reveal', 'Design the reveal moment with production', LEAD, -35, 'kickoff'),
      task('media-list', 'Confirm the media and partner list', CLIENT, -28, 'kickoff'),
      task('floorplan', 'Submit the floor plan with demo stations', LEAD, -25, 'ocular'),
      task('press-kit', 'Approve the press kit and embargo time', CLIENT, -14, 'media-list'),
      task('demo', 'Deliver demo units and brief the demo staff', CLIENT, -3, 'floorplan'),
      task('run-sheet', 'Finalise the run sheet and reveal cues', GC, -5, 'reveal'),
      task('rehearsal', 'Full rehearsal of the reveal', FLOOR, -1, 'run-sheet'),
      task('media-desk', 'Set up the media registration desk', REGISTRATION, 0, 'press-kit'),
      ...commonClose,
    ],
  },
  {
    key: 'exhibition',
    name: 'Exhibition or trade show',
    description: 'Multi-booth exhibition with exhibitor onboarding, ingress, visitor registration and egress.',
    items: [
      task('kickoff', 'Kickoff and exhibitor targets', LEAD, -120),
      task('deposit', 'Collect the deposit', FINANCE, -100, 'kickoff'),
      task('ocular', 'Ocular visit and floor load check', GC, -110, 'kickoff'),
      task('floorplan', 'Publish the booth floor plan', LEAD, -90, 'ocular'),
      task('exhibitor-kit', 'Send the exhibitor kit and rules', LEAD, -75, 'floorplan'),
      task('booth-designs', 'Collect and approve booth designs', GC, -30, 'exhibitor-kit'),
      task('registration', 'Open visitor registration', REGISTRATION, -45, 'kickoff'),
      task('ingress-plan', 'Schedule exhibitor ingress slots', FLOOR, -14, 'booth-designs'),
      task('safety', 'Fire and safety walk-through with the venue', GC, -2, 'ingress-plan'),
      task('ingress', 'Run exhibitor ingress', FLOOR, -1, 'safety'),
      task('egress', 'Run egress and check the venue back in', FLOOR, 1, 'ingress'),
      ...commonClose,
    ],
  },
];
