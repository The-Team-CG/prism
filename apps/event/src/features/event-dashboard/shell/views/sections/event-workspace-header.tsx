"use client";

import { CalendarDays } from "lucide-react";
import { EmptyState } from "@prism/ui/components/empty-state";
import { Card, CardBody } from "./shell-ui";

export function EmptyEventWorkspace() {
  return (
    <Card>
      <CardBody>
        <EmptyState icon={CalendarDays} title="No confirmed events yet" description="An event workspace opens once PMCM accepts an inquiry and the client's signed conforme is uploaded." />
      </CardBody>
    </Card>
  );
}
