import type {
  AcknowledgeClientDeliverableInput,
  CreateClientFloorPlanAnnotationInput,
  CreateFloorPlanPreferenceInput,
  DecideClientFloorPlanInput,
  EditPublicInquiryInput,
  PrismBriefing,
  PrismClientCloseoutResponse,
  PrismClientCloseoutWorkspace,
  PrismClientFloorPlanReview,
  PrismClientFloorplanSnapshotType,
  PrismClientOcularVisit,
  PrismClientSharedFloorplanEntry,
  PrismFloorPlanDraft,
  PrismInquiryDraft,
  PrismPublicInquiryEdit,
  SaveInquiryDraftInput,
  SubmitBriefingInput,
  SubmitClientCloseoutResponseInput,
  SubmitClientOcularVisitInput,
} from "@prism/types";

export interface EventOpsClientPortalContract {
  clientPortal: {
    closeout(eventId: string): Promise<PrismClientCloseoutWorkspace>;
    acknowledgeWrapUp(eventId: string, input: AcknowledgeClientDeliverableInput): Promise<unknown>;
    acknowledgeDeliverable(eventId: string, documentId: string, input: AcknowledgeClientDeliverableInput): Promise<unknown>;
    submitCloseoutResponse(eventId: string, input: SubmitClientCloseoutResponseInput): Promise<PrismClientCloseoutResponse>;
    revokeTestimonialConsent(eventId: string): Promise<PrismClientCloseoutResponse>;
    floorplanReview(eventId: string, draftId: string): Promise<PrismClientFloorPlanReview>;
    decideFloorplan(eventId: string, draftId: string, input: DecideClientFloorPlanInput): Promise<unknown>;
    annotateFloorplan(eventId: string, draftId: string, input: CreateClientFloorPlanAnnotationInput): Promise<unknown>;
    submitOcularVisit(eventId: string, input: SubmitClientOcularVisitInput): Promise<PrismClientOcularVisit>;
    submitBriefing(eventId: string, input: SubmitBriefingInput): Promise<PrismBriefing>;
    createFloorplanPreference(eventId: string, input: CreateFloorPlanPreferenceInput): Promise<PrismFloorPlanDraft>;
    floorplanSnapshot<TSnapshot = unknown>(eventId: string, draftId: string, type: PrismClientFloorplanSnapshotType): Promise<TSnapshot>;
    sharedFloorplans(): Promise<PrismClientSharedFloorplanEntry[]>;
    saveInquiryDraft(draftToken: string, input: SaveInquiryDraftInput): Promise<PrismInquiryDraft>;
    inquiryDraft(draftToken: string): Promise<PrismInquiryDraft>;
    discardInquiryDraft(draftToken: string): Promise<void>;
    inquiryEdit(editToken: string): Promise<PrismPublicInquiryEdit>;
    saveInquiryEdit(editToken: string, input: EditPublicInquiryInput): Promise<PrismPublicInquiryEdit>;
  };
}
