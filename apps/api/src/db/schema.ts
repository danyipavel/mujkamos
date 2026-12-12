/**
 * Datové schéma fáze 1 (první část). Zdroj návrhu: analyza/03-backend.md.
 * Kámoš je jen 18+, proto tu není věkový prostor (age_band).
 * Poloha se ukládá jen přichycená do mřížky ~1 km, nikdy přesně.
 */
import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import {
  char, date, geometry, index, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

/**
 * Primární klíč: UUIDv7 generuje aplikace (časově řazené, dobré pro indexy).
 * Výchozí hodnota v DB je jen pojistka pro ruční inserty; funguje na PostgreSQL 16 i 18.
 */
const id = () => uuid("id").primaryKey().defaultRandom().$defaultFn(() => uuidv7());

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const userStatus = pgEnum("user_status", ["pending_verification", "active", "suspended", "deleted"]);
export const gender = pgEnum("gender", ["woman", "man", "nonbinary", "unspecified"]);
export const consentType = pgEnum("consent_type", ["terms", "privacy", "marketing"]);

export const users = pgTable(
  "users",
  {
    id: id(),
    status: userStatus("status").notNull().default("pending_verification"),
    email: text("email").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    birthDate: date("birth_date").notNull(),
    ageVerifiedAt: timestamp("age_verified_at", { withTimezone: true }),
    countryCode: char("country_code", { length: 2 }).notNull(),
    locale: text("locale").notNull().default("cs"),
    timeZone: text("time_zone").notNull().default("Europe/Prague"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)],
);

export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    nickname: text("nickname").notNull(),
    bio: text("bio"),
    gender: gender("gender").notNull().default("unspecified"),
    city: text("city").notNull(),
    /** Střed buňky mřížky ~1 km, SRID 4326. */
    locationCell: geometry("location_cell", { type: "point", mode: "xy", srid: 4326 }),
    languages: text("languages").array().notNull().default(sql`'{}'`),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("profiles_location_gist").using("gist", t.locationCell)],
);

export const interests = pgTable("interests", {
  id: id(),
  slug: text("slug").notNull().unique(),
});

export const profileInterests = pgTable(
  "profile_interests",
  {
    userId: uuid("user_id").notNull().references(() => profiles.userId, { onDelete: "cascade" }),
    interestId: uuid("interest_id").notNull().references(() => interests.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.interestId] }), index("profile_interests_interest_idx").on(t.interestId)],
);

export const consents = pgTable("consents", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: consentType("type").notNull(),
  documentVersion: text("document_version").notNull(),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
});
