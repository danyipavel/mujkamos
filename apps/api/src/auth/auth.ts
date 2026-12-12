import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { isAdult } from "@kamos/contracts";
import { v7 as uuidv7 } from "uuid";
import type { Db } from "../db/client.js";
import * as schema from "../db/schema.js";
import type { Mailer } from "../mail/mailer.js";
import { verificationEmail } from "./emails.js";
import { hashPassword, verifyPassword } from "./password.js";

export const AUTH = Symbol("AUTH");
export const AUTH_BASE_PATH = "/v1/auth";

export function createAuth(db: Db, mailer: Mailer) {
  return betterAuth({
    appName: "Kámoš",
    baseURL: process.env.API_URL ?? "http://localhost:3001",
    basePath: AUTH_BASE_PATH,
    secret: process.env.AUTH_SECRET ?? "dev-only-secret-change-me-dev-only-secret",
    trustedOrigins: (process.env.TRUSTED_ORIGINS ?? "http://localhost:3000,mujkamos://").split(","),
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { users: schema.users, sessions: schema.sessions, accounts: schema.accounts, verifications: schema.verifications },
      usePlural: true,
    }),
    advanced: { database: { generateId: () => uuidv7() } },
    user: {
      additionalFields: {
        birthDate: { type: "string", required: true, input: true },
        countryCode: { type: "string", required: true, input: true },
        locale: { type: "string", required: false, input: true, defaultValue: "cs" },
        timeZone: { type: "string", required: false, input: true, defaultValue: "Europe/Prague" },
        status: { type: "string", required: false, input: false, defaultValue: "pending_verification" },
        deletedAt: { type: "date", required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await mailer.send(verificationEmail(user.email, url, (user as { locale?: string }).locale ?? "cs"));
      },
    },
    rateLimit: { enabled: process.env.NODE_ENV !== "test", window: 60, max: 30 },
    databaseHooks: {
      user: {
        create: {
          // Pojistka: účet mladší 18 let nesmí vzniknout žádnou cestou.
          before: async (user) => {
            const birthDate = (user as { birthDate?: string }).birthDate;
            if (!birthDate || !isAdult(birthDate, new Date().toISOString().slice(0, 10))) return false;
            return { data: user };
          },
        },
        update: {
          after: async (user) => {
            if (user.emailVerified && (user as { status?: string }).status === "pending_verification") {
              await db.update(schema.users).set({ status: "active" }).where(eqId(user.id));
            }
          },
        },
      },
      session: {
        create: {
          // Smazaný nebo zablokovaný účet se nepřihlásí.
          before: async (session) => {
            const [u] = await db.select({ status: schema.users.status }).from(schema.users).where(eqId(session.userId));
            if (!u || u.status === "deleted" || u.status === "suspended") return false;
            return { data: session };
          },
        },
      },
    },
    plugins: [bearer()],
  });
}

const eqId = (id: string) => eq(schema.users.id, id);

export type Auth = ReturnType<typeof createAuth>;
