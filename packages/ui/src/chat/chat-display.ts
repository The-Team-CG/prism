import type { CommunicationThreadStatus, PrismStoredObject } from "@prism/types";
import { formatPortalDate, formatPortalTime, manilaDateKey } from "../format-date";

export type ChatAttachmentRecord = { id: string; fileName: string; contentType: string; byteSize: number };
export type ChatStoredFile = Pick<PrismStoredObject, "id" | "originalFileName" | "contentType" | "declaredByteSize">;
export type ChatAttachmentDownload = { blob: Blob; fileName: string };

export type ChatMessageRecord = { id: string; senderId: string; senderRole: string; senderName?: string; body: string; createdAt: string; attachments?: ChatAttachmentRecord[] };
export type ChatParticipantRecord = { actorId: string; actorRole: string; name?: string; active: boolean; lastReadAt?: string | null };
export type ChatThreadRecord<M extends ChatMessageRecord = ChatMessageRecord> = {
  id: string;
  subject: string;
  createdAt: string;
  updatedAt: string;
  participants: ChatParticipantRecord[];
  messages: M[];
  messagesNextCursor?: string | null;
  unreadCount?: number;
  status?: CommunicationThreadStatus;
  eventId?: string;
  context?: string;
};
export type ChatPerson = { id: string; name: string; email?: string; role?: string };

export type ChatMessage = ChatMessageRecord & { mine: boolean };
export type ChatThread = Omit<ChatThreadRecord, "messages"> & { messages: ChatMessage[] };

export function toChatThreads(threads: ReadonlyArray<ChatThreadRecord>, viewerId: string | undefined): ChatThread[] {
  return sortThreadsByActivity(
    threads.map((thread) => ({ ...thread, messages: thread.messages.map((message) => ({ ...message, mine: Boolean(viewerId) && message.senderId === viewerId })) })),
  );
}

export type InboxRow<M extends ChatMessageRecord = ChatMessageRecord> = Omit<ChatThreadRecord<M>, "messages" | "context"> & { eventName: string; lastMessage: M | null };

export function inboxThreadRecords<M extends ChatMessageRecord>(rows: ReadonlyArray<InboxRow<M>>): ChatThreadRecord<M>[] {
  return rows.map(({ eventName, lastMessage: latest, ...thread }) => ({ ...thread, context: eventName, messages: latest ? [latest] : [] }));
}

export function inboxThreadPage<M extends ChatMessageRecord>(page: { items: ReadonlyArray<InboxRow<M>>; nextCursor: string | null; hasMore: boolean }) {
  return { items: inboxThreadRecords(page.items), nextCursor: page.nextCursor, hasMore: page.hasMore };
}

const ROLE_NAMES: Record<string, string> = {
  "pmcm-admin": "PMCM",
  pmcm_admin: "PMCM",
  client: "Client",
  coordinator: "Coordinator",
  supplier: "Supplier",
  system: "System",
};

export function initials(value: string) {
  return value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function roleName(role: string) {
  return ROLE_NAMES[role] ?? role.replaceAll(/[_-]+/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

export function senderName(message: Pick<ChatMessageRecord, "senderName" | "senderRole">) {
  return message.senderName?.trim() || roleName(message.senderRole);
}

export function threadMembers(thread: Pick<ChatThreadRecord, "participants">, viewerId: string | undefined) {
  return thread.participants
    .filter((participant) => participant.active && participant.actorId !== viewerId)
    .map((participant) => ({ id: participant.actorId, name: participant.name?.trim() || roleName(participant.actorRole) }));
}

export function lastMessage(thread: ChatThread): ChatMessage | undefined {
  return thread.messages[thread.messages.length - 1];
}

export function sortThreadsByActivity(threads: ChatThread[]) {
  const activity = (thread: ChatThread) => lastMessage(thread)?.createdAt ?? thread.updatedAt ?? thread.createdAt;
  return [...threads].sort((left, right) => activity(right).localeCompare(activity(left)));
}

export function threadPreview(thread: ChatThread) {
  const message = lastMessage(thread);
  if (!message) return "No messages yet";
  const author = message.mine ? "You" : senderName(message);
  return `${author}: ${message.body.replaceAll(/\s+/g, " ")}`;
}

export function listTimestamp(iso: string, now = new Date()) {
  const dayKey = manilaDateKey(new Date(iso));
  const today = manilaDateKey(now);
  if (dayKey === today) return formatPortalTime(iso);
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dayKey}T00:00:00Z`)) / 86_400_000);
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return new Intl.DateTimeFormat("en-PH", { weekday: "short", timeZone: "Asia/Manila" }).format(new Date(iso));
  return formatPortalDate(iso);
}

export function daySeparatorLabel(dayKey: string, now = new Date()) {
  const today = manilaDateKey(now);
  if (dayKey === today) return "Today";
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dayKey}T00:00:00Z`)) / 86_400_000);
  if (days === 1) return "Yesterday";
  return formatPortalDate(dayKey);
}

export type MessageRun = { key: string; dayKey: string; mine: boolean; senderId: string; messages: ChatMessage[] };

export function messageRuns(messages: ChatMessage[]): MessageRun[] {
  const runs: MessageRun[] = [];
  for (const message of messages) {
    const dayKey = manilaDateKey(new Date(message.createdAt));
    const previous = runs[runs.length - 1];
    if (previous && previous.senderId === message.senderId && previous.dayKey === dayKey) {
      previous.messages.push(message);
      continue;
    }
    runs.push({ key: message.id, dayKey, mine: message.mine, senderId: message.senderId, messages: [message] });
  }
  return runs;
}

export function formatAttachmentSize(byteSize: number) {
  if (byteSize < 1024) return `${byteSize} B`;
  if (byteSize < 1024 * 1024) return `${(byteSize / 1024).toFixed(byteSize < 10 * 1024 ? 1 : 0)} KB`;
  return `${(byteSize / (1024 * 1024)).toFixed(1)} MB`;
}
