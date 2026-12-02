declare const process: { env: Record<string, string | undefined> };

export function portalHref(href: string): string {
  const basePath = process.env.NEXT_PUBLIC_PORTAL_BASE_PATH ?? "";
  if (!basePath || !href.startsWith("/") || href.startsWith("//")) return href;
  if (href === basePath || href.startsWith(`${basePath}/`) || href.startsWith(`${basePath}?`) || href.startsWith(`${basePath}#`)) return href;
  return `${basePath}${href}`;
}

export function portalAppPath(pathname: string): string {
  const basePath = process.env.NEXT_PUBLIC_PORTAL_BASE_PATH ?? "";
  if (!basePath || !pathname.startsWith(basePath)) return pathname;
  const rest = pathname.slice(basePath.length);
  if (rest === "") return "/";
  return rest.startsWith("/") ? rest : pathname;
}

const CONVERSATION_HASH = "#conversation-";

export function conversationHash(threadId: string): string {
  return `${CONVERSATION_HASH}${encodeURIComponent(threadId)}`;
}

export function linkedConversationId(hash: string, search = ""): string | undefined {
  const query = new URLSearchParams(search).get("conversation");
  if (query) return query;
  if (!hash.startsWith(CONVERSATION_HASH)) return undefined;
  try {
    return decodeURIComponent(hash.slice(CONVERSATION_HASH.length)) || undefined;
  } catch {
    return undefined;
  }
}
