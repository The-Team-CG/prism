import { ClientHomeLandingView } from "@/features/client-home/landing";
import { VisitorPrismAssistant } from "@/features/prism-assistant/ask";

export default function ClientHomePage() {
  return <VisitorPrismAssistant><ClientHomeLandingView /></VisitorPrismAssistant>;
}
