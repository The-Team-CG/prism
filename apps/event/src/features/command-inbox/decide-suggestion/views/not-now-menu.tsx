"use client";

import { ChevronDown } from "lucide-react";
import type { AiDeclineReason } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@prism/ui/components/dropdown-menu";
import { DECLINE_REASON_LABELS } from "../model/suggestion-decision";

export function NotNowMenu({ disabled, onDecline, variant = "outline", reasons = DECLINE_REASON_LABELS, className }: {
  disabled: boolean;
  onDecline: (reason: AiDeclineReason) => void;
  variant?: "outline" | "ghost";
  reasons?: typeof DECLINE_REASON_LABELS;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant={variant} className={className}>Not now<ChevronDown aria-hidden className="size-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">Why not now?</DropdownMenuLabel>
        {reasons.map(({ reason, label }) => (
          <DropdownMenuItem key={reason} onSelect={() => onDecline(reason)}>{label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
