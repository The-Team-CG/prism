import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SupplierQuoteRequestsController } from './supplier-quote-requests.controller';

const supplier = { userId: 'usr_sonic', role: 'supplier', email: 'ops@sonic.test', name: 'Sonic Line' } as never;

function controller(owns: boolean) {
  const request = { id: 'qr_sonic', eventId: 'evt_1', roundId: 'round_1' };
  const commercial = {
    submitSupplierQuote: vi.fn(async () => ({ id: 'quote_1' })),
    reviseSupplierQuote: vi.fn(async () => ({ id: 'quote_1' })),
    quoteRequestFiles: vi.fn(async () => []),
    readQuoteRequestFile: vi.fn(async () => ({ file: { fileName: 'Plan.pdf', contentType: 'application/pdf' }, bytes: new Uint8Array([1]) })),
  };
  const suppliers = {
    requireOwnQuoteRequest: vi.fn(async () => {
      if (!owns) throw new ForbiddenException('Supplier cannot access this quote request');
      return request;
    }),
  };
  const access = { resolveActor: vi.fn(() => ({ role: 'supplier', email: 'ops@sonic.test', verified: true })) };
  return { routes: new SupplierQuoteRequestsController(commercial as never, suppliers as never, access as never), commercial };
}

describe('SupplierQuoteRequestsController', () => {
  it('lets a supplier quote on, list and download the files of their own request', async () => {
    const { routes, commercial } = controller(true);
    await expect(routes.submitQuote('qr_sonic', { amount: 50000 } as never, supplier)).resolves.toEqual({ quoteId: 'quote_1' });
    await expect(routes.files('qr_sonic', supplier)).resolves.toEqual({ files: [] });
    await routes.downloadFile('qr_sonic', 'file_plan', supplier);
    expect(commercial.readQuoteRequestFile).toHaveBeenCalledWith(expect.objectContaining({ id: 'qr_sonic' }), 'file_plan');
  });

  it("refuses another supplier's request before anything is read or saved", async () => {
    const { routes, commercial } = controller(false);
    await expect(routes.submitQuote('qr_other', { amount: 50000 } as never, supplier)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(routes.reviseQuote('qr_other', { amount: 50000 } as never, supplier)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(routes.files('qr_other', supplier)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(routes.downloadFile('qr_other', 'file_plan', supplier)).rejects.toBeInstanceOf(ForbiddenException);
    expect(commercial.submitSupplierQuote).not.toHaveBeenCalled();
    expect(commercial.reviseSupplierQuote).not.toHaveBeenCalled();
    expect(commercial.quoteRequestFiles).not.toHaveBeenCalled();
    expect(commercial.readQuoteRequestFile).not.toHaveBeenCalled();
  });
});
