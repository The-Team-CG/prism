"use client";

import { useCallback, useState } from "react";
import { useResource } from "@prism/portal-query";
import { useListFilter } from "@/features/pmcm-kit";
import { FileRequirementsMatrixPanel } from "@/features/files/matrix";
import { pmcmFileSummaries } from "@/features/pmcm-overview";
import { PmcmFileLibraryView } from "@/features/files/library";
import { GeneratedDocumentsPanel } from "@/features/files/generated";
import { EventDestinationPicker } from "./event-destination-picker";
import { WorkspaceSubTabs } from "./workspace-sub-tabs";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { forgetPmcmReference } from "../../use-cases/load-dashboard-workspace";

export function EventDashboardFilesSectionView() {
  const { selectedEvent, quoteRequests, events, navigateEvent } = useEventDashboardLoadedRouteViewModel();
  const [part, setPart] = useListFilter("part", "library");
  const [openFileId, setOpenFileId] = useState<string | null>(null);
  const clearOpenFile = useCallback(() => setOpenFileId(null), []);
  const summaries = useResource(pmcmFileSummaries, selectedEvent ? null : "signed-in");
  const byEvent = new Map((summaries.data?.items ?? []).map((item) => [item.eventId, item]));
  return (

          selectedEvent ? (
            <WorkspaceSubTabs
              label="File sections"
              selectedId={part}
              onSelect={setPart}
              tabs={[
                {
                  id: "library",
                  label: "Library",
                  render: () => (
                    <div className="grid gap-6">
                      <PmcmFileLibraryView eventId={selectedEvent.id} coverObjectId={selectedEvent.coverObjectId ?? null} onCoverChange={forgetPmcmReference} openFileId={openFileId} onFileOpened={clearOpenFile} />
                      <GeneratedDocumentsPanel eventId={selectedEvent.id} inquiryId={selectedEvent.inquiryId} />
                    </div>
                  ),
                },
                { id: "required", label: "Requirements", render: () => <FileRequirementsMatrixPanel eventId={selectedEvent.id} eventType={selectedEvent.eventType} onOpenFile={(objectId) => { setOpenFileId(objectId); setPart("library"); }} suppliers={Array.from(new Map(quoteRequests.filter((request) => request.eventId === selectedEvent.id && request.status === "selected" && request.supplierId).map((request) => [request.supplierId!, { supplierId: request.supplierId!, supplierName: request.supplierName }])).values())} /> },
              ]}
            />
          ) : (
            <EventDestinationPicker
              events={events}
              description="Files are organized by event. Choose one to open its file hub."
              actionLabel="Open files"
              tab="files"
              onOpenEvent={(eventId) => navigateEvent(eventId, "files")}
              rowTally={(event) => byEvent.get(event.id) ?? null}
            />
          )
  );
}
