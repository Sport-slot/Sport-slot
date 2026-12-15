import { Suspense } from "react";
import type { Metadata } from "next";
import { RequireRole } from "@/components/RequireRole";
import { VenueReservations } from "@/components/VenueReservations";

export const metadata: Metadata = {
  title: "Rezervace sportoviště · SportSlot",
};

export default async function VenueReservationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequireRole roles={["MANAGER"]} reason="Rezervace sportoviště vidí jen jeho správce. Po přihlášení budete pokračovat tady.">
      <Suspense>
        <VenueReservations venueId={id} />
      </Suspense>
    </RequireRole>
  );
}
