import { uploadStorageObject } from "@prism/api-client";
import { paymentReceiptEvidenceTarget, type SubmitClientPaymentInput } from "@prism/types";
import { clientApi, storedClientAccessToken } from "@/lib/prism-api";

export const clientPaymentRepository = {
  submit(eventId: string, input: SubmitClientPaymentInput) {
    return clientApi.commercial.submitClientPayment(eventId, input);
  },
  uploadProof(file: File, eventId: string, receiptId: string) {
    return uploadStorageObject(file, {
      eventId,
      ownerRecordType: "payment_receipt",
      ownerRecordId: receiptId,
      logicalTarget: paymentReceiptEvidenceTarget(receiptId, crypto.randomUUID()),
      usage: "payment_receipt_evidence",
    }, { authToken: storedClientAccessToken() });
  },
  attachProof(eventId: string, receiptId: string, objectId: string) {
    return clientApi.commercial.attachClientPaymentProof(eventId, receiptId, { objectId });
  },
};
