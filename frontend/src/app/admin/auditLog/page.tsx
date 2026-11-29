import type { Metadata } from "next";
import { AuditLog } from "@/components/AuditLog";
import { RequireRole } from "@/components/RequireRole";

export const metadata: Metadata = {
  title: "Audit log · SportSlot",
};

export default function AuditLogPage() {
  return (
    <RequireRole roles={["ADMIN"]} reason="Audit log je dostupný jen administrátorům. Po přihlášení budete pokračovat tady.">
      <AuditLog />
    </RequireRole>
  );
}
