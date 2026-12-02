import type {
  CreateCommunicationThreadInput,
  SendCommunicationMessageInput,
  PrismCommunicationInboxThread,
  PrismCommunicationThread,
  PrismCommunicationParticipantChoice,
  PrismCommunicationReadReceipt,
  PrismCommunicationUnreadCount,
  CommunicationUnreadCountQuery,
  AddCommunicationParticipantsInput,
  CommunicationThreadStatus,
  CommunicationInboxQuery,
  PrismCursorPage,
} from "@prism/types";

export type CommunicationPageRequest = Partial<CommunicationInboxQuery>;

export interface EventOpsCommunicationContract {
  communication: {
    listThreads(
      eventId: string,
      query?: CommunicationPageRequest,
    ): Promise<PrismCursorPage<PrismCommunicationThread>>;
    getThread(threadId: string): Promise<PrismCommunicationThread>;
    listInbox(query?: CommunicationPageRequest): Promise<PrismCursorPage<PrismCommunicationInboxThread>>;
    unreadCount(query?: CommunicationUnreadCountQuery): Promise<PrismCommunicationUnreadCount>;
    readReceipts(threadId: string): Promise<PrismCommunicationReadReceipt[]>;
    listParticipants(
      eventId: string,
    ): Promise<PrismCommunicationParticipantChoice[]>;
    createThread(
      input: CreateCommunicationThreadInput,
    ): Promise<PrismCommunicationThread>;
    sendMessage(
      threadId: string,
      input: SendCommunicationMessageInput,
    ): Promise<PrismCommunicationThread["messages"][number]>;
    listMessages(
      threadId: string,
      query?: { cursor?: string; limit?: number },
    ): Promise<
      import("@prism/types").PrismCursorPage<
        PrismCommunicationThread["messages"][number]
      >
    >;
    markThreadRead(
      threadId: string,
    ): Promise<{ lastReadAt: string }>;
    addParticipants(
      threadId: string,
      input: AddCommunicationParticipantsInput,
    ): Promise<PrismCommunicationThread>;
    removeParticipant(threadId: string, actorId: string): Promise<PrismCommunicationThread>;
    setThreadStatus(threadId: string, status: CommunicationThreadStatus): Promise<PrismCommunicationThread>;
  };
}
