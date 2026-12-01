import { describe, expect, it } from 'vitest';
import { dueAtBeforeEvent, fileRequestAnnouncement, fileRequestRecipients, isFileRequestDueSoon } from './file-request-rules';

describe('file request rules', () => {
  it('puts a "days before the event" due date at the end of that Philippine day', () => {
    // An event on 10 Dec is stored as 10 Dec 00:00 UTC; 7 days before is the end of 3 Dec in Manila.
    expect(dueAtBeforeEvent(new Date('2026-12-10T00:00:00.000Z'), 7).toISOString()).toBe('2026-12-03T15:59:59.000Z');
    expect(dueAtBeforeEvent(new Date('2026-12-10T00:00:00.000Z'), 0).toISOString()).toBe('2026-12-10T15:59:59.000Z');
  });

  it('counts a file as due soon from three Philippine days out until it is late', () => {
    const now = new Date('2026-12-01T02:00:00.000Z'); // 1 Dec, 10:00 in Manila
    expect(isFileRequestDueSoon('2026-12-04T15:59:59.000Z', now)).toBe(true);
    expect(isFileRequestDueSoon('2026-12-05T15:59:59.000Z', now)).toBe(false);
    expect(isFileRequestDueSoon('2026-11-30T15:59:59.000Z', now)).toBe(false);
    expect(isFileRequestDueSoon(undefined, now)).toBe(false);
  });

  it('sends a supplier request to the booked suppliers PMCM picked, at their own contact', () => {
    const suppliers = [
      { supplierId: 's1', supplierName: 'Atlas Sound', email: 'atlas@example.test' },
      { supplierId: 's2', supplierName: 'Bravo Lights', email: 'bravo@example.test' },
      { supplierId: 's3', supplierName: 'No Mail Co', email: null },
    ];
    expect(fileRequestRecipients({ ownerRole: 'supplier', targetSupplierIds: [] }, suppliers).map((recipient) => recipient.key)).toEqual(['supplier:s1', 'supplier:s2']);
    expect(fileRequestRecipients({ ownerRole: 'supplier', targetSupplierIds: ['s2'] }, suppliers)).toEqual([{ key: 'supplier:s2', address: 'bravo@example.test', name: 'Bravo Lights' }]);
    expect(fileRequestRecipients({ ownerRole: 'client', targetSupplierIds: [] }, suppliers)).toEqual([{ key: 'client', address: 'Client', name: 'the client' }]);
    expect(fileRequestRecipients({ ownerRole: 'pmcm-admin', targetSupplierIds: [] }, suppliers)).toEqual([]);
  });

  it('tells someone about every new file in one message', () => {
    expect(fileRequestAnnouncement('HIMAP Year End Party', [{ label: 'Venue permit', dueAt: new Date('2026-12-03T15:59:59.000Z') }]))
      .toBe('PMCM needs "Venue permit" for HIMAP Year End Party, due Dec 3, 2026. Send it from your Files page.');
    expect(fileRequestAnnouncement('HIMAP Year End Party', [{ label: 'Guest list', dueAt: null }, { label: 'Speaker IDs', dueAt: null }, { label: 'Venue permit', dueAt: null }]))
      .toBe('PMCM needs 3 files for HIMAP Year End Party: "Guest list", "Speaker IDs" and "Venue permit". Send them from your Files page.');
  });
});
