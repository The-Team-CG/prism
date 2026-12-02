import { notFound } from "next/navigation";
import { ClientDashboardWorkspaceView, type ClientDashboardRoute } from "@/features/client-dashboard/workspace";

const sectionRoutes: Record<string, ClientDashboardRoute> = {
  overview: "overview",
  progress: "progress",
  guests: "guests",
  actions: "actions",
  briefing: "briefing",
  proposal: "proposal",
  conforme: "conforme",
  "floor-plan": "floorplan",
  documents: "documents",
  billing: "billing",
  messages: "messages",
  changes: "changes",
  summary: "summary",
};

type ClientEventSectionPageProps = {
  params: Promise<{ eventId: string; section: string }>;
};

export default async function ClientEventSectionPage({ params }: ClientEventSectionPageProps) {
  const { eventId, section } = await params;
  const route = sectionRoutes[section];

  if (!route) {
    notFound();
  }

  return <ClientDashboardWorkspaceView route={route} eventId={eventId} />;
}