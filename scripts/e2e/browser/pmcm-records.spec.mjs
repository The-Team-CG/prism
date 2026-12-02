import { test, expect } from '@playwright/test';
import { projectDevice } from './browser-devices.mjs';
import { api, freshEvent, origins, persona } from './helpers.mjs';
import { approvedOfficialPlan, approvedProposal, billedEvent, closeAll, signedInClient, supplierAccount, offsetDate } from './journey-fixtures.mjs';

test('PMCM signs and sends an addendum, and the client signs so it takes effect', async ({ browser }, info) => {
  test.setTimeout(4 * 60_000);
  const device = projectDevice(info.project.name);
  // A financial addendum changes billing, so the event already has an approved billing source and a sent statement.
  const event = await billedEvent('Browser addendum');
  const pmcm = await persona(browser, 'pmcm', device);
  const client = await signedInClient(browser, device, event);
  const contexts = [pmcm.context, client.context];
  const title = `Photo booth added ${info.project.name}`;
  const changesTab = async () => {
    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/briefing`);
    await pmcm.page.getByRole('tab', { name: 'Changes', exact: true }).click();
    return pmcm.page.getByRole('region', { name: 'Addenda', exact: true });
  };
  const addendum = async () => (await api('GET', `/events/${event.eventId}/addenda`)).find(item => item.title === title);
  try {
    await test.step('PMCM writes and issues the addendum, then asks the client to sign', async () => {
      const addenda = await changesTab();
      await addenda.getByRole('button', { name: 'Issue addendum', exact: true }).click();
      const form = pmcm.page.getByRole('form', { name: 'Issue addendum' });
      await form.getByLabel('Title', { exact: true }).fill(title);
      await form.getByLabel(/What changes, in the client's words/).fill('A photo booth near registration for three hours.');
      await form.getByRole('combobox', { name: 'Addendum document' }).click();
      await pmcm.page.getByRole('option').first().click();
      await form.getByLabel(/Contract terms after this addendum/).fill('Photo booth for 3 hours\nPrinted strips for every guest');
      await form.getByLabel(/Change to the contract price/).fill('15000');
      await expect(form).toContainText('Contract total ₱100,000 → ₱115,000 once the client signs.');
      await pmcm.page.getByRole('dialog', { name: 'Issue addendum' }).getByRole('button', { name: 'Issue addendum', exact: true }).click();
      await expect.poll(async () => (await addendum())?.status).toBe('pending');
      await addenda.getByRole('button', { name: 'Sign and send to the client' }).click();
      const signature = pmcm.page.getByRole('dialog', { name: /^Sign addendum/ });
      await signature.getByRole('button', { name: 'Type', exact: true }).click();
      await signature.getByLabel('Your signature: type your name').pressSequentially('PMCM Test Approver');
      const approverTitle = signature.getByLabel('Your title');
      await approverTitle.fill('');
      await approverTitle.pressSequentially('Operations Director');
      await signature.getByRole('button', { name: 'Sign and send to the client' }).click();
      await expect.poll(async () => (await addendum())?.conforme?.status).toBe('awaiting_client');
    });

    await test.step('the client reads and signs it', async () => {
      const { id } = await addendum();
      await client.page.goto(`${origins.client}/dashboard/events/${event.eventId}/conforme?addendum=${encodeURIComponent(id)}`);
      const dialog = client.page.getByRole('dialog');
      await expect(dialog).toContainText(title);
      await dialog.getByLabel('Representative', { exact: true }).fill('Browser Client Representative');
      await dialog.getByLabel('Designation', { exact: true }).fill('Event Lead');
      await dialog.getByLabel('Company address', { exact: true }).fill('Manila');
      await dialog.getByRole('button', { name: 'Type', exact: true }).click();
      await dialog.getByLabel('Signature: type your name', { exact: true }).fill('Browser Client Representative');
      await dialog.getByRole('button', { name: 'Sign addendum', exact: true }).click();
      await expect(dialog.getByRole('button', { name: 'Sign addendum', exact: true })).toHaveCount(0);
    });

    await test.step('PMCM sees the signed addendum is effective', async () => {
      const addenda = await changesTab();
      await expect.poll(async () => (await addendum())?.status).toBe('effective');
      await expect(addenda.getByText('Signed by PMCM and the client')).toBeVisible();
    });
  } finally { await closeAll(contexts); }
});

test('PMCM records a compliance risk and moves it to mitigated with its reason', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const event = await freshEvent('Browser compliance risk');
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [pmcm.context];
  const risk = `Venue power may trip (${info.project.name})`;
  try {
    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/briefing`);
    await pmcm.page.getByRole('tab', { name: 'Changes', exact: true }).click();
    const review = pmcm.page.getByRole('region', { name: 'History and risks' });
    await review.getByText('Record a risk', { exact: true }).click();
    await review.getByLabel('Risk', { exact: true }).fill(risk);
    await review.getByLabel('Mitigation', { exact: true }).fill('Ask the venue for the load sheet.');
    await review.getByRole('button', { name: 'Record risk', exact: true }).click();
    await review.getByRole('button', { name: `Update ${risk}` }).click();
    const editor = pmcm.page.getByRole('dialog', { name: 'Update risk' });
    await editor.getByRole('radio', { name: 'Mitigated', exact: true }).click();
    await editor.getByLabel('Owner', { exact: true }).fill('Site lead');
    await editor.getByLabel('Why it changed (optional)').fill('Backup generator booked.');
    await editor.getByRole('button', { name: 'Save risk', exact: true }).click();
    await expect.poll(async () => (await api('GET', `/events/${event.eventId}/compliance/risks`)).find(item => item.title === risk)?.status).toBe('mitigated');
    await expect(pmcm.page.getByText(/Mitigated · Owner: Site lead/)).toBeVisible();
    await approvedOfficialPlan(event);
    await approvedProposal(event);
    await api('POST', `/events/${event.eventId}/start-event-day`, {});
    await api('POST', `/events/${event.eventId}/actual-end`, { actualEndedAt: new Date(Date.now() - 60 * 60_000).toISOString() });
    // Rules and compliance have their own page (UAT 7.9). After the event it opens on Post-event; the risk was
    // recorded during Planning, so it is listed under that phase.
    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/compliance`);
    const phases = pmcm.page.getByRole('group', { name: 'Compliance phase' });
    await expect(phases.getByRole('button', { name: 'Post-event' })).toHaveAttribute('aria-pressed', 'true');
    await expect(pmcm.page.getByText(risk, { exact: true })).toHaveCount(0);
    await phases.getByRole('button', { name: /^Planning/ }).click();
    await expect(pmcm.page.getByText(risk, { exact: true })).toBeVisible();
  } finally { await closeAll(contexts); }
});

test('PMCM logs a quote a supplier gave by phone and selects it', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const event = await freshEvent('Browser phoned quote');
  await api('POST', `/events/${event.eventId}/quote-requests`, { categoryId: supplierAccount.category, supplierIds: [supplierAccount.supplierId], deadline: offsetDate(20) });
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [pmcm.context];
  try {
    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/suppliers`);
    const waiting = pmcm.page.getByRole('region', { name: /^Waiting for quotes/ });
    await waiting.getByRole('button', { name: 'Log a quote from XPERTO Registration' }).click();
    const form = pmcm.page.getByRole('dialog', { name: 'Log a quote' });
    await form.getByLabel('Amount (PHP)').fill('48,000');
    await form.getByLabel('Inclusions, one per line').fill('Registration kiosks\nBadge printing');
    await form.getByLabel(/How it arrived/).fill('Quoted by phone');
    await form.getByRole('button', { name: 'Save quote', exact: true }).click();
    await expect(waiting).toHaveCount(0);
    await pmcm.page.getByRole('button', { name: 'Select supplier', exact: true }).first().click();
    await expect.poll(async () => (await api('GET', `/pmcm/events/${event.eventId}/workspace`)).supplierQuotes.find(quote => quote.amount === 48000)?.status).toBe('selected');
  } finally { await closeAll(contexts); }
});

test('PMCM edits a workspace compliance rule, turns it off, and turns it back on', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [pmcm.context];
  const title = `Generator on site ${info.project.name} ${Date.now()}`;
  const saved = async () => (await api('GET', '/compliance/rules')).find(rule => rule.title.startsWith(title));
  try {
    await pmcm.page.goto(`${origins.event}/dashboard/settings?tab=rules`);
    await pmcm.page.getByRole('button', { name: /Add rule/ }).click();
    const add = pmcm.page.getByRole('dialog', { name: 'Add a rule' });
    await add.getByLabel('Rule title').fill(title);
    await add.getByLabel('Check identifier').fill(`generator_${info.project.name}_${Date.now()}`);
    await add.getByRole('button', { name: 'Save rule', exact: true }).click();
    await expect.poll(async () => (await saved())?.active).toBe(true);

    await pmcm.page.getByRole('button', { name: `Edit ${title}` }).click();
    const edit = pmcm.page.getByRole('dialog', { name: 'Edit rule' });
    await edit.getByLabel('Rule title').fill(`${title} (backup)`);
    await edit.getByRole('button', { name: 'Save rule', exact: true }).click();
    await expect.poll(async () => (await saved())?.title).toBe(`${title} (backup)`);

    await pmcm.page.getByRole('button', { name: `Edit ${title} (backup)` }).click();
    await pmcm.page.getByRole('dialog', { name: 'Edit rule' }).getByRole('button', { name: 'Turn off rule', exact: true }).click();
    await expect.poll(async () => (await saved())?.active).toBe(false);
    // Move the pointer away so the previous success toast can clear on the narrow viewport.
    await pmcm.page.mouse.move(0, 0);
    const turnOn = pmcm.page.getByRole('region', { name: 'Turned-off rules' }).getByRole('button', { name: `Turn on ${title} (backup)` });
    if (info.project.name === 'mobile') await turnOn.tap();
    else await turnOn.click();
    await expect.poll(async () => (await saved())?.active).toBe(true);
  } finally { await closeAll(contexts); }
});
