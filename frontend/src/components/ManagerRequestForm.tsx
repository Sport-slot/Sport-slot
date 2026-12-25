"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, CircleNotch, HourglassMedium, UserPlus } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { logout, useAuth } from "@/lib/auth";
import { createManagerRequest, maxRequestMessageLength } from "@/lib/managerRequests";
import { ErrorBanner, inputClass, labelClass } from "@/components/form/fields";

type Outcome = "submitted" | "alreadyPending" | "alreadyManager";

const benefits = [
  "Založíte sportoviště s fotkou a otevírací dobou",
  "Přidáte kurty a nastavíte jejich ceník",
  "Uvidíte rezervace svých kurtů",
];

export function ManagerRequestForm() {
  const { user, openLogin } = useAuth();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await createManagerRequest(message.trim());
      setOutcome("submitted");
    } catch (caught) {
      if (caught instanceof ApiError && caught.code.endsWith("/managerRequestAlreadyPending")) {
        setOutcome("alreadyPending");
      } else if (caught instanceof ApiError && caught.code.endsWith("/alreadyManager")) {
        setOutcome("alreadyManager");
      } else if (caught instanceof ApiError && caught.status === 401) {
        setError("Přihlášení vypršelo. Přihlaste se znovu a žádost odešlete ještě jednou.");
        openLogin("Přihlášení vypršelo. Po přihlášení můžete žádost odeslat.");
      } else if (caught instanceof ApiError && caught.status < 500) {
        setError(caught.message);
      } else {
        setError("Zkontrolujte připojení a zkuste to znovu.");
      }
    } finally {
      setPending(false);
    }
  }

  if (user?.roles.includes("MANAGER")) {
    return (
      <Notice
        icon={<Check size={26} aria-hidden="true" />}
        title="Roli správce už máte"
        action={<Link href="/venues/new" className="button button-dark">Přidat sportoviště <ArrowUpRight size={18} aria-hidden="true" /></Link>}
      >
        Můžete rovnou založit své sportoviště.
      </Notice>
    );
  }

  if (user?.roles.includes("ADMIN")) {
    return (
      <Notice
        icon={<UserPlus size={26} aria-hidden="true" />}
        title="Administrátor o roli nežádá"
        action={<Link href="/admin/managerRequests" className="button button-dark">Žádosti správců</Link>}
      >
        O roli správce žádají hráči. Jejich žádosti vyřídíte v administraci.
      </Notice>
    );
  }

  if (outcome === "alreadyManager") {
    return (
      <Notice
        focusTitle
        icon={<Check size={26} aria-hidden="true" />}
        title="Žádost už byla schválena"
        action={<button type="button" onClick={logout} className="button button-dark">Odhlásit se</button>}
      >
        Roli správce už máte. Odhlaste se a znovu přihlaste, aby se projevila.
      </Notice>
    );
  }

  if (outcome) {
    return (
      <Notice
        focusTitle
        icon={<HourglassMedium size={26} aria-hidden="true" />}
        title={outcome === "submitted" ? "Žádost je odeslaná" : "Vaše žádost už čeká na vyřízení"}
        action={<Link href="/venues" className="button button-dark">Najít sportoviště</Link>}
      >
        Teď ji posoudí administrátor. Po schválení se odhlaste a znovu přihlaste, v nabídce účtu pak najdete Přidat sportoviště.
      </Notice>
    );
  }

  return (
    <>
      <h1 className="font-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-.045em]">
        Staňte se správcem
      </h1>
      <p className="mt-3 text-base leading-relaxed text-muted md:text-lg">
        Požádejte o roli správce a nabídněte své kurty hráčům. Žádost posoudí administrátor.
      </p>
      <ul className="mt-6 grid gap-3 text-sm">
        {benefits.map((benefit) => (
          <li key={benefit} className="flex items-start gap-3">
            <Check size={18} className="mt-0.5 shrink-0 text-brand-600" aria-hidden="true" />
            {benefit}
          </li>
        ))}
      </ul>

      <form noValidate onSubmit={(event) => void submit(event)} className="mt-8 grid gap-6 rounded-3xl border border-line p-6 sm:p-8">
        <div className="grid gap-2">
          <label htmlFor="manager-request-message" className={labelClass}>
            Zpráva pro administrátora <span className="font-normal text-muted">(nepovinné)</span>
          </label>
          <textarea
            id="manager-request-message"
            rows={5}
            value={message}
            disabled={pending}
            maxLength={maxRequestMessageLength}
            aria-describedby="manager-request-message-count"
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Jaké sportoviště spravujete a kde ho najdeme?"
            className={`${inputClass} resize-y`}
          />
          <p id="manager-request-message-count" className="text-right text-xs text-muted">
            {message.length} / {maxRequestMessageLength}
          </p>
        </div>

        {error && <ErrorBanner title="Žádost se nepodařilo odeslat">{error}</ErrorBanner>}

        <button type="submit" disabled={pending} className="button button-dark gap-2 disabled:cursor-not-allowed disabled:opacity-70 sm:justify-self-end">
          {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
          {pending ? "Odesílám…" : "Odeslat žádost"}
        </button>
      </form>
    </>
  );
}

function Notice({
  icon,
  title,
  action,
  focusTitle = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  action: ReactNode;
  focusTitle?: boolean;
  children: ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  return (
    <div className="flex flex-col items-center rounded-3xl border border-line px-6 py-14 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-ball text-brand-900">{icon}</span>
      <h1 ref={titleRef} tabIndex={-1} className="mt-5 font-display text-2xl font-semibold text-foreground outline-none">{title}</h1>
      <p className="mt-2 max-w-md text-muted">{children}</p>
      <div className="mt-6">{action}</div>
    </div>
  );
}
