"use client";

import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth";

export function OwnerCta() {
  const { user } = useAuth();
  const isManager = user?.roles.includes("MANAGER");
  return (
    <Link href={isManager ? "/venues/new" : "/managerRequest"} className="button button-primary">
      {isManager ? "Přidat sportoviště" : "Stát se správcem"} <ArrowUpRight size={18} aria-hidden="true" />
    </Link>
  );
}
