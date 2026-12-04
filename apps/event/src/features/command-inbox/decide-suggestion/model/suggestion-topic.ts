import { ArrowLeftRight, Clock3, MessageSquareText, RotateCcw, ShieldAlert, Sparkles, TriangleAlert, Truck, type LucideIcon } from "lucide-react";
import type { AiSuggestionTopic } from "@prism/types";
import type { OverlayTone } from "@prism/ui/overlay";

export const SUGGESTION_TOPIC_LOOK: Record<AiSuggestionTopic, { icon: LucideIcon; tone: OverlayTone }> = {
  late_supplier: { icon: TriangleAlert, tone: "danger" },
  quote_reminder: { icon: Clock3, tone: "info" },
  repeat_problems: { icon: RotateCcw, tone: "warning" },
  risk: { icon: ShieldAlert, tone: "warning" },
  inquiry_reply: { icon: MessageSquareText, tone: "info" },
  change: { icon: ArrowLeftRight, tone: "primary" },
  replacement: { icon: Truck, tone: "primary" },
  other: { icon: Sparkles, tone: "primary" },
};

export function suggestionTopicLook(topic: AiSuggestionTopic | undefined) {
  return SUGGESTION_TOPIC_LOOK[topic ?? "other"] ?? SUGGESTION_TOPIC_LOOK.other;
}
