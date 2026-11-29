"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";
import { ApiError, getAllAuditLogs, type AuditLogItem } from "@/lib/api";

type Filters = { action: string; user: string; from: string; to: string };

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; records: AuditLogItem[] };

const pageSize = 50;
const emptyFilters: Filters = { action: "", user: "", from: "", to: "" };
const inputClass = "min-h-11 rounded-xl border border-line bg-page px-3 py-2 font-normal text-foreground";
const fallbackError = "Záznamy se nepodařilo načíst. Zkuste to za chvíli znovu.";
const dateTimeFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", dateStyle: "short", timeStyle: "medium" });

function matches(record: AuditLogItem, filters: Filters): boolean {
  const created = new Date(record.createdAt);
  const user = filters.user.trim().toLowerCase();
  if (filters.action && record.action !== filters.action) return false;
  if (user && !(record.userId ?? "").toLowerCase().includes(user)) return false;
  if (filters.from && created < new Date(`${filters.from}T00:00:00`)) return false;
  if (filters.to && created > new Date(`${filters.to}T23:59:59.999`)) return false;
  return true;
}

export function AuditLog() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<Filters>(emptyFilters);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [periodError, setPeriodError] = useState<string | null>(null);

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
  const actions = Array.from(new Set(records.map((record) => record.action))).sort();
  const filtered = records.filter((record) => matches(record, filters));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <main className="mx-auto max-w-5xl px-5 py-16 md:px-10">
      <h1 className="font-display text-4xl font-bold tracking-tight text-foreground">Audit log</h1>

      <form onSubmit={applyFilters} className="mt-8 flex flex-wrap items-end gap-4 rounded-3xl border border-line bg-surface p-4">
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          Typ akce
          <select value={form.action} onChange={(event) => setForm({ ...form, action: event.target.value })} className={inputClass}>
            <option value="">Všechny akce</option>
            {actions.map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          Uživatel
          <input value={form.user} onChange={(event) => setForm({ ...form, user: event.target.value })} placeholder="ID uživatele" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          Od
          <input type="date" value={form.from} onChange={(event) => setForm({ ...form, from: event.target.value })} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
          Do
          <input type="date" value={form.to} onChange={(event) => setForm({ ...form, to: event.target.value })} className={inputClass} />
        </label>
        <button type="submit" className="button button-dark">Filtrovat</button>
        <button type="button" onClick={resetFilters} className="button button-outline">Zrušit filtry</button>
      </form>

      {periodError && (
        <p role="alert" className="mt-4 font-medium text-red-700 dark:text-red-300">{periodError}</p>
      )}

      {state.status === "loading" && (
        <p role="status" className="mt-6 text-muted">Načítám záznamy…</p>
      )}

      {state.status === "error" && (
        <div role="alert" className="mt-6 flex flex-wrap items-center gap-4 rounded-xl border border-line p-4 text-sm">
          <WarningCircle size={18} className="shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
          <p className="flex-1">{state.message}</p>
          <button type="button" onClick={() => setAttempt((count) => count + 1)} className="button button-outline min-h-11 gap-2 px-4 py-2">
            Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {state.status === "done" && (
        <>
          <p className="mt-6 text-sm text-muted">Zobrazeno {filtered.length} z {records.length} záznamů</p>
          <div className="mt-3 overflow-x-auto rounded-3xl border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Datum a čas</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Uživatel</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Akce</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Typ objektu</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Objekt</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((record) => (
                  <tr key={record.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">{dateTimeFormat.format(new Date(record.createdAt))}</td>
                    <td className="px-4 py-3 break-all">{record.userId ?? "Systém"}</td>
                    <td className="px-4 py-3">{record.action}</td>
                    <td className="px-4 py-3">{record.entityType}</td>
                    <td className="px-4 py-3 break-all">{record.entityId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <div className="px-4 py-8 text-center text-muted">
                <p>{records.length === 0 ? "Audit log je zatím prázdný." : "Filtru neodpovídají žádné záznamy."}</p>
                {records.length > 0 && (
                  <button type="button" onClick={resetFilters} className="button button-outline mt-4">Zrušit filtry</button>
                )}
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Stránkování" className="mt-4 flex items-center justify-between text-sm text-muted">
              <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} className="button button-outline disabled:opacity-40">
                Předchozí
              </button>
              <span>Strana {page + 1} z {totalPages}</span>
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
