"use client";

import { useEffect, useMemo } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { coordinatorFocusRoleView } from "../data/coordinators-repository";
import { coordinatorRoleViewSource } from "../model/coordinators-desk-rules";

export function useCoordinatorRoleViewSource(opensOnFocus: boolean, eventId: string | undefined) {
  const { status, data, error } = useResource(coordinatorFocusRoleView, opensOnFocus ? "signed-in" : null);
  const invalidate = useInvalidate();
  useEffect(() => () => void invalidate(coordinatorFocusRoleView), [invalidate]);
  return useMemo(
    () => coordinatorRoleViewSource(opensOnFocus ? { status, data, error } : null, eventId),
    [opensOnFocus, status, data, error, eventId],
  );
}
