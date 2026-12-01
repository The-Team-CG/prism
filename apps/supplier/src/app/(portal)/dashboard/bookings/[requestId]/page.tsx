import { SupplierWorkspaceView } from "@/features/supplier-dashboard/workspace";

export default async function SupplierBookingPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  return <SupplierWorkspaceView section="bookings" bookingId={decodeURIComponent(requestId)} />;
}
