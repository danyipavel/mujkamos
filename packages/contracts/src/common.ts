import { z } from "zod";

/** Jazyky dostupné ve fázi 1. */
export const LOCALES = ["cs", "sk", "en"] as const;
export const Locale = z.enum(LOCALES);
export type Locale = z.infer<typeof Locale>;

/** Země spuštění ve fázi 1 (ISO 3166-1 alpha-2). */
export const LAUNCH_COUNTRIES = ["CZ", "SK"] as const;
export const CountryCode = z.enum(LAUNCH_COUNTRIES);

/** Kámoš je jen pro dospělé. */
export const MIN_AGE = 18;

export const Uuid = z.uuid();

/** Vzdálenost se nikdy neukazuje přesně, jen v pásmech (ochrana proti dohledání polohy). */
export const DistanceBand = z.enum(["under_2km", "under_5km", "under_10km", "under_25km", "under_50km", "over_50km"]);
export type DistanceBand = z.infer<typeof DistanceBand>;

export const HealthResponse = z.object({ status: z.literal("ok"), version: z.string() });
export type HealthResponse = z.infer<typeof HealthResponse>;
