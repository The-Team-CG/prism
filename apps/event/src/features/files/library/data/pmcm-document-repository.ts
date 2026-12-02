import { eventFileLogicalTarget, type EventFileCategory, type PrismStoredObject } from '@prism/types';
import { deleteStorageObject, getStorageObjectDownload, setStorageObjectExpiry, uploadStorageObject } from '@prism/api-client';
import { eventApi } from '@/lib/prism-api';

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
    }, {});
  },

  uploadForSuppliers(file: File, eventId: string, attemptId: string) {
    return uploadStorageObject(file, {
      eventId,
      ownerRecordType: 'event',
      ownerRecordId: eventId,
      logicalTarget: `quote-request-file:${eventId}:${attemptId}`,
      usage: 'quote_request_attachment',
    }, {});
  },

  setExpiry(objectId: string, expiresAt: string | null): Promise<PrismStoredObject> {
    return setStorageObjectExpiry(objectId, { expiresAt }, {});
  },

  setCover(eventId: string, objectId: string | null) {
    return eventApi.lifecycle.setCover(eventId, { objectId });
  },

  remove(objectId: string): Promise<PrismStoredObject> {
    return deleteStorageObject(objectId, {});
  },

  download(objectId: string) {
    return getStorageObjectDownload(objectId, {});
  },
};
