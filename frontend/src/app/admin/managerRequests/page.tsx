import type { Metadata } from "next";
import { ManagerRequests } from "@/components/ManagerRequests";
import { RequireRole } from "@/components/RequireRole";

export const metadata: Metadata = {
  title: "Žádosti správců · SportSlot",
};

export default function ManagerRequestsPage() {
  return (
    <RequireRole roles={["ADMIN"]} reason="Žádosti o roli správce vyřizuje jen administrátor. Po přihlášení budete pokračovat tady.">
      <ManagerRequests />
    </RequireRole>
  );
}
