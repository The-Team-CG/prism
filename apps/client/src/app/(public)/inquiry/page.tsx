import { InquirySubmitView } from "@/features/inquiry/submit";
import { VisitorPrismAssistant } from "@/features/prism-assistant/ask";

export default function InquiryPage() {
  return <VisitorPrismAssistant><InquirySubmitView /></VisitorPrismAssistant>;
}
