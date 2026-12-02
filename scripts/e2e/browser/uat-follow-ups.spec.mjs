import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { PRISM_PRIVACY_NOTICE_VERSION } from '@prism/types';
import { projectDevice } from './browser-devices.mjs';
import { api, freshEvent, origins, paceInquirySubmission, persona } from './helpers.mjs';
import { approvedOfficialPlan, approvedProposal, bookedSupplier, closeAll, offsetDate, openBooking, signedInClient, supplierAccount, tokenFor } from './journey-fixtures.mjs';

/** UAT follow-ups for suppliers (8.x), coordinators and event day (9.x, 10.x), and inquiries and the client portal (3.x, 7.x). */

test('coordinators see every issue, take one in their role, and only the designated operator resolves with a note (UAT 10.2, 10.3)', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const event = await freshEvent('Browser issue hierarchy', { daysAhead: info.project.name === 'mobile' ? 242 : 241 });
  await approvedOfficialPlan(event);
  await approvedProposal(event);
  const assignment = await api('POST', `/events/${event.eventId}/coordinators`, { coordinatorId: 'coord_marco', role: 'General Coordinator' });
  const marco = await tokenFor('marco@pmcm.test', process.env.PRISM_SEED_PASSWORD_COORDINATOR);
  await api('PATCH', `/events/${event.eventId}/coordinators/${assignment.id}/acknowledge`, { decision: 'acknowledged' }, marco);
  await api('POST', `/events/${event.eventId}/start-event-day`, {});
  const suffix = `${info.project.name} ${randomUUID().slice(0, 8)}`;
  await api('POST', `/events/${event.eventId}/urgent-issues`, { title: `Guest seat dispute ${suffix}`, severity: 'medium', ownerRole: 'General Coordinator' });
  await api('POST', `/events/${event.eventId}/urgent-issues`, { title: `Stage monitor dead ${suffix}`, severity: 'high', ownerRole: 'Stage Director', ownerName: 'Stage crew' });
  const coordinator = await persona(browser, 'coordinator', device);
  const contexts = [coordinator.context];
  const issuesPage = `${origins.event}/coordinator?event=${event.eventId}&view=issues`;
  try {
    await test.step('a coordinator sees both issues, takes the one in their role, and cannot resolve', async () => {
      await coordinator.page.goto(issuesPage);
      const open = coordinator.page.getByRole('region', { name: 'Open issues' });
      await expect(open).toContainText(`Guest seat dispute ${suffix}`);
      await expect(open).toContainText(`Stage monitor dead ${suffix}`);
      await expect(open.getByRole('button', { name: "I'm handling this" })).toHaveCount(1);
      await expect(open.getByRole('button', { name: 'Mark resolved' })).toHaveCount(0);
      await open.getByRole('button', { name: "I'm handling this" }).click();
      await expect(open.getByRole('button', { name: "I'm handling this" })).toHaveCount(0);
      await expect(open).toContainText('Marco Santos');
    });

    await test.step('once PMCM designates them operator, they resolve with a required note', async () => {
      await api('POST', `/events/${event.eventId}/operator-designation`, { coordinatorId: 'coord_marco' });
      await coordinator.page.reload();
      const open = coordinator.page.getByRole('region', { name: 'Open issues' });
      const actions = open.getByRole('listitem', { name: `Actions for Stage monitor dead ${suffix}` });
      await actions.getByRole('button', { name: 'Mark resolved' }).click();
      await expect(actions.getByRole('button', { name: 'Resolve issue' })).toBeDisabled();
      await actions.getByLabel('Resolution note').fill('Swapped in the spare monitor');
      await actions.getByRole('button', { name: 'Resolve issue' }).click();
      const resolved = coordinator.page.getByRole('region', { name: /^Resolved/ });
      await expect(resolved).toContainText('Swapped in the spare monitor');
    });
  } finally { await closeAll(contexts); }
});

test('the event day operator logs an asset return at egress, and PMCM sees who handled it (UAT 10.4)', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const event = await freshEvent('Browser clearance log', { daysAhead: info.project.name === 'mobile' ? 244 : 243 });
  await approvedOfficialPlan(event);
  await approvedProposal(event);
  const assignment = await api('POST', `/events/${event.eventId}/coordinators`, { coordinatorId: 'coord_marco', role: 'General Coordinator' });
  const marco = await tokenFor('marco@pmcm.test', process.env.PRISM_SEED_PASSWORD_COORDINATOR);
  await api('PATCH', `/events/${event.eventId}/coordinators/${assignment.id}/acknowledge`, { decision: 'acknowledged' }, marco);
  await api('POST', `/events/${event.eventId}/start-event-day`, {});
  await api('POST', `/events/${event.eventId}/operator-designation`, { coordinatorId: 'coord_marco' });
  const coordinator = await persona(browser, 'coordinator', device);
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [coordinator.context, pmcm.context];
  try {
    await coordinator.page.goto(`${origins.event}/coordinator?event=${event.eventId}&view=shift`);
    const log = coordinator.page.getByRole('form', { name: 'Log an asset return or venue clearance' });
    await log.getByLabel('Item').fill('Raffle prizes, 12 boxes');
    await log.getByLabel('Belongs to').fill('Client');
    await log.getByRole('button', { name: 'Returned', exact: true }).click();
    await log.getByRole('button', { name: 'Log it' }).click();
    await expect(coordinator.page.getByRole('list', { name: 'Logged returns and clearance' })).toContainText('Raffle prizes, 12 boxes');

    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/live-ops`);
    await pmcm.page.getByText('Attendance, supplier setup and clearance').click();
    // The event-day activity feed names it too, so read the clearance list itself.
    const clearance = pmcm.page.locator('section', { has: pmcm.page.getByRole('heading', { name: 'Asset returns and venue clearance', exact: true }) });
    await expect(clearance).toContainText('Raffle prizes, 12 boxes');
    await expect(clearance).toContainText('handled by Marco Santos');
  } finally { await closeAll(contexts); }
});

test('a supplier revises a quote past two versions, reads the deadline disclaimer, then withdraws a booking with a reason (UAT 8.5, 8.9)', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const quoted = await freshEvent('Browser quote versions');
  const [request] = await api('POST', `/events/${quoted.eventId}/quote-requests`, { categoryId: supplierAccount.category, supplierIds: [supplierAccount.supplierId], deadline: offsetDate(20) });
  await api('POST', `/quote-requests/${request.accessToken}/quote`, { amount: 60000, inclusions: ['Kiosks'], paymentTerms: '50% down', notes: 'v1' }, null);
  await api('PATCH', `/quote-requests/${request.accessToken}/quote`, { amount: 58000 }, null);
  const booked = await freshEvent('Browser supplier withdrawal');
  await bookedSupplier(booked);
  const supplier = await persona(browser, 'supplier', device);
  const contexts = [supplier.context];
  try {
    await test.step('the quote link takes a third version and keeps the first two', async () => {
      await supplier.page.goto(`${origins.supplier}/quote-requests/${request.accessToken}`);
      await expect(supplier.page.getByRole('note')).toHaveText('Revisions close at the quote deadline. After it passes, your latest version is final and can no longer be changed.');
      await supplier.page.getByLabel('Quote amount (PHP)').fill('55000');
      await supplier.page.getByRole('button', { name: 'Send revision to PMCM' }).click();
      await supplier.page.reload();
      await expect(supplier.page.getByText(/revision 3/)).toBeVisible();
      await supplier.page.getByText(/Earlier versions \(2\)/).click();
      await expect(supplier.page.getByText(/Version 1/)).toBeVisible();
      await expect(supplier.page.getByText(/Version 2/)).toBeVisible();
    });

    await test.step('the supplier withdraws from a booking; a reason is required', async () => {
      await supplier.page.goto(`${origins.supplier}/dashboard/bookings`);
      const panel = await openBooking(supplier.page, booked.eventName);
      await panel.getByRole('button', { name: 'Withdraw from this event' }).click();
      const form = panel.getByRole('form', { name: 'Withdraw from this event' });
      await form.getByLabel('Reason for withdrawing').fill('Our only truck broke down');
      await form.getByRole('button', { name: 'Withdraw and alert PMCM' }).click();
      await expect(supplier.page.getByText(/You withdrew from this booking\. PMCM has been alerted/)).toBeVisible();
    });
  } finally { await closeAll(contexts); }
});

test('PMCM cannot accept a repeat inquiry while the first holds the date, and declines it as Other in words (UAT 3.6, 3.7)', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const email = `browser-repeat-${randomUUID()}@example.test`;
  const eventDate = offsetDate(220);
  const submit = async (eventName) => {
    await paceInquirySubmission();
    return api('POST', '/inquiries', { clientName: 'Browser Repeat Client', companyName: 'Synthetic Browser Tests', email, eventName, eventType: 'Conference', eventDate, clientType: 'Corporate', source: 'P.R.I.S.M Website', message: 'Phone: 0917 123 4567', privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION }, null);
  };
  const suffix = randomUUID().slice(0, 8);
  await submit(`First booking ${suffix}`);
  const repeat = await submit(`Repeat booking ${suffix}`);
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [pmcm.context];
  try {
    await pmcm.page.goto(`${origins.event}/dashboard/inquiries`);
    await pmcm.page.getByRole('searchbox', { name: 'Search inquiries', exact: true }).fill(`Repeat booking ${suffix}`);
    await pmcm.page.getByRole('button', { name: `Review inquiry Repeat booking ${suffix}`, exact: true }).click();
    await expect(pmcm.page.getByRole('region', { name: 'Repeat inquiry' })).toContainText(`This repeats First booking ${suffix}`);
    await expect(pmcm.page.getByRole('button', { name: 'Accept', exact: true })).toBeDisabled();
    await pmcm.page.getByRole('button', { name: 'Decline', exact: true }).click();
    const dialog = pmcm.page.getByRole('dialog', { name: /^Decline inquiry from/ });
    await dialog.getByLabel(/^Decline reason/).click();
    await pmcm.page.getByRole('option', { name: 'Other', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Decline inquiry' })).toBeDisabled();
    await dialog.getByLabel(/^Other reason/).fill('Same client already holds this date');
    await dialog.getByRole('button', { name: 'Decline inquiry' }).click();
    // A declined inquiry leaves the awaiting-review list, so the stored reason is read back from the API.
    await expect(dialog).toBeHidden();
    await expect.poll(async () => {
      const listed = await api('GET', '/inquiries');
      return (listed.items ?? listed).find((inquiry) => inquiry.id === repeat.id)?.declineReason;
    }).toBe('Other: Same client already holds this date');
  } finally { await closeAll(contexts); }
});

test('rules and compliance have their own page before the event, with the phase as toggle buttons (UAT 7.9), and the client sees accepted file types (UAT 7.3)', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const event = await freshEvent('Browser rules and compliance');
  const pmcm = await persona(browser, 'pmcm', device);
  const client = await signedInClient(browser, device, event);
  const contexts = [pmcm.context, client.context];
  try {
    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/overview`);
    // The sidebar on a laptop; the bottom bar's More sheet on a phone.
    if (info.project.name === 'mobile') {
      await pmcm.page.locator('nav[aria-label="Main"]').getByRole('button', { name: /^More(?:,|$)/ }).click();
      const sheet = pmcm.page.getByRole('dialog', { name: 'More' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('link', { name: 'Rules & compliance' }).click();
    } else {
      await pmcm.page.getByRole('link', { name: 'Rules & compliance' }).first().click();
    }
    await expect(pmcm.page).toHaveURL(new RegExp(`/dashboard/events/${event.eventId}/compliance$`));
    const phases = pmcm.page.getByRole('group', { name: 'Compliance phase' });
    await expect(phases.getByRole('button', { name: /^Planning/ })).toHaveAttribute('aria-pressed', 'true');
    await phases.getByRole('button', { name: /^Pre-event/ }).click();
    await expect(phases.getByRole('button', { name: /^Pre-event/ })).toHaveAttribute('aria-pressed', 'true');
    // The toggle switches what the page shows, not only what Run checks evaluates.
    await expect(pmcm.page.getByText('Showing Pre-event checks.', { exact: false })).toBeVisible();
    await pmcm.page.getByRole('button', { name: 'Run checks' }).click();
    await expect(pmcm.page.getByText(/No compliance checks generated yet/)).toHaveCount(0);

    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/closure`);
    await expect(pmcm.page.getByRole('link', { name: 'Open rules and compliance' })).toBeVisible();

    await client.page.goto(`${origins.client}/dashboard/events/${event.eventId}/documents`);
    await expect(client.page.getByText(/Accepts \.pdf, \.docx, \.xlsx, \.jpg, \.jpeg, \.png · up to 25 MB/)).toBeVisible();
  } finally { await closeAll(contexts); }
});
