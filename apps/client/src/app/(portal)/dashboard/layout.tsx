import type { ReactNode } from "react";
import { SpotifyMusic } from "@prism/ui/spotify-music";
import { ClientPortalQueryProvider } from "@/features/client-dashboard/workspace/views/client-portal-query-provider";
import { ClientPrismAssistant } from "@/features/prism-assistant/ask";

export default function ClientDashboardLayout({ children }: { children: ReactNode }) {
  return <ClientPortalQueryProvider><SpotifyMusic playlistUrl={process.env.NEXT_PUBLIC_SPOTIFY_PLAYLIST_URL}><ClientPrismAssistant>{children}</ClientPrismAssistant></SpotifyMusic></ClientPortalQueryProvider>;
}
