/**
 * The four kinds of overlay (ADR-0012). Portals use these instead of the raw dialog and sheet primitives:
 * - ConfirmDialog: a yes-or-no before something that matters.
 * - FormDialog: a few fields and done.
 * - DetailsPanel: one record, looked at without leaving the list.
 * - FocusPage: a document or long editor, with a live preview of what the other side receives.
 */
export { ConfirmDialog, type ConfirmDialogProps } from "./confirm-dialog";
export { FormDialog, type FormDialogProps, type FormSuccess } from "./form-dialog";
export { BesideDetailsPanel, DetailsPanel, type DetailsPanelProps } from "./details-panel";
export { FocusPage, type FocusPageProps } from "./focus-page";
export { OverlaySection } from "./overlay-section";
export { AmountHero, Avatar, ChoiceCards, DateTile, FactGrid, FileDrop, OverlayIcon, type ChoiceOption, type Fact, type OverlayTone } from "./overlay-visuals";
