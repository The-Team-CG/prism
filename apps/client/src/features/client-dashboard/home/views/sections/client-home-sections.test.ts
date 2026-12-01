import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PrismClientActionCenter } from '@prism/types';
import { selectClientAccountActions } from '../../../workspace/model/client-dashboard-selectors';
import { ClientHomeTodo } from './client-home-sections';

describe('ClientHomeTodo', () => {
  const base = { id: 'briefing:evt_two', stage: 'needs_client' as const, kind: 'briefing' as const, priority: 'attention' as const, label: 'Complete event briefing', description: '', status: 'missing', eventId: 'evt_two', eventName: 'Second event' };
  const render = (items: PrismClientActionCenter['items']) => {
    const center: PrismClientActionCenter = { generatedAt: '2026-10-19T00:00:00.000Z', counts: { critical: 0, warning: 0, attention: items.length, info: 0 }, items };
    return renderToStaticMarkup(createElement(ClientHomeTodo, { actionCenter: center, actions: selectClientAccountActions(center), runClientAction: vi.fn(), todayKey: '2026-10-19' }));
  };

  it('lists what the client owes across events, most urgent first, with each event and leaves out news', () => {
    const markup = render([
      { ...base, id: 'closure:evt_one', kind: 'closure', priority: 'info', label: 'Upload signed venue permit', eventId: 'evt_one', eventName: 'First event' },
      { ...base, id: 'billing:evt_one', kind: 'billing', priority: 'critical', label: 'Pay the deposit', eventId: 'evt_one', eventName: 'First event' },
      base,
      { ...base, id: 'statement:evt_one', stage: 'to_review', kind: 'billing', priority: 'info', label: 'Billing statement available' },
    ]);
    expect(markup).toContain('>To do<');
    expect(markup.indexOf('Pay the deposit')).toBeLessThan(markup.indexOf('Complete event briefing'));
    expect(markup.indexOf('Complete event briefing')).toBeLessThan(markup.indexOf('Upload signed venue permit'));
    expect(markup).toContain('Second event');
    expect(markup).not.toContain('Billing statement available');
  });

  it('says the client is all caught up when nothing waits on them', () => {
    expect(render([{ ...base, stage: 'with_pmcm' }])).toContain('all caught up');
  });
});
