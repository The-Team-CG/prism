import {submitPublicInquiry} from './inquiry-actions.mjs';
import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { origins, api, password, inbox, mailLink, createInquiry, acceptedClient, freshEvent, signInPmcm, privacyIfNeeded, fillStable, usePasswordSignIn, usePasswordActivation, persona } from './helpers.mjs';
import { projectDevice } from './browser-devices.mjs';

test('public inquiry uses the calendar and persists the submitted brief',async ({page}) => {
  await submitPublicInquiry(page);
});

test('PMCM completes MFA and accepts an inquiry through the portal', async ({ page }) => {
  const inquiry = await createInquiry('PMCM browser approval');
  await signInPmcm(page);
  await page.goto(`${origins.event}/dashboard/inquiries`);
  await page.getByRole('searchbox', { name: 'Search inquiries', exact: true }).fill(inquiry.eventName);
  await page.getByRole('button', { name: `Review inquiry ${inquiry.eventName}`, exact: true }).click();
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Inquiry accepted', { exact: true })).toBeVisible();
  const mail = await inbox(inquiry.email, '/activate');
  expect(mail.HTML).toContain('/activate');
  expect(new URL(mailLink(mail, '/activate', origins.client)).searchParams.get('token')).toBeTruthy();
});

test('client activates and resets a password using locally captured email links', async ({ page }) => {
  const client = await acceptedClient();
  await page.goto(client.activation);
  await usePasswordActivation(page);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm new password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Set password', exact: true }).click();
  await expect(page.getByRole('heading', { name: "You're all set" })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.waitForLoadState('networkidle');
  await fillStable(page.getByLabel('Email address'), client.inquiry.email);
  await usePasswordSignIn(page);
  await fillStable(page.getByLabel('Password', { exact: true }), password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await privacyIfNeeded(page);
  await page.goto(`${origins.client}/password-reset`);
  await fillStable(page.getByLabel('Email address'), client.inquiry.email);
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const mail = await inbox(client.inquiry.email, '/password-reset');
  await page.goto(mailLink(mail, '/password-reset', origins.client));
  const replacement = `${password}New`;
  await page.getByLabel('New password', { exact: true }).fill(replacement);
  await page.getByLabel('Confirm new password', { exact: true }).fill(replacement);
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.waitForLoadState('networkidle');
  await fillStable(page.getByLabel('Email address'), client.inquiry.email);
  await usePasswordSignIn(page);
  await fillStable(page.getByLabel('Password', { exact: true }), replacement);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('supplier follows the emailed quote request and submits a persisted quote', async ({ browser }, info) => {
  const event = await freshEvent();
  const [request] = await api('POST', `/events/${event.eventId}/quote-requests`, { categoryId: 'supcat_digital_registration', supplierIds: ['sup_xperto'], deadline: event.eventDate });
  // The email opens the request in the supplier portal, where the supplier quotes signed in.
  const mail = await inbox('ops@xperto.test', `supplier-work-${request.id}`);
  const link = mailLink(mail, '/dashboard/requests', origins.supplier);
  const supplier = await persona(browser, 'supplier', projectDevice(info.project.name));
  try {
    await supplier.page.goto(link);
    const form = supplier.page.getByRole('dialog');
    await form.getByLabel('Quote amount in pesos').fill('50000');
    await form.getByLabel('Inclusions, one per line').fill('Registration equipment\nOn-site technical support');
    await form.getByRole('textbox', { name: 'Payment terms', exact: true }).fill('50% deposit, 50% after event');
    await form.getByRole('button', { name: 'Send quote to PMCM', exact: true }).click();
    await expect.poll(async () => (await api('GET', `/pmcm/events/${event.eventId}/workspace`)).supplierQuotes.find(quote => quote.requestId === request.id)?.amount).toBe(50000);
  } finally { await supplier.context.close(); }
});

test('guest opens the pass with the event code and submits a named check-in with consent', async ({ page }) => {
  const eventId = 'evt_uat_live_261024';
  const name = `Browser Guest ${randomUUID()}`;
  await api('POST', `/guest/events/${eventId}/roster/import`, { source: 'csv', rows: [{ sourceKey: randomUUID(), guestName: name }] });
  const detail = await api('GET', `/events/${eventId}`);
  await page.goto(`${origins.guest}/open`);
  await page.getByLabel('Event code', { exact: true }).fill(detail.guestAccessCode);
  await page.getByRole('button', { name: 'Open my pass', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('heading', { level: 1, name: detail.eventName })).toBeVisible();
  await expect(page.getByLabel('Your name', { exact: true })).toBeVisible();
  await page.getByLabel('Your name', { exact: true }).fill(name);
  await page.getByRole('checkbox', { name: /PMCM may record my name/ }).check();
  await page.getByRole('button', { name: 'Check me in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^You're in/ })).toBeVisible();
});

test('signed-out visitors are redirected before private dashboards render', async ({ page }) => {
  for (const url of [`${origins.client}/dashboard`, `${origins.supplier}/dashboard`, `${origins.event}/dashboard`, `${origins.event}/coordinator?view=tasks`]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByLabel('Email address')).toBeVisible();
  }
  await page.goto(`${origins.guest}/dashboard`);
  await expect(page).toHaveURL(/\/open/);
});

test('client credentials do not open PMCM or supplier workspaces', async ({ page }) => {
  for (const role of ['event', 'supplier']) {
    await page.goto(`${origins[role]}/sign-in`);
    await fillStable(page.getByLabel('Email address'), 'ana@ayala.test');
    await usePasswordSignIn(page);
    await fillStable(page.getByLabel('Password', { exact: true }), password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: /client/i })).toBeVisible();
    await expect(page).toHaveURL(/\/sign-in/);
  }
});
