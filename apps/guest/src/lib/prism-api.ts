import { createEventOpsClient, createGuestClient } from "@prism/api-client";

export const guestApi = createEventOpsClient();

export const guestRoutesApi = createGuestClient();
