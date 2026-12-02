"use client";

import type { FormEvent } from "react";
import { ArrowRight, ChevronRight, Play, Tv } from "lucide-react";
import { Button } from "@prism/ui/components/button";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@prism/ui/components/input-otp";
import { cn } from "@/app/components/ui/utils";
import { useEventGamePinJoinViewModel } from "../view-models/use-event-game-pin-join-view-model";

const SLOT = "h-14 w-10 rounded-xl border-0 bg-white text-2xl font-bold text-ink shadow-[0_4px_0_rgba(0,0,0,0.3)] first:rounded-l-xl last:rounded-r-xl data-[active=true]:z-10 data-[active=true]:ring-4 data-[active=true]:ring-primary/60 min-[380px]:w-11";

/**
 * The host's game on the big screen, as an ink panel like every live surface: the PIN in six chunky slots and one
 * Join. A game already joined on this phone comes first, so the guest can go straight back to it.
 */
export function HostGamePinPanel({ expectedEventSlug, className }: { expectedEventSlug?: string; className?: string }) {
  const vm = useEventGamePinJoinViewModel(expectedEventSlug);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void vm.submit();
  }

  return (
    <section aria-labelledby="host-game-title" className={cn("grid min-w-0 content-center gap-5 rounded-[28px] bg-ink px-4 py-7 text-center text-ink-foreground sm:px-6", className)}>
      {vm.currentSession?.currentSessionId ? (
        <a
          href={`/games/session/${encodeURIComponent(vm.currentSession.currentSessionId)}`}
          className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-left transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Continue your game</span>
            {vm.participantAlias ? <span className="block text-sm text-ink-foreground/70">Playing as {vm.participantAlias}</span> : null}
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-foreground/70" />
        </a>
      ) : null}
      <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/12"><Tv className="size-7" /></span>
      <div className="grid gap-1">
        <h2 id="host-game-title" className="font-heading text-[28px] font-semibold leading-tight tracking-tight">Join the host&apos;s game</h2>
        <p id="game-pin-help" className="text-sm text-ink-foreground/75">Type the PIN on the big screen</p>
      </div>
      <form onSubmit={onSubmit} className="grid gap-4">
        <InputOTP
          id="game-pin"
          name="pin"
          aria-label="Game PIN"
          maxLength={6}
          value={vm.pin}
          onChange={vm.updatePin}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          aria-describedby="game-pin-help"
          containerClassName="justify-center"
        >
          <InputOTPGroup className="gap-1">
            {[0, 1, 2].map((index) => <InputOTPSlot key={index} index={index} className={SLOT} />)}
          </InputOTPGroup>
          <InputOTPSeparator className="mx-0.5 text-ink-foreground/60 [&_svg]:size-4" />
          <InputOTPGroup className="gap-1">
            {[3, 4, 5].map((index) => <InputOTPSlot key={index} index={index} className={SLOT} />)}
          </InputOTPGroup>
        </InputOTP>
        {vm.error ? <p role="alert" className="rounded-xl bg-danger/20 px-3 py-2 text-sm font-semibold text-white">{vm.error}</p> : null}
        <Button type="submit" disabled={!vm.canSubmit} className="h-14 w-full rounded-2xl text-lg font-semibold">
          {vm.busy ? "Joining…" : "Join"}
          {!vm.busy ? <ArrowRight className="size-5" aria-hidden /> : null}
        </Button>
        <p className="text-xs text-ink-foreground/60">PINs change. If yours doesn&apos;t work, ask the host for the current one.</p>
      </form>
    </section>
  );
}
