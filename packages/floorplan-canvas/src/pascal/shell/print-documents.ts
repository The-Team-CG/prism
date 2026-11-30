import { pullSheet } from "@prism/floorplan-scene";
import { prismPullSheetGroups, type FloorplanSceneDocument, type PrismPlanSheetDetails, type PrismPullSheetLine } from "@prism/types";
import { planSheet, planSheetSvg } from "../../sheet/plan-sheet";
import { escapeHtml, type PlanStyle } from "../../sheet/svg";

export { escapeHtml };

/** Opens a print-ready page in its own window and prints it. Returns false when the browser blocked the window. */
export function printHtml(html: string): boolean {
  const popup = window.open("", "_blank");
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
  return true;
}

const PAGE_STYLE =
  "body{font-family:system-ui,sans-serif;margin:24px;color:#171216}h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:16px 0 4px}" +
  "p{margin:0 0 12px;color:#4b5563}table{border-collapse:collapse;width:100%;font-size:13px}td{padding:3px 6px;border-bottom:1px solid #e5e7eb}" +
  "td.qty{text-align:right;white-space:nowrap;width:1%;font-variant-numeric:tabular-nums}section{break-inside:avoid}";

const page = (title: string, body: string, landscape = false) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${PAGE_STYLE}${landscape ? "@page{size:landscape}" : ""}</style></head><body>${body}</body></html>`;

const quantity = ({ quantity, unit }: PrismPullSheetLine) => (unit === "pcs" ? String(quantity) : `${Math.round(quantity * 10) / 10} ${unit}`);

/** The pull sheet's lines as one table per group. */
function pullSheetSections(lines: PrismPullSheetLine[]): string {
  return prismPullSheetGroups
    .map((group) => {
      const rows = lines.filter((line) => line.group === group);
      if (rows.length === 0) return "";
      const body = rows.map((line) => `<tr><td>${escapeHtml(line.item)}</td><td class="qty">${escapeHtml(quantity(line))}</td></tr>`).join("");
      return `<section><h2>${escapeHtml(group)}</h2><table>${body}</table></section>`;
    })
    .join("");
}

/** A print-ready pull sheet: everything the plan needs brought in, by group. Item names may carry typed labels, so they are escaped. */
export function pullSheetHtml(title: string, scene: FloorplanSceneDocument): string {
  const lines = pullSheet(scene);
  const intro = lines.length === 0 ? "<p>Nothing is placed on the plan yet.</p>" : "<p>Everything placed on the plan, counted for the suppliers who bring it.</p>";
  return page(`${title} · Pull sheet`, `<h1>${escapeHtml(title)} · Pull sheet</h1>${intro}${pullSheetSections(lines)}`);
}

/* ── The plan ──────────────────────────────────────────────────── */

/**
 * A print-ready floor plan: the plan sheet filling an A3 page in the given style, then what the plan needs brought in.
 * The sheet is the one the client preview and every download draw, so the printed plan matches them.
 */
export function planHtml(details: PrismPlanSheetDetails, scene: FloorplanSceneDocument, style: PlanStyle = "presentation"): string {
  const sheet = planSheet(scene, details, style);
  const orientation = sheet.width >= sheet.height ? "landscape" : "portrait";
  const name = style === "drafting" ? `${details.planName} · Setup drawing` : details.planName;
  const pageStyle =
    `@page{size:A3 ${orientation};margin:0}body{margin:0}.sheet{display:block;width:${sheet.width}mm;height:${sheet.height}mm;break-after:page}` +
    ".needs{padding:15mm}";
  const needs = `<div class="needs"><h1>${escapeHtml(details.planName)} · What the plan needs</h1>${pullSheetSections(pullSheet(scene))}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(name)} · Floor plan</title><style>${PAGE_STYLE}${pageStyle}</style></head><body>${planSheetSvg(sheet).replace("<svg ", '<svg class="sheet" ')}${needs}</body></html>`;
}

/** The plan sheet as a standalone SVG, for the picture and PDF downloads. */
export function planSheetDocument(details: PrismPlanSheetDetails, scene: FloorplanSceneDocument, style: PlanStyle = "presentation"): string {
  return planSheetSvg(planSheet(scene, details, style));
}
