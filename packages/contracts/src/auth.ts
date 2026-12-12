import { z } from "zod";
import { CountryCode, Locale, MIN_AGE } from "./common.js";
import { isAdult } from "./age.js";

const today = () => new Date().toISOString().slice(0, 10);

export const RegisterRequest = z
  .object({
    email: z.email(),
    password: z.string().min(10).max(128),
    birthDate: z.iso.date(),
    country: CountryCode,
    locale: Locale,
    acceptedTermsVersion: z.string().min(1),
    acceptedPrivacyVersion: z.string().min(1),
  })
  .refine((v) => isAdult(v.birthDate, today()), {
    path: ["birthDate"],
    message: `Kámoš je jen pro lidi od ${MIN_AGE} let.`,
  });
export type RegisterRequest = z.infer<typeof RegisterRequest>;

/** Úprava nastavení účtu (ne profilu). */
export const AccountUpdate = z
  .object({ locale: Locale, timeZone: z.string().min(1).max(64) })
  .partial()
  .strict();
export type AccountUpdate = z.infer<typeof AccountUpdate>;
