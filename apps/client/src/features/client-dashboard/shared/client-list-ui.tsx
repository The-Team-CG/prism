"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { PrismFigureStrip, PrismListRow, type PrismListFigure, type PrismListTone } from "@prism/ui/action-list";

export { PrismListEmpty as ClientListEmpty, PrismListSection as ClientListSection } from "@prism/ui/action-list";
export type ClientRowTone = PrismListTone;
export type ClientFigure = PrismListFigure;

export function ClientListRow(props: Omit<ComponentProps<typeof PrismListRow>, "link">) {
  return <PrismListRow {...props} link={Link} />;
}

export function ClientFigureStrip(props: Omit<ComponentProps<typeof PrismFigureStrip>, "link">) {
  return <PrismFigureStrip {...props} link={Link} />;
}
