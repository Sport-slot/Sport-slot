import { courtLimits } from "@/lib/courts";
import type { Court } from "@/lib/venues";

export type FormValues = { name: string; sports: string[]; surface: string; indoor: boolean };
export type FormErrors = Partial<Record<"name" | "sports" | "surface", string>>;

// Shared by the create form and the edit dialog so the rules cannot drift apart.
export function validateCourt(values: FormValues, existing: Court[]): FormErrors {
  const errors: FormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Vyplňte název kurtu.";
  else if (name.length > courtLimits.name) errors.name = `Maximálně ${courtLimits.name} znaků.`;
  else if (existing.some((court) => court.name.trim().toLocaleLowerCase("cs") === name.toLocaleLowerCase("cs"))) {
    errors.name = "Kurt s tímto názvem už ve sportovišti máte.";
  }
  const sport = values.sports.join(", ");
  if (values.sports.length === 0) errors.sports = "Vyberte alespoň jeden sport.";
  else if (sport.length > courtLimits.sport) errors.sports = `Sporty se nevejdou do ${courtLimits.sport} znaků. Vyberte jich méně.`;
  const surface = values.surface.trim();
  if (!surface) errors.surface = "Vyplňte povrch kurtu.";
  else if (surface.length > courtLimits.surface) errors.surface = `Maximálně ${courtLimits.surface} znaků.`;
  return errors;
}
