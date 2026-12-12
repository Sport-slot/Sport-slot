"use client";

import { useEffect, useState } from "react";
import { ArrowClockwise, Check, CircleNotch, UserPlus, WarningCircle, X } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  decideManagerRequest,
  listManagerRequests,
  type ManagerRequest,
  type ManagerRequestDecision,
  type ManagerRequestStatus,
} from "@/lib/managerRequests";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; items: ManagerRequest[] };

const tabs: { status: ManagerRequestStatus; label: string }[] = [
  { status: "PENDING", label: "Čekající" },
  { status: "APPROVED", label: "Schválené" },
  { status: "REJECTED", label: "Zamítnuté" },
];

const emptyTexts: Record<ManagerRequestStatus, { title: string; hint?: string }> = {
  PENDING: { title: "Žádné čekající žádosti", hint: "Nové žádosti se tu objeví, jakmile o roli správce požádá hráč." },
  APPROVED: { title: "Zatím žádné schválené žádosti" },
  REJECTED: { title: "Zatím žádné zamítnuté žádosti" },
};

const fallbackError = "Žádosti se nepodařilo načíst. Zkuste to za chvíli znovu.";
const dateTimeFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "Europe/Prague",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function ManagerRequests() {
  const [status, setStatus] = useState<ManagerRequestStatus>("PENDING");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState<{ id: string; decision: ManagerRequestDecision } | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    listManagerRequests(status)
      .then((items) => {
        if (active) setState({ status: "done", items });
      })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", message: error instanceof ApiError ? error.message : fallbackError });
      });
    return () => {
      active = false;
    };
  }, [status, attempt]);

  function resetRow() {
    setConfirming(null);
    setRowError(null);
    setNotice(null);
  }

  function selectStatus(next: ManagerRequestStatus) {
    setStatus(next);
    resetRow();
  }

  function reload() {
    setAttempt((count) => count + 1);
    resetRow();
  }

  async function decide(id: string, name: string, decision: ManagerRequestDecision) {
    setPendingId(id);
    setRowError(null);
    setNotice(null);
    try {
      await decideManagerRequest(id, decision);
      setState((current) =>
        current.status === "done" ? { status: "done", items: current.items.filter((item) => item.id !== id) } : current,
      );
      setNotice(
        decision === "approve"
          ? `${name} je nově správce. Novou roli uvidí po dalším přihlášení.`
          : `Žádost uživatele ${name} byla zamítnuta.`,
      );
    } catch (caught) {
      setRowError({ id, message: caught instanceof ApiError ? caught.message : "Žádost se nepodařilo vyřídit. Zkuste to znovu." });
    } finally {
      setConfirming(null);
      setPendingId(null);
    }
  }

  const items = state.status === "done" ? state.items : [];

  return (
    <main id="main-content" className="section-wrap pt-8 pb-20 md:pt-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-600 dark:text-ball">Administrace</p>
          <h1 className="mt-1 font-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-.045em]">Žádosti o roli správce</h1>
          <p className="mt-3 max-w-xl text-muted">Schvalte nebo zamítněte hráče, kteří chtějí na SportSlotu spravovat sportoviště.</p>
        </div>
        <button type="button" onClick={reload} disabled={state.status === "loading"} className="button button-outline gap-2 self-start disabled:opacity-50 sm:self-auto">
          <ArrowClockwise size={17} aria-hidden="true" /> Obnovit
        </button>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.status}
            type="button"
            aria-pressed={status === tab.status}
            onClick={() => selectStatus(tab.status)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold transition-colors ${status === tab.status ? "bg-foreground text-page" : "border border-line text-muted hover:bg-surface hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-brand-900 dark:text-ball">
          <Check size={16} aria-hidden="true" /> {notice}
        </p>
      )}

      {state.status === "loading" && (
        <>
          <p role="status" className="sr-only">Načítání žádostí…</p>
          <ul aria-hidden="true" className="mt-8 grid gap-4">
            {[0, 1, 2].map((key) => (
              <li key={key} className="grid gap-3 rounded-2xl border border-line p-5">
                <div className="h-4 w-1/4 animate-pulse rounded bg-surface" />
                <div className="h-6 w-1/2 animate-pulse rounded bg-surface" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-surface" />
              </li>
            ))}
          </ul>
        </>
      )}

      {state.status === "error" && (
        <div role="alert" className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface/60 p-6 sm:flex-row sm:items-center">
          <WarningCircle size={28} aria-hidden="true" className="shrink-0 text-red-700 dark:text-red-400" />
          <div className="flex-1">
            <p className="font-semibold">Žádosti se nepodařilo načíst</p>
            <p className="mt-1 text-sm text-muted">{state.message}</p>
          </div>
          <button type="button" onClick={reload} className="button button-outline gap-2">
            Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {state.status === "done" && items.length === 0 && (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted">
            <UserPlus size={26} aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-semibold">{emptyTexts[status].title}</h2>
          {emptyTexts[status].hint && <p className="mt-2 max-w-md text-muted">{emptyTexts[status].hint}</p>}
        </div>
      )}

      {state.status === "done" && items.length > 0 && (
        <ul className="mt-8 grid gap-4">
          {items.map((item) => {
            const name = item.user?.name || item.user?.email || item.userId;
            const busy = pendingId === item.id;
            const confirmingHere = confirming?.id === item.id ? confirming.decision : null;
            const approve = confirmingHere === "approve";
            return (
              <li key={item.id} className="rounded-2xl border border-line bg-page p-5">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{name}</p>
                    {item.user?.email && <p className="text-sm break-all text-muted">{item.user.email}</p>}
                  </div>
                  <div className="text-xs text-muted sm:text-right">
                    <p>Podáno {dateTimeFormat.format(new Date(item.createdAt))}</p>
                    {item.decidedAt && <p>Vyřízeno {dateTimeFormat.format(new Date(item.decidedAt))}</p>}
                  </div>
                </div>

                {item.message ? (
                  <blockquote className="mt-4 rounded-xl bg-surface p-3 text-sm break-words whitespace-pre-line">{item.message}</blockquote>
                ) : (
                  <p className="mt-4 text-sm text-muted">Bez zprávy.</p>
                )}

                {rowError?.id === item.id && (
                  <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
                    <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{rowError.message}
                  </p>
                )}

                {item.status === "PENDING" && confirmingHere && (
                  <div className="mt-4 flex flex-col gap-3 rounded-xl bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-semibold">
                      {approve ? `Opravdu schválit uživatele ${name}? Získá roli správce.` : `Opravdu zamítnout žádost uživatele ${name}?`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => setConfirming(null)} className="button button-outline">
                        Zpět
                      </button>
                      <button
                        type="button"
                        autoFocus
                        disabled={busy}
                        onClick={() => void decide(item.id, name, confirmingHere)}
                        className={approve ? "button button-dark gap-2 disabled:cursor-wait disabled:opacity-70" : "button gap-2 bg-red-700 text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-70"}
                      >
                        {busy && <CircleNotch size={16} className="animate-spin" aria-hidden="true" />}
                        {busy ? (approve ? "Schvaluji…" : "Zamítám…") : approve ? "Ano, schválit" : "Ano, zamítnout"}
                      </button>
                    </div>
                  </div>
                )}

                {item.status === "PENDING" && !confirmingHere && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label={`Schválit žádost: ${name}`}
                      onClick={() => {
                        setConfirming({ id: item.id, decision: "approve" });
                        setRowError(null);
                      }}
                      className="button button-dark gap-2"
                    >
                      <Check size={16} aria-hidden="true" /> Schválit
                    </button>
                    <button
                      type="button"
                      aria-label={`Zamítnout žádost: ${name}`}
                      onClick={() => {
                        setConfirming({ id: item.id, decision: "reject" });
                        setRowError(null);
                      }}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-red-200 px-4 text-sm font-semibold text-red-700 transition-colors hover:border-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                    >
                      <X size={16} aria-hidden="true" /> Zamítnout
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
