import type {
  AiEventRequest,
  ComplianceAdvisoryResult,
  EventIntelligenceResult,
  PAREApprovalRecord,
  PrismCanvaConnection,
  PrismCanvaDesign,
  PrismSupplierReliabilityScore,
  ThemeSuggestionResult,
} from "@prism/types";

export interface EventOpsPlatformContract {
  advisory: {
    compliance(input: AiEventRequest): Promise<ComplianceAdvisoryResult>;
    themes(input: AiEventRequest): Promise<ThemeSuggestionResult>;
    eventIntelligence(input: AiEventRequest): Promise<EventIntelligenceResult>;
    supplierReliabilityScore(supplierId: string): Promise<PrismSupplierReliabilityScore>;
  };
  canva: {
    status(): Promise<PrismCanvaConnection>;
    authorize(): Promise<{ url: string }>;
    disconnect(): Promise<PrismCanvaConnection>;
    proposalDesign(eventId: string): Promise<PrismCanvaDesign>;
    testimonialDesign(eventId: string): Promise<PrismCanvaDesign>;
  };
  pare: {
    pending(): Promise<PAREApprovalRecord[]>;
  };
}
