"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  guestPassMoment,
  isGuestAccessEndedError,
  mapGuestDashboardError,
  POLL_INTERVAL_MS,
} from "../model/guest-dashboard-rules";
import type { CheckInMode, GuestBusyAction, GuestDashboardStatus } from "../model/guest-dashboard-types";
import {
  leaveGuestEvent,
  loadGuestDashboardSession,
  loadGuestProgramme,
  refreshGuestEventIfChanged,
  submitGuestCheckIn,
  submitGuestFeedback,
  withdrawGuestFeedbackConsent,
  saveGuestFeedbackReceipt,
} from "../use-cases/guest-dashboard-actions";
import type { PrismGuestProgramme, PrismGuestSession } from "@prism/types";

/** Check-in takes the consent, and a name unless the event counts heads. */
function checkInReady(consent: boolean, mode: CheckInMode, name: string): boolean {
  if (!consent) return false;
  return mode === "headcount" || name.trim().length > 0;
}

/** Feedback takes an open window, the consent, a rating the guest picked and a name. */
function feedbackReady({ session, consent, rating, name }: { session: PrismGuestSession | null; consent: boolean; rating: string; name: string }): boolean {
  if (session?.feedbackAvailability !== "open" || !consent) return false;
  return Number(rating) > 0 && name.trim().length > 0;
}

export function useGuestDashboardViewModel() {
  const router = useRouter();
  const [session, setSession] = useState<PrismGuestSession | null>(null);
  const [status, setStatus] = useState<GuestDashboardStatus>("loading");
  const [accessEnded, setAccessEnded] = useState(false);
  const [checkInGuestName, setCheckInGuestName] = useState("");
  const [checkInConsentAccepted, setCheckInConsentAccepted] = useState(false);
  const [checkInMode, setCheckInMode] = useState<CheckInMode>("name_search");
  const [feedbackGuestName, setFeedbackGuestName] = useState("");
  // No stars are lit until the guest picks, so a rating is always theirs.
  const [feedbackRating, setFeedbackRating] = useState("");
  const [programme, setProgramme] = useState<PrismGuestProgramme | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackMedia, setFeedbackMedia] = useState<File | null>(null);
  const [feedbackConsentAccepted, setFeedbackConsentAccepted] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<GuestBusyAction>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    const current = loadGuestDashboardSession();
    if (!current) {
      router.replace("/open?next=/dashboard");
      return;
    }
    setSession(current);
    // Feedback starts with the name this device checked in with; the guest can change it.
    if (current.checkInName) setFeedbackGuestName(current.checkInName);
    setStatus("ready");
  }, [router]);

  // On the day the pass shows what is on, from the published programme; it refreshes with the pass.
  const onTheDay = session ? guestPassMoment(session) === "today" : false;
  const accessCode = session?.guestAccessCode;
  useEffect(() => {
    if (!onTheDay || !session) return;
    let live = true;
    const load = () => void loadGuestProgramme(session).then((next) => { if (live) setProgramme(next); }, () => undefined);
    load();
    const id = setInterval(load, POLL_INTERVAL_MS);
    return () => { live = false; clearInterval(id); };
    // The programme follows the event, not every session update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onTheDay, accessCode]);

  const refreshEvent = useCallback(async (current = session) => {
    if (!current) return;
    try {
      const next = await refreshGuestEventIfChanged(current);
      setSession(next);
      setAccessEnded(false);
      setRefreshFailed(false);
    } catch (err) {
      if (isGuestAccessEndedError(err)) {
        if (current.feedbackReceiptId) {
          setAccessEnded(true);
          if (current.feedbackAvailability !== "closed") setSession({ ...current, feedbackAvailability: "closed" });
          setNotice("Event access has ended. You can still withdraw consent for your saved feedback.");
          return;
        }
        leaveGuestEvent();
        router.replace("/open");
        return;
      }
      setRefreshFailed(true);
    }
  }, [session, router]);

  useEffect(() => {
    if (!session) return;
    void refreshEvent();
    const id = setInterval(() => {
      void refreshEvent();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [session, refreshEvent]);

  async function checkIn() {
    if (!session || busy) return;
    setBusy("check-in");
    setError(null);
    setNotice(null);
    try {
      setSession(await submitGuestCheckIn({
        session,
        checkInMode,
        guestName: checkInMode === "name_search" ? checkInGuestName : undefined,
        consentAccepted: checkInConsentAccepted,
      }));
      if (checkInMode === "name_search" && !feedbackGuestName) setFeedbackGuestName(checkInGuestName.trim());
      setCheckInGuestName("");
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setError(mapGuestDashboardError(err));
    } finally {
      setBusy(null);
    }
  }

  async function submitFeedback(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!session || busy) return;
    setBusy("feedback");
    setError(null);
    setNotice(null);

    try {
      const receipt = await submitGuestFeedback({
        session,
        guestName: feedbackGuestName,
        rating: feedbackRating,
        comment: feedbackComment,
        consentAccepted: feedbackConsentAccepted,
        ...(feedbackMedia?.type.startsWith("video/") ? { video: feedbackMedia } : { photo: feedbackMedia }),
      });
      setSession(saveGuestFeedbackReceipt(session, receipt));
      setFeedbackSubmitted(true);
      setNotice("Feedback sent to PMCM for review. It will not be published automatically.");
      setFeedbackComment("");
      setFeedbackMedia(null);
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setError(mapGuestDashboardError(err));
    } finally {
      setBusy(null);
    }
  }

  async function withdrawFeedbackConsent() {
    if (!session || busy) return;
    setBusy("feedback");
    setError(null);
    try {
      setSession(await withdrawGuestFeedbackConsent(session));
      setFeedbackSubmitted(false);
      setFeedbackConsentAccepted(false);
      setNotice("Feedback consent withdrawn. Your feedback will no longer be shared.");
    } catch (cause) {
      setError(mapGuestDashboardError(cause));
    } finally { setBusy(null); }
  }

  function leave() {
    leaveGuestEvent();
    router.replace("/open");
  }

  const checkedIn = Boolean(session?.checkInSentAt);

  return {
    session,
    status,
    programme,
    checkedIn,
    checkInGuestName,
    setCheckInGuestName,
    checkInConsentAccepted,
    setCheckInConsentAccepted,
    checkInMode,
    setCheckInMode: (mode: CheckInMode) => {
      setCheckInMode(mode);
      setCheckInGuestName("");
    },
    feedbackGuestName,
    setFeedbackGuestName: (guestName: string) => {
      setFeedbackGuestName(guestName);
      setFeedbackSubmitted(false);
    },
    feedbackRating,
    setFeedbackRating: (rating: string) => {
      setFeedbackRating(rating);
      setFeedbackSubmitted(false);
    },
    feedbackComment,
    feedbackMedia,
    setFeedbackMedia,
    setFeedbackComment: (comment: string) => {
      setFeedbackComment(comment);
      setFeedbackSubmitted(false);
    },
    feedbackConsentAccepted,
    setFeedbackConsentAccepted,
    feedbackSubmitted,
    canWithdrawFeedbackConsent: Boolean(session?.feedbackReceiptId),
    withdrawFeedbackConsent,
    error,
    notice,
    busy,
    refreshFailed,
    canCheckIn: !accessEnded && !checkedIn && !busy && checkInReady(checkInConsentAccepted, checkInMode, checkInGuestName),
    canSubmitFeedback: !accessEnded && !busy && feedbackReady({ session, consent: feedbackConsentAccepted, rating: feedbackRating, name: feedbackGuestName }),
    checkIn,
    submitFeedback,
    leave,
  };
}
