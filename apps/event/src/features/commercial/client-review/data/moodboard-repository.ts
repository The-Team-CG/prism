import { stylingMoodboardImages, stylingMoodboardTarget, type PrismStoredObject } from "@prism/types";
import { getStorageObjectDownload, uploadStorageObject } from "@prism/api-client";
import { eventApi, storedEventAccessToken } from "@/lib/prism-api";

export const moodboardRepository = {
  async list(eventId: string, itemId: string): Promise<PrismStoredObject[]> {
    return stylingMoodboardImages(await eventApi.events.storageObjects(eventId), itemId);
  },
  upload(file: File, eventId: string, itemId: string) {
    return uploadStorageObject(file, {
      eventId, ownerRecordType: "client_review_item", ownerRecordId: itemId,
      logicalTarget: stylingMoodboardTarget(itemId, crypto.randomUUID()), usage: "event_deliverable",
    }, { authToken: storedEventAccessToken() });
  },
  download: (objectId: string) => getStorageObjectDownload(objectId, { authToken: storedEventAccessToken() }),
};
