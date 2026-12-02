import { createHash } from 'node:crypto';
import { buildConformeQuotation, conformeNumber, derivePrismLifecycleStage, paymentReceiptEvidenceTarget, proposalPackage } from '@prism/types';
import { canonicalJson, sha256 } from '../../modules/event-lifecycle/domain/conforme-document.policy.ts';
import { OPTION_B_LINES, SHOWCASE_CATEGORIES, SHOWCASE_COORDINATORS, SHOWCASE_EVENTS, SHOWCASE_GUESTS, SHOWCASE_SUPPLIERS, SHOWCASE_TEAMS } from './showcase-catalog.mjs';
import { officialLayout, planSnapshot, preferenceLayout, snapshotHash } from './showcase-floorplans.mjs';
import { documentRenderers } from './showcase-documents.mjs';

/**
 * Turns the showcase catalog into rows. Each event gets the records its stage and step would have, in the order the
 * app would write them, so parents come before children. Ids are deterministic (`shw_…`), so a rerun replaces exactly
 * the showcase's own records. Account, supplier, category and coordinator ids come from the target database, because
 * an environment may already have those records (`ids`).
 */

export const SHOWCASE_ID_PREFIX = 'shw_';
/** How each client heard about PMCM, one of the inquiry form's answers: by channel, or in turn for website inquiries. */
const SOURCE_BY_CHANNEL = { referral: 'BNI Referral', phone: 'Colleague or Friend', email: 'Attended a PMCM Event' };
const WEBSITE_SOURCES = ['P.R.I.S.M Website', 'PMCM Facebook', 'Attended a PMCM Event', 'Colleague or Friend'];
const NOTICE = 'SHOWCASE-2026';
const VAT_RATE = 0.12;
const PAY_TO = [
  { label: 'BPI', details: 'PMCM Events Inc. · Account 0123-4567-89' },
  { label: 'GCash', details: '0917 555 0100 · PMCM Events' },
];
const STAGE_RANK = { inquiry: 0, briefing_proposal: 1, conforme: 2, planning: 3, event_day: 4, closure_archive: 5 };
const PLANNING_STEPS = ['deposit_due', 'payment_reported', 'suppliers_confirmed', 'guests_invited', 'final_week'];

// ---------------------------------------------------------------------------------------------------------------
// SQL values. `$1` is the scenario anchor: midnight Asia/Manila on the scenario date.

const sql = (text) => ({ sql: text });
const interval = (days, hours = 0, minutes = 0) => `interval '${days} days ${hours} hours ${minutes} minutes'`;
/** A moment relative to the scenario date, in Manila time of day. */
const at = (days, hours = 0, minutes = 0) => sql(`($1::timestamptz + ${interval(days, hours, minutes)})`);
/** A calendar date, stored at UTC midnight like the dates the app writes. */
const day = (days) => at(days, 8);
/** A `date` column. */
const dateOnly = (days) => sql(`((($1::timestamptz AT TIME ZONE 'Asia/Manila')::date) + ${days})`);
/** Minutes before the seed runs: onsite activity is always "just now", whenever the seed runs on the scenario date. */
const ago = (minutes) => sql(`(now() - interval '${minutes} minutes')`);
const json = (value) => ({ json: value });

function literal(value) {
  if (value && typeof value === 'object' && 'sql' in value) return value.sql;
  if (value && typeof value === 'object' && 'json' in value) return `'${JSON.stringify(value.json).replaceAll("'", "''")}'::jsonb`;
  if (Array.isArray(value)) return `ARRAY[${value.map(literal).join(', ')}]::text[]`;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** Null and undefined values are left out, so the column default applies. */
function row(table, data, key = 'id') {
  const present = Object.entries(data).filter(([, value]) => value !== null && value !== undefined);
  return { table, key, id: data[key], columns: present.map(([column]) => column), values: present.map(([, value]) => literal(value)) };
}

/** The INSERT for one row; `$1` is the scenario anchor. */
export function insertStatement(item) {
  return `INSERT INTO ${item.table} (${item.columns.map((column) => `"${column}"`).join(', ')}) VALUES (${item.values.join(', ')})`;
}

// ---------------------------------------------------------------------------------------------------------------
// Dates and money in JavaScript, for the documents that carry them as text (conforme, billing schedule).

function isoDay(scenarioDate, days) {
  const date = new Date(`${scenarioDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
const roundTo = (value, step) => Math.round(value / step) * step;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const slug = (key) => key.replaceAll('-', '_');
const hour = (time) => Number(time.slice(0, 2));

/** A fixed UUID for a seeded record, where the app expects one (an upload's attempt id). */
function uuidFrom(seed) {
  const value = hash(seed);
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-5${value.slice(13, 16)}-8${value.slice(17, 20)}-${value.slice(20, 32)}`;
}

/**
 * A stored file: the object row the storage service would have confirmed, keyed as the service keys objects, and the
 * bytes the seed writes to that key. Returns what the records that point at the file need.
 */
function storedFile(ctx, { key, usage, owner, ownerId, target, fileName, bytes, contentType = 'application/pdf', uploader, uploaderRole, on, hours = 10 }) {
  const id = `${ctx.prefix}_obj_${key}`;
  const providerKey = `events/${ctx.eventId}/objects/${usage}/${id}.${fileName.split('.').pop().toLowerCase()}`;
  const checksum = createHash('sha256').update(bytes).digest('hex');
  ctx.files.push({ key: providerKey, bytes, contentType });
  return {
    id, providerKey, checksum, sizeBytes: bytes.byteLength,
    row: row('platform_ops.stored_objects', {
      id, event_id: ctx.eventId, owner_record_type: owner, owner_record_id: ownerId, usage, logical_target: target, original_file_name: fileName,
      content_type: contentType, declared_byte_size: bytes.byteLength, checksum_sha256: checksum, uploader_actor_id: uploader, uploader_actor_role: uploaderRole,
      lifecycle_state: 'stored', provider_name: ctx.providerName, provider_object_key: providerKey,
      requested_at: at(on, hours), stored_at: at(on, hours), created_at: at(on, hours), updated_at: at(on, hours),
    }),
  };
}

/** A plain document: a title and paragraphs, as the app's text PDFs are laid out. */
function textDocument(ctx, title, paragraphs) {
  return ctx.pdf.text([title, '', ...paragraphs.flatMap((paragraph) => [...ctx.pdf.wrap(paragraph), ''])]);
}

const CATEGORY = Object.fromEntries(SHOWCASE_CATEGORIES.map((category) => [category.key, category]));
const SUPPLIER = Object.fromEntries(SHOWCASE_SUPPLIERS.map((supplier) => [supplier.key, supplier]));

/** Option B's version of a line: the leaner item PMCM offers in its place, or the same line. */
function optionBDescription(description) {
  const original = Object.keys(OPTION_B_LINES).find((text) => description.startsWith(text));
  return original ? description.replace(original, OPTION_B_LINES[original]) : description;
}

/** The cost lines of a package; Option B (a `factor` below 1) is the leaner package at the lower price. */
function packageLines(event, factor = 1) {
  return event.packages.flatMap((entry) => entry.items.map((line) => {
    const unit = factor === 1 ? line.amount : roundTo(line.amount * factor, 500);
    const description = factor === 1 ? line.description : optionBDescription(line.description);
    return { categoryKey: entry.category, category: entry.category ? CATEGORY[entry.category].name : 'Event Management', description, quantity: line.quantity, unit, total: unit * line.quantity };
  }));
}

/** Which supplier delivers a category: the supplier account wins lights and sound on two events in three. */
function supplierFor(event, categoryKey) {
  if (categoryKey !== 'lights') return SHOWCASE_SUPPLIERS.find((supplier) => supplier.category === categoryKey);
  return event.index % 3 === 2 ? SUPPLIER.luzon : SUPPLIER.torres;
}

// ---------------------------------------------------------------------------------------------------------------
// The event plan: when each milestone happened and what state the event is in, derived from stage and step.

/** Days (from the scenario date) on which each milestone happened. Later stages had every earlier milestone. */
function timeline(event) {
  const d = event.days;
  if (event.stage === 'inquiry') return { created: -2 - (event.index % 5) * 2 };
  if (event.stage === 'briefing_proposal') {
    const accepted = { briefing_not_started: -3, briefing_submitted: -9, proposal_draft: -16, proposal_sent: -21, revision_requested: -26 }[event.step];
    return { created: accepted - 4, accepted, briefing: accepted + 4, quotes: accepted + 6, proposal: accepted + 13, review: accepted + 20 };
  }
  if (event.stage === 'conforme') {
    const accepted = -40 - (event.index % 5) * 3;
    const conformeSent = { approved: null, approved_option_b: null, conforme_sent: -4, conforme_resent: -3, conforme_overdue: -12 }[event.step];
    return { created: accepted - 4, accepted, briefing: accepted + 4, quotes: accepted + 6, proposal: accepted + 14, review: -6, conformeSent, firstConformeSent: event.step === 'conforme_resent' ? -12 : conformeSent };
  }
  const signed = { deposit_due: -6, payment_reported: -14 }[event.step] ?? Math.min(d - 60, -20);
  const accepted = signed - 32;
  return {
    created: accepted - 4, accepted, briefing: accepted + 4, quotes: accepted + 6, proposal: accepted + 14, review: accepted + 22,
    conformeSent: signed - 6, firstConformeSent: signed - 6, signed, statement: signed + 1, balanceDue: d - 7,
    // The client reported paying the downpayment on its due date (today), so PMCM checks it before it is overdue.
    depositDue: event.step === 'payment_reported' ? 0 : signed + 8,
  };
}

function eventState(event) {
  const rank = STAGE_RANK[event.stage];
  const step = event.step;
  const approved = rank >= 2;
  const proposalIssued = rank >= 2 || ['proposal_sent', 'revision_requested'].includes(step);
  const option = event.optionB && proposalIssued ? (step === 'approved_option_b' ? 'B' : 'A') : null;
  const lines = packageLines(event, option === 'B' ? event.optionB : 1);
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  const vatAmount = Math.round(subtotal * VAT_RATE);
  const planningIndex = PLANNING_STEPS.indexOf(step);
  return {
    rank, step, approved, proposalIssued, option, lines, subtotal, vatAmount, total: subtotal + vatAmount,
    signed: rank >= 3,
    briefingSubmitted: rank >= 2 || (rank === 1 && step !== 'briefing_not_started'),
    quotesRequested: rank >= 2 || (rank === 1 && !['briefing_not_started'].includes(step)),
    quotesSelected: rank >= 2 || proposalIssued,
    /** How far into pre-planning: -1 before it, 0–4 the planning steps, 5 for onsite and later. */
    planning: rank > 3 ? PLANNING_STEPS.length : rank === 3 ? planningIndex : -1,
    onsite: rank >= 4,
    ended: rank === 5,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Row builders. Each takes the event context and returns rows.

function inquiryRow(ctx) {
  const { event, t, state, ids, client } = ctx;
  const inquiryOnly = event.stage === 'inquiry';
  const bidding = ['bid_preparing', 'bid_submitted'].includes(event.step);
  const status = inquiryOnly ? (event.step === 'declined' ? 'declined' : event.step === 'new' ? 'new' : 'pending') : 'accepted';
  return row('event_lifecycle.inquiries', {
    id: ctx.inquiryId, client_name: client.name, company_name: event.company, email: client.email, normalized_email: client.email,
    event_name: event.name, event_type: event.type, event_date: day(event.days), client_type: event.type === 'Private celebration' ? 'individual' : 'corporate',
    source: SOURCE_BY_CHANNEL[event.channel] ?? WEBSITE_SOURCES[event.index % WEBSITE_SOURCES.length], channel: event.channel ?? 'website', referral_details: event.channel === 'referral' ? 'Referred by a past PMCM client.' : null,
    logged_by_role: event.channel === 'phone' ? 'pmcm-admin' : null, logged_by_name: event.channel === 'phone' ? ctx.pmcm.name : null,
    message: event.message ?? `${event.name} for about ${event.guests} guests at ${event.venue}.`,
    status, pending_at: status === 'pending' ? at(t.created + 1) : null,
    accepted_at: status === 'accepted' ? at(t.accepted, 10) : null,
    declined_at: status === 'declined' ? at(t.created + 1, 15) : null, decline_reason: event.declineReason ?? null,
    intake_path: bidding ? 'bidding' : 'standard', bid_status: bidding ? (event.step === 'bid_preparing' ? 'preparing' : 'submitted') : null,
    bid_due_at: bidding ? at(event.step === 'bid_preparing' ? 10 : -1, 17) : null,
    conforme_sent_at: t.firstConformeSent != null ? at(t.firstConformeSent, 11) : null,
    last_conforme_reminder_at: event.step === 'conforme_overdue' ? at(-5, 9) : null,
    conforme_signed_at: state.signed ? at(t.signed, 15) : null, portal_activated_at: state.signed ? at(t.signed, 15) : null,
    portal_invitation_status: inquiryOnly ? 'not_sent' : 'opened', portal_invitation_sent_at: inquiryOnly ? null : at(t.accepted, 10),
    portal_invitation_opened_at: inquiryOnly ? null : at(t.accepted, 14),
    privacy_consent_accepted: true, privacy_notice_version: NOTICE, marketing_consent_accepted: event.index % 2 === 0,
    seating_arrangement: inquiryOnly ? null : 'Round tables of 10', stage_position: inquiryOnly ? null : 'Center stage facing the main doors',
    created_at: at(t.created, 9, 30),
  });
}

function eventRow(ctx) {
  const { event, t, state, ids } = ctx;
  const status = event.step === 'archived' ? 'archived' : state.ended ? 'completed' : state.onsite ? 'event_day' : state.signed ? 'planning' : 'briefing';
  const readiness = event.step === 'archived' ? 'Closed' : state.ended ? 'Event complete' : state.onsite ? 'Onsite in progress'
    : state.signed ? 'Conforme complete' : state.approved ? 'Conforme pending' : 'Client briefing open';
  const frozen = event.step === 'final_week' || state.onsite || state.ended;
  const plan = floorplanPlan(ctx);
  return row('event_lifecycle.events', {
    id: ctx.eventId, inquiry_id: ctx.inquiryId, client_name: ctx.client.name, event_name: event.name, event_date: day(event.days),
    event_type: event.type, status, readiness, client_portal_status: state.signed ? 'unlocked' : 'limited',
    proposal_client_status: state.approved ? 'approved' : event.step === 'revision_requested' ? 'revision_requested' : 'pending',
    proposal_revision_count: event.step === 'revision_requested' ? 1 : 0,
    proposal_reviewed_at: state.approved || event.step === 'revision_requested' ? at(t.review, 16) : null,
    proposal_reviewed_by: state.approved || event.step === 'revision_requested' ? ctx.client.email : null,
    billing_requested_at: state.signed ? at(t.signed, 15) : null,
    contract_subtotal: state.signed ? state.subtotal : null, contract_vat_amount: state.signed ? state.vatAmount : null, contract_total: state.signed ? state.total : null,
    freeze_status: frozen ? 'frozen' : 'open', freeze_at: frozen ? at(event.days - 7, 9) : null,
    freeze_reason: frozen ? 'Final week: changes go through PMCM as exceptions.' : '',
    client_event_day_view_enabled: state.onsite, guest_privacy_classification: 'private',
    floor_plan_status: plan.status, floor_plan_id: plan.submitted != null ? `${ctx.prefix}_plan_official` : null,
    floor_plan_submitted_at: plan.submitted != null ? at(plan.submitted, 16) : null, floor_plan_reviewed_at: plan.approved != null ? at(plan.approved, 11) : null,
    floor_plan_projection_version: plan.version,
    actual_started_at: state.onsite ? (event.days === 0 ? ago(event.index % 2 ? 150 : 75) : at(event.days, hour(ctx.start) - 1)) : null,
    actual_ended_at: state.ended ? at(event.days, hour(ctx.end), 20) : null, actual_ended_by: state.ended ? ids.users.pmcm : null,
    archived: event.step === 'archived', archived_at: event.step === 'archived' ? at(event.days + 21, 10) : null,
    archive_checklist: event.step === 'archived' ? json({ ready: true, missingKeys: [] }) : null,
    created_at: at(t.accepted, 10),
  });
}

function postEventDocumentRows(ctx) {
  const done = ['closeout_complete', 'archived'].includes(ctx.event.step);
  // `submitted` is what PMCM's "complete deliverable" writes and what the closeout gate counts as done.
  return ['Completion report', 'Photo and video turnover'].map((title, index) => row('event_lifecycle.post_event_documents', {
    id: `${ctx.prefix}_ped_${index + 1}`, event_id: ctx.eventId, title, status: done ? 'submitted' : 'pending',
    client_acknowledged_at: done ? at(ctx.event.days + 6, 11) : null, acknowledgement_recorded_by: done ? ctx.pmcm.name : null,
  }));
}

function briefingRow(ctx) {
  const { event, t } = ctx;
  const services = [...new Set(event.packages.filter((entry) => entry.category).map((entry) => CATEGORY[entry.category].name))];
  return row('event_lifecycle.briefings', {
    id: `${ctx.prefix}_briefing`, event_id: ctx.eventId, venue: event.venue, venue_type: event.venue.includes('Grounds') || event.venue.includes('Park') || event.venue.includes('Amphitheater') ? 'outdoor' : 'indoor',
    guest_count: event.guests, budget_range: event.budgetRange, service_requirements: json(services),
    notes: `${event.company} wants a smooth program with no dead air, early guest registration and a clear stage view from every table.`,
    confirmed_date: day(event.days), confirmed_start_time: ctx.start, confirmed_end_time: ctx.end,
    program: json(programFor(ctx).map((segment) => ({ time: segment.time, activity: segment.title }))),
    mood_and_styling: event.mood ?? 'Modern and elegant', styling_budget: roundTo(event.guests * 450, 5_000),
    styling_budget_confirmed_at: ctx.state.approved ? at(t.review, 16) : null, submitted_at: at(t.briefing, 14),
  });
}

/** The meal the program serves: lunch for a daytime event, dinner for an evening one. */
const meal = (ctx) => (hour(ctx.start) < 12 ? 'Lunch' : 'Dinner');

function programFor(ctx) {
  const start = hour(ctx.start);
  const plan = [
    ['Guest registration and welcome drinks', 'Registration Staff', 'Main entrance'],
    ['Opening remarks and invocation', 'Stage Director', 'Main stage'],
    [ctx.event.type === 'Conference' ? 'Keynote and panel discussion' : 'Main program and presentations', 'Stage Director', 'Main stage'],
    [`${meal(ctx)} and entertainment`, 'General Coordinator', 'Ballroom'],
    [ctx.event.type === 'Gala' ? 'Awards and recognition' : 'Raffle and games', 'Stage Director', 'Main stage'],
    ['Closing and send-off', 'General Coordinator', 'Main entrance'],
  ];
  const span = Math.max(hour(ctx.end) - start, 6);
  return plan.map(([title, role, location], index) => {
    const from = start + Math.floor((index * span) / plan.length);
    const to = start + Math.floor(((index + 1) * span) / plan.length);
    return { title, role, location, from, to, time: `${String(from).padStart(2, '0')}:00` };
  });
}

function ocularRow(ctx) {
  const { event, t, state } = ctx;
  if (!state.briefingSubmitted) return [];
  const status = event.step === 'briefing_submitted' ? 'requested' : event.step === 'proposal_draft' ? 'scheduled' : 'completed';
  return [row('event_lifecycle.ocular_visit_requests', {
    id: `${ctx.prefix}_ocular`, event_id: ctx.eventId, status,
    client_note: `Could we walk through ${event.venue} with the venue team and check the loading dock and stage area?`,
    requested_at: at(t.briefing, 15), scheduled_at: status === 'requested' ? null : at(status === 'scheduled' ? 4 : t.briefing + 5, 10),
    schedule_note: status === 'requested' ? null : 'Meet at the venue lobby; the venue sales manager joins us.',
    completed_at: status === 'completed' ? at(t.briefing + 5, 12) : null, updated_at: at(status === 'completed' ? t.briefing + 5 : t.briefing, 15),
  })];
}

// ---------------------------------------------------------------------------------------------------------------
// Supplier contracts and the client's own files. A confirmed supplier uploads its signed contract and PMCM accepts it;
// while PMCM is still checking the downpayment the contracts wait for review. Once the conforme is signed the client
// shares its program flow and brand guide with PMCM.

function contractRows(ctx) {
  const { event, state, t, ids } = ctx;
  if (state.planning < 1) return [];
  const accepted = event.step !== 'payment_reported';
  return ctx.booked.flatMap((booking) => {
    const supplierId = ids.suppliers[booking.supplier.key];
    const fileName = `${booking.supplier.name} - ${event.name} services agreement.pdf`;
    const lines = event.packages.find((entry) => entry.category === booking.category).items.map((line) => `${line.description}${line.quantity === 1 ? '' : ` x ${line.quantity}`}`);
    const file = storedFile(ctx, {
      key: `contract_${booking.supplier.key}`, usage: 'supplier_document', owner: 'supplier', ownerId: supplierId,
      target: `supplier-contract:${booking.requestId}:${uuidFrom(`${booking.requestId}:contract`)}`, fileName, on: t.signed + 4, hours: 15,
      uploader: booking.supplier.key === 'torres' ? ids.users.supplier : `supplier:${supplierId}`, uploaderRole: 'supplier',
      bytes: textDocument(ctx, 'SUPPLIER SERVICES AGREEMENT', [
        `Between PMCM Events Inc. and ${booking.supplier.name} (${booking.supplier.contact}).`,
        `Event: ${event.name} on ${isoDay(ctx.scenarioDate, event.days)} at ${event.venue}, ${ctx.start}-${ctx.end}, for about ${event.guests} guests.`,
        `Services (${CATEGORY[booking.category].name}): ${lines.join('; ')}.`,
        `Contract price: PHP ${booking.amount.toLocaleString('en-PH')}, VAT exclusive. Payment: 50% upon confirmation; balance 7 days after the event.`,
        'The supplier arrives at the service entrance at its confirmed ingress time, follows the venue rules and the PMCM floor plan, and clears its equipment by the confirmed egress time.',
        `Signed for ${booking.supplier.name}: ${booking.supplier.contact}`, `Signed for PMCM Events Inc.: ${ctx.pmcm.name}`,
      ]),
    });
    return [file.row, row('commercial.supplier_contract_versions', {
      id: `${booking.requestId}_contract_v1`, event_id: ctx.eventId, request_id: booking.requestId, supplier_id: supplierId, version: 1, stored_object_id: file.id,
      file_name: fileName, mime_type: 'application/pdf', size_bytes: file.sizeBytes, checksum_sha256: file.checksum,
      review_status: accepted ? 'accepted' : 'submitted', reviewed_at: accepted ? at(t.signed + 6, 11) : null, reviewed_by: accepted ? ctx.pmcm.name : null,
      contract_total: booking.amount, quoted_total: booking.amount, uploaded_at: at(t.signed + 4, 15), created_at: at(t.signed + 4, 15),
    })];
  });
}

function clientDocumentRows(ctx) {
  const { event, state, t, ids } = ctx;
  if (!state.signed) return [];
  const documents = [
    ['program_flow', `${event.name} program flow.pdf`, `${event.name.toUpperCase()} - PROGRAM FLOW`, programFor(ctx).map((segment) => `${segment.time}  ${segment.title} (${segment.location})`)],
    ['brand_guide', `${event.company} brand guide.pdf`, `${event.company.toUpperCase()} - BRAND GUIDE FOR EVENTS`, [
      `Theme: ${event.mood ?? 'Modern and elegant'}.`, `Use the ${event.company} logo on a light background with clear space on every side; never stretch or recolour it.`,
      'Stage backdrop, LED loops and the photo wall carry the logo and the event name. Signage uses the brand typeface in sentence case.',
    ]],
  ];
  return documents.map(([key, fileName, title, paragraphs], index) => storedFile(ctx, {
    key: `client_${key}`, usage: 'client_document', owner: 'event', ownerId: ctx.eventId, target: `client-upload:${ctx.eventId}:${uuidFrom(`${ctx.eventId}:${key}`)}`,
    fileName, bytes: textDocument(ctx, title, paragraphs), uploader: ids.users.client, uploaderRole: 'client', on: t.signed + 2 + index, hours: 11,
  }).row);
}

// ---------------------------------------------------------------------------------------------------------------
// Floor plans. The client sends layout ideas once the briefing is in; PMCM's official plan needs the signed conforme,
// then goes draft → client review → approved. Each step moves the event's floor plan status as the workflow does.

/** Days on which each floor plan step happened, and the event status and projection version they leave. */
function floorplanPlan(ctx) {
  const { event, state, t } = ctx;
  if (event.stage === 'inquiry') return { status: 'not_started', version: 0 };
  const preference = state.briefingSubmitted && event.step !== 'briefing_submitted' ? t.briefing + 3 : null;
  const official = state.signed ? t.signed + 3 : null;
  const submitted = official == null || event.step === 'deposit_due' ? null : event.step === 'payment_reported' ? -2 : t.signed + 10;
  const approved = submitted == null || event.step === 'payment_reported' ? null : t.signed + 13;
  const status = approved != null ? 'approved' : submitted != null ? 'in_review' : official != null ? 'pmcm_draft' : preference != null ? 'client_submitted' : 'not_started';
  const version = [preference, official, submitted, approved].filter((value) => value != null).length;
  return { preference, official, submitted, approved, status, version };
}

/** An instant relative to the scenario date, as the ISO text a snapshot stores. */
function isoAt(scenarioDate, days, hours = 0) {
  return new Date(Date.parse(`${scenarioDate}T00:00:00+08:00`) + (days * 24 + hours) * 3_600_000).toISOString();
}

function floorplanRows(ctx) {
  const { event, ids } = ctx;
  const plan = floorplanPlan(ctx);
  const rows = [];
  if (plan.preference != null) {
    const name = `${event.name} layout ideas`;
    const layout = preferenceLayout({ name, guests: event.guests });
    rows.push(
      row('floorplan.floor_plans', { id: `${ctx.prefix}_plan_pref`, name, venue: event.venue, width: layout.width, height: layout.height, grid_size: 1, pax: event.guests, owner_id: ids.users.client, event_id: ctx.eventId, scene: json(layout.scene), scene_format: layout.scene.format, updated_at: at(plan.preference, 14) }),
      row('floorplan.floor_plan_drafts', {
        id: `${ctx.prefix}_fpd_pref`, event_id: ctx.eventId, floor_plan_id: `${ctx.prefix}_plan_pref`, name, status: 'client_submitted', is_active: false,
        source_type: 'client_preference', created_by_role: 'client', submitted_at: at(plan.preference, 14), created_at: at(plan.preference, 14), updated_at: at(plan.preference, 14),
        client_preference: json({
          seatingStyle: 'Round tables of 10', stagePreference: 'Center stage facing the main doors, with the LED wall behind it',
          flowNotes: 'Guests register at the doors, pass the photo wall, then go to their tables. Keep the buffet away from the stage.',
          guestCount: event.guests, constraints: ['Clear sightline to the stage from every table', 'Wheelchair access from the entrance to the front tables'],
          notes: 'VIP tables in the front row, nearest the stage.',
        }),
      }),
    );
  }
  if (plan.official == null) return rows;

  const planId = `${ctx.prefix}_plan_official`;
  const draftId = `${ctx.prefix}_fpd_official`;
  const name = `${event.name} official layout`;
  const supplierOf = (category) => { const booking = ctx.booked.find((item) => item.category === category); return booking ? ids.suppliers[booking.supplier.key] : undefined; };
  const seating = plan.approved == null ? [] : Object.values(Object.groupBy(roster(ctx), (guest) => guest.table)).map((guests) => ({ number: guests[0].table, guestIds: guests.map((guest) => guest.id) }));
  const layout = officialLayout({ name, guests: event.guests, suppliers: { stage: supplierOf('lights'), catering: supplierOf('catering'), registration: supplierOf('registration') }, seating });
  const savedOn = plan.submitted ?? plan.official;
  const snapshot = planSnapshot({ id: planId, name, venue: event.venue, width: layout.width, height: layout.height, pax: event.guests, scene: layout.scene, updatedAt: isoAt(ctx.scenarioDate, savedOn, 15) });
  rows.push(
    row('floorplan.floor_plans', { id: planId, name, venue: event.venue, width: layout.width, height: layout.height, grid_size: 1, pax: event.guests, owner_id: ids.users.pmcm, event_id: ctx.eventId, scene: json(layout.scene), scene_format: layout.scene.format, updated_at: at(savedOn, 15) }),
    row('floorplan.floor_plan_drafts', {
      id: draftId, event_id: ctx.eventId, floor_plan_id: planId, name, status: plan.status, is_active: plan.approved != null, source_type: 'blank', created_by_role: 'pmcm-admin',
      submitted_snapshot: plan.submitted != null ? json(snapshot) : null, submitted_snapshot_at: plan.submitted != null ? at(plan.submitted, 16) : null, submitted_at: plan.submitted != null ? at(plan.submitted, 16) : null,
      approved_snapshot: plan.approved != null ? json(snapshot) : null, approved_snapshot_at: plan.approved != null ? at(plan.approved, 11) : null,
      approved_at: plan.approved != null ? at(plan.approved, 11) : null, reviewed_at: plan.approved != null ? at(plan.approved, 11) : null,
      created_at: at(plan.official, 10), updated_at: at(plan.approved ?? plan.submitted ?? plan.official, 16),
    }),
    row('floorplan.floor_plan_projection_clocks', { event_id: ctx.eventId, version: plan.version, updated_at: at(plan.approved ?? plan.submitted ?? plan.official, 16) }, 'event_id'),
  );
  if (plan.submitted != null) rows.push(row('floorplan.floor_plan_snapshot_versions', { id: `${draftId}_submitted_1`, event_id: ctx.eventId, draft_id: draftId, round: 1, snapshot_type: 'submitted', snapshot: json(snapshot), created_by_role: 'pmcm-admin', created_at: at(plan.submitted, 16) }));
  if (plan.approved != null) {
    const hash = snapshotHash(snapshot);
    const comment = 'Looks good. Approved.';
    rows.push(
      row('floorplan.client_decisions', {
        id: `${draftId}_client_approve`, event_id: ctx.eventId, draft_id: draftId, snapshot_hash: hash, action: 'approve', comment, actor_id: ids.users.client, actor_email: ctx.client.email,
        idempotency_key: `floorplan-client:${draftId}:${hash}:${ids.users.client}`, payload_hash: snapshotHash({ eventId: ctx.eventId, draftId, snapshotHash: hash, action: 'approve', comment }), created_at: at(plan.approved - 1, 18),
      }),
      row('floorplan.floor_plan_snapshot_versions', { id: `${draftId}_approved_1`, event_id: ctx.eventId, draft_id: draftId, round: 1, snapshot_type: 'approved', snapshot: json(snapshot), created_by_role: 'pmcm-admin', created_at: at(plan.approved, 11) }),
    );
  }
  return rows;
}

function reviewItemRows(ctx) {
  const { event, t, state } = ctx;
  if (!state.proposalIssued) return [];
  const items = [
    { id: `${ctx.prefix}_review_venue`, kind: 'venue', title: event.venue, summary: `Fits ${event.guests} guests in rounds of 10 with a 24 x 16 ft stage and a separate registration foyer.`, budget_range: event.budgetRange },
    { id: `${ctx.prefix}_review_styling`, kind: 'styling', title: event.mood ?? 'Event styling', summary: 'Mood board with stage backdrop, entrance arch, centerpieces and lighting colors.' },
  ];
  const rows = items.map((item) => row('commercial.client_review_items', { ...item, event_id: ctx.eventId, version: 1, status: 'published', created_by: ctx.ids.users.pmcm, published_at: at(t.proposal, 11), updated_at: at(t.proposal, 11) }));
  // The client approved the venue and styling with the proposal; the decision is recorded as the review service records it.
  if (state.approved) {
    const actorId = ctx.ids.users.client;
    rows.push(...items.map((item) => {
      const decision = { itemId: item.id, itemVersion: 1, action: 'approve', comment: '', budgetExpectation: null };
      return row('commercial.client_review_decisions', {
        id: `${item.id}_decision`, event_id: ctx.eventId, item_id: item.id, item_version: 1, action: 'approve', comment: '',
        payload: json({ kind: item.kind, title: item.title, version: 1, budgetExpectation: null }), actor_id: actorId, actor_email: ctx.client.email,
        idempotency_key: `client-review:${item.id}:1:${actorId}`, payload_hash: hash(JSON.stringify(decision)), created_at: at(t.review, 15),
      });
    }));
  }
  return rows;
}

/** Quote requests and quotes per supplier category; lights and sound goes to two suppliers who compete. */
function supplierRows(ctx) {
  const { event, t, state, ids } = ctx;
  if (!state.quotesRequested) return { rows: [], booked: [] };
  const rows = [];
  const booked = [];
  for (const entry of event.packages.filter((item) => item.category)) {
    const subtotal = entry.items.reduce((sum, line) => sum + line.amount * line.quantity, 0);
    const candidates = entry.category === 'lights' ? [SUPPLIER.torres, SUPPLIER.luzon] : [supplierFor(event, entry.category)];
    const winner = supplierFor(event, entry.category);
    for (const supplier of candidates) {
      const requestId = `${ctx.prefix}_rq_${supplier.key}`;
      const quoteId = `${ctx.prefix}_quote_${supplier.key}`;
      // Suppliers price each job on its own: their share of PMCM's line varies from event to event.
      const share = supplier.key === 'luzon' ? 0.8 + (event.index % 4) * 0.02 : supplier.key === 'torres' ? 0.74 + (event.index % 5) * 0.02 : 0.76 + (event.index % 3) * 0.03;
      const amount = roundTo(subtotal * share, 500);
      // The supplier account still has to quote while PMCM drafts the proposal; everyone else has quoted.
      const quoted = state.quotesSelected || !(supplier.key === 'torres' && ['briefing_submitted', 'proposal_draft'].includes(event.step));
      // PMCM selects the quotes it prices the proposal from; the supplier confirms the booking once the client signs.
      const selected = state.quotesSelected && supplier.key === winner.key;
      const lost = state.quotesSelected && supplier.key !== winner.key;
      const booking = selected && state.signed;
      const confirmed = selected && state.planning >= 1;
      const confidential = entry.category === 'lights';
      const readiness = selected && state.planning >= 3;
      const eventDay = selected && state.onsite ? eventDayStatus(ctx, supplier) : null;
      rows.push(row('commercial.quote_requests', {
        id: requestId, event_id: ctx.eventId, supplier_id: ids.suppliers[supplier.key], category_id: ids.categories[entry.category],
        supplier_name: supplier.name, category: CATEGORY[entry.category].name,
        // A confidential bid keeps the client and venue from the supplier until it is selected.
        message: confidential
          ? `Please quote ${CATEGORY[entry.category].name.toLowerCase()} for a ${event.guests}-guest ${event.type.toLowerCase()}. Program runs ${ctx.start}–${ctx.end}. PMCM shares the client and venue with the selected supplier.`
          : `Please quote ${CATEGORY[entry.category].name.toLowerCase()} for ${event.name}, ${event.guests} guests at ${event.venue}. Program runs ${ctx.start}–${ctx.end}.`,
        due_date: at(state.quotesSelected ? t.quotes + 5 : Math.max(t.quotes + 5, 3), 17), confidential_bid: confidential,
        status: selected ? 'selected' : lost ? 'closed' : quoted ? 'submitted' : 'open',
        assignment_status: booking ? (confirmed ? 'confirmed' : 'pending_confirmation') : null, assignment_confirmed_at: confirmed ? at(t.signed + 2, 10) : null,
        readiness_status: readiness ? 'confirmed' : 'not_requested',
        readiness_confirmed_at: readiness ? at(Math.min(event.days - 3, -1), 16) : null,
        readiness_notes: readiness ? 'Crew list, truck plates and power requirements sent to the venue.' : null,
        event_day_status: eventDay?.status ?? 'not_started', event_day_status_at: eventDay?.at ?? null, event_day_notes: eventDay?.note ?? null,
        event_day_verification_status: eventDay && ctx.state.ended ? 'verified' : null,
        created_at: at(t.quotes, 10),
      }));
      if (!quoted) continue;
      rows.push(row('commercial.quotes', {
        id: quoteId, event_id: ctx.eventId, request_id: requestId, supplier_id: ids.suppliers[supplier.key], category_id: ids.categories[entry.category],
        supplier_name: supplier.name, category: CATEGORY[entry.category].name, amount,
        inclusions: json(entry.items.map((line) => line.description)), payment_terms: '50% upon confirmation; balance 7 days after the event',
        notes: supplier.key === 'torres' ? 'Includes a backup console and two technicians on standby.' : 'Rates valid for 30 days.',
        status: selected ? 'selected' : lost ? 'not_selected' : 'received', revision_number: 1,
        selected_at: selected ? at(t.proposal - 1, 15) : null, locked_at: selected ? at(t.proposal - 1, 15) : null,
        created_at: at(t.quotes + 2, 14), updated_at: at(selected || lost ? t.proposal - 1 : t.quotes + 2, 15),
      }));
      if (selected) booked.push({ supplier, requestId, quoteId, amount, category: entry.category });
    }
  }
  return { rows, booked };
}

function eventDayStatus(ctx, supplier) {
  if (ctx.state.ended) return { status: 'done_leaving', at: at(ctx.event.days, hour(ctx.end) + 1), note: 'Egress complete; venue signed off.' };
  if (ctx.event.step === 'supplier_late' && supplier.key === 'torres') return { status: 'not_started', at: null, note: null };
  if (ctx.event.step === 'wrapping_up') return { status: 'done_leaving', at: ago(20), note: 'Packing out through the service dock.' };
  if (ctx.event.step === 'registration_open') return { status: 'arrived', at: ago(110), note: 'Crew on site; setting up.' };
  return { status: 'set_up_ready', at: ago(95), note: 'Set up and sound-checked.' };
}

function proposalRows(ctx) {
  const { event, t, state } = ctx;
  const draft = event.step === 'proposal_draft';
  if (!draft && !state.proposalIssued) return [];
  const estimate = (id, lines, status) => [
    row('commercial.cost_estimates', { id, event_id: ctx.eventId, budget_amount: budgetTop(event), total_amount: lines.reduce((sum, line) => sum + line.total, 0), status, notes: 'Supplier quotes plus PMCM management; amounts before VAT.', created_at: at(t.proposal - 2, 10), updated_at: at(draft ? -1 : t.proposal, 10) }),
    ...lines.map((line, index) => row('commercial.cost_estimate_lines', { id: `${id}_line_${index + 1}`, estimate_id: id, category: line.category, description: line.description, quantity: line.quantity, unit_amount: line.unit, total_amount: line.total, position: index })),
  ];
  const linesA = packageLines(event);
  const rows = estimate(`${ctx.prefix}_estimate_a`, linesA, draft ? 'draft' : 'ready');
  if (draft) return rows;
  const linesB = event.optionB ? packageLines(event, event.optionB) : null;
  if (linesB) rows.push(...estimate(`${ctx.prefix}_estimate_b`, linesB, 'ready'));
  const totalA = linesA.reduce((sum, line) => sum + line.total, 0);
  const versionId = `${ctx.prefix}_proposal_v1`;
  const title = `${event.name} event proposal`;
  const summary = `Full event management for ${event.guests} guests at ${event.venue}: ${event.mood ?? 'styling'}, production, catering and on-site coordination.`;
  const revisionNote = event.step === 'revision_requested' ? event.revisionNote : null;
  rows.push(row('commercial.proposal_versions', {
    id: versionId, event_id: ctx.eventId, cost_estimate_id: `${ctx.prefix}_estimate_a`, version_number: 1,
    title, summary, total_amount: totalA, status: 'issued', issued_at: at(t.proposal, 11), created_at: at(t.proposal, 11),
    alternative_cost_estimate_id: linesB ? `${ctx.prefix}_estimate_b` : null, alternative_total_amount: linesB ? linesB.reduce((sum, line) => sum + line.total, 0) : null,
    revision_note: revisionNote, approved_option: state.approved ? state.option ?? 'A' : null,
  }));
  // The client copy the app stores when it issues the version, and the proposal document the client reviews.
  const packages = [linesA, linesB].filter(Boolean).map((lines) => proposalPackage(lines.map((line) => ({ category: line.category, description: line.description, quantity: line.quantity, totalAmount: line.total }))));
  const pdf = ctx.pdf.proposal({ eventName: event.name, versionNumber: 1, title, summary, revisionNote: revisionNote ?? '', packages, issuedAt: new Date(isoAt(ctx.scenarioDate, t.proposal, 11)) });
  const file = storedFile(ctx, { key: 'proposal_v1', usage: 'event_deliverable', owner: 'proposal_version', ownerId: versionId, target: `proposal-version:${versionId}`, fileName: 'proposal-v1.pdf', bytes: pdf, uploader: ctx.ids.users.pmcm, uploaderRole: 'pmcm-admin', on: t.proposal, hours: 11 });
  rows.push(file.row, row('event_lifecycle.documents', {
    id: `${ctx.prefix}_doc_proposal_v1`, event_id: ctx.eventId, type: 'proposal', file_name: `Proposal v1 - ${title}.pdf`, status: 'issued', mime_type: 'application/pdf',
    size_bytes: file.sizeBytes, generated_file_name: 'proposal-v1.pdf', validation_status: 'accepted', storage_bucket: 'document-vault', storage_key: file.providerKey,
    uploaded_by_role: 'pmcm-admin', uploaded_at: at(t.proposal, 11),
  }));
  return rows;
}

const budgetTop = (event) => Number((event.budgetRange.split('–')[1] ?? event.budgetRange).replace(/[^0-9]/g, '')) || 1_000_000;

/** The conforme in PMCM's format, built and hashed exactly as the app does. */
function conformeDocument(ctx, version, issuedDays) {
  const { event, state } = ctx;
  const categories = [];
  for (const line of state.lines) {
    const existing = categories.find((category) => category.category === line.category);
    const entry = existing ?? { category: line.category, subtotal: 0, items: [] };
    entry.subtotal += line.total;
    entry.items.push({ description: line.description, quantity: line.quantity });
    if (!existing) categories.push(entry);
  }
  const issuedOn = isoDay(ctx.scenarioDate, issuedDays);
  return buildConformeQuotation({
    number: conformeNumber(ctx.inquiryId, issuedOn), version, issuedOn,
    client: { companyName: event.company, contactName: ctx.client.name, email: ctx.client.email },
    event: { name: event.name, date: isoDay(ctx.scenarioDate, event.days), venue: event.venue },
    proposal: { versionNumber: 1, title: `${event.name} event proposal`, option: event.optionB ? state.option ?? 'A' : null },
    categories, payTo: PAY_TO,
  }, { vatEnabled: true, notes: ['Crew meals (breakfast, lunch and dinner) are provided by the client, or refunded after the event at PHP 200 per pack.'] });
}

function conformeRows(ctx) {
  const { event, t, state, ids } = ctx;
  if (t.conformeSent == null) return [];
  const versions = event.step === 'conforme_resent' ? [{ version: 1, sent: t.firstConformeSent, status: 'superseded' }, { version: 2, sent: t.conformeSent, status: 'awaiting_client' }]
    : [{ version: 1, sent: t.conformeSent, status: state.signed ? 'completed' : 'awaiting_client' }];
  return versions.flatMap(({ version, sent, status }) => {
    const document = conformeDocument(ctx, version, sent);
    const content = canonicalJson(document);
    const template = canonicalJson({ vatEnabled: true, notes: document.notes });
    const executionId = `${ctx.prefix}_conforme_v${version}`;
    const rows = [
      row('event_lifecycle.conforme_executions', {
        id: executionId, inquiry_id: ctx.inquiryId, event_id: status === 'completed' ? ctx.eventId : null, template_version: version,
        template_content: template, template_sha256: sha256(template), document: json(document), document_content: content, document_sha256: sha256(content),
        status, created_at: at(sent, 11), completed_at: status === 'completed' ? at(t.signed, 15) : null,
      }),
      row('event_lifecycle.conforme_signatures', {
        id: `${executionId}_pmcm`, execution_id: executionId, actor_id: ids.users.pmcm, actor_role: 'pmcm', actor_name: ctx.pmcm.name, actor_email: ctx.pmcm.email,
        consent_text_version: 'SHOWCASE-SEED-ONLY-v1', consent_text: 'Showcase seed record only; this is not a legal signature.',
        mark: json({ kind: 'typed', name: ctx.pmcm.name }), title: 'Events Director', phone: '+63 917 555 0100', signed_at: at(sent, 11),
      }),
    ];
    if (status === 'completed') rows.push(row('event_lifecycle.conforme_signatures', {
      id: `${executionId}_client`, execution_id: executionId, actor_id: ids.users.client, actor_role: 'client', actor_name: ctx.client.name, actor_email: ctx.client.email,
      consent_text_version: 'SHOWCASE-SEED-ONLY-v1', consent_text: 'Showcase seed record only; this is not a legal signature or client consent.',
      mark: json({ kind: 'typed', name: ctx.client.name }), title: 'Head of Corporate Events', company_address: `${event.company}, Makati City`, signed_at: at(t.signed, 15),
    }));
    return rows;
  });
}

/** How much of each client milestone is paid, by step. */
function paidShares(ctx) {
  const step = ctx.event.step;
  const deposit = ['deposit_due', 'payment_reported'].includes(step) ? 0 : 1;
  let balance = 0;
  if (ctx.state.onsite && !ctx.state.ended) balance = step === 'urgent_issue' ? 0.5 : 1;
  if (ctx.state.ended) balance = step === 'balance_overdue' ? 0.4 : 1;
  if (step === 'final_week') balance = 0.5;
  return { deposit, balance };
}

function billingRows(ctx) {
  const { event, t, state, ids } = ctx;
  if (!state.signed) return [];
  const deposit = Math.round(state.total / 2);
  const schedule = [
    { key: 'deposit', label: 'Downpayment (50%)', amount: deposit, due: t.depositDue },
    { key: 'balance', label: 'Balance', amount: state.total - deposit, due: t.balanceDue },
  ];
  const lineItems = [
    { label: `${event.name} event proposal${state.option ? ` (Option ${state.option})` : ''}`, amount: state.subtotal },
    { label: '12% VAT', amount: state.vatAmount },
  ];
  const methods = PAY_TO;
  const sourceId = `${ctx.prefix}_billing_source`;
  const statementId = `${ctx.prefix}_statement`;
  const paymentSchedule = schedule.map((item) => ({ label: item.label, percentage: 50, amount: item.amount, dueDate: isoDay(ctx.scenarioDate, item.due) }));
  // The statement PDF the app renders and stores when it generates the statement, and its document-vault record.
  const number = `SHW-${String(ctx.event.index + 1).padStart(3, '0')}`;
  const pdf = ctx.pdf.statement({
    number, issuedOn: isoAt(ctx.scenarioDate, t.signed, 16), clientName: ctx.client.name, clientContact: ctx.client.email, eventName: event.name,
    eventDate: isoDay(ctx.scenarioDate, event.days), lineItems, schedule: paymentSchedule, methods, total: state.total,
  });
  const file = storedFile(ctx, { key: 'statement', usage: 'event_deliverable', owner: 'billing_statement', ownerId: statementId, target: `billing-statement:${sourceId}`, fileName: `${number}.pdf`, bytes: pdf, uploader: ids.users.pmcm, uploaderRole: 'pmcm-admin', on: t.signed, hours: 16 });
  const documentId = `${ctx.prefix}_doc_statement`;
  const rows = [
    file.row,
    row('event_lifecycle.documents', {
      id: documentId, event_id: ctx.eventId, type: 'billing_statement', file_name: `${number}.pdf`, status: 'stored', mime_type: 'application/pdf', size_bytes: file.sizeBytes,
      generated_file_name: `${number}.pdf`, validation_status: 'accepted', storage_bucket: 'document-vault', storage_key: file.providerKey, uploaded_by_role: 'pmcm-admin', uploaded_at: at(t.signed, 16),
    }),
    row('commercial.billing_sources', {
      id: sourceId, event_id: ctx.eventId, source_type: 'approved_conforme', source_label: `Signed conforme · proposal v1${state.option ? ` (Option ${state.option})` : ''}`,
      line_items: json(lineItems), payment_schedule: json(paymentSchedule), payment_methods: json(methods), total_amount: state.total, status: 'approved',
      approved_at: at(t.signed, 16), approved_by: 'P.R.I.S.M billing', approval_notes: 'Issued automatically from the signed conforme amounts', payment_terms_policy_state: 'standard',
      created_at: at(t.signed, 16), updated_at: at(t.signed, 16),
    }),
    row('commercial.billing_statements', {
      id: statementId, event_id: ctx.eventId, source_id: sourceId, number,
      client_name: ctx.client.name, client_contact: ctx.client.email, event_name: event.name, event_date: day(event.days),
      line_items: json(lineItems), payment_schedule: json(paymentSchedule), payment_methods: json(methods), total_amount: state.total,
      document_id: documentId, storage_key: file.providerKey, storage_object_id: file.id,
      storage_state: 'stored', status: 'issued', generated_at: at(t.signed, 16), sent_at: at(t.statement, 10),
    }),
  ];
  const shares = paidShares(ctx);
  schedule.forEach((item, index) => {
    const paid = Math.round(item.amount * shares[item.key]);
    const milestoneId = `${ctx.prefix}_milestone_${item.key}`;
    rows.push(row('commercial.payment_milestones', {
      id: milestoneId, event_id: ctx.eventId, statement_id: statementId, label: item.label, percentage: 50, amount: item.amount, amount_paid: paid,
      remaining_balance: item.amount - paid, due_date: day(item.due), status: paid === item.amount ? 'paid' : paid > 0 ? 'partially_paid' : 'pending', created_at: at(t.signed, 16),
    }));
    if (paid > 0) {
      const paidOn = Math.min(item.due - 1, ctx.state.ended ? event.days + 10 : -1);
      const method = ['Bank Transfer', 'GCash', 'Cheque'][(ctx.event.index + index) % 3];
      const reference = `${method === 'GCash' ? 'GC' : method === 'Cheque' ? 'CHK' : 'BPI'}-${ctx.event.index + 1}${index + 1}-${String(paid).slice(0, 4)}`;
      const receiptId = `${ctx.prefix}_receipt_${item.key}`;
      rows.push(row('commercial.payment_receipts', {
        id: receiptId, event_id: ctx.eventId, amount: paid, received_date: day(paidOn), method, reference_number: reference, reference_key: reference.toLowerCase().replace(/[^a-z0-9]/g, '') + ctx.prefix.slice(-6),
        payer_name: event.company, notes: '', status: 'verified', source: 'pmcm', intended_milestone_id: milestoneId,
        verified_at: at(paidOn + 1, 10), verified_by: ctx.pmcm.name, verification_notes: 'Matched the bank statement line.', recorded_by: ctx.pmcm.name, recorded_by_id: ids.users.pmcm,
        created_at: at(paidOn, 15), updated_at: at(paidOn + 1, 10),
      }));
      rows.push(row('commercial.payment_records', {
        id: `${ctx.prefix}_payment_${item.key}`, event_id: ctx.eventId, milestone_id: milestoneId, amount_received: paid, payment_date: day(paidOn),
        payment_method: method, reference_number: reference, receipt_id: receiptId, recorded_by: ctx.pmcm.name, recorded_at: at(paidOn + 1, 10),
      }));
    }
  });
  if (event.step === 'payment_reported') {
    const receiptId = `${ctx.prefix}_receipt_reported`;
    // The client's proof: the bank's confirmation, which only PMCM can open.
    const proof = storedFile(ctx, {
      key: 'payment_proof', usage: 'payment_receipt_evidence', owner: 'payment_receipt', ownerId: receiptId, target: paymentReceiptEvidenceTarget(receiptId, uuidFrom(`${receiptId}:proof`)),
      fileName: 'BDO online banking confirmation.pdf', uploader: ids.users.client, uploaderRole: 'client', on: -1, hours: 14,
      bytes: textDocument(ctx, 'BDO ONLINE BANKING - TRANSFER CONFIRMATION', [
        `Reference number: BDO-OL-7730241`, `Date: ${isoDay(ctx.scenarioDate, -1)}`, `From: ${event.company}`, 'To: PMCM Events Inc. · BPI 0123-4567-89',
        `Amount: PHP ${deposit.toLocaleString('en-PH')}`, `Purpose: Downpayment (50%) for ${event.name}`, 'Status: Successful',
      ]),
    });
    rows.push(proof.row, row('commercial.payment_receipts', {
      id: receiptId, event_id: ctx.eventId, amount: deposit, received_date: day(-1), method: 'Bank Transfer',
      reference_number: 'BDO-OL-7730241', payer_name: event.company, notes: 'Paid through BDO online banking.', status: 'recorded', source: 'client',
      intended_milestone_id: `${ctx.prefix}_milestone_deposit`, recorded_by: ctx.client.name, recorded_by_id: ids.users.client, evidence_object_id: proof.id,
      created_at: at(-1, 14), updated_at: at(-1, 14),
    }));
  }
  if (event.step === 'balance_overdue') rows.push(row('commercial.billing_disputes', {
    id: `${ctx.prefix}_dispute`, event_id: ctx.eventId, statement_id: statementId, milestone_id: `${ctx.prefix}_milestone_balance`, amount: 45_000,
    reason: 'The second LED wall was not set up for the awards segment, so we should not pay for it.', severity: 'amount_discrepancy', status: 'open',
    raised_by: ctx.client.name, idempotency_key: `${ctx.prefix}-dispute`, payload_hash: hash(`${ctx.prefix}-dispute`), created_at: at(event.days + 9, 10),
  }));
  return rows;
}

/** Supplier payables: half on confirmation, half after the event; released as the event moves on. */
function payableRows(ctx, booked) {
  const { event, t, state, ids } = ctx;
  if (state.planning < 2) return [];
  return booked.flatMap((booking) => {
    const half = Math.round(booking.amount / 2);
    const parts = [
      { key: 'deposit', label: `${CATEGORY[booking.category].name} deposit`, amount: half, due: t.signed + 10, released: true },
      { key: 'balance', label: `${CATEGORY[booking.category].name} balance`, amount: booking.amount - half, due: event.days + 7,
        released: ['closeout_complete', 'archived'].includes(event.step) || (event.step === 'balance_overdue' && booking.supplier.key !== 'torres') },
    ];
    return parts.flatMap((part) => {
      const milestoneId = `${ctx.prefix}_payable_${booking.supplier.key}_${part.key}`;
      const rows = [row('commercial.supplier_payable_milestones', {
        id: milestoneId, event_id: ctx.eventId, request_id: booking.requestId, quote_id: booking.quoteId, supplier_id: ids.suppliers[booking.supplier.key],
        label: part.label, amount: part.amount, due_date: day(part.due), status: part.released ? 'released' : 'scheduled', created_by: ids.users.pmcm,
        created_at: at(t.signed + 3, 10), updated_at: at(part.released ? Math.min(part.due, -1) : t.signed + 3, 10),
      })];
      if (part.released) rows.push(row('commercial.supplier_payout_records', {
        id: `${milestoneId}_release`, event_id: ctx.eventId, milestone_id: milestoneId, request_id: booking.requestId, quote_id: booking.quoteId, supplier_id: ids.suppliers[booking.supplier.key],
        kind: 'release', amount: part.amount, payment_date: day(Math.min(part.due, -1)), method: 'Bank Transfer', reference_number: `PMCM-OUT-${ctx.event.index + 1}-${booking.supplier.key.toUpperCase()}-${part.key === 'deposit' ? 1 : 2}`,
        notes: 'Released by PMCM finance.', recorded_by: ctx.pmcm.name, recorded_at: at(Math.min(part.due, -1), 15),
      }));
      return rows;
    });
  });
}

function supplierWorkRows(ctx, booked) {
  const { event, t, state, ids } = ctx;
  if (state.planning < 2) return [];
  const rows = [];
  for (const booking of booked) {
    const acknowledged = state.planning >= 3;
    rows.push(row('commercial.supplier_schedules', {
      id: `${ctx.prefix}_schedule_${booking.supplier.key}`, event_id: ctx.eventId, request_id: booking.requestId,
      ingress_at: at(event.days, hour(ctx.start) - 3), egress_at: at(event.days, hour(ctx.end) + 1), location: `${event.venue} service entrance`,
      notes: 'Ingress through the loading dock; register truck plates with the venue 48 hours ahead.', status: acknowledged ? 'acknowledged' : 'planned',
      revision: 1, acknowledged_at: acknowledged ? at(t.signed + 5, 11) : null, acknowledged_by: acknowledged ? booking.supplier.name : null, acknowledged_revision: acknowledged ? 1 : null,
      created_at: at(t.signed + 4, 10), updated_at: at(acknowledged ? t.signed + 5 : t.signed + 4, 11),
    }));
  }
  const torres = booked.find((booking) => booking.supplier.key === 'torres') ?? booked[0];
  if (torres) {
    const status = event.step === 'suppliers_confirmed' ? 'submitted' : state.planning >= 3 ? 'accepted' : 'open';
    rows.push(row('commercial.supplier_creative_tasks', {
      id: `${ctx.prefix}_creative_${torres.supplier.key}`, event_id: ctx.eventId, request_id: torres.requestId, supplier_id: ids.suppliers[torres.supplier.key],
      title: torres.category === 'lights' ? 'Submit the stage plot and lighting plan' : 'Submit your setup plan',
      brief: 'Show stage, speaker and LED wall positions, power points and the cue list for the main program.', due_at: at(Math.min(event.days - 10, 6), 17),
      status, supplier_progress_note: status === 'open' ? 'Drafting the plot after the ocular visit.' : 'Plot v2 with the second LED wall.',
      submission_note: status === 'open' ? null : 'Stage plot v2 attached in Files.', submission_version: status === 'open' ? null : 2, submitted_at: status === 'open' ? null : at(t.signed + 9, 15),
      reviewed_at: status === 'accepted' ? at(t.signed + 11, 10) : null, reviewed_by: status === 'accepted' ? ctx.pmcm.name : null, review_note: status === 'accepted' ? 'Approved; matches the venue power plan.' : null,
      created_by: ids.users.pmcm, created_at: at(t.signed + 4, 10), updated_at: at(t.signed + (status === 'open' ? 4 : 11), 10),
    }));
  }
  return rows;
}

function coordinatorRows(ctx) {
  const { event, t, state, ids } = ctx;
  if (state.planning < 0) return [];
  const rows = ctx.crew.map(({ key, role, name }) => {
    const pending = key === ctx.lead.key && event.step === 'deposit_due';
    const account = SHOWCASE_COORDINATORS.find((item) => item.key === key).account;
    return row('operations.coordinator_assignments', {
      id: `${ctx.prefix}_crew_${key}`, event_id: ctx.eventId, coordinator_id: ids.coordinators[key], coordinator_name: name, role,
      status: pending ? 'pending_acknowledgement' : 'acknowledged', event_date: day(event.days),
      attendance_status: state.onsite ? 'present' : 'pending', attendance_marked_at: state.onsite ? (state.ended ? at(event.days, hour(ctx.start) - 2) : ago(180)) : null,
      acknowledged_at: pending ? null : at(t.signed + 2, 13), acknowledged_by: pending ? null : account ? ids.users[account] : ids.coordinators[key],
      acknowledgement_reason: pending ? null : 'Confirmed availability for the event date.', created_at: at(t.signed + 1, 10),
    });
  });
  // The coverage PMCM asks for is the team the event has: smaller events run without an ingress assistant.
  const coverage = { 'General Coordinator': ['event-day', 'vendor-coordination'], 'Registration Staff': ['guest-check-in'], 'Ingress and Egress Assistant': ['logistics'] };
  rows.push(...ctx.crew.map(({ role }, index) => row('operations.event_coverage_requirements', {
    id: `${ctx.prefix}_coverage_${index + 1}`, event_id: ctx.eventId, role, required: 1, required_skills: coverage[role], created_by: ids.users.pmcm, updated_by: ids.users.pmcm, updated_at: at(t.signed + 1, 10),
  })));
  if (state.onsite) rows.push(row('live_ops.event_operator_designations', { id: `${ctx.prefix}_operator`, event_id: ctx.eventId, coordinator_id: ids.coordinators[ctx.lead.key], designated_by: ids.users.pmcm, designated_at: at(event.days - 2, 10) }));
  return rows;
}

/** Each onsite event has its own team; HIMAP has the coordinator account's team; the rest take teams A to C in turn. */
const ONSITE_TEAMS = { 'ons-issue': 'A', 'ons-late': 'B', 'ons-program': 'C', 'ons-registration': 'D', 'ons-wrapping': 'E' };
function crewFor(event) {
  const team = ONSITE_TEAMS[event.key] ?? (event.featured ? 'A' : ['A', 'B', 'C'][event.index % 3]);
  return SHOWCASE_TEAMS[team].map(([key, role]) => ({ key, role, name: SHOWCASE_COORDINATORS.find((item) => item.key === key).name }));
}

/** The imported guest list, from the invitations step on: four guests per table, tables numbered from the stage. */
function roster(ctx) {
  if (ctx.state.planning < 3) return [];
  const count = 12 + (ctx.event.index % 4) * 2;
  return Array.from({ length: count }, (_, index) => ({ id: `${ctx.prefix}_guest_${index + 1}`, table: Math.floor(index / 4) + 1 }));
}

function guestRows(ctx) {
  const { event, state, ids } = ctx;
  if (state.planning < 3) return [];
  const count = roster(ctx).length;
  const guests = Array.from({ length: count }, (_, index) => SHOWCASE_GUESTS[(ctx.event.index * 5 + index) % SHOWCASE_GUESTS.length]);
  const checkedIn = state.ended ? count - 2 : !state.onsite ? 0 : { registration_open: 4, program_running: count - 3, urgent_issue: count - 4, supplier_late: 3, wrapping_up: count - 1 }[event.step];
  const rows = [row('operations.registration_platforms', {
    id: `${ctx.prefix}_registration`, event_id: ctx.eventId, platform_type: 'xperto', supplier_id: ids.suppliers.checkpoint,
    expected_pax_min: Math.round(event.guests * 0.85), expected_pax_max: event.guests, status: 'confirmed', setup_requested_at: at(-20 + event.days, 10),
    setup_confirmed_at: at(Math.min(event.days - 5, -1), 10), setup_notes: 'QR check-in at two desks; walk-ins listed by the registration staff.',
    headcount_source: 'roster', imported_headcount: count, imported_at: at(Math.min(event.days - 6, -1), 10), imported_file_name: `${slug(event.key)}-guests.xlsx`,
  })];
  guests.forEach(([name, department, category], index) => {
    const id = `${ctx.prefix}_guest_${index + 1}`;
    const arrived = index < checkedIn;
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@${event.company.toLowerCase().replace(/[^a-z]+/g, '')}.test`;
    rows.push(row('operations.guest_roster_entries', {
      id, event_id: ctx.eventId, source_key: `${event.company.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase()}-${String(index + 1).padStart(4, '0')}`, guest_name: name, normalized_name: name.toLowerCase(), email, company: event.company,
      category, table: `Table ${Math.floor(index / 4) + 1}`, eligibility: 'eligible', verification_status: arrived ? 'verified' : 'pending', source: 'import',
      dietary: index % 5 === 0 ? 'No pork' : index % 7 === 0 ? 'Vegetarian' : null, checked_in_at: arrived ? checkInTime(ctx, index) : null,
      privacy_consent_accepted: arrived, privacy_notice_version: NOTICE, privacy_consent_captured_at: arrived ? checkInTime(ctx, index) : null,
      created_at: at(Math.min(event.days - 6, -1), 10), updated_at: at(Math.min(event.days - 6, -1), 10),
    }));
    if (arrived) rows.push(row('operations.check_ins', {
      id: `${id}_checkin`, event_id: ctx.eventId, roster_entry_id: id, guest_name: name, check_in_mode: index % 3 === 0 ? 'name_search' : 'qr',
      status: 'checked_in', walk_in: false, verification_status: 'verified', privacy_consent_accepted: true, privacy_notice_version: NOTICE,
      privacy_consent_captured_at: checkInTime(ctx, index), checked_in_at: checkInTime(ctx, index),
    }));
  });
  if (state.onsite && event.step !== 'registration_open') rows.push(row('operations.check_ins', {
    id: `${ctx.prefix}_walkin_1`, event_id: ctx.eventId, guest_name: 'Ramon Aguilar', check_in_mode: 'name_search', status: 'checked_in', walk_in: true,
    verification_status: 'verified', privacy_consent_accepted: true, privacy_notice_version: NOTICE, privacy_consent_captured_at: state.ended ? at(event.days, hour(ctx.start) + 1) : ago(40), checked_in_at: state.ended ? at(event.days, hour(ctx.start) + 1) : ago(40),
  }));
  return rows;
}

const checkInTime = (ctx, index) => (ctx.state.ended ? at(ctx.event.days, hour(ctx.start), 5 + index * 3) : ago(130 - index * 6));

function scheduleRows(ctx) {
  const { event, state } = ctx;
  if (state.planning < 3) return [];
  const dayId = `${ctx.prefix}_day`;
  const program = programFor(ctx);
  const rows = [row('live_ops.event_schedule_days', { id: dayId, event_id: ctx.eventId, day_date: dateOnly(event.days), label: 'Main event day' })];
  const progress = !state.onsite ? 0 : state.ended ? program.length : { registration_open: 1, program_running: 3, urgent_issue: 3, supplier_late: 1, wrapping_up: program.length - 1 }[event.step];
  program.forEach((segment, index) => {
    const status = index < progress ? 'done' : index === progress && state.onsite && !state.ended ? 'in_progress' : 'planned';
    rows.push(row('live_ops.event_schedule_segments', {
      id: `${dayId}_segment_${index + 1}`, day_id: dayId, sequence: index + 1, title: segment.title, owner_role: segment.role, location: segment.location,
      planned_start_at: at(event.days, segment.from), planned_end_at: at(event.days, segment.to), status: status === 'planned' ? null : status,
      actual_started_at: status === 'planned' ? null : state.ended ? at(event.days, segment.from, 5) : ago(Math.max(10, (progress - index) * 45 + 10)),
      actual_ended_at: status === 'done' ? (state.ended ? at(event.days, segment.to, 5) : ago(Math.max(5, (progress - index - 1) * 45 + 5))) : null,
    }));
  });
  return rows;
}

function liveOpsRows(ctx) {
  const { event, state, ids } = ctx;
  if (state.planning < 4) return [];
  const doneAll = state.ended;
  const tasks = [
    ['Confirm registration desks and QR scanners', 'Registration Staff', ctx.crew.find((member) => member.role === 'Registration Staff').name, 'high', hour(ctx.start) - 1],
    ['Sound check with the host and band', 'General Coordinator', ctx.lead.name, 'high', hour(ctx.start) - 2],
    ['Brief ushers on seating and VIP tables', 'General Coordinator', ctx.lead.name, 'medium', hour(ctx.start) - 1],
    [`Coordinate ${meal(ctx).toLowerCase()} service timing with catering`, 'General Coordinator', ctx.lead.name, 'medium', hour(ctx.start) + 3],
    ...[ctx.crew.find((member) => member.role === 'Ingress and Egress Assistant') ?? { role: 'General Coordinator', name: ctx.lead.name }]
      .map((member) => ['Supervise egress and venue turnover', member.role, member.name, 'medium', hour(ctx.end) + 1]),
  ];
  const progress = doneAll ? tasks.length : !state.onsite ? 0 : { registration_open: 1, program_running: 3, urgent_issue: 2, supplier_late: 0, wrapping_up: 4 }[event.step];
  const rows = tasks.map(([title, role, owner, priority, dueHour], index) => {
    const blocked = event.step === 'supplier_late' && index === 1;
    const status = blocked ? 'blocked' : index < progress ? 'done' : index === progress && state.onsite && !doneAll ? 'in_progress' : 'open';
    return row('live_ops.event_day_tasks', {
      id: `${ctx.prefix}_task_${index + 1}`, event_id: ctx.eventId, title, assigned_role: role, owner_name: owner, priority, status,
      notes: blocked ? 'Torres Lights and Sound crew not yet on site; sound check cannot start.' : null, due_at: at(event.days, dueHour),
      completed_at: status === 'done' ? (doneAll ? at(event.days, dueHour) : ago(30 + index * 20)) : null,
      blocked_reason: blocked ? 'Supplier late' : null, blocked_at: blocked ? ago(25) : null, blocked_by: blocked ? ctx.lead.name : null,
      sla_status: blocked ? 'overdue' : status === 'done' ? 'resolved' : 'on_track', created_at: at(event.days - 3, 10),
    });
  });
  if (event.step === 'urgent_issue') rows.push(row('live_ops.urgent_issues', {
    id: `${ctx.prefix}_issue`, event_id: ctx.eventId, title: 'Main stage audio dropping out', severity: 'critical', status: 'assigned', affected_area: 'Main stage',
    description: 'Wireless microphones cut out during the opening remarks; the host switched to the wired mic.', owner_role: 'Supplier', owner_name: supplierFor(event, 'lights').name,
    opened_by: ctx.lead.name, sla_due_at: sql("(now() + interval '10 minutes')"), sla_status: 'due_soon', escalation_level: 'pmcm', escalated_at: ago(12), escalated_by: ctx.lead.name,
    escalation_notes: 'PMCM on the floor; backup receiver being swapped in.', created_at: ago(18), updated_at: ago(12),
  }));
  if (event.step === 'supplier_late') rows.push(row('live_ops.urgent_issues', {
    id: `${ctx.prefix}_issue`, event_id: ctx.eventId, title: 'Lights and sound crew not on site', severity: 'high', status: 'open', affected_area: 'Stage',
    description: 'Ingress was set for two hours ago; the truck is stuck in traffic on EDSA.', owner_role: 'General Coordinator', owner_name: ctx.lead.name,
    opened_by: ctx.lead.name, sla_due_at: sql("(now() + interval '20 minutes')"), sla_status: 'due_soon', escalation_level: 'role_lead', created_at: ago(30), updated_at: ago(30),
  }));
  if (state.ended) rows.push(row('live_ops.urgent_issues', {
    id: `${ctx.prefix}_issue`, event_id: ctx.eventId, title: 'Projector input failed during the AVP', severity: 'medium', status: 'resolved', affected_area: 'Main stage',
    description: 'The laptop HDMI output dropped during the opening video.', resolution: 'Switched to the backup laptop within two minutes.', owner_role: 'Supplier', owner_name: supplierFor(event, 'lights').name,
    opened_by: ctx.lead.name, sla_status: 'resolved', resolved_at: at(event.days, hour(ctx.start) + 1, 10), created_at: at(event.days, hour(ctx.start) + 1), updated_at: at(event.days, hour(ctx.start) + 1, 10),
  }));
  return rows;
}

function gameRows(ctx) {
  const { event, state, ids } = ctx;
  if (state.planning < 3) return [];
  const gameId = `${ctx.prefix}_game`;
  const words = [['TPRAY', 'PARTY'], ['GALE', 'GALA'], ['SPEEHC', 'SPEECH'], ['NOTAITVINI', 'INVITATION']];
  return [
    row('event_games.game_definitions', {
      id: gameId, event_id: ctx.eventId, slug: `${slug(event.key).replaceAll('_', '-')}-scramble`, title: `${event.company} Word Scramble`, game_kind: 'word-scramble', entry_mode: 'independent',
      status: state.ended ? 'archived' : 'published', created_by: ids.users.pmcm, updated_by: ids.users.pmcm, published_at: at(Math.min(event.days - 3, -1), 10),
      archived_at: state.ended ? at(event.days + 1, 10) : null, updated_at: at(Math.min(event.days - 3, -1), 10),
    }),
    row('event_games.game_config_versions', {
      id: `${gameId}_v1`, game_definition_id: gameId, event_id: ctx.eventId, version: 1, created_by: ids.users.pmcm,
      config: json({ configuration: { kind: 'word-scramble', rounds: words.map(([scrambledWord, answer], index) => ({ key: `round-${index + 1}`, scrambledWord, answer, points: 100, durationSeconds: 120 })) } }),
    }),
    row('event_games.lobby_slugs', { event_id: ctx.eventId, lobby_slug: sql("replace(gen_random_uuid()::text, '-', '')"), brand_theme: ['prism', 'ocean', 'sunset', 'forest'][ctx.event.index % 4] }, 'event_id'),
  ];
}

/** What clients ask to change once planning is under way; each event takes one in turn. */
const CHANGE_REQUESTS = [
  { title: 'Add a photo booth near the registration area', description: 'Our team would like a branded photo booth with instant prints for the cocktail hour.', category: 'supplier', decision: 'Approved; Lenshouse adds the booth to their package.' },
  { title: 'Ten more guests', description: 'Ten more guests confirmed from our regional offices; one more table, please.', category: 'guest_count', decision: 'Approved; Casa Mesa adds a table and ten covers.' },
  { title: 'Move the program start 30 minutes later', description: 'Our executives land late that afternoon. Can the program start half an hour later?', category: 'schedule', decision: 'Approved; suppliers and the venue moved their times.' },
  { title: 'Add a live band for dinner', description: 'We would like an acoustic trio during dinner instead of recorded music.', category: 'supplier', decision: 'Approved; Torres adds two mics and a monitor for the band.' },
  { title: 'Change the centerpieces to white orchids', description: 'Our chairman prefers white orchids to the mixed florals in the mood board.', category: 'styling', decision: 'Approved; Petal & Stem swaps the florals at a small added cost.' },
];

function changeRows(ctx) {
  const { event, t, state, ids } = ctx;
  const rows = [];
  const change = CHANGE_REQUESTS[event.index % CHANGE_REQUESTS.length];
  if (state.planning >= 2) rows.push(row('event_lifecycle.scope_change_requests', {
    id: `${ctx.prefix}_change`, event_id: ctx.eventId, requested_by_role: 'client', requested_by: ctx.client.name, requested_by_id: ids.users.client,
    title: change.title, description: change.description, category: change.category,
    status: event.step === 'suppliers_confirmed' ? 'submitted' : 'approved', billing_impact: true, supplier_impact: true,
    submitted_at: at(t.signed + 7, 14), decided_at: event.step === 'suppliers_confirmed' ? null : at(t.signed + 9, 11), decided_by: event.step === 'suppliers_confirmed' ? null : ctx.pmcm.name,
    decision_reason: event.step === 'suppliers_confirmed' ? null : change.decision, created_at: at(t.signed + 7, 14), updated_at: at(t.signed + 9, 11),
  }));
  // Files PMCM asked for while pre-planning, as its "Ask for files" writes them: the client and every booked supplier are
  // told, and each sees what to send. Once the event is onsite the requests are settled, so they are left out.
  if (state.signed && !state.onsite) {
    const suppliers = ctx.booked.map((booking) => `supplier:${ids.suppliers[booking.supplier.key]}`);
    rows.push(...[
      ['guest_list', 'Final guest list', 'client', ['client', 'pmcm-admin', 'coordinator'], 3, 'Names, company and table preference for every guest, as a spreadsheet.', ['client', 'coordinator']],
      ['vip_dietary', 'VIP list and dietary needs', 'client', ['client', 'pmcm-admin', 'coordinator'], 4, 'VIP names with their seating, and any guest with a dietary need or allergy.', ['client', 'coordinator']],
      ['insurance', 'Certificate of insurance', 'supplier', ['supplier', 'pmcm-admin'], 3, 'The venue needs public liability cover for your crew and equipment on the event date.', suppliers],
      ['venue_permit', 'Venue permit and floor plan approval', 'pmcm-admin', ['pmcm-admin', 'coordinator'], 3, null, ['coordinator']],
    ].map(([key, label, owner, roles, daysBefore, instructions, announced]) => row('event_lifecycle.file_requirements', {
      id: `${ctx.prefix}_file_${key}`, event_id: ctx.eventId, key: `${key}`, label, owner_role: owner, visible_to_roles: roles, required: true,
      due_at: at(event.days - daysBefore, 17), due_offset_days: daysBefore, is_custom: true, instructions, announced_to: announced,
      source_workflow: 'custom', updated_by: ids.users.pmcm, created_at: at(t.signed + 1, 10), updated_at: at(t.signed + 1, 10),
    })));
  }
  return rows;
}

/** What clients ask PMCM about, and PMCM's answer; each event takes one in turn. */
const CLIENT_THREADS = [
  () => ['Can we move the registration desk closer to the elevators? Most guests arrive from the parking levels.', 'Yes, we will move it next to the elevator lobby and add directional signage from the parking levels.'],
  (event) => [`Our CEO will give a short speech. Can the stage have a lectern with a mic for ${event.company}?`, 'Of course. We will set a lectern stage left with a wired and a wireless mic, and add the speech to the run of show.'],
  () => ['Some of our guests are vegetarian and two have nut allergies. How do we let the caterer know?', 'Send us the names and we will pass them to the caterer; their plates get a marked card at the table.'],
  (event) => [`Is there parking at ${event.venue} for about 40 cars?`, 'The venue holds 50 slots for us. We will send a parking pass with the invitation link.'],
  () => ['Can we add a short video before the program starts? It is about three minutes long.', 'Yes. Send the file by next week and the production team will test it on the LED screens during the tech run.'],
  () => ['We would like the photos within a week of the event. Is that possible?', 'The photographer delivers edited photos in five working days, and a highlight set on the night itself.'],
];

/** PMCM, the supplier and the event lead settling production details; each event takes one in turn. */
const SUPPLIER_THREADS = [
  (ctx) => ['Please confirm your ingress time and send the truck plate numbers for the venue gate pass.', `Ingress at ${String(hour(ctx.start) - 3).padStart(2, '0')}:00 with two trucks. Plates to follow by Friday.`, 'Noted. I will meet the crew at the service entrance.'],
  () => ['The venue needs your power requirements for the stage and LED wall.', 'Two 60-amp three-phase lines at stage left. Load list attached in Files.', 'Sent to the venue engineer; they confirmed both lines.'],
  () => ['Can you add a second wireless mic for the host and a backup for the speakers?', 'Yes, four handhelds and two lapels with spare batteries. No change to the quote.', 'Thank you. I added them to the stage plot.'],
  () => ['The client will play a three-minute video before the program. Can the LED wall take a laptop input?', 'Yes, HDMI at the tech table. Please send the file a day early so we can test it.', 'Noted. The client sends it Thursday; I will forward it.'],
  () => ['Please keep the sound under 85 dB during dinner; the venue has a noise rule.', 'Understood. We will run dinner music low and bring it up for the program.', 'Thanks. I will remind the host to cue you before the awards.'],
];

function threadRows(ctx) {
  const { event, t, state, ids } = ctx;
  if (!state.approved) return [];
  const clientTalk = CLIENT_THREADS[event.index % CLIENT_THREADS.length](event);
  const threads = [
    { key: 'client', subject: `${event.name}: questions and updates`, people: [['pmcm', ids.users.pmcm, 'pmcm-admin', ctx.pmcm.email], ['client', ids.users.client, 'client', ctx.client.email]],
      messages: [['client', clientTalk[0]], ['pmcm', clientTalk[1]]] },
  ];
  // The coordinator account joins the production thread on the events its team runs.
  const coordinatorInThread = ctx.lead.key === 'anthony';
  const supplierTalk = SUPPLIER_THREADS[event.index % SUPPLIER_THREADS.length](ctx);
  if (state.signed) threads.push({ key: 'supplier', subject: `${event.name}: production coordination`,
    people: [['pmcm', ids.users.pmcm, 'pmcm-admin', ctx.pmcm.email], ['supplier', ids.users.supplier, 'supplier', ctx.supplier.email], ...(coordinatorInThread ? [['coordinator', ids.users.coordinator, 'coordinator', ctx.coordinator.email]] : [])],
    messages: [['pmcm', supplierTalk[0]], ['supplier', supplierTalk[1]], [coordinatorInThread ? 'coordinator' : 'pmcm', supplierTalk[2]]] });
  return threads.flatMap((thread) => {
    const threadId = `${ctx.prefix}_thread_${thread.key}`;
    const actors = Object.fromEntries(thread.people.map(([key, id, role, email]) => [key, { id, role, email }]));
    return [
      row('commercial.communication_threads', { id: threadId, event_id: ctx.eventId, subject: thread.subject, created_by: ids.users.pmcm, created_at: at(t.review + 1, 10), updated_at: at(t.review + 2, 15) }),
      ...thread.people.map(([key, id, role, email]) => row('commercial.communication_participants', { id: `${threadId}_${key}`, thread_id: threadId, actor_id: id, actor_role: role, actor_email: email, added_at: at(t.review + 1, 10) })),
      ...thread.messages.map(([key, body], index) => row('commercial.communication_messages', {
        id: `${threadId}_message_${index + 1}`, thread_id: threadId, sender_id: actors[key].id, sender_role: actors[key].role, sender_email: actors[key].email, body,
        payload_hash: hash(body), idempotency_key: `${threadId}-${index + 1}`, created_at: at(t.review + 1 + Math.floor(index / 2), 10 + index * 2),
      })),
    ];
  });
}

function closureRows(ctx) {
  const { event, state, ids } = ctx;
  if (!state.ended) return [];
  const complete = event.step !== 'wrap_up_pending';
  const end = at(event.days, hour(ctx.end), 20);
  const sections = Object.fromEntries(['logistics', 'issues', 'feedback', 'supplierEgress', 'billingDraft'].map((key) => [key, {
    status: complete ? 'complete' : key === 'logistics' ? 'complete' : 'pending', evidence: complete || key === 'logistics' ? 'Recorded by the event coordinator.' : '', completedAt: complete || key === 'logistics' ? isoDay(ctx.scenarioDate, event.days + 1) : null,
    ...(key === 'billingDraft' ? { items: [] } : {}),
  }]));
  const rows = [row('event_lifecycle.event_wrap_ups', {
    id: `${ctx.prefix}_wrapup`, event_id: ctx.eventId, mode: 'full', status: complete ? 'complete' : 'pending', activated_at: end,
    deadline_at: at(event.days + 2, hour(ctx.end), 20), required_items: json({ post_event_documents: complete, billing: complete, logistics: true, issues: complete, feedback: complete }),
    sections: json(sections), completed_at: complete ? at(event.days + 1, 18) : null, completed_by: complete ? ctx.pmcm.name : null,
    client_acknowledged_at: complete && ['closeout_complete', 'archived'].includes(event.step) ? at(event.days + 6, 11) : null,
    created_at: end, updated_at: at(event.days + (complete ? 1 : 0), 22),
  })];
  if (event.step !== 'wrap_up_pending') {
    const comments = ['Registration was quick and the program ran on time.', 'Great sound and lights; the LED wall looked amazing.', 'Food was excellent and served hot.', 'Loved the photo booth and the games.'];
    comments.forEach((comment, index) => rows.push(row('operations.feedback', {
      id: `${ctx.prefix}_feedback_${index + 1}`, event_id: ctx.eventId, guest_name: SHOWCASE_GUESTS[(ctx.event.index + index) % SHOWCASE_GUESTS.length][0], rating: 5 - (index % 2),
      comment, privacy_consent_accepted: true, privacy_notice_version: NOTICE,
      moderation_status: event.step === 'collecting_feedback' && index > 1 ? 'pending_review' : 'approved',
      moderated_by: event.step === 'collecting_feedback' && index > 1 ? null : ctx.pmcm.name, moderated_at: event.step === 'collecting_feedback' && index > 1 ? null : at(event.days + 3, 10),
      submitted_at: at(event.days + 1, 9 + index),
    })));
  }
  if (['closeout_complete', 'archived'].includes(event.step)) {
    rows.push(row('event_lifecycle.client_closeout_responses', {
      id: `${ctx.prefix}_closeout`, event_id: ctx.eventId, rating: 5, feedback: 'Every detail was handled; suppliers arrived on time and the program never stalled.',
      testimonial: `PMCM made our ${event.name} effortless. Our team is still talking about it.`, testimonial_consent: true, moderation_status: event.step === 'archived' ? 'approved' : 'pending',
      actor_id: ids.users.client, actor_email: ctx.client.email, submitted_at: at(event.days + 5, 14), updated_at: at(event.days + 5, 14),
    }));
    ctx.booked.forEach((booking, index) => rows.push(row('commercial.supplier_reviews', {
      id: `${ctx.prefix}_supplier_review_${booking.supplier.key}`, supplier_id: ids.suppliers[booking.supplier.key], event_id: ctx.eventId, rating: index === 0 ? 5 : 4,
      notes: index === 0 ? 'On time, clean setup, responsive crew.' : 'Good service; send the final menu earlier next time.', reviewed_by: ctx.pmcm.name, created_at: at(event.days + 4, 11),
    })));
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------
// Notifications: each account's inbox, across several events and read states.

function notificationRows(contexts, people) {
  const byKey = Object.fromEntries(contexts.map((ctx) => [ctx.event.key, ctx]));
  const notices = [
    ['client', 'himap-year-end', 'Your statement SHW-019 is ready. The balance is due 7 days before HIMAP Year End Party.', 'billing', 30, false, true],
    ['client', 'brf-proposal-sent', 'PMCM sent the proposal for Solaris Energy Investor Forum. Review Option A and Option B.', 'proposal', 180, false, false],
    ['client', 'cnf-sent', 'Your conforme for Bayview Hotels Travel Trade Night is ready to sign.', 'overview', 60 * 26, true, false],
    ['client', 'brf-not-started', 'Welcome to P.R.I.S.M. Answer the briefing for Go Holdings Leadership Offsite so PMCM can start planning.', 'briefing', 60 * 50, true, false],
    ['client', 'pst-overdue', 'PMCM received your dispute about the balance for Cebu Pacific Pilots Ball and will reply within two business days.', 'billing', 60 * 24 * 6, true, false],
    ['supplier', 'brf-submitted', 'New quote request: Lights and Sound for Aurora Foods Product Launch. Submit your quote by the due date.', 'overview', 45, false, true],
    ['supplier', 'pln-deposit', 'You were selected for Ayala Land Brokers Summit. Confirm the booking.', 'overview', 60 * 5, false, false],
    ['supplier', 'himap-year-end', 'PMCM asked you to confirm readiness for HIMAP Year End Party.', 'overview', 60 * 20, true, false],
    ['supplier', 'pst-closeout', 'PMCM released your balance payment for San Miguel Brewery Oktoberfest Kickoff.', 'billing', 60 * 24 * 3, true, false],
    ['coordinator', 'pln-deposit', 'You were assigned as General Coordinator for Ayala Land Brokers Summit. Acknowledge the assignment.', 'overview', 90, false, true],
    ['coordinator', 'ons-issue', 'Urgent: Main stage audio dropping out at Robinsons Retail Excellence Awards.', 'live_ops', 15, false, false],
    ['coordinator', 'himap-year-end', 'The run of show for HIMAP Year End Party was updated.', 'live_ops', 60 * 30, true, false],
    ['pmcm', 'pln-payment-check', 'Mabuhay Airlines reported a payment of the downpayment. Check it against the bank statement.', 'billing', 20, false, true],
    ['pmcm', 'brf-revision', 'Vertex Logistics asked for a revision of the proposal for Vertex Logistics Safety Awards.', 'proposal', 60 * 4, false, false],
    ['pmcm', 'pst-overdue', 'Cebu Pacific disputed ₱45,000 of the balance for Cebu Pacific Pilots Ball.', 'billing', 60 * 24 * 2, true, false],
    ['pmcm', 'pln-suppliers', `Orion Tech asked for a change: ${CHANGE_REQUESTS[byKey['pln-suppliers'].event.index % CHANGE_REQUESTS.length].title.toLowerCase()}.`, 'changes', 60 * 24 * 4, true, false],
  ];
  return notices.flatMap(([who, key, message, section, minutes, read, needsAck], index) => {
    const ctx = byKey[key];
    const person = people[who];
    const id = `${SHOWCASE_ID_PREFIX}nlog_${String(index + 1).padStart(2, '0')}`;
    const when = ago(minutes);
    return [
      row('platform_ops.notification_logs', { id, event_id: ctx?.eventId ?? null, channel: 'email', recipient: person.name, message, action: json({ kind: 'event_section', eventId: ctx.eventId, section }), status: 'sent', attempts: 1, idempotency_key: `${id}:email`, sent_at: when, created_at: when }),
      row('platform_ops.notification_deliveries', {
        id: `${id}_delivery`, notification_id: id, recipient: person.email, status: 'accepted', attempts: 1, provider_receipt: `showcase-seed:${id}`, accepted_at: when,
        read_at: read ? when : null, acknowledgment_due_at: needsAck ? sql("(now() + interval '1 day')") : null, created_at: when,
      }),
    ];
  });
}

// ---------------------------------------------------------------------------------------------------------------

/** The catalog's events with their index, start and end times. */
/** The permits and certificates PMCM keeps on file for each supplier: a business permit, and insurance for the crew. */
function certificationRows(ids) {
  return SHOWCASE_SUPPLIERS.flatMap((supplier, index) => [
    ['permit', `${supplier.name} - Mayor's permit 2026.pdf`, "Mayor's permit", `City of ${['Makati', 'Pasig', 'Quezon City', 'Taguig', 'Manila', 'Mandaluyong'][index % 6]}`, 30],
    ['insurance', `${supplier.name} - liability insurance.pdf`, 'Public liability insurance', ['Malayan Insurance', 'Pioneer Insurance', 'FPG Insurance'][index % 3], 240],
  ].map(([kind, fileName, documentType, issuer, expiresIn]) => row('commercial.supplier_certifications', {
    id: `${SHOWCASE_ID_PREFIX}cert_${supplier.key}_${kind}`, supplier_id: ids.suppliers[supplier.key], file_name: fileName, document_type: documentType, issuer,
    expires_at: at(expiresIn, 0), status: 'verified', notes: '', uploaded_at: at(-120 + index * 5, 10),
  })));
}

export function showcaseEvents() {
  return SHOWCASE_EVENTS.map((event, index) => ({ ...event, index, start: event.start ?? '17:00', end: event.end ?? '22:00' }));
}

/** The lifecycle stage each event will show, from the same facts the portals derive it from. */
export function showcaseEventStages() {
  return showcaseEvents().map((event) => {
    if (event.stage === 'inquiry') return { key: event.key, stage: 'inquiry', workspace: false };
    const state = eventState(event);
    const archived = event.step === 'archived';
    const status = archived ? 'archived' : state.ended ? 'completed' : state.onsite ? 'event_day' : state.signed ? 'planning' : 'briefing';
    return {
      key: event.key, workspace: true,
      stage: derivePrismLifecycleStage({ status, archived, actualEndedAt: state.ended ? 'ended' : null, clientPortalStatus: state.signed ? 'unlocked' : 'limited', proposalClientStatus: state.approved ? 'approved' : 'pending' }),
    };
  });
}

/**
 * Every showcase row, parents first. `ids` maps catalog keys to the ids on the target database:
 * `{ users: { pmcm, coordinator, supplier, client }, categories: { key: id }, suppliers: { key: id }, coordinators: { key: id } }`;
 * `people` holds each account's name and email as stored there; `providerName` is the storage the files go to.
 * Returns the rows, and the files (storage key, bytes, content type) their stored-object rows point at.
 */
export async function buildShowcaseRows({ scenarioDate, ids, people, providerName }) {
  const pdf = await documentRenderers();
  const files = [];
  const contexts = showcaseEvents().map((event) => {
    const prefix = `${SHOWCASE_ID_PREFIX}${slug(event.key)}`;
    const ctx = {
      event, prefix, scenarioDate, ids, inquiryId: `${prefix}_inquiry`, eventId: `${SHOWCASE_ID_PREFIX}evt_${slug(event.key)}`,
      timeline: timeline(event), state: event.stage === 'inquiry' ? { rank: 0, planning: -1 } : eventState(event),
      start: event.start, end: event.end, pmcm: people.pmcm, client: people.client, supplier: people.supplier, coordinator: people.coordinator, booked: [],
      crew: crewFor(event),
      providerName, pdf, files,
    };
    ctx.t = ctx.timeline;
    ctx.lead = ctx.crew[0];
    return ctx;
  });
  const rows = [];
  for (const ctx of contexts) {
    rows.push(inquiryRow(ctx));
    if (ctx.event.stage === 'inquiry') continue;
    const suppliers = supplierRows(ctx);
    ctx.booked = suppliers.booked;
    rows.push(
      eventRow(ctx), ...postEventDocumentRows(ctx),
      ...(ctx.state.briefingSubmitted ? [briefingRow(ctx)] : []), ...ocularRow(ctx), ...floorplanRows(ctx),
      ...suppliers.rows, ...proposalRows(ctx), ...reviewItemRows(ctx), ...conformeRows(ctx), ...billingRows(ctx),
      ...payableRows(ctx, ctx.booked), ...supplierWorkRows(ctx, ctx.booked), ...contractRows(ctx), ...clientDocumentRows(ctx), ...coordinatorRows(ctx), ...guestRows(ctx),
      ...scheduleRows(ctx), ...liveOpsRows(ctx), ...gameRows(ctx), ...changeRows(ctx), ...threadRows(ctx), ...closureRows(ctx),
    );
  }
  rows.push(...notificationRows(contexts.filter((ctx) => ctx.event.stage !== 'inquiry'), people));
  rows.push(...certificationRows(ids));
  return { rows, files };
}

/** Each event's guest access code, as the API derives it from the event id and name. Archived events take no guests. */
export function showcaseGuestCodes() {
  return showcaseEvents().filter((event) => STAGE_RANK[event.stage] >= 3 && event.step !== 'archived').map((event) => {
    const id = `${SHOWCASE_ID_PREFIX}evt_${slug(event.key)}`;
    const namePart = event.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 2).join('-') || 'PRISM';
    return { event: event.name, code: `${namePart}-${id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()}` };
  });
}

