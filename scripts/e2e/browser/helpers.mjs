import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { PRISM_PRIVACY_NOTICE_VERSION } from '@prism/types';
import { totp } from '../lifecycle/lib.mjs';

export const origins = { client: 'http://127.0.0.1:3301', supplier: 'http://127.0.0.1:3302', guest: 'http://127.0.0.1:3303', event: 'http://127.0.0.1:3304' };
export const adminToken = JSON.parse(readFileSync(join(process.env.BROWSER_RUN_DIRECTORY, 'actors.json'), 'utf8')).adminToken;
export const password = process.env.PRISM_SEED_PASSWORD_CLIENT;
// Public submissions (every fixture inquiry) are limited to 10 a minute per address. The suite creates them faster than
// that late in a run, so a throttled request waits out the API's Retry-After instead of failing the test.
const THROTTLE_RETRIES = 2;
async function waitForRetryAfter(response) {
  const seconds = Number(response.headers.get('retry-after'));
  await new Promise(resolve => setTimeout(resolve, (seconds > 0 ? Math.min(seconds, 60) : 5) * 1000));
}
// Every inquiry submission, fixture or form, counts against that limit. Spacing them below it up front keeps a form
// submission from being the one that gets throttled, which the browser cannot retry the way api() does.
const SUBMISSION_WINDOW_MS = 60_000;
const SUBMISSIONS_PER_WINDOW = 8;
const submissionTimes = [];
export async function paceInquirySubmission() {
  const now = Date.now();
  while (submissionTimes.length && now - submissionTimes[0] >= SUBMISSION_WINDOW_MS) submissionTimes.shift();
  if (submissionTimes.length >= SUBMISSIONS_PER_WINDOW) {
    await new Promise(resolve => setTimeout(resolve, SUBMISSION_WINDOW_MS - (now - submissionTimes[0])));
    return paceInquirySubmission();
  }
  submissionTimes.push(Date.now());
}
export async function api(method, path, body, token = adminToken) {
  let response;
  for (let attempt = 0; attempt <= THROTTLE_RETRIES; attempt += 1) {
    response = await fetch(`${process.env.E2E_API_URL}${path}`, { method, signal: AbortSignal.timeout(30_000), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (response.status !== 429 || attempt === THROTTLE_RETRIES) break;
    await waitForRetryAfter(response);
  }
  if (!response.ok) throw new Error(`Browser fixture ${method} ${path.split('?')[0]} failed (${response.status}).`);
  const text = await response.text();
  const json = text ? JSON.parse(text) : undefined;
  return json && Object.keys(json).length === 1 && 'data' in json ? json.data : json;
}
async function mailpitJson(path) {
  const response = await fetch(`${process.env.PRISM_MAILPIT_URL}/api/v1/${path}`);
  if (!response.ok) throw new Error(`Local Mailpit ${path.split('/')[0]} request failed with HTTP ${response.status}.`);
  return response.json();
}
export async function inbox(email, pathPart) {
  let found;
  const ruledOut = new Set();
  await expect.poll(async () => {
    const result = await mailpitJson(`search?query=${encodeURIComponent(`to:${email}`)}`);
    for (const summary of result.messages ?? []) {
      if (ruledOut.has(summary.ID)) continue;
      const message = await mailpitJson(`message/${summary.ID}`);
      if ((message.Text ?? '').includes(pathPart) && message.To?.some(to => to.Address === email)) { found = message; return true; }
      ruledOut.add(summary.ID);
    }
    return false;
  }, { timeout: 45_000, message: 'Expected recipient-specific test email in local Mailpit' }).toBe(true);
  return found;
}
export function mailLink(message, pathPart, origin) {
  const link = message.Text.match(/https?:\/\/[^\s<>"']+/g)?.find(value => value.includes(pathPart));
  if (!link || new URL(link).origin !== origin) throw new Error('Test email did not contain the intended local portal link.');
  return link;
}
export async function createInquiry(label = 'Browser acceptance', { daysAhead = 180 } = {}) {
  const id = randomUUID();
  const email = `browser-${id}@example.test`;
  const eventDate = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
  await paceInquirySubmission();
  const inquiry = await api('POST', '/inquiries', { clientName: 'Browser Test Client', companyName: 'Synthetic Browser Tests', email, eventName: `${label} ${id}`, eventType: 'Conference', eventDate, clientType: 'Corporate', source: 'P.R.I.S.M Website', message: 'Phone: 0917 123 4567\nExpected guests: 120', privacyConsentAccepted: true, privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION }, null);
  return { ...inquiry, email, eventDate };
}
export async function acceptedClient(label, options) {
  const inquiry = await createInquiry(label, options);
  await api('PATCH', `/inquiries/${inquiry.id}/status`, { status: 'accepted' });
  const mail = await inbox(inquiry.email, '/activate');
  return { inquiry, activation: mailLink(mail, '/activate', origins.client), mail };
}
/** Typed signatures for the conforme fixtures: PMCM's approver, and the client's representative. */
export const CONFORME_APPROVER = { mark: { kind: 'typed', name: 'Browser Approver' }, title: 'Events Director' };
export const CONFORME_CLIENT = { mark: { kind: 'typed', name: 'Browser Test Client' }, representativeName: 'Browser Test Client', designation: 'Events Lead', companyAddress: '1 Synthetic Street, Makati City' };
export async function freshEvent(label, options) {
  const { inquiry, activation } = await acceptedClient(label, options);
  await api('POST', '/auth/activate', { token: new URL(activation).searchParams.get('token'), password }, null);
  const client = await api('POST', '/auth/login', { email: inquiry.email, password }, null);
  if (client.privacyNoticeRequired) await api('POST', '/auth/privacy-notice/acknowledge', { version: PRISM_PRIVACY_NOTICE_VERSION }, client.accessToken);
  // Acceptance opens the event with a briefing-and-proposal portal; the conforme comes after the client approves the proposal.
  const listed = await api('GET', '/events', undefined, client.accessToken);
  const eventId = (listed.items ?? listed).find(event => event.inquiryId === inquiry.id)?.id;
  if (!eventId) throw new Error('Accepting the inquiry did not open the client event.');
  const estimate = await api('POST', `/events/${eventId}/cost-estimates`, { budgetAmount: 100000, lines: [{ category: 'Venue', description: 'Event scope', quantity: 1, unitAmount: 100000 }], notes: '' });
  await api('POST', `/events/${eventId}/proposal/versions`, { costEstimateId: estimate.id, title: 'Event scope proposal', summary: 'Agreed event scope', revisionNote: '' });
  await api('PATCH', `/events/${eventId}/proposal/review`, { action: 'approve' }, client.accessToken);
  // PMCM prepares the conforme from the approved proposal and signs it as approver; the client's signature completes it.
  const execution = await api('POST', `/inquiries/${inquiry.id}/conforme-executions`, { vatEnabled: false, notes: [], approver: CONFORME_APPROVER });
  const sign = { executionId: execution.id, templateVersion: execution.templateVersion, documentSha256: execution.documentSha256, ...CONFORME_CLIENT };
  const signed = await api('POST', '/client/conforme-execution/sign', sign, client.accessToken);
  return { ...inquiry, eventId: signed.eventId, clientToken: client.accessToken };
}
/** A form that sent closes on a short confirmation (a check, what happened, Done); close it to carry on. */
export async function closeSuccess(page, title) {
  const confirmation = page.getByRole('dialog', { name: title });
  await confirmation.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(confirmation).toBeHidden();
}
export async function usePasswordActivation(page) {
  const toggle = page.getByRole('button', { name: 'set a password instead', exact: true });
  await toggle.click();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
}

export async function usePasswordSignIn(page) {
  const toggle = page.getByRole('button', { name: 'Sign in with password', exact: true });
  const passwordField = page.getByLabel('Password', { exact: true });
  await expect(async () => {
    if (!(await passwordField.isVisible())) await toggle.click();
    await expect(passwordField).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

/** A controlled input can reset during hydration; retry until the page retains the value. */
export async function fillStable(locator, value) {
  await expect(async () => {
    await locator.fill(value);
    await expect(locator).toHaveValue(value, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}
export async function privacyIfNeeded(page) {
  // Coordinators land in their own portal at /coordinator; everyone else on /dashboard.
  await page.waitForURL(/\/privacy|\/dashboard|\/coordinator/, { timeout: 30_000 });
  if (page.url().includes('/privacy')) await page.getByRole('button', { name: 'Agree and continue', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard|\/coordinator/, { timeout: 60_000 });
}
export async function signInPmcm(page, email = 'approver@pmcm.test') {
  await page.goto(`${origins.event}/sign-in`);
  await fillStable(page.getByLabel('Email address'), email);
  await usePasswordSignIn(page);
  await fillStable(page.getByLabel('Password', { exact: true }), email === 'marco@pmcm.test' ? process.env.PRISM_SEED_PASSWORD_COORDINATOR : process.env.PRISM_SEED_PASSWORD_ADMIN);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const code = page.getByLabel('Authenticator code');
  const sessionFile = join(process.env.BROWSER_RUN_DIRECTORY, `${email === 'marco@pmcm.test' ? 'coordinator' : 'pmcm'}-session.json`);
  // PMCM admins must use MFA; coordinators sign straight in. Wait for whichever screen this account gets.
  await expect.poll(async () => (await code.isVisible()) || /\/(privacy|dashboard|coordinator)/.test(page.url()), { timeout: 20_000 }).toBe(true);
  if (!(await code.isVisible())) {
    await privacyIfNeeded(page);
    await page.context().storageState({ path: sessionFile });
    return;
  }
  const file = join(process.env.BROWSER_RUN_DIRECTORY, 'browser-mfa.json');
  let secret;
  // First sign-in shows the key to add to an authenticator app (with Copy key); later ones ask for the code only.
  const enrolling = await page.getByRole('button', { name: 'Copy key', exact: true }).isVisible();
  if (enrolling) {
    secret = (await page.locator('code').first().innerText()).replace(/\s+/g, '');
    const secrets = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    writeFileSync(file, JSON.stringify({ ...secrets, [email]: secret }), { mode: 0o600 });
  } else if (existsSync(file)) secret = JSON.parse(readFileSync(file, 'utf8'))[email];
  if (!secret) throw new Error('Browser MFA setup key is unavailable.');
  const verify = page.getByRole('button', { name: enrolling ? 'Verify and continue' : 'Verify code', exact: true });
  await code.fill('123');
  await expect(verify).toBeDisabled();
  await code.fill(totp(secret));
  await expect(verify).toBeEnabled();
  await verify.click();
  if (enrolling) {
    await expect(page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem')).toHaveCount(10);
    // Going on waits until the codes are kept: downloading them counts.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await download;
    await page.getByRole('button', { name: 'Continue to P.R.I.S.M.', exact: true }).click();
  }
  await privacyIfNeeded(page);
  await page.context().storageState({ path: sessionFile });
}

export async function persona(browser, role, device = {}) {
  const state = join(process.env.BROWSER_RUN_DIRECTORY, `${role}-session.json`);
  const context = await browser.newContext({ ...device, ...(existsSync(state) ? { storageState: state } : {}) });
  const page = await context.newPage();
  if (!existsSync(state)) {
    if (role === 'pmcm' || role === 'coordinator') await signInPmcm(page, role === 'pmcm' ? 'approver@pmcm.test' : 'marco@pmcm.test');
    else {
      await page.goto(`${origins[role]}/sign-in`);
      await fillStable(page.getByLabel('Email address'), role === 'client' ? 'ana@ayala.test' : 'ops@xperto.test');
      await usePasswordSignIn(page);
      await fillStable(page.getByLabel('Password', { exact: true }), role === 'client' ? password : process.env.PRISM_SEED_PASSWORD_SUPPLIER);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await privacyIfNeeded(page);
      await context.storageState({ path: state });
    }
  }
  return { context, page };
}

/**
 * The page's width against the phone or tablet it is shown on, what pushes it wide, and text cut off inside it.
 * Mobile emulation zooms out to fit wide content, which stretches window.innerWidth along with it, so the device width
 * is the root element's clientWidth.
 */
export async function pageWidths(page) {
  return page.evaluate(() => {
    const scrollWidth = document.documentElement.scrollWidth;
    const viewportWidth = document.documentElement.clientWidth;
    const describe = (element, right) => {
      const classes = typeof element.className === 'string' ? element.className.trim().split(/\s+/).slice(0, 6).join('.') : '';
      return `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''} → ${Math.round(right)}px "${(element.textContent ?? '').trim().slice(0, 40)}"`;
    };
    const clips = element => ['hidden', 'clip', 'auto', 'scroll'].includes(getComputedStyle(element).overflowX);
    const insideClip = element => {
      for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) if (clips(node)) return node;
      return null;
    };
    const elements = [...document.body.querySelectorAll('*')];
    // What pushes the page wide: elements past both the screen and their parent, that no ancestor clips or scrolls.
    const culprits = [];
    if (scrollWidth > viewportWidth + 1) {
      for (const element of elements) {
        const right = element.getBoundingClientRect().right;
        const parent = element.parentElement?.getBoundingClientRect().right ?? viewportWidth;
        const position = getComputedStyle(element).position;
        // An absolutely placed element can escape a scroller that is not its containing block, so it stays a suspect.
        if (right <= viewportWidth + 1 || right <= parent + 1 || position === 'fixed' || (position !== 'absolute' && insideClip(element))) continue;
        if (position !== 'absolute' && !element.checkVisibility()) continue;
        culprits.push(describe(element, right));
        if (culprits.length === 5) break;
      }
    }
    // Text a hidden-overflow box cuts off without an ellipsis: the page fits, but part of what it says is not shown.
    // An ellipsis on the way up is a deliberate shortening, and a 1px box is screen-reader text.
    const truncated = (element, box) => {
      for (let node = element; node && node !== box; node = node.parentElement) if (getComputedStyle(node).textOverflow === 'ellipsis') return true;
      return getComputedStyle(box).textOverflow === 'ellipsis';
    };
    const clipped = [];
    for (const element of elements) {
      if (element.children.length || !(element.textContent ?? '').trim() || element.closest('[aria-hidden="true"]')) continue;
      // Not drawn at all, such as a closed <details> row: nothing is cut off that anyone could see.
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      const box = insideClip(element);
      if (!box || ['auto', 'scroll'].includes(getComputedStyle(box).overflowX) || box.getBoundingClientRect().width <= 1 || truncated(element, box)) continue;
      const right = element.getBoundingClientRect().right;
      const edge = box.getBoundingClientRect().right;
      if (right <= edge + 1) continue;
      clipped.push(describe(element, right));
      if (clipped.length === 5) break;
    }
    return { scrollWidth, viewportWidth, culprits, clipped };
  });
}

export async function fitsViewport(page) {
  const { scrollWidth, viewportWidth, culprits } = await pageWidths(page);
  return scrollWidth <= viewportWidth + 1 ? true : culprits;
}
