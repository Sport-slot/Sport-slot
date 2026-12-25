"use client";

import { Fragment, useEffect } from "react";
import { ArrowClockwise, LockSimple, WarningCircle } from "@phosphor-icons/react";
import type { Role } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { NoPermission } from "@/components/NoPermission";

export function RequireRole({
  roles,
  reason = "Tato stránka je dostupná jen přihlášeným uživatelům.",
  children,
}: {
  roles?: Role[];
  reason?: string;
  children: React.ReactNode;
}) {
  const { user, loading, failed, retry, openLogin } = useAuth();

  useEffect(() => {
    if (!loading && !failed && !user) openLogin(reason);
  }, [loading, failed, user, openLogin, reason]);

  if (loading) {
    return (
      <main className="section-wrap py-16" aria-busy="true">
        <div aria-hidden="true" className="mx-auto h-48 max-w-xl animate-pulse rounded-3xl bg-surface" />
      </main>
    );
  }

  if (failed) {
    return (
      <main id="main-content" className="section-wrap py-16 md:py-24">
        <div role="alert" className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-line px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted">
            <WarningCircle size={26} aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold text-foreground">Přihlášení se nepodařilo ověřit</h1>
          <p className="mt-2 max-w-md text-muted">Server teď neodpovídá. Zkuste to za chvíli znovu.</p>
          <button type="button" onClick={retry} className="button button-dark mt-6 gap-2">
            Zkusit znovu <ArrowClockwise size={18} aria-hidden="true" />
          </button>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="section-wrap py-16 md:py-24">
        <div className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-line px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted">
            <LockSimple size={26} aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold text-foreground">Nejdřív se přihlaste</h1>
          <p className="mt-2 max-w-md text-muted">{reason}</p>
          <button type="button" onClick={() => openLogin(reason)} className="button button-dark mt-6">
            Přihlásit se
          </button>
        </div>
      </main>
    );
  }

  if (roles && !roles.some((role) => user.roles.includes(role))) {
    return <NoPermission />;
  }

  return <Fragment key={user.id}>{children}</Fragment>;
}
