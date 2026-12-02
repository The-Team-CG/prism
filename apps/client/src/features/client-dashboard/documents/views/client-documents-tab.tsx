"use client";

import { ClientEventFileLibrary } from "../../files";
import { useClientWorkspace } from "../../workspace/shared";

export function ClientDocumentsTab() {
  const { selectedEvent } = useClientWorkspace();
  return selectedEvent ? <ClientEventFileLibrary key={selectedEvent.id} eventId={selectedEvent.id} /> : null;
}
