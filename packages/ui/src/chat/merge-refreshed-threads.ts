import type { ChatMessageRecord, ChatThreadRecord } from "./chat-display";

type MessagePage = { items: ChatMessageRecord[]; nextCursor?: string | null };
export type OpenConversation = {
  threadId?: string;
  page: MessagePage | null;
  started?: boolean;
};

function byCreatedAt(a: ChatMessageRecord, b: ChatMessageRecord) {
  return a.createdAt.localeCompare(b.createdAt);
}

export function addNewMessages(shown: ChatMessageRecord[], incoming: ChatMessageRecord[]): ChatMessageRecord[] {
  const known = new Set(shown.map((message) => message.id));
  const added = incoming.filter((message) => {
    if (known.has(message.id)) return false;
    known.add(message.id);
    return true;
  });
  return added.length ? [...shown, ...added].sort(byCreatedAt) : shown;
}

function mergeThread(previous: ChatThreadRecord, fresh: ChatThreadRecord, page: MessagePage | null, open: boolean): ChatThreadRecord {
  return {
    ...fresh,
    messages: addNewMessages(previous.messages, [...fresh.messages, ...(page?.items ?? [])]),
    messagesNextCursor: previous.messagesNextCursor ?? page?.nextCursor ?? fresh.messagesNextCursor ?? null,
    unreadCount: open ? 0 : fresh.unreadCount,
  };
}

function sortsAfter(thread: ChatThreadRecord, anchor: ChatThreadRecord) {
  return thread.updatedAt < anchor.updatedAt || (thread.updatedAt === anchor.updatedAt && thread.id < anchor.id);
}

export function mergeRefreshedThreads(current: ChatThreadRecord[], incoming: ChatThreadRecord[], open: OpenConversation): ChatThreadRecord[] {
  const previous = new Map(current.map((thread) => [thread.id, thread]));
  const listed = new Set(incoming.map((thread) => thread.id));
  const refreshed = incoming.map((thread) => {
    const isOpen = thread.id === open.threadId;
    return mergeThread(previous.get(thread.id) ?? { ...thread, messages: [] }, thread, isOpen ? open.page : null, isOpen);
  });
  const tail = incoming[incoming.length - 1];
  const kept = current.filter((thread) => !listed.has(thread.id) && ((tail !== undefined && sortsAfter(thread, tail)) || (open.started && thread.id === open.threadId)));
  return [...refreshed, ...kept];
}
