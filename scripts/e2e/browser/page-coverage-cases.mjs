import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CLIENT_DOSSIER_VIEWS, EVENT_WORKSPACE_ROUTE_TABS, SECTION_ROUTE_ITEMS } from '../../../apps/event/src/features/event-dashboard/shell/model/event-dashboard-routing.ts';
import { CLIENT_PORTAL_VIEW_HREFS, ROUTE_TO_DETAIL_TAB, dashboardHref } from '../../../apps/client/src/features/client-dashboard/workspace/model/client-dashboard-navigation.ts';
import { SUPPLIER_DASHBOARD_SECTIONS, supplierSectionHref } from '../../../apps/supplier/src/features/supplier-dashboard/workspace/model/supplier-workspace-types.ts';
import { validatedPageCoverageCases } from './page-coverage-report.mjs';

export function routeTemplates(app) {
  const root = join('apps', app, 'src/app');
  return readdirSync(root, { recursive: true }).filter(file => /(^|[\\/])page\.tsx$/.test(file)).map(file => {
    const parts = file.replaceAll('\\', '/').split('/').filter(part => !part.startsWith('(') && part !== 'page.tsx');
    return '/' + parts.join('/');
  });
}

export function pageCoverageCases(app, fixture) {
  const templates = routeTemplates(app);
  const cases = [];
  const add = (template, path, state = 'ready') => cases.push({ template, path, state });
  for (const template of templates) {
    if (!template.includes('[')) {
      // PMCM opening the coordinator portal is sent to its own dashboard; the coordinator phone test covers the portal.
      add(template, template, /activate|conforme/.test(template) ? 'link-or-access-state' : template === '/coordinator' ? 'other-role-redirect' : 'ready');
      continue;
    }
    if (app === 'client' && /\[(approvalView|billingView|calendarView|fileView|messageView)\]/.test(template)) {
      const prefix = template.slice(0, template.lastIndexOf('/')) + '/';
      for (const path of Object.values(CLIENT_PORTAL_VIEW_HREFS).filter(path => path.startsWith(prefix))) add(template, path);
      continue;
    }
    if (app === 'event') {
      const view = template.match(/\[(clientView|supplierView|teamView|eventView)\]/)?.[1];
      if (view) {
        const section = template.split('/')[2];
        const choices = view === 'clientView' ? CLIENT_DOSSIER_VIEWS.map(item => item.view)
            : view === 'eventView' ? Object.keys(EVENT_WORKSPACE_ROUTE_TABS)
              : Object.keys(SECTION_ROUTE_ITEMS[section] ?? {});
        if (!choices.length) throw new Error(`No registered variants for ${template}`);
        for (const choice of choices) add(template, template.replace(`[${view}]`, choice).replace('[clientId]', fixture.clientId).replace('[eventSlug]', fixture.eventId));
        continue;
      }
    }
    if (template.endsWith('/[section]')) {
      const sections = app === 'supplier' ? SUPPLIER_DASHBOARD_SECTIONS.filter(section => section !== 'dashboard') : Object.keys(ROUTE_TO_DETAIL_TAB);
      for (const section of sections) add(template, app === 'client' ? dashboardHref(section, fixture.eventId) : supplierSectionHref(section));
      continue;
    }
    if (app === 'supplier' && template === '/quote-requests/[token]') {
      add(template, '/quote-requests/legacy-link', 'legacy-quote-redirect');
      continue;
    }
    if (app === 'guest' && template === '/pass/[token]' && fixture.passToken) {
      add(template, `/pass/${encodeURIComponent(fixture.passToken)}`, 'personal-pass');
      add(template, '/pass/invalid', 'invalid-pass-link');
      continue;
    }
    let path = template.replace('[clientId]', fixture.clientId).replace('[eventId]', fixture.eventId).replace('[eventSlug]', app === 'guest' ? fixture.guestLobbySlug ?? fixture.eventId : fixture.eventId);
    // A supplier's booking page and PMCM's page for one supplier.
    path = path.replace('[requestId]', fixture.requestId).replace('[supplierId]', fixture.supplierId);
    if (path.includes('[draftId]')) {
      for (const snapshot of ['submitted', 'approved']) add(template, path.replace('[draftId]', fixture.draftId).replace('[snapshotType]', snapshot));
      continue;
    }
    if (path.includes('[sessionId]')) {
      if (fixture.gameSessionId) add(template, path.replace('[sessionId]', fixture.gameSessionId));
      add(template, path.replace('[sessionId]', 'unavailable-audit-session'), 'unavailable-session');
      continue;
    }
    if (path.includes('[')) throw new Error(`Unresolved route ${template}`);
    add(template, path);
  }
  return validatedPageCoverageCases(templates, cases);
}
