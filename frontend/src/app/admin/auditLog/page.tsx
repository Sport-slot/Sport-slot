"use client";

import { useEffect, useState } from "react";
import { RequireRole } from "@/components/RequireRole";
import { getAllAuditLogs, type AuditLogItem } from "@/lib/api";

const PAGE_SIZE = 50;


type Filters = { 
  action: string;
  user: string;
  from: string;
  to: string };

const emptyFilters:
 Filters = {
  action: "",
  user: "",
  from: "",
   to: ""
   };

const inputClass ="rounded-xl border border-line bg-page px-3 py-2 font-normal text-foreground";

function AuditLogTable() {
const [records, setRecords] = useState<AuditLogItem[]>([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState<string | null>(null);
const [page, setPage] = useState(0);
const [form, setForm] = useState<Filters>(emptyFilters);
const [filters, setFilters] = useState<Filters>(emptyFilters);
const [periodError, setPeriodError] = useState<string | null>(null);

  useEffect(() => {
  async function load() {
    try {
      setRecords(await getAllAuditLogs());
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Záznamy se nepodařilo načíst.",
      );
    } finally {
      setLoading(false);
    }
  }
  load();
}, []);

function applyFilters(event: React.FormEvent) {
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

const actions = Array.from(new Set(records.map((r) => r.action))).sort();

const filtered = records.filter((record) => {
  const created = new Date(record.createdAt);
  if (filters.action && record.action !== filters.action) return false;
  if (
    filters.user &&
    !record.userId.toLowerCase().includes(filters.user.trim().toLowerCase())
  ) {
    return false;
  }
  if (filters.from && created < new Date(`${filters.from}T00:00:00`)) {
    return false;
  }
  if (filters.to && created > new Date(`${filters.to}T23:59:59.999`)) {
    return false;
  }
  return true;
});

const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
const pageItems = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <main className="mx-auto max-w-5xl px-4 py-16">
      <h1 className="font-display text-4xl font-bold tracking-tight text-foreground">
        Audit log
      </h1>
    <form
  onSubmit={applyFilters}
  className="mt-8 flex flex-wrap items-end gap-4 rounded-3xl border border-line bg-surface p-4"
>
  <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
    Typ akce
    <select
      value={form.action}
      onChange={(e) => setForm({ ...form, action: e.target.value })}
      className={inputClass}
    >
      <option value="">Všechny akce</option>
      {actions.map((action) => (
        <option key={action} value={action}>
          {action}
        </option>
      ))}
    </select>
  </label>
  <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
    Uživatel
    <input
      value={form.user}
      onChange={(e) => setForm({ ...form, user: e.target.value })}
      className={inputClass}
    />
  </label>
  <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
    Od
    <input
      type="date"
      value={form.from}
      onChange={(e) => setForm({ ...form, from: e.target.value })}
      className={inputClass}
    />
  </label>
  <label className="flex flex-col gap-1 text-sm font-semibold text-muted">
    Do
    <input
      type="date"
      value={form.to}
      onChange={(e) => setForm({ ...form, to: e.target.value })}
      className={inputClass}
    />
  </label>
  <button type="submit" className="button button-dark">
    Filtrovat
  </button>
  <button type="button" onClick={resetFilters} className="button">
    Zrušit filtry
  </button>
</form>

{periodError && (
  <p role="alert" className="mt-4 font-medium text-red-700">
    {periodError}
{loading && <p className="mt-6 text-muted">Načítání…</p>}
{error && (
  <p role="alert" className="mt-6 font-medium text-red-700">
    {error}
  </p>
)}

  </p>
)}
{!loading && !error && (
  <>
      <div className="mt-8 overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-4 py-3 font-semibold">Datum a čas</th>
              <th className="px-4 py-3 font-semibold">Uživatel</th>
              <th className="px-4 py-3 font-semibold">Akce</th>
              <th className="px-4 py-3 font-semibold">Typ objektu</th>
              <th className="px-4 py-3 font-semibold">Objekt</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((record) => (
              <tr key={record.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  {new Date(record.createdAt).toLocaleString("cs-CZ")}
                </td>
                <td className="px-4 py-3">{record.userId}</td>
                <td className="px-4 py-3">{record.action}</td>
                <td className="px-4 py-3">{record.entityType}</td>
                <td className="px-4 py-3">{record.entityId}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
  <div className="px-4 py-8 text-center text-muted">
    <p>Filtru neodpovídají žádné záznamy.</p>
    <button type="button" onClick={resetFilters} className="button mt-4">
      Zrušit filtry
    </button>
  </div>
)}
      </div>
        </>
)}

{!loading && !error && (
  <>
      <div className="mt-4 flex items-center justify-between text-sm text-muted">
  <button
    type="button"
    onClick={() => setPage(page - 1)}
    disabled={page === 0}
    className="button disabled:opacity-40"
  >
    Předchozí
  </button>
  <span>
    Strana {page + 1} z {totalPages}
  </span>
  <button
    type="button"
    onClick={() => setPage(page + 1)}
    disabled={page + 1 >= totalPages}
    className="button disabled:opacity-40"
  >
    Další
  </button>
</div>
  </>
)}
    </main>
  );
}

export default function AuditLogPage() {
  return (
    <RequireRole roles={["ADMIN"]}>
      <AuditLogTable />
    </RequireRole>
  );
}
