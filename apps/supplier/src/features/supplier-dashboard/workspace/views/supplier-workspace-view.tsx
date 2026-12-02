"use client";

import { RefreshCcw } from "lucide-react";
import { Button } from "@prism/ui/components/button";
import { PrismDashboardShell } from "@prism/ui";
import { useSupplierWorkspaceViewModel } from "../view-models/use-supplier-workspace-view-model";
import { useSupplierUnreadMessages } from "../view-models/use-supplier-unread-messages";
import { useSupplierUnreadNotices } from "../../notifications/view-models/use-supplier-unread-notices";
import { useNewPayouts } from "../view-models/use-new-payouts";
import { SUPPLIER_MOBILE_BAR, supplierAccountMenuItems, supplierCommandActions, supplierNavItems } from "../model/supplier-workspace-nav";
import type { SupplierDashboardSection } from "../model/supplier-workspace-types";
import { SupplierWorkspaceBanners, SupplierWorkspaceLoading, SupplierWorkspaceSkeleton, SupplierWrongPortalView } from "./sections/supplier-workspace-states";
import { SupplierWorkspaceSection } from "./sections/supplier-workspace-section";

const ACCOUNT_MENU_SECTIONS: ReadonlySet<string> = new Set(["support", "account", "privacy"]);

type SupplierVm = ReturnType<typeof useSupplierWorkspaceViewModel>;

/** A booking's page leads with the event itself, so its title is kept for screen readers and the breadcrumb. */
function bookingNameOf(bookingId: string | undefined, readinessBoard: SupplierVm["readinessBoard"]): string | null {
  if (!bookingId) return null;
  return readinessBoard?.items.find((item) => item.requestId === bookingId)?.eventName ?? "Booking";
}

/** The shell's title and breadcrumb: a booking's event, or the section. Account menu pages name themselves. */
function shellHeading(bookingName: string | null, meta: NonNullable<SupplierVm["meta"]>, section: SupplierDashboardSection) {
  if (bookingName) return { title: bookingName, description: undefined, titleClassName: "sr-only", breadcrumb: ["Bookings", bookingName] };
  return { title: meta.title, description: meta.description, titleClassName: undefined, breadcrumb: ACCOUNT_MENU_SECTIONS.has(section) ? [meta.title] : undefined };
}

/** Calendar, Messages and a booking's page use the full width; the rest keep a readable column. */
function contentWidth(section: SupplierDashboardSection, booking: boolean): string {
  return section === "calendar" || section === "messages" || booking ? "space-y-5" : "max-w-5xl space-y-5";
}

export function SupplierWorkspaceView({ section: routeSection, bookingId }: { section: SupplierDashboardSection; bookingId?: string }) {
  const vm = useSupplierWorkspaceViewModel(routeSection);
  const { session, workspace, readinessBoard, section, setSection, error, notice, busy, derived, meta } = vm;
  const messagesUnread = useSupplierUnreadMessages(session);
  const noticesUnread = useSupplierUnreadNotices(session);
  const payouts = useNewPayouts(session?.id, vm.workflowWorkspace?.payables ?? [], section === "payments");

  if (!session) return <SupplierWorkspaceLoading />;
  if (session.role !== "supplier") return <SupplierWrongPortalView onSignIn={vm.goToSignIn} />;
  if (!meta) return <SupplierWorkspaceLoading />;
  const loading = !workspace && !error;
  const bookingName = bookingNameOf(bookingId, readinessBoard);
  const heading = shellHeading(bookingName, meta, section);

  const {
    quoteByRequest,
    openRequests,
    selectedRequests,
    selectedQuotes,
    quoteNeedingSubmission,
    handoffPending,
    needsActionCount,
    eventsThisMonth,
  } = derived;

  return (
    <PrismDashboardShell
      portal="supplier"
      roleLabel="Supplier portal"
      title={heading.title}
      description={heading.description}
      titleClassName={heading.titleClassName}
      breadcrumb={heading.breadcrumb}
      activeItemId={section}
      navItems={supplierNavItems({
        needsActionCount,
        quoteNeedingSubmission,
        handoffPending,
        messagesUnread,
        noticesUnread,
        newPayouts: payouts.badgeCount,
      })}
      sidebarMode="single"
      onNavSelect={(id) => setSection(id as typeof section)}
      user={{ name: session.name, detail: session.organization, initials: session.name.slice(0, 2).toUpperCase() }}
      searchPlaceholder="Search quotes, requests…"
      commandActions={supplierCommandActions({
        quoteNeedingSubmission,
        openRequestCount: openRequests.length,
        handoffPending,
        readinessInfoCount: readinessBoard?.counts.info ?? null,
        onNavigate: setSection,
      })}
      accountMenuItems={supplierAccountMenuItems(setSection)}
      onSignOut={() => void vm.signOut()}
      headerActions={
        <>
          <Button variant="outline" size="icon" disabled={busy === "refresh"} onClick={() => void vm.refresh()} className="size-9 rounded-lg" aria-label="Refresh">
            <RefreshCcw className="size-3.5" />
          </Button>
        </>
      }
      mobileBar={SUPPLIER_MOBILE_BAR}
    >
      {loading ? (
        <SupplierWorkspaceSkeleton />
      ) : (
      <div className={contentWidth(section, bookingName !== null)}>
        <SupplierWorkspaceBanners error={error} notice={notice} />
        <SupplierWorkspaceSection
          section={section}
          bookingId={bookingId}
          session={session}
          workspace={workspace}
          workflowWorkspace={vm.workflowWorkspace}
          freshPayouts={payouts.fresh}
          error={error}
          quoteByRequest={quoteByRequest}
          openRequests={openRequests}
          selectedRequests={selectedRequests}
          selectedQuotes={selectedQuotes}
          quoteNeedingSubmission={quoteNeedingSubmission}
          handoffPending={handoffPending}
          needsActionCount={needsActionCount}
          eventsThisMonth={eventsThisMonth}
          readinessBoard={readinessBoard}
          forms={vm.forms}
          busy={busy}
          readinessNotes={vm.readinessNotes}
          statusNotes={vm.statusNotes}
          onNavigate={setSection}
          onRefresh={() => void vm.refresh()}
          onUpdateForm={vm.updateForm}
          onSubmitQuote={vm.submitQuote}
          onReadinessNoteChange={vm.setReadinessNote}
          onStatusNoteChange={vm.setStatusNote}
          onConfirmAssignment={(req) => void vm.confirmAssignment(req)}
          onWithdraw={(req, form) => void vm.withdraw(req, form)}
          onConfirmReadiness={(req) => void vm.confirmReadiness(req)}
          onSaveContract={(req, file, contractTotal) => void vm.saveContract(req, file, contractTotal)}
          onUpdateStatus={(req, status, photo) => void vm.updateStatus(req, status, photo)}
          onAcknowledgeSchedule={(requestId, revision) => void vm.acknowledgeSchedule(requestId, revision)}
          onRequestScheduleChange={(requestId, revision, reason) => void vm.requestScheduleChange(requestId, revision, reason)}
          onUpdateProgress={(taskId, note) => void vm.updateCreativeProgress(taskId, note)}
          onSubmitCreativeTask={(requestId, taskId, note, file) => void vm.submitCreativeTask(requestId, taskId, note, file)}
          onDownloadObject={(objectId) => void vm.downloadObject(objectId)}
        />
      </div>
      )}
    </PrismDashboardShell>
  );
}
