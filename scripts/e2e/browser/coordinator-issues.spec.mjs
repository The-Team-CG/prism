import { test, expect } from '@playwright/test';
import { projectDevice } from './browser-devices.mjs';
import { api, freshEvent, origins, persona } from './helpers.mjs';
import { approvedOfficialPlan, approvedProposal, closeAll, tokenFor } from './journey-fixtures.mjs';

test('a coordinator reports an issue on event day, PMCM resolves it in live ops with a note, and the coordinator sees it resolved', async ({ browser }, info) => {
  const device = projectDevice(info.project.name);
  // A coordinator cannot hold two events on one day, so each viewport's event gets its own date.
  const event = await freshEvent('Browser coordinator issue', { daysAhead: info.project.name === 'mobile' ? 202 : 201 });
  await approvedOfficialPlan(event);
  await approvedProposal(event);
  const assignment = await api('POST', `/events/${event.eventId}/coordinators`, { coordinatorId: 'coord_marco', role: 'General Coordinator' });
  const marco = await tokenFor('marco@pmcm.test', process.env.PRISM_SEED_PASSWORD_COORDINATOR);
  await api('PATCH', `/events/${event.eventId}/coordinators/${assignment.id}/acknowledge`, { decision: 'acknowledged' }, marco);
  await api('POST', `/events/${event.eventId}/start-event-day`, {});
  const coordinator = await persona(browser, 'coordinator', device);
  const pmcm = await persona(browser, 'pmcm', device);
  const contexts = [coordinator.context, pmcm.context];
  const note = `Projector at stage left has no signal (${info.project.name})`;
  try {
    await coordinator.page.goto(`${origins.event}/coordinator?event=${event.eventId}&view=tasks`);
    await coordinator.page.getByRole('button', { name: 'Report an issue' }).first().click();
    const sheet = coordinator.page.getByRole('dialog', { name: 'Report an issue' });
    await sheet.getByRole('group', { name: 'Kind of problem' }).getByText('Equipment', { exact: true }).click();
    await sheet.getByPlaceholder('Caterer 30 minutes late, no word yet').fill(note);
    await sheet.getByRole('button', { name: 'Send to PMCM', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(coordinator.page.getByText(note, { exact: false }).first()).toBeVisible();

    await pmcm.page.goto(`${origins.event}/dashboard/events/${event.eventId}/live-ops`);
    const issues = pmcm.page.getByRole('region', { name: 'Urgent issues' });
    await expect(issues).toContainText(note);
    await issues.getByRole('button', { name: 'Mark resolved', exact: true }).click();
    // UAT 10.3: an issue is resolved only with a note.
    await expect(issues.getByRole('button', { name: 'Resolve issue', exact: true })).toBeDisabled();
    await issues.getByLabel('Resolution note').fill('Reseated the HDMI cable at the stage-left input');
    await issues.getByRole('button', { name: 'Resolve issue', exact: true }).click();
    await expect(issues.getByRole('button', { name: 'Mark resolved', exact: true })).toHaveCount(0);

    // Tasks & issues keeps resolved issues under Done, with how each was resolved.
    await coordinator.page.reload();
    await coordinator.page.getByRole('tab', { name: /^Done/ }).click();
    await expect(coordinator.page.getByRole('region', { name: /^Resolved issues/ })).toContainText('Reseated the HDMI cable at the stage-left input');
  } finally { await closeAll(contexts); }
});
