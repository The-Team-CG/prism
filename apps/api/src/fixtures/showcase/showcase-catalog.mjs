
export const SHOWCASE_ACCOUNTS = {
  pmcm: { email: 'antoneeeeetorres@gmail.com', name: 'Antone Torres', role: 'pmcm-admin', organization: 'PMCM Events', passwordKey: 'SHOWCASE_PMCM' },
  coordinator: { email: 'anthony.torres.cics@ust.edu.ph', name: 'Anthony Torres', role: 'coordinator', organization: 'PMCM Events', passwordKey: 'SHOWCASE_COORDINATOR' },
  supplier: { email: 'torres.antoneeeee@gmail.com', name: 'Torres Lights and Sound', role: 'supplier', organization: 'Torres Lights and Sound', passwordKey: 'SHOWCASE_SUPPLIER' },
  client: { email: 't.anthony.playz@gmail.com', name: 'Anthony Torres', role: 'client', organization: 'HIMAP', passwordKey: 'SHOWCASE_CLIENT' },
};

export const SHOWCASE_CATEGORIES = [
  { key: 'lights', slug: 'production', name: 'Production' },
  { key: 'catering', slug: 'catering', name: 'Catering' },
  { key: 'styling', slug: 'venue-styling', name: 'Venue Styling' },
  { key: 'photo', slug: 'photo-video', name: 'Photo & Video' },
  { key: 'registration', slug: 'digital-registration', name: 'Registration & Kiosks' },
];

export const SHOWCASE_SUPPLIERS = [
  { key: 'torres', category: 'lights', name: 'Torres Lights and Sound', email: SHOWCASE_ACCOUNTS.supplier.email, contact: 'Anthony Torres', phone: '+63 917 800 1101', tier: 'tier_1', inclusions: 'Line-array sound, intelligent lighting, LED walls, technical crew' },
  { key: 'luzon', category: 'lights', name: 'Luzon AV Productions', email: 'bookings@luzonav.test', contact: 'Ramon Castillo', phone: '+63 917 800 1102', tier: 'tier_1', inclusions: 'Sound, lights and LED screens for ballrooms and outdoor stages' },
  { key: 'casa', category: 'catering', name: 'Casa Mesa Catering', email: 'events@casamesa.test', contact: 'Lourdes Manalo', phone: '+63 917 800 1103', tier: 'tier_1', inclusions: 'Plated and buffet menus, service crew, tables and linens' },
  { key: 'petal', category: 'styling', name: 'Petal & Stem Styling', email: 'studio@petalandstem.test', contact: 'Iya Domingo', phone: '+63 917 800 1104', tier: 'tier_2', inclusions: 'Stage and table styling, florals, backdrops' },
  { key: 'lens', category: 'photo', name: 'Lenshouse Studios', email: 'hello@lenshouse.test', contact: 'Paolo Yap', phone: '+63 917 800 1105', tier: 'tier_1', inclusions: 'Photo and video coverage, same-day edit, photo booth' },
  { key: 'checkpoint', category: 'registration', name: 'Checkpoint Registration', email: 'ops@checkpoint.test', contact: 'Trina Robles', phone: '+63 917 800 1106', tier: 'tier_2', inclusions: 'Online registration, QR check-in, badge printing' },
  { key: 'stageworks', category: 'lights', name: 'Metro Stageworks', email: 'quotes@metrostageworks.test', contact: 'Jun Navarro', phone: '+63 917 800 1107', tier: 'tier_2', inclusions: 'Sound and lighting packages for mid-size ballrooms', bid: { share: 0.68, note: 'Lower rate; LED wall is a rental from a third party and the crew is shared with another event that night.' } },
  { key: 'hacienda', category: 'catering', name: 'Hacienda Table Catering', email: 'sales@haciendatable.test', contact: 'Mara Ilagan', phone: '+63 917 800 1108', tier: 'tier_1', inclusions: 'Plated menus, live stations, wine service', bid: { share: 0.92, note: 'Adds a live carving station and one waiter per two tables.' } },
  { key: 'kusina', category: 'catering', name: 'Kusina Events', email: 'book@kusinaevents.test', contact: 'Ben Tolentino', phone: '+63 917 800 1109', tier: 'tier_2', inclusions: 'Buffet menus and service crew', bid: { share: 0.7, note: 'Buffet only; tables and linens are not included.' } },
  { key: 'bloom', category: 'styling', name: 'Bloom Room Events', email: 'hello@bloomroom.test', contact: 'Celine Aquino', phone: '+63 917 800 1110', tier: 'tier_1', inclusions: 'Fresh florals, stage design, ceiling treatment', bid: { share: 0.96, note: 'Fresh florals throughout; ceiling draping quoted as an option.' } },
  { key: 'frame', category: 'photo', name: 'Frame & Field Media', email: 'studio@framefield.test', contact: 'Nico Bautista', phone: '+63 917 800 1111', tier: 'tier_2', inclusions: 'Photo coverage, highlight video', bid: { share: 0.72, note: 'Two photographers; the same-day edit is delivered the next morning.' } },
  { key: 'tapin', category: 'registration', name: 'TapIn Event Tech', email: 'ops@tapin.test', contact: 'Rico Santos', phone: '+63 917 800 1112', tier: 'tier_1', inclusions: 'Self-service kiosks, RFID badges, live attendance dashboard', bid: { share: 0.98, note: 'Four self-service kiosks with on-site badge printing and a live attendance feed.' } },
  { key: 'gate', category: 'registration', name: 'GatePass Registration', email: 'hello@gatepass.test', contact: 'Ella Ramos', phone: '+63 917 800 1113', tier: 'tier_2', inclusions: 'QR check-in and registration crew', bid: { share: 0.68, note: 'QR check-in only; badges are printed by the client.' } },
];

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

export const SHOWCASE_TEAMS = {
  A: [['anthony', 'General Coordinator'], ['bea', 'Registration Staff'], ['paolo', 'Ingress and Egress Assistant']],
  B: [['carla', 'General Coordinator'], ['jenny', 'Registration Staff'], ['rico', 'Ingress and Egress Assistant']],
  C: [['miguel', 'General Coordinator'], ['tess', 'Registration Staff'], ['noel', 'Ingress and Egress Assistant']],
  D: [['lorna', 'General Coordinator'], ['ivy', 'Registration Staff']],
  E: [['dante', 'General Coordinator'], ['kim', 'Registration Staff']],
};

export const OPTION_B_LINES = {
  'Plated dinner': 'Buffet dinner',
  'Photo and video coverage, two shooters': 'Photo coverage, one shooter',
  'Same-day edit video': 'Highlights video, delivered in seven days',
  'LED wall 12 x 8 ft with switcher': 'Two 75-inch LED screens on stands',
  'Table centerpieces and florals': 'Table centerpieces with greenery',
  'Stage and ambient lighting with operator': 'Stage wash lighting with operator',
};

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

export const SHOWCASE_EVENTS = [
  { key: 'inq-new', stage: 'inquiry', step: 'new', name: 'Northwind Telecom Partner Summit', company: 'Northwind Telecom', type: 'Conference', days: 160, guests: 350, venue: 'Grand Hyatt Manila, BGC', channel: 'website', message: 'We are planning a one-day partner summit with a plenary, two breakout rooms and a networking dinner. Could you send your rates and available dates?' },
  { key: 'inq-bid-submitted', stage: 'inquiry', step: 'bid_submitted', name: 'Metro Retail Group Store Leaders Conference', company: 'Metro Retail Group', type: 'Conference', days: 180, guests: 400, venue: 'SMX Convention Center, Pasay', channel: 'email', message: 'Request for proposal for a two-day store leaders conference. PMCM submitted its bid; the client decides by the end of the month.' },

  { key: 'brf-proposal-draft', stage: 'briefing_proposal', step: 'proposal_draft', name: 'Lim and Partners Client Appreciation Night', company: 'Lim and Partners', type: 'Corporate event', days: 105, guests: 180, venue: 'Blue Leaf Cosmopolitan, Taguig', budgetRange: 'PHP 1,200,000–1,500,000', mood: 'Black and gold, jazz lounge', packages: standardPackage({ guests: 180, registration: false }) },
  { key: 'brf-proposal-sent', stage: 'briefing_proposal', step: 'proposal_sent', name: 'Solaris Energy Investor Forum', company: 'Solaris Energy', type: 'Conference', days: 95, guests: 300, venue: 'Shangri-La The Fort, BGC', budgetRange: 'PHP 2,000,000–2,600,000', mood: 'Clean corporate; navy and sunrise yellow', packages: standardPackage({ guests: 300, styling: false }), optionB: 0.82 },

  { key: 'cnf-approved', stage: 'conforme', step: 'approved', name: 'Pinnacle Insurance Agency Rally', company: 'Pinnacle Insurance', type: 'Corporate event', days: 75, guests: 500, venue: 'World Trade Center, Pasay', budgetRange: 'PHP 2,500,000–3,000,000', mood: 'High-energy concert stage; red and white', packages: standardPackage({ guests: 500, styling: false }) },
  { key: 'cnf-sent', stage: 'conforme', step: 'conforme_sent', name: 'Bayview Hotels Travel Trade Night', company: 'Bayview Hotels', type: 'Gala', days: 60, guests: 200, venue: 'Bayview Park Hotel Ballroom, Manila', budgetRange: 'PHP 1,300,000–1,600,000', mood: 'Coastal elegance; sea blue and sand', packages: standardPackage({ guests: 200 }) },

  { key: 'pln-payment-check', stage: 'planning', step: 'payment_reported', name: 'Mabuhay Airlines Cabin Crew Graduation', company: 'Mabuhay Airlines', type: 'Gala', days: 37, guests: 260, venue: 'Newport Performing Arts Theater, Pasay', budgetRange: 'PHP 1,600,000–2,000,000', mood: 'Runway-inspired; navy, silver and white', packages: standardPackage({ guests: 260 }) },
  { key: 'himap-year-end', stage: 'planning', step: 'guests_invited', name: 'HIMAP Year End Party', company: 'HIMAP', type: 'Corporate event', days: 9, guests: 300, venue: 'Makati Shangri-La Grand Ballroom', budgetRange: 'PHP 1,800,000–2,300,000', mood: 'Winter wonderland; silver, white and icy blue', packages: standardPackage({ guests: 300 }), featured: true },

  { key: 'ons-registration', stage: 'event_day', step: 'registration_open', name: 'Philippine Fintech Forum', company: 'Fintech Alliance PH', type: 'Conference', days: 0, guests: 380, venue: 'SMX Aura, Taguig', budgetRange: 'PHP 2,000,000–2,500,000', mood: 'Sleek tech; teal and graphite', packages: standardPackage({ guests: 380, styling: false }), start: '08:00', end: '18:00' },
  { key: 'ons-late', stage: 'event_day', step: 'supplier_late', name: 'DLSU Alumni Homecoming', company: 'DLSU Alumni Association', type: 'Private celebration', days: 0, guests: 350, venue: 'Henry Sy Sr. Hall Grounds, Manila', budgetRange: 'PHP 1,400,000–1,800,000', mood: 'Green and white school spirit', packages: standardPackage({ guests: 350 }), start: '09:00', end: '18:00' },

  { key: 'pst-feedback', stage: 'closure_archive', step: 'collecting_feedback', name: 'Globe Business Innovation Day', company: 'Globe Business', type: 'Conference', days: -6, guests: 330, venue: 'The Globe Tower Auditorium, BGC', budgetRange: 'PHP 1,700,000–2,100,000', mood: 'Future-forward; electric blue and white', packages: standardPackage({ guests: 330, styling: false }) },
  { key: 'pst-archived', stage: 'closure_archive', step: 'archived', name: 'Ateneo Grand Alumni Homecoming', company: 'Ateneo Alumni Association', type: 'Private celebration', days: -70, guests: 500, venue: 'Blue Eagle Gym, Quezon City', budgetRange: 'PHP 1,600,000–2,000,000', mood: 'Blue and white; heritage photos', packages: standardPackage({ guests: 500 }) },
];
