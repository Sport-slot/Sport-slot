import type { Metadata } from "next";
import { ManagerRequestForm } from "@/components/ManagerRequestForm";
import { RequireRole } from "@/components/RequireRole";

export const metadata: Metadata = {
  title: "Žádost o roli správce · SportSlot",
};

export default function ManagerRequestPage() {
  return (
    <RequireRole reason="O roli správce může požádat jen přihlášený uživatel. Po přihlášení budete pokračovat tady.">
      <main id="main-content" className="section-wrap pt-10 pb-16 md:pt-14 md:pb-24">
        <div className="mx-auto max-w-2xl">
          <ManagerRequestForm />
        </div>
      </main>
    </RequireRole>
  );
}
