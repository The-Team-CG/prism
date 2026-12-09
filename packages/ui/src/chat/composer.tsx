import { useEffect, useRef, type KeyboardEvent } from "react";
import { Loader2, Send, Square } from "lucide-react";
import { COMMUNICATION_MESSAGE_ATTACHMENT_LIMIT } from "@prism/types";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import type { ChatStoredFile } from "./chat-display";
import { AttachButton, AttachmentChips } from "./composer-attachments";
import { InlineError } from "../components/ui/error-state";

export type ComposerAttachment = { key: string; name: string; status: "uploading" | "attached" | "failed"; error?: string };

export type AttachmentControls = {
  attachments: ComposerAttachment[];
  canAttach: boolean;
  onAttachFile: (file: File) => void;
  onAttachStoredFile: (file: ChatStoredFile) => void;
  onListStoredFiles: () => Promise<ChatStoredFile[]>;
  onRemoveAttachment: (key: string) => void;
};

export type ComposerProps = {
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  busy: boolean;
  error?: string | null;
  placeholder: string;
  enterSends: boolean;
  onStop?: () => void;
} & Partial<AttachmentControls>;

function sendable(draft: string, busy: boolean, attachments: ComposerAttachment[]) {
  if (busy || attachments.some((item) => item.status === "uploading")) return false;
  return draft.trim().length > 0 || attachments.some((item) => item.status === "attached");
}

function attachable(props: Partial<AttachmentControls>, count: number) {
  return Boolean(props.canAttach && props.onAttachFile && props.onAttachStoredFile && props.onListStoredFiles) && count < COMMUNICATION_MESSAGE_ATTACHMENT_LIMIT;
}

function SendButton({ busy, canSend, onSend, onStop }: { busy: boolean; canSend: boolean; onSend: () => void; onStop?: () => void }) {
  if (busy && onStop) {
    return (
      <Button type="button" size="icon" variant="outline" onClick={onStop} className="rounded-full" aria-label="Stop answering">
        <Square className="fill-current" />
      </Button>
    );
  }
  return (
    <Button type="button" size="icon" disabled={!canSend} onClick={onSend} className="rounded-full" aria-label="Send message">
      {busy ? <Loader2 className="animate-spin" /> : <Send />}
    </Button>
  );
}

export function Composer({ draft, onDraftChange, onSend, busy, error, placeholder, enterSends, onStop, attachments = [], ...files }: ComposerProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const canSend = sendable(draft, busy, attachments);
  const { onAttachFile, onAttachStoredFile, onListStoredFiles, onRemoveAttachment } = files;

  useEffect(() => {
    const node = inputRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`;
  }, [draft]);

  function onKeyDown(input: KeyboardEvent<HTMLTextAreaElement>) {
    if (enterSends && input.key === "Enter" && !input.shiftKey && !input.nativeEvent.isComposing) {
      input.preventDefault();
      if (canSend) onSend();
    }
  }

  return (
    <div className="border-t border-border bg-card px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
      <InlineError message={error} className="mb-2 text-xs" />
      {attachments.length ? <AttachmentChips attachments={attachments} onRemove={onRemoveAttachment} /> : null}
      <div className="flex items-end gap-2">
        {attachable(files, attachments.length) ? <AttachButton onAttachFile={onAttachFile!} onAttachStoredFile={onAttachStoredFile!} onListStoredFiles={onListStoredFiles!} remaining={COMMUNICATION_MESSAGE_ATTACHMENT_LIMIT - attachments.length} /> : null}
        <Textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(input) => onDraftChange(input.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label="Message"
          className="max-h-40 min-h-10 flex-1 rounded-2xl leading-5 shadow-none"
        />
        <SendButton busy={busy} canSend={canSend} onSend={onSend} onStop={onStop} />
      </div>
      {enterSends ? <p className="mt-1.5 px-1 text-2xs text-muted-foreground">Enter to send · Shift + Enter for a new line</p> : null}
    </div>
  );
}
