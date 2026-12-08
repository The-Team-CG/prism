"use client";

import { proposalTextSections, type PrismProposalPackage } from "@prism/types";
import { PMCM_BRAND_GRADIENT, PMCM_LOGO_ALT, PMCM_LOGO_SRC, PMCM_TABLE_HEAD_CLASS, PmcmLetterhead } from "./pmcm-letterhead";
import { cn } from "./utils";

export interface ProposalDocumentContent {
  title: string;
  versionNumber: number | null;
  issuedAt?: string | null;
  revisionNote?: string;
  summary: string;
  packages: PrismProposalPackage[];
}

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

function issuedLabel(content: ProposalDocumentContent) {
  if (content.versionNumber === null) return "Draft, not sent yet";
  const sent = content.issuedAt ? new Intl.DateTimeFormat("en-PH", { dateStyle: "long", timeZone: "Asia/Manila" }).format(new Date(content.issuedAt)) : null;
  return `Version ${content.versionNumber}${sent ? ` · sent ${sent}` : ""}`;
}

function packageLabel(index: number, count: number) {
  return count > 1 ? `Option ${index === 0 ? "A" : "B"}` : "What's included";
}

function quantityLabel(quantity: number) {
  return quantity === 1 ? null : `× ${quantity.toLocaleString("en-PH")}`;
}

function PackageCard({ pkg, label }: { pkg: PrismProposalPackage; label: string }) {
  return (
    <section aria-label={label}>
      <div className={cn("flex justify-between gap-3", PMCM_TABLE_HEAD_CLASS)}>
        <h3>{label}</h3>
        <span>Amount</span>
      </div>
      <ul className="divide-y divide-border">
        {pkg.categories.map((category) => (
          <li key={category.category} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">{category.category}</p>
              {category.subtotal === 0
                ? <p className="text-sm font-semibold text-destructive">FREE</p>
                : <p className="text-sm font-semibold tabular-nums text-foreground">{peso.format(category.subtotal)}</p>}
            </div>
            <ul className="mt-1.5 space-y-1">
              {category.items.map((item, index) => (
                <li key={`${item.description}-${index}`} className="flex justify-between gap-3 text-sm text-muted-foreground">
                  <span>{item.description}</span>
                  {quantityLabel(item.quantity) ? <span className="shrink-0 tabular-nums">{quantityLabel(item.quantity)}</span> : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t-2 border-foreground py-3">
        <p className="text-sm font-semibold text-foreground">Total</p>
        <p className="text-lg font-semibold tabular-nums text-foreground">{peso.format(pkg.total)}</p>
      </div>
    </section>
  );
}

export function ProposalDocument({ content, className }: { content: ProposalDocumentContent; className?: string }) {
  const sections = proposalTextSections(content.summary);
  return (
    <article aria-label="Proposal" className={cn("space-y-6", className)}>
      <PmcmLetterhead />
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">{issuedLabel(content)}</p>
        <h2 className="text-2xl font-semibold text-foreground">{content.title}</h2>
      </header>
      {content.revisionNote?.trim() ? (
        <p className="text-sm text-foreground"><span className="font-semibold">What changed in this version:</span> {content.revisionNote}</p>
      ) : null}
      {sections.map((section, index) => (
        <section key={`${section.heading ?? "text"}-${index}`} className="space-y-2">
          {section.heading ? <h3 className="text-base font-semibold text-foreground">{section.heading}</h3> : null}
          {section.paragraphs.map((paragraph, paragraphIndex) => (
            <p key={paragraphIndex} className="whitespace-pre-wrap text-sm leading-6 text-foreground">{paragraph}</p>
          ))}
        </section>
      ))}
      {content.packages.length ? (
        <div className={cn("grid gap-8", content.packages.length > 1 && "md:grid-cols-2")}>
          {content.packages.map((pkg, index) => <PackageCard key={index} pkg={pkg} label={packageLabel(index, content.packages.length)} />)}
        </div>
      ) : null}
    </article>
  );
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

export function proposalPrintHtml(content: ProposalDocumentContent, eventName: string) {
  const sections = proposalTextSections(content.summary).map((section) => [
    section.heading ? `<h3>${escapeHtml(section.heading)}</h3>` : "",
    ...section.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
  ].join("")).join("");
  const packages = content.packages.map((pkg, index) => [
    `<section class="package"><h3><span>${escapeHtml(packageLabel(index, content.packages.length))}</span><span>Amount</span></h3><table>`,
    ...pkg.categories.map((category) => [
      `<tr class="category"><td>${escapeHtml(category.category)}</td><td class="amount">${category.subtotal === 0 ? '<span class="free">FREE</span>' : peso.format(category.subtotal)}</td></tr>`,
      ...category.items.map((item) => `<tr class="item"><td>${escapeHtml(item.description)}</td><td class="amount">${escapeHtml(quantityLabel(item.quantity) ?? "")}</td></tr>`),
    ].join("")),
    `<tr class="total"><td>Total</td><td class="amount">${peso.format(pkg.total)}</td></tr></table></section>`,
  ].join("")).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(`${eventName} proposal`)}</title><style>
    body{font-family:Manrope,'Segoe UI',Helvetica,Arial,sans-serif;color:#171216;margin:32px;font-size:13px;line-height:1.55}
    *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .strip{height:4px;border-radius:2px;background:${PMCM_BRAND_GRADIENT};margin-bottom:14px}
    .brand{display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}.brand img{height:40px;width:auto}
    .meta{color:#62535c}h2{font-size:24px;margin:4px 0 16px}h3{font-size:15px;margin:18px 0 6px}p{margin:0 0 10px;white-space:pre-wrap}
    .changed{border:1px solid #ead5ce;background:#fff4ec;padding:10px 12px;border-radius:6px}
    .packages{display:grid;grid-template-columns:repeat(${Math.min(content.packages.length, 2) || 1},1fr);gap:18px;margin-top:18px}
    table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}.amount{text-align:right;white-space:nowrap;padding-left:12px}
    .package h3{display:flex;justify-content:space-between;background:#d2deee;border-radius:4px;padding:6px 8px;font-size:12px}
    .category td{font-weight:700;padding-top:10px;border-top:1px solid #dcd6dc}.free{color:#c81e1e}.item td{color:#62535c}.total td{font-weight:800;font-size:15px;border-top:2px solid #171216;padding-top:8px}
    @page{margin:16mm}
  </style></head><body>
    <div class="strip"></div>
    <div class="brand"><span class="meta">${escapeHtml(eventName)}</span><img src="${PMCM_LOGO_SRC}" alt="${PMCM_LOGO_ALT}"></div>
    <p class="meta">${escapeHtml(issuedLabel(content))}</p><h2>${escapeHtml(content.title)}</h2>
    ${content.revisionNote?.trim() ? `<p class="changed"><strong>What changed in this version:</strong> ${escapeHtml(content.revisionNote)}</p>` : ""}
    ${sections}<div class="packages">${packages}</div>
  </body></html>`;
}

export function printProposal(content: ProposalDocumentContent, eventName: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) { frame.remove(); return; }
  doc.open();
  doc.write(proposalPrintHtml(content, eventName));
  doc.close();
  const print = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  const logo = doc.querySelector("img");
  if (!logo || logo.complete) print();
  else {
    logo.addEventListener("load", print, { once: true });
    logo.addEventListener("error", print, { once: true });
  }
}
