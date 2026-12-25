"use client";

import { Fragment, useEffect, useState, type FormEvent } from "react";
import { ArrowClockwise, CaretDown, ClockCounterClockwise, Funnel, WarningCircle } from "@phosphor-icons/react";
import { ApiError, getAllAuditLogs, type AuditLogItem } from "@/lib/api";

type Filters = { action: string; entityType: string; user: string; from: string; to: string };

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; records: AuditLogItem[] };

const pageSize = 50;
const dayMs = 24 * 60 * 60 * 1000;
const emptyFilters: Filters = { action: "", entityType: "", user: "", from: "", to: "" };
const inputClass = "block h-11 w-full rounded-xl border border-line bg-page px-3 py-0 text-sm leading-[42px] font-normal tracking-normal text-foreground normal-case";
const selectClass = `${inputClass} appearance-none pr-9`;
const labelClass = "flex flex-col gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase";
const fallbackError = "Záznamy se nepodařilo načíst. Zkuste to za chvíli znovu.";
const dateFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
// The Prague day as YYYY-MM-DD, the same format as the date inputs, so the filter uses the day the table shows.
const dayKeyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });

const actionLabels: Record<string, string> = {
  "reservation/create": "Vytvoření rezervace",
  "reservation/update": "Změna termínu rezervace",
  "reservation/cancel": "Zrušení rezervace",
  "venue/create": "Vytvoření sportoviště",
  "venue/update": "Úprava sportoviště",
  "venue/setActive": "Aktivace / deaktivace sportoviště",
  "court/create": "Přidání kurtu",
  "court/update": "Úprava kurtu",
  "court/delete": "Odebrání kurtu",
  "priceRule/create": "Nastavení ceníku",
  "managerRequest/approve": "Schválení žádosti správce",
  "managerRequest/reject": "Zamítnutí žádosti správce",
  "review/create": "Ohodnocení sportoviště",
};

const entityLabels: Record<string, string> = {
  Reservation: "Rezervace",
  Venue: "Sportoviště",
  Court: "Kurt",
  PriceRule: "Ceník",
  ManagerRequest: "Žádost správce",
  Review: "Hodnocení",
};

const toneByVerb: { match: RegExp; className: string }[] = [
  { match: /\/(create)$/, className: "bg-ball text-brand-900" },
  { match: /\/(update)$/, className: "bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-100" },
  { match: /\/(delete|cancel|reject)$/, className: "bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200" },
  { match: /\/(approve)$/, className: "bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-100" },
];

function actionLabel(action: string, details?: unknown): string {
  if (action === "venue/setActive" && details !== null && typeof details === "object") {
    const { active } = details as { active?: unknown };
    if (active === true) return "Aktivace sportoviště";
    if (active === false) return "Deaktivace sportoviště";
  }
  return actionLabels[action] ?? action;
}

function entityLabel(entityType: string): string {
  return entityLabels[entityType] ?? entityType;
}

function actionTone(action: string): string {
  return toneByVerb.find((tone) => tone.match.test(action))?.className ?? "bg-surface text-foreground";
}

function shortId(id: string): string {
  return id.length > 13 ? `${id.slice(0, 8)}…` : id;
}

function detailEntries(details: unknown): [string, string][] {
  if (details === null || typeof details !== "object" || Array.isArray(details)) return [];
  return Object.entries(details as Record<string, unknown>).map(([key, value]) => [
    key,
    value === null || value === undefined ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value),
  ]);
}

function matches(record: AuditLogItem, filters: Filters): boolean {
  const day = dayKeyFormat.format(new Date(record.createdAt));
  const user = filters.user.trim().toLowerCase();
  if (filters.action && record.action !== filters.action) return false;
  if (filters.entityType && record.entityType !== filters.entityType) return false;
  if (user && !(record.userId ?? "").toLowerCase().includes(user)) return false;
  if (filters.from && day < filters.from) return false;
  if (filters.to && day > filters.to) return false;
  return true;
}

export function AuditLog() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<Filters>(emptyFilters);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    getAllAuditLogs()
      .then((records) => {
        if (active) setState({ status: "done", records });
      })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", message: error instanceof ApiError ? error.message : fallbackError });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    if (form.from && form.to && form.from > form.to) {
      setPeriodError("Datum „od“ musí být dřív nebo stejné jako „do“.");
      return;
    }
    setPeriodError(null);
    setFilters(form);
    setPage(0);
  }

  function resetFilters() {
    setForm(emptyFilters);
    setFilters(emptyFilters);
    setPeriodError(null);
    setPage(0);
  }

  const records = state.status === "done" ? state.records : [];
  const actions = Array.from(new Set(records.map((record) => record.action))).sort((a, b) => actionLabel(a).localeCompare(actionLabel(b), "cs"));
  const entityTypes = Array.from(new Set(records.map((record) => record.entityType))).sort((a, b) => entityLabel(a).localeCompare(entityLabel(b), "cs"));
  const filtered = records.filter((record) => matches(record, filters));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const now = Date.now();
  const lastDay = records.filter((record) => now - new Date(record.createdAt).getTime() <= dayMs).length;
  const users = new Set(records.map((record) => record.userId).filter(Boolean)).size;
  const filtersActive = Object.values(filters).some(Boolean);

  return (
    <main id="main-content" className="section-wrap pt-8 pb-20 md:pt-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-600 dark:text-ball">Administrace</p>
          <h1 className="mt-1 font-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-.045em]">Audit log</h1>
          <p className="mt-3 max-w-xl text-muted">Kdo a kdy měnil rezervace, sportoviště, kurty a ceníky.</p>
        </div>
        <button type="button" onClick={() => setAttempt((count) => count + 1)} disabled={state.status === "loading"} className="button button-outline gap-2 self-start disabled:opacity-50 sm:self-auto">
          <ArrowClockwise size={17} aria-hidden="true" /> Obnovit
        </button>
      </div>

      {state.status === "done" && (
        <dl className="mt-8 grid gap-3 sm:grid-cols-3">
          {[
            { label: "Záznamů celkem", value: records.length },
            { label: "Za posledních 24 h", value: lastDay },
            { label: "Uživatelů v záznamech", value: users },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-line bg-page p-5">
              <dt className="text-sm text-muted">{stat.label}</dt>
              <dd className="mt-1 font-display text-3xl font-semibold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <form onSubmit={applyFilters} aria-label="Filtry" className="mt-6 rounded-2xl border border-line bg-surface/60 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className={labelClass}>
            Typ akce
            <span className="relative block">
              <select value={form.action} onChange={(event) => setForm({ ...form, action: event.target.value })} className={selectClass}>
                <option value="">Všechny akce</option>
                {actions.map((action) => (
                  <option key={action} value={action}>{actionLabel(action)}</option>
                ))}
              </select>
              <CaretDown size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
            </span>
          </label>
          <label className={labelClass}>
            Objekt
            <span className="relative block">
              <select value={form.entityType} onChange={(event) => setForm({ ...form, entityType: event.target.value })} className={selectClass}>
                <option value="">Všechny objekty</option>
                {entityTypes.map((entityType) => (
                  <option key={entityType} value={entityType}>{entityLabel(entityType)}</option>
                ))}
              </select>
              <CaretDown size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
            </span>
          </label>
          <label className={labelClass}>
            Uživatel
            <input value={form.user} onChange={(event) => setForm({ ...form, user: event.target.value })} placeholder="ID uživatele" className={inputClass} />
          </label>
          <label className={labelClass}>
            Od
            <input type="date" value={form.from} onChange={(event) => setForm({ ...form, from: event.target.value })} className={inputClass} />
          </label>
          <label className={labelClass}>
            Do
            <input type="date" value={form.to} onChange={(event) => setForm({ ...form, to: event.target.value })} className={inputClass} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={resetFilters} className="button button-outline">Zrušit filtry</button>
          <button type="submit" className="button button-dark gap-2">
            <Funnel size={16} aria-hidden="true" /> Filtrovat
          </button>
        </div>
      </form>

      {periodError && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{periodError}
        </p>
      )}

      {state.status === "loading" && (
        <>
          <p role="status" className="sr-only">Načítám záznamy…</p>
          <div aria-hidden="true" className="mt-6 overflow-hidden rounded-2xl border border-line">
            <div className="h-11 bg-surface" />
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex gap-6 border-t border-line px-4 py-4">
                <div className="h-4 w-24 animate-pulse rounded bg-surface" />
                <div className="h-4 w-40 animate-pulse rounded bg-surface" />
                <div className="h-4 w-28 animate-pulse rounded bg-surface" />
                <div className="h-4 w-20 animate-pulse rounded bg-surface" />
              </div>
            ))}
          </div>
        </>
      )}

      {state.status === "error" && (
        <div role="alert" className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface/60 p-6 sm:flex-row sm:items-center">
          <WarningCircle size={28} className="shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-semibold">Audit log se nepodařilo načíst</p>
            <p className="mt-1 text-sm text-muted">{state.message}</p>
          </div>
          <button type="button" onClick={() => setAttempt((count) => count + 1)} className="button button-outline gap-2">
            Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {state.status === "done" && (
        <>
          <p className="mt-6 text-sm text-muted" aria-live="polite">
            Zobrazeno {filtered.length} z {records.length} záznamů{filtersActive && " (filtrováno)"}
          </p>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-page">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="bg-surface text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Čas</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Akce</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Objekt</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Uživatel</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold"><span className="sr-only">Detail</span></th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((record) => {
                  const created = new Date(record.createdAt);
                  const entries = detailEntries(record.details);
                  const expanded = expandedId === record.id;
                  return (
                    <Fragment key={record.id}>
                      <tr className="border-t border-line align-top transition-colors hover:bg-surface/50">
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <span className="block font-medium">{dateFormat.format(created)}</span>
                          <span className="block text-xs text-muted">{timeFormat.format(created)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${actionTone(record.action)}`}>{actionLabel(record.action, record.details)}</span>
                          <span className="mt-1 block font-mono text-[11px] text-muted">{record.action}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-medium">{entityLabel(record.entityType)}</span>
                          <span title={record.entityId} className="block font-mono text-xs text-muted">{shortId(record.entityId)}</span>
                        </td>
                        <td className="px-4 py-3">
                          {record.userId ? (
                            <span title={record.userId} className="font-mono text-xs">{shortId(record.userId)}</span>
                          ) : (
                            <span className="inline-flex rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-muted">Systém</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {entries.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={`audit-detail-${record.id}`}
                              onClick={() => setExpandedId(expanded ? null : record.id)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
                            >
                              Detail <CaretDown size={12} className={`transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      </tr>
                      {expanded && (
                        <tr id={`audit-detail-${record.id}`} className="bg-surface/40">
                          <td colSpan={5} className="px-4 pt-1 pb-4">
                            <dl className="grid gap-x-6 gap-y-2 rounded-xl border border-line bg-page p-4 sm:grid-cols-[max-content_1fr]">
                              {entries.map(([key, value]) => (
                                <Fragment key={key}>
                                  <dt className="font-mono text-xs text-muted">{key}</dt>
                                  <dd className="font-mono text-xs break-all">{value}</dd>
                                </Fragment>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <div className="flex flex-col items-center border-t border-line px-6 py-14 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-surface text-muted">
                  <ClockCounterClockwise size={24} aria-hidden="true" />
                </span>
                <p className="mt-4 font-semibold">{records.length === 0 ? "Audit log je zatím prázdný." : "Filtru neodpovídají žádné záznamy."}</p>
                <p className="mt-1 text-sm text-muted">
                  {records.length === 0 ? "Záznamy přibudou, jakmile někdo změní rezervaci, sportoviště nebo ceník." : "Zkuste filtr upravit nebo ho zrušit."}
                </p>
                {records.length > 0 && (
                  <button type="button" onClick={resetFilters} className="button button-outline mt-5">Zrušit filtry</button>
                )}
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Stránkování" className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
              <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} className="button button-outline disabled:opacity-40">
                Předchozí
              </button>
              <span className="tabular-nums">Strana {page + 1} z {totalPages}</span>
              <button type="button" onClick={() => setPage(page + 1)} disabled={page + 1 >= totalPages} className="button button-outline disabled:opacity-40">
                Další
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}
