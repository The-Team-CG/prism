"use client";

import { useState } from "react";
import { Check, Copy, Download, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "./components/ui/button";

/**
 * Adding P.R.I.S.M. to an authenticator app: the QR to scan on wide screens, the app link on phones (a phone can't
 * scan its own screen), and the key in groups of four, as authenticator apps show it, to type in by hand.
 */
export function AuthenticatorSetupKey({ secret, otpauthUri }: { secret: string; otpauthUri: string }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const copyKey = () => navigator.clipboard.writeText(secret).then(() => setCopy("copied"), () => setCopy("failed"));
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div role="img" aria-label="QR code for your authenticator app" className="hidden rounded-xl bg-white p-3 ring-1 ring-border sm:block">
        <QRCodeSVG value={otpauthUri} size={184} />
      </div>
      <p className="hidden text-xs text-muted-foreground sm:block">Scan with any authenticator app</p>
      <Button asChild variant="outline" className="h-11 w-full sm:hidden">
        <a href={otpauthUri}>Open in authenticator app</a>
      </Button>
      <div className="mt-1 flex flex-col items-center gap-1">
        <code className="whitespace-nowrap font-mono text-[13px] tracking-wide text-foreground">{secret.match(/.{1,4}/g)?.join(" ") ?? secret}</code>
        <Button type="button" variant="ghost" size="sm" onClick={() => void copyKey()}>
          {copy === "copied" ? "Copied" : "Copy key"}
        </Button>
        {copy === "failed" ? <p role="status" className="text-sm text-destructive">Couldn&apos;t copy. Select the key and copy it.</p> : null}
      </div>
    </div>
  );
}

function printCodes(codes: string[]) {
  const page = window.open("", "_blank", "width=480,height=640");
  if (!page) return;
  page.document.title = "P.R.I.S.M. backup codes";
  page.document.body.style.fontFamily = "ui-monospace, monospace";
  const heading = page.document.createElement("h1");
  heading.textContent = "P.R.I.S.M. backup codes";
  const note = page.document.createElement("p");
  note.textContent = "Each code signs you in once.";
  const list = page.document.createElement("ul");
  for (const code of codes) {
    const item = page.document.createElement("li");
    item.textContent = code;
    list.append(item);
  }
  page.document.body.append(heading, note, list);
  page.print();
}

/**
 * One-time backup codes, shown once: download, copy or print them. `onKept` fires on the first of those, so a screen can
 * hold the way on until the codes are kept somewhere.
 */
export function BackupCodesSheet({ codes, onKept }: { codes: string[]; onKept?: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");
  const download = () => {
    const url = URL.createObjectURL(new Blob([`P.R.I.S.M. backup codes\nEach code signs you in once.\n\n${text}\n`], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "prism-backup-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
    onKept?.();
  };
  const copy = () => navigator.clipboard.writeText(text).then(() => {
    setCopied(true);
    onKept?.();
  }, () => setCopied(false));
  const print = () => {
    printCodes(codes);
    onKept?.();
  };
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Backup codes" className="grid grid-cols-2 justify-items-center gap-y-2.5 rounded-xl bg-card px-4 py-5 font-mono text-[15px] tracking-wide text-foreground ring-1 ring-border">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <div className="flex justify-center gap-1">
        <Button type="button" variant="ghost" size="sm" onClick={download}><Download aria-hidden="true" />Download</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? "Copied" : "Copy"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={print}><Printer aria-hidden="true" />Print</Button>
      </div>
    </div>
  );
}
