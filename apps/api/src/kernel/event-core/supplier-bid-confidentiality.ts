import { SupplierQuoteRequestStatus } from './ops.constants';

export const CONFIDENTIAL_EVENT_NAME = 'Confidential event';

export function isSupplierBidIdentityHidden(request: { confidentialBid: boolean; status: string }): boolean {
  return request.confidentialBid && request.status !== SupplierQuoteRequestStatus.Selected;
}
