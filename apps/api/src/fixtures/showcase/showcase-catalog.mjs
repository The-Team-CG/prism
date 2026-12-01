/**
 * The `showcase` seed catalog: who signs in, who they work with, and the 30 events they share, five at each lifecycle
 * stage. Edit this file and rerun `db:seed -- --profile showcase` to change the data; the generator
 * (`showcase-rows.mjs`) turns each entry into the records its stage and step would have.
 *
 * Dates are days from `--scenario-date` (0 is the scenario date, so onsite events are always "today"). Amounts are
 * whole pesos before VAT. Every event belongs to the client account; package lines name the supplier category that
 * delivers them (`null` is PMCM's own work).
 */

/** The four real accounts. Existing users with these emails are reused as they are, with their passwords and 2FA. */
export const SHOWCASE_ACCOUNTS = {
  pmcm: { email: 'antoneeeeetorres@gmail.com', name: 'Antone Torres', role: 'pmcm-admin', organization: 'PMCM Events', passwordKey: 'SHOWCASE_PMCM' },
  coordinator: { email: 'anthony.torres.cics@ust.edu.ph', name: 'Anthony Torres', role: 'coordinator', organization: 'PMCM Events', passwordKey: 'SHOWCASE_COORDINATOR' },
  supplier: { email: 'torres.antoneeeee@gmail.com', name: 'Torres Lights and Sound', role: 'supplier', organization: 'Torres Lights and Sound', passwordKey: 'SHOWCASE_SUPPLIER' },
  client: { email: 't.anthony.playz@gmail.com', name: 'Anthony Torres', role: 'client', organization: 'HIMAP', passwordKey: 'SHOWCASE_CLIENT' },
};

/** Supplier categories, matched by slug so an environment's existing category is reused instead of duplicated. */
export const SHOWCASE_CATEGORIES = [
  { key: 'lights', slug: 'lights-and-sound', name: 'Lights and Sound' },
  { key: 'catering', slug: 'catering', name: 'Catering' },
  { key: 'styling', slug: 'styling-and-florals', name: 'Styling and Florals' },
  { key: 'photo', slug: 'photo-and-video', name: 'Photo and Video' },
  { key: 'registration', slug: 'digital-registration', name: 'Digital Registration' },
];

/**
 * Suppliers, matched by email. The supplier account's company quotes on every event from briefing onward and competes
 * with Luzon AV for lights and sound; the others serve one category each.
 */
export const SHOWCASE_SUPPLIERS = [
  { key: 'torres', category: 'lights', name: 'Torres Lights and Sound', email: SHOWCASE_ACCOUNTS.supplier.email, contact: 'Anthony Torres', phone: '+63 917 800 1101', tier: 'tier_1', inclusions: 'Line-array sound, intelligent lighting, LED walls, technical crew' },
  { key: 'luzon', category: 'lights', name: 'Luzon AV Productions', email: 'bookings@luzonav.test', contact: 'Ramon Castillo', phone: '+63 917 800 1102', tier: 'tier_1', inclusions: 'Sound, lights and LED screens for ballrooms and outdoor stages' },
  { key: 'casa', category: 'catering', name: 'Casa Mesa Catering', email: 'events@casamesa.test', contact: 'Lourdes Manalo', phone: '+63 917 800 1103', tier: 'tier_1', inclusions: 'Plated and buffet menus, service crew, tables and linens' },
  { key: 'petal', category: 'styling', name: 'Petal & Stem Styling', email: 'studio@petalandstem.test', contact: 'Iya Domingo', phone: '+63 917 800 1104', tier: 'tier_2', inclusions: 'Stage and table styling, florals, backdrops' },
  { key: 'lens', category: 'photo', name: 'Lenshouse Studios', email: 'hello@lenshouse.test', contact: 'Paolo Yap', phone: '+63 917 800 1105', tier: 'tier_1', inclusions: 'Photo and video coverage, same-day edit, photo booth' },
  { key: 'checkpoint', category: 'registration', name: 'Checkpoint Registration', email: 'ops@checkpoint.test', contact: 'Trina Robles', phone: '+63 917 800 1106', tier: 'tier_2', inclusions: 'Online registration, QR check-in, badge printing' },
];

/** Coordinators, matched by email. The coordinator account leads team A. */
export const SHOWCASE_COORDINATORS = [
  { key: 'anthony', name: SHOWCASE_ACCOUNTS.coordinator.name, email: SHOWCASE_ACCOUNTS.coordinator.email, account: 'coordinator', roleTags: ['General Coordinator', 'Event Day System Operator', 'Floor Director'], skills: ['event-day', 'vendor-coordination', 'program-flow'] },
  { key: 'bea', name: 'Bea Villareal', email: 'bea.villareal@pmcm.test', roleTags: ['Registration Staff', 'Stage Director'], skills: ['guest-check-in', 'program-flow'] },
  { key: 'paolo', name: 'Paolo Reyes', email: 'paolo.reyes@pmcm.test', roleTags: ['Ingress and Egress Assistant', 'General Coordinator'], skills: ['logistics', 'vendor-coordination'] },
  { key: 'carla', name: 'Carla Mendoza', email: 'carla.mendoza@pmcm.test', roleTags: ['General Coordinator', 'Floor Director'], skills: ['event-day', 'vendor-coordination'] },
  { key: 'jenny', name: 'Jenny Uy', email: 'jenny.uy@pmcm.test', roleTags: ['Registration Staff'], skills: ['guest-check-in'] },
  { key: 'rico', name: 'Rico Salazar', email: 'rico.salazar@pmcm.test', roleTags: ['Ingress and Egress Assistant'], skills: ['logistics'] },
  { key: 'miguel', name: 'Miguel Santiago', email: 'miguel.santiago@pmcm.test', roleTags: ['General Coordinator', 'Stage Director'], skills: ['event-day', 'program-flow'] },
  { key: 'tess', name: 'Tess Navarro', email: 'tess.navarro@pmcm.test', roleTags: ['Registration Staff'], skills: ['guest-check-in'] },
  { key: 'noel', name: 'Noel Garcia', email: 'noel.garcia@pmcm.test', roleTags: ['Ingress and Egress Assistant', 'General Coordinator'], skills: ['logistics', 'vendor-coordination'] },
  { key: 'lorna', name: 'Lorna Dizon', email: 'lorna.dizon@pmcm.test', roleTags: ['General Coordinator'], skills: ['event-day', 'vendor-coordination'] },
  { key: 'ivy', name: 'Ivy Castro', email: 'ivy.castro@pmcm.test', roleTags: ['Registration Staff'], skills: ['guest-check-in'] },
  { key: 'dante', name: 'Dante Ramos', email: 'dante.ramos@pmcm.test', roleTags: ['General Coordinator', 'Ingress and Egress Assistant'], skills: ['event-day', 'logistics'] },
  { key: 'kim', name: 'Kim Bautista', email: 'kim.bautista@pmcm.test', roleTags: ['Registration Staff'], skills: ['guest-check-in'] },
];

/**
 * Event teams: a general coordinator, registration staff and, for the larger teams, an ingress and egress assistant.
 * No one is on two events on the same day: the five onsite events each have their own team.
 */
export const SHOWCASE_TEAMS = {
  A: [['anthony', 'General Coordinator'], ['bea', 'Registration Staff'], ['paolo', 'Ingress and Egress Assistant']],
  B: [['carla', 'General Coordinator'], ['jenny', 'Registration Staff'], ['rico', 'Ingress and Egress Assistant']],
  C: [['miguel', 'General Coordinator'], ['tess', 'Registration Staff'], ['noel', 'Ingress and Egress Assistant']],
  D: [['lorna', 'General Coordinator'], ['ivy', 'Registration Staff']],
  E: [['dante', 'General Coordinator'], ['kim', 'Registration Staff']],
};

/** Option B swaps these lines for the leaner versions PMCM offers at a lower price. */
export const OPTION_B_LINES = {
  'Plated dinner': 'Buffet dinner',
  'Photo and video coverage, two shooters': 'Photo coverage, one shooter',
  'Same-day edit video': 'Highlights video, delivered in seven days',
  'LED wall 12 x 8 ft with switcher': 'Two 75-inch LED screens on stands',
  'Table centerpieces and florals': 'Table centerpieces with greenery',
  'Stage and ambient lighting with operator': 'Stage wash lighting with operator',
};

/** Guests used for rosters, check-ins and feedback; each event takes a slice. */
export const SHOWCASE_GUESTS = [
  ['Maria Santos', 'Finance', 'VIP'], ['Jose Dela Cruz', 'Operations', 'Regular'], ['Angela Reyes', 'Marketing', 'Regular'],
  ['Carlos Mendoza', 'Sales', 'Regular'], ['Patricia Lim', 'Executive Office', 'VIP'], ['Miguel Bautista', 'IT', 'Regular'],
  ['Kristine Garcia', 'HR', 'Regular'], ['Rafael Aquino', 'Legal', 'Regular'], ['Bianca Torres', 'Marketing', 'Regular'],
  ['Daniel Navarro', 'Operations', 'Regular'], ['Sofia Villanueva', 'Executive Office', 'VIP'], ['Gabriel Ramos', 'Sales', 'Regular'],
  ['Camille Ocampo', 'Finance', 'Regular'], ['Enrique Salazar', 'Board', 'VIP'], ['Isabel Fernandez', 'HR', 'Regular'],
  ['Marco Valdez', 'IT', 'Regular'], ['Lea Cruz', 'Media', 'Media'], ['Nathan Uy', 'Partners', 'Sponsor'],
];

const pkg = (category, items) => ({ category, items });
const item = (description, amount, quantity = 1) => ({ description, amount, quantity });

const round = (value, step = 5_000) => Math.round(value / step) * step;

/**
 * A typical full package, priced for the guest count: a bigger room needs more speakers, lights and crew. Small events
 * use LED screens instead of an LED wall. Events drop the categories they do not need.
 */
function standardPackage({ guests, styling = true, photo = true, registration = true, catering = true }) {
  const lights = [
    item('Sound system with line-array speakers and wireless microphones', round(40_000 + guests * 110)),
    item('Stage and ambient lighting with operator', round(30_000 + guests * 80)),
    guests >= 200 ? item('LED wall 12 x 8 ft with switcher', round(50_000 + guests * 50)) : item('Two 75-inch LED screens on stands', 28_000),
  ];
  const lines = [pkg('lights', lights)];
  if (catering) lines.push(pkg('catering', [item(`Plated dinner for ${guests} guests`, guests * 1_450), item('Welcome cocktails and service crew', round(15_000 + guests * 70, 1_000))]));
  if (styling) lines.push(pkg('styling', [item('Stage backdrop and entrance styling', round(45_000 + guests * 90)), item('Table centerpieces and florals', guests * 180)]));
  if (photo) lines.push(pkg('photo', [guests >= 200 ? item('Photo and video coverage, two shooters', 55_000) : item('Photo and video coverage, one shooter', 38_000), item('Same-day edit video', 30_000)]));
  if (registration) lines.push(pkg('registration', [item('Online registration and QR check-in', round(15_000 + guests * 40, 1_000)), item('Registration desk crew', 6_000, Math.max(2, Math.ceil(guests / 120)))]));
  lines.push(pkg(null, [item('PMCM event management and on-site coordination', round(80_000 + guests * 120)), item('Pre-event planning, run of show and supplier management', 45_000)]));
  return lines;
}

/**
 * The 30 events. `step` is where the event sits within its stage; the generator documents each step it understands.
 * HIMAP Year End Party is the quality bar the rest follow.
 */
export const SHOWCASE_EVENTS = [
  // Inquiry: only an inquiry exists. PMCM has not accepted it, so there is no event workspace yet.
  { key: 'inq-new', stage: 'inquiry', step: 'new', name: 'Northwind Telecom Partner Summit', company: 'Northwind Telecom', type: 'Conference', days: 160, guests: 350, venue: 'Grand Hyatt Manila, BGC', channel: 'website', message: 'We are planning a one-day partner summit with a plenary, two breakout rooms and a networking dinner. Could you send your rates and available dates?' },
  { key: 'inq-pending', stage: 'inquiry', step: 'pending', name: 'Lumen Pharma Sales Kickoff', company: 'Lumen Pharma', type: 'Corporate event', days: 140, guests: 220, venue: 'Marriott Grand Ballroom, Pasay', channel: 'phone', message: 'Called in by the client. Sales kickoff for the national team; awaiting the final headcount and budget from their finance team.' },
  { key: 'inq-bid-preparing', stage: 'inquiry', step: 'bid_preparing', name: 'Harbor Bank 75th Anniversary Gala', company: 'Harbor Bank', type: 'Gala', days: 210, guests: 600, venue: 'Manila Hotel Fiesta Pavilion', channel: 'referral', message: 'Harbor Bank is inviting three agencies to pitch for its 75th anniversary gala. Brief and pitch deck due in two weeks.' },
  { key: 'inq-bid-submitted', stage: 'inquiry', step: 'bid_submitted', name: 'Metro Retail Group Store Leaders Conference', company: 'Metro Retail Group', type: 'Conference', days: 180, guests: 400, venue: 'SMX Convention Center, Pasay', channel: 'email', message: 'Request for proposal for a two-day store leaders conference. PMCM submitted its bid; the client decides by the end of the month.' },
  { key: 'inq-declined', stage: 'inquiry', step: 'declined', name: 'Cruz Family Reunion', company: 'Cruz Family', type: 'Private celebration', days: 120, guests: 90, venue: 'Taal Vista Hotel, Tagaytay', channel: 'website', message: 'Family reunion lunch for about 90 relatives with a short program.', declineReason: 'Date Unavailable' },

  // Briefing & proposal: the inquiry is accepted, so the client answers the briefing and reviews the proposal.
  { key: 'brf-not-started', stage: 'briefing_proposal', step: 'briefing_not_started', name: 'Go Holdings Leadership Offsite', company: 'Go Holdings', type: 'Training or workshop', days: 150, guests: 60, venue: 'Discovery Samal, Davao', budgetRange: 'PHP 900,000–1,200,000', packages: standardPackage({ guests: 60, registration: false }) },
  { key: 'brf-submitted', stage: 'briefing_proposal', step: 'briefing_submitted', name: 'Aurora Foods Product Launch', company: 'Aurora Foods', type: 'Product launch', days: 120, guests: 250, venue: 'The Fifth at Rockwell, Makati', budgetRange: 'PHP 1,500,000–1,900,000', mood: 'Bright and playful; brand orange with white and wood', packages: standardPackage({ guests: 250 }) },
  { key: 'brf-proposal-draft', stage: 'briefing_proposal', step: 'proposal_draft', name: 'Lim and Partners Client Appreciation Night', company: 'Lim and Partners', type: 'Corporate event', days: 105, guests: 180, venue: 'Blue Leaf Cosmopolitan, Taguig', budgetRange: 'PHP 1,200,000–1,500,000', mood: 'Black and gold, jazz lounge', packages: standardPackage({ guests: 180, registration: false }) },
  { key: 'brf-proposal-sent', stage: 'briefing_proposal', step: 'proposal_sent', name: 'Solaris Energy Investor Forum', company: 'Solaris Energy', type: 'Conference', days: 95, guests: 300, venue: 'Shangri-La The Fort, BGC', budgetRange: 'PHP 2,000,000–2,600,000', mood: 'Clean corporate; navy and sunrise yellow', packages: standardPackage({ guests: 300, styling: false }), optionB: 0.82 },
  { key: 'brf-revision', stage: 'briefing_proposal', step: 'revision_requested', name: 'Vertex Logistics Safety Awards', company: 'Vertex Logistics', type: 'Gala', days: 85, guests: 280, venue: 'Okada Manila Grand Ballroom', budgetRange: 'PHP 1,800,000–2,200,000', mood: 'Industrial chic; steel grey and safety green', packages: standardPackage({ guests: 280 }), revisionNote: 'Please swap the plated dinner for a buffet and add a second LED wall for the awards montage.' },

  // Conforme: the client approved the proposal; the conforme is prepared, sent or waiting on the client's signature.
  { key: 'cnf-approved', stage: 'conforme', step: 'approved', name: 'Pinnacle Insurance Agency Rally', company: 'Pinnacle Insurance', type: 'Corporate event', days: 75, guests: 500, venue: 'World Trade Center, Pasay', budgetRange: 'PHP 2,500,000–3,000,000', mood: 'High-energy concert stage; red and white', packages: standardPackage({ guests: 500, styling: false }) },
  { key: 'cnf-approved-b', stage: 'conforme', step: 'approved_option_b', name: 'Greenfield Developers Homeowners Night', company: 'Greenfield Developers', type: 'Corporate event', days: 70, guests: 320, venue: 'Greenfield District Central Park, Mandaluyong', budgetRange: 'PHP 1,600,000–2,100,000', mood: 'Garden party under string lights', packages: standardPackage({ guests: 320 }), optionB: 0.85 },
  { key: 'cnf-sent', stage: 'conforme', step: 'conforme_sent', name: 'Bayview Hotels Travel Trade Night', company: 'Bayview Hotels', type: 'Gala', days: 60, guests: 200, venue: 'Bayview Park Hotel Ballroom, Manila', budgetRange: 'PHP 1,300,000–1,600,000', mood: 'Coastal elegance; sea blue and sand', packages: standardPackage({ guests: 200 }) },
  { key: 'cnf-resent', stage: 'conforme', step: 'conforme_resent', name: 'Kalinaw Wellness Retreat', company: 'Kalinaw Wellness', type: 'Training or workshop', days: 55, guests: 80, venue: 'Nurture Wellness Village, Tagaytay', budgetRange: 'PHP 700,000–900,000', mood: 'Calm earth tones, rattan and greenery', packages: standardPackage({ guests: 80, registration: false }) },
  { key: 'cnf-reminder', stage: 'conforme', step: 'conforme_overdue', name: 'Tan Family 50th Wedding Anniversary', company: 'Tan Family', type: 'Private celebration', days: 48, guests: 150, venue: 'Fernwood Gardens, Quezon City', budgetRange: 'PHP 1,000,000–1,300,000', mood: 'Golden anniversary; ivory, gold and white roses', packages: standardPackage({ guests: 150, registration: false }) },

  // Pre-planning: the signed conforme opened the full portal; billing, suppliers, coordinators and guests take shape.
  { key: 'pln-deposit', stage: 'planning', step: 'deposit_due', name: 'Ayala Land Brokers Summit', company: 'Ayala Land', type: 'Conference', days: 40, guests: 400, venue: 'Ayala Museum Ballroom, Makati', budgetRange: 'PHP 2,200,000–2,800,000', mood: 'Modern Filipino; terracotta and cream', packages: standardPackage({ guests: 400 }) },
  { key: 'pln-payment-check', stage: 'planning', step: 'payment_reported', name: 'Mabuhay Airlines Cabin Crew Graduation', company: 'Mabuhay Airlines', type: 'Gala', days: 37, guests: 260, venue: 'Newport Performing Arts Theater, Pasay', budgetRange: 'PHP 1,600,000–2,000,000', mood: 'Runway-inspired; navy, silver and white', packages: standardPackage({ guests: 260 }) },
  { key: 'pln-suppliers', stage: 'planning', step: 'suppliers_confirmed', name: 'Orion Tech Hackathon Finals', company: 'Orion Tech', type: 'Product launch', days: 21, guests: 220, venue: 'Samsung Hall, SM Aura, Taguig', budgetRange: 'PHP 1,300,000–1,700,000', mood: 'Neon and dark mode; violet and cyan', packages: standardPackage({ guests: 220, styling: false }) },
  { key: 'himap-year-end', stage: 'planning', step: 'guests_invited', name: 'HIMAP Year End Party', company: 'HIMAP', type: 'Corporate event', days: 9, guests: 300, venue: 'Makati Shangri-La Grand Ballroom', budgetRange: 'PHP 1,800,000–2,300,000', mood: 'Winter wonderland; silver, white and icy blue', packages: standardPackage({ guests: 300 }), featured: true },
  { key: 'pln-frozen', stage: 'planning', step: 'final_week', name: 'Sterling Bank Christmas Gala', company: 'Sterling Bank', type: 'Gala', days: 5, guests: 450, venue: 'Conrad Manila Forbes Ballroom, Pasay', budgetRange: 'PHP 2,600,000–3,200,000', mood: 'Classic Christmas; emerald, red and gold', packages: standardPackage({ guests: 450 }) },

  // Onsite: event day is the scenario date and PMCM has started onsite.
  { key: 'ons-registration', stage: 'event_day', step: 'registration_open', name: 'Philippine Fintech Forum', company: 'Fintech Alliance PH', type: 'Conference', days: 0, guests: 380, venue: 'SMX Aura, Taguig', budgetRange: 'PHP 2,000,000–2,500,000', mood: 'Sleek tech; teal and graphite', packages: standardPackage({ guests: 380, styling: false }), start: '08:00', end: '18:00' },
  { key: 'ons-program', stage: 'event_day', step: 'program_running', name: 'Unilab Wellness Fair', company: 'Unilab', type: 'Corporate event', days: 0, guests: 500, venue: 'Glorietta Activity Center, Makati', budgetRange: 'PHP 1,900,000–2,400,000', mood: 'Fresh and healthy; leaf green and white', packages: standardPackage({ guests: 500 }), start: '09:00', end: '17:00' },
  { key: 'ons-issue', stage: 'event_day', step: 'urgent_issue', name: 'Robinsons Retail Excellence Awards', company: 'Robinsons Retail', type: 'Gala', days: 0, guests: 420, venue: 'Marriott Grand Ballroom, Pasay', budgetRange: 'PHP 2,300,000–2,900,000', mood: 'Hollywood glam; black, red and gold', packages: standardPackage({ guests: 420 }), start: '10:00', end: '17:00' },
  { key: 'ons-late', stage: 'event_day', step: 'supplier_late', name: 'DLSU Alumni Homecoming', company: 'DLSU Alumni Association', type: 'Private celebration', days: 0, guests: 350, venue: 'Henry Sy Sr. Hall Grounds, Manila', budgetRange: 'PHP 1,400,000–1,800,000', mood: 'Green and white school spirit', packages: standardPackage({ guests: 350 }), start: '09:00', end: '18:00' },
  { key: 'ons-wrapping', stage: 'event_day', step: 'wrapping_up', name: 'Jollibee Foods Team Builder', company: 'Jollibee Foods', type: 'Training or workshop', days: 0, guests: 200, venue: 'Nuvali Lakeside Evo Pavilion, Laguna', budgetRange: 'PHP 900,000–1,200,000', mood: 'Outdoor festival; red and yellow', packages: standardPackage({ guests: 200, styling: false }), start: '08:00', end: '16:00' },

  // Post-event: the event ended; wrap-up, feedback, final billing, closeout and archive.
  { key: 'pst-wrapup', stage: 'closure_archive', step: 'wrap_up_pending', name: 'Megaworld Lifestyle Malls Tenant Night', company: 'Megaworld Lifestyle Malls', type: 'Corporate event', days: -2, guests: 280, venue: 'Uptown Parade Atrium, BGC', budgetRange: 'PHP 1,400,000–1,800,000', mood: 'Urban chic; copper and charcoal', packages: standardPackage({ guests: 280 }) },
  { key: 'pst-feedback', stage: 'closure_archive', step: 'collecting_feedback', name: 'Globe Business Innovation Day', company: 'Globe Business', type: 'Conference', days: -6, guests: 330, venue: 'The Globe Tower Auditorium, BGC', budgetRange: 'PHP 1,700,000–2,100,000', mood: 'Future-forward; electric blue and white', packages: standardPackage({ guests: 330, styling: false }) },
  { key: 'pst-overdue', stage: 'closure_archive', step: 'balance_overdue', name: 'Cebu Pacific Pilots Ball', company: 'Cebu Pacific', type: 'Gala', days: -20, guests: 300, venue: 'Solaire Grand Ballroom, Parañaque', budgetRange: 'PHP 2,000,000–2,500,000', mood: 'Aviation glamour; midnight blue and gold', packages: standardPackage({ guests: 300 }) },
  { key: 'pst-closeout', stage: 'closure_archive', step: 'closeout_complete', name: 'San Miguel Brewery Oktoberfest Kickoff', company: 'San Miguel Brewery', type: 'Product launch', days: -35, guests: 450, venue: 'Bonifacio High Street Amphitheater, BGC', budgetRange: 'PHP 1,900,000–2,400,000', mood: 'Bavarian beer garden; blue and white checks', packages: standardPackage({ guests: 450, registration: false }) },
  { key: 'pst-archived', stage: 'closure_archive', step: 'archived', name: 'Ateneo Grand Alumni Homecoming', company: 'Ateneo Alumni Association', type: 'Private celebration', days: -70, guests: 500, venue: 'Blue Eagle Gym, Quezon City', budgetRange: 'PHP 1,600,000–2,000,000', mood: 'Blue and white; heritage photos', packages: standardPackage({ guests: 500 }) },
];
