"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "../../utils";
import { RequirementMark, type FieldRequirement } from "./field";

function Label({
  className,
  requirement,
  children,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & { requirement?: FieldRequirement }) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
      {requirement ? <RequirementMark requirement={requirement} /> : null}
    </LabelPrimitive.Root>
  );
}

export { Label };
