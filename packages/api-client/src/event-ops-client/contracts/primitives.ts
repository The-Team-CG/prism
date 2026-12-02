

export interface EventOpsReadInit {
  signal?: AbortSignal;
}

export interface EventOpsClientOptions {
  baseUrl?: string;
  getAuthToken?: () => string | null | undefined;
  credentials?: RequestCredentials;
  onUnauthorized?: () => void;
  onPrivacyNoticeRequired?: () => void;
}
