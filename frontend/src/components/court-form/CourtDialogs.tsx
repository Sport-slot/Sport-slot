"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CircleNotch, PencilSimple, Trash, WarningCircle } from "@phosphor-icons/react";
import { courtLimits, deleteCourt, updateCourt } from "@/lib/courts";
import type { Court } from "@/lib/venues";
import { TextField } from "@/components/form/fields";
import { SportPicker } from "@/components/court-form/SportPicker";
import { validateCourt } from "@/components/court-form/validation";

function courtSportList(court: Court): string[] {
  return court.sport.split(",").map((sport) => sport.trim()).filter(Boolean);
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function ModalShell({
  titleId,
  pending,
  onClose,
  children,
}: {
  titleId: string;
  pending: boolean;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close() {
    dialogRef.current?.close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) close();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl border border-line bg-page p-0 text-left text-foreground shadow-[0_40px_120px_-40px_rgba(10,30,20,.7)] backdrop:bg-brand-900/55 backdrop:backdrop-blur-sm"
    >
      {children(close)}
    </dialog>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
      <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{message}
    </p>
  );
}

export function CourtEditDialog({ court, onSaved, onClose }: { court: Court; onSaved: (court: Court) => void; onClose: () => void }) {
  const [name, setName] = useState(court.name);
  const [sports, setSports] = useState<string[]>(courtSportList(court));
  const [surface, setSurface] = useState(court.surface);
  const [indoor, setIndoor] = useState(court.indoor);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = showErrors ? validateCourt({ name, sports, surface, indoor }, []) : {};
  const titleId = `court-edit-title-${court.id}`;

  async function save(event: FormEvent, close: () => void) {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(validateCourt({ name, sports, surface, indoor }, [])).length > 0) {
      setError(null);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], fieldset[aria-describedby*="error"] button')?.focus());
      return;
    }
    setPending(true);
    setError(null);
    try {
      const updated = await updateCourt({ id: court.id, name: name.trim(), sport: sports.join(", "), surface: surface.trim(), indoor });
      onSaved(updated);
      close();
    } catch (caught) {
      setError(errorText(caught, "Kurt se nepodařilo upravit. Zkuste to znovu."));
    } finally {
      setPending(false);
    }
  }

  const choice = (selected: boolean) =>
    `min-h-11 rounded-full border px-5 text-sm font-medium transition-colors ${selected ? "border-foreground bg-foreground text-page" : "border-line hover:border-muted"}`;

  return (
    <ModalShell titleId={titleId} pending={pending} onClose={onClose}>
      {(close) => (
        <form ref={formRef} onSubmit={(event) => void save(event, close)} className="p-6 sm:p-7" noValidate>
          <span className="flex size-11 items-center justify-center rounded-xl bg-surface text-foreground">
            <PencilSimple size={22} aria-hidden="true" />
          </span>
          <h2 id={titleId} className="mt-4 font-display text-xl font-semibold">Upravit kurt</h2>
          <p className="mt-1 text-sm text-muted">Změny se hráčům projeví hned po uložení.</p>

          <div className="mt-6 grid gap-5">
            <TextField
              id={`court-name-${court.id}`}
              label="Název kurtu"
              value={name}
              maxLength={courtLimits.name}
              error={errors.name}
              onChange={setName}
            />

            <SportPicker value={sports} error={errors.sports} onChange={setSports} maxLength={courtLimits.sport} />

            <TextField
              id={`court-surface-${court.id}`}
              label="Povrch"
              value={surface}
              maxLength={courtLimits.surface}
              error={errors.surface}
              onChange={setSurface}
            />

            <fieldset>
              <legend className="mb-3 text-sm font-semibold">Prostředí</legend>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setIndoor(false)} aria-pressed={!indoor} className={choice(!indoor)}>Venku</button>
                <button type="button" onClick={() => setIndoor(true)} aria-pressed={indoor} className={choice(indoor)}>V hale</button>
              </div>
            </fieldset>
          </div>

          {error && <ErrorNote message={error} />}

          <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={pending} onClick={close} className="button button-outline">Zrušit</button>
            <button type="submit" disabled={pending} className="button button-dark gap-2 disabled:cursor-wait disabled:opacity-70">
              {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
              {pending ? "Ukládám…" : "Uložit změny"}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

export function CourtDeleteDialog({ court, onDeleted, onClose }: { court: Court; onDeleted: (id: string) => void; onClose: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = `court-delete-title-${court.id}`;

  async function remove(close: () => void) {
    setPending(true);
    setError(null);
    try {
      await deleteCourt(court.id);
      close();
      onDeleted(court.id);
    } catch (caught) {
      setError(errorText(caught, "Kurt se nepodařilo smazat. Zkuste to znovu."));
    } finally {
      setPending(false);
    }
  }

  return (
    <ModalShell titleId={titleId} pending={pending} onClose={onClose}>
      {(close) => (
        <div className="p-6 sm:p-7">
          <span className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300">
            <Trash size={22} aria-hidden="true" />
          </span>
          <h2 id={titleId} className="mt-4 font-display text-xl font-semibold">Smazat kurt?</h2>
          <ul className="mt-3 grid gap-1 text-sm leading-relaxed text-muted">
            <li className="font-semibold text-foreground">{court.name}</li>
            <li>{court.sport}{court.surface ? ` · ${court.surface}` : ""} · {court.indoor ? "V hale" : "Venku"}</li>
          </ul>
          <p className="mt-4 text-sm text-muted">Kurt se smaže natrvalo i s jeho ceníkem a hráči si ho už nebudou moct rezervovat. Tuto akci nelze vrátit.</p>

          {error && <ErrorNote message={error} />}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={pending} onClick={close} className="button button-outline">Ponechat</button>
            <button type="button" disabled={pending} onClick={() => void remove(close)} className="button gap-2 bg-red-700 text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-70">
              {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
              {pending ? "Mažu…" : "Smazat kurt"}
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
