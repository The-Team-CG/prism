import { eventFileLogicalTarget, type EventFileCategory, type PrismStoredObject } from '@prism/types';
import { deleteStorageObject, getStorageObjectDownload, setStorageObjectExpiry, uploadStorageObject } from '@prism/api-client';
import { eventApi, storedEventAccessToken } from '@/lib/prism-api';

export const pmcmDocumentRepository = {
  list(eventId: string): Promise<PrismStoredObject[]> {
    return eventApi.events.storageObjects(eventId);
  },

  upload(file: File, eventId: string, category: EventFileCategory, attemptId: string) {
    return uploadStorageObject(file, {
      eventId,
      ownerRecordType: 'event',
      ownerRecordId: eventId,
      logicalTarget: eventFileLogicalTarget(eventId, category, attemptId),
      usage: 'event_deliverable',
    }, { authToken: storedEventAccessToken() });
  },

  uploadForSuppliers(file: File, eventId: string, attemptId: string) {
    return uploadStorageObject(file, {
      eventId,
      ownerRecordType: 'event',
      ownerRecordId: eventId,
      logicalTarget: `quote-request-file:${eventId}:${attemptId}`,
      usage: 'quote_request_attachment',
    }, { authToken: storedEventAccessToken() });
  },

  setExpiry(objectId: string, expiresAt: string | null): Promise<PrismStoredObject> {
    return setStorageObjectExpiry(objectId, { expiresAt }, { authToken: storedEventAccessToken() });
  },

  setCover(eventId: string, objectId: string | null) {
    return eventApi.lifecycle.setCover(eventId, { objectId });
  },

  remove(objectId: string): Promise<PrismStoredObject> {
    return deleteStorageObject(objectId, { authToken: storedEventAccessToken() });
  },

  download(objectId: string) {
    return getStorageObjectDownload(objectId, { authToken: storedEventAccessToken() });
  },
};
