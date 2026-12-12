/**
 * Registrace, ověření e-mailu, přihlášení a správa účtu přes HTTP proti skutečné databázi.
 */
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { consents, users } from "../src/db/schema.js";
import { createTestApp, dbUrl, resetDb } from "./app.js";

const valid = {
  email: "Jana@Example.cz",
  password: "dlouhe-heslo-123",
  birthDate: "1995-04-02",
  country: "CZ",
  locale: "cs",
  acceptedTermsVersion: "2026-12",
  acceptedPrivacyVersion: "2026-12",
};

describe.skipIf(!dbUrl)("účty", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await resetDb(t.db);
    t.mailer.sent.length = 0;
  });
  afterAll(() => t.app.close());

  const register = (body: object = valid) => request(t.server).post("/v1/auth/register").send(body);
  const signIn = (email = valid.email, password = valid.password) =>
    request(t.server).post("/v1/auth/sign-in/email").set("Origin", "http://localhost:3000").send({ email, password });

  async function verifyEmail() {
    const link = t.mailer.sent.at(-1)!.text.match(/https?:\/\/\S+/)![0];
    const url = new URL(link);
    await request(t.server).get(url.pathname + url.search).expect((r) => expect([200, 302]).toContain(r.status));
  }

  async function registeredAndVerified() {
    await register().expect(201);
    await verifyEmail();
    const res = await signIn().expect(200);
    return res.headers["set-auth-token"] as string;
  }

  it("registrace dospělého založí účet, souhlasy a pošle ověřovací e-mail v češtině", async () => {
    const res = await register().expect(201);
    expect(res.body.status).toBe("pending_verification");
    const [u] = await t.db.select().from(users).where(eq(users.id, res.body.userId));
    expect(u!.email).toBe("jana@example.cz");
    expect(u!.id[14]).toBe("7");
    expect(await t.db.select().from(consents).where(eq(consents.userId, u!.id))).toHaveLength(2);
    expect(t.mailer.sent).toHaveLength(1);
    expect(t.mailer.sent[0]!.subject).toContain("Potvrď");
  });

  it("odmítne mladší 18 let a nic neuloží", async () => {
    await register({ ...valid, birthDate: "2010-01-01" }).expect(400);
    expect(await t.db.select().from(users)).toHaveLength(0);
  });

  it("přímá registrace přes Better Auth (obejití kontroly věku) je zavřená", async () => {
    await request(t.server)
      .post("/v1/auth/sign-up/email")
      .send({ email: "x@example.cz", password: "dlouhe-heslo-123", name: "x", birthDate: "2012-01-01", countryCode: "CZ" })
      .expect(404);
  });

  it("stejný e-mail podruhé neprojde", async () => {
    await register().expect(201);
    await register({ ...valid, email: "jana@example.cz" }).expect(409);
  });

  it("heslo je uložené jako Argon2id", async () => {
    await register().expect(201);
    const rows = await t.db.execute<{ password: string }>(`SELECT password FROM accounts` as never);
    expect(rows.rows[0]!.password).toMatch(/^\$argon2id\$/);
  });

  it("před ověřením e-mailu se nepřihlásí, po ověření ano a účet je aktivní", async () => {
    await register().expect(201);
    await signIn().expect(403);
    await verifyEmail();
    const token = (await signIn().expect(200)).headers["set-auth-token"];
    expect(token).toBeTruthy();
    const me = await request(t.server).get("/v1/me").set("Authorization", `Bearer ${token}`).expect(200);
    expect(me.body).toMatchObject({ email: "jana@example.cz", emailVerified: true, status: "active", countryCode: "CZ" });
  });

  it("bez přihlášení /v1/me vrátí 401", async () => {
    await request(t.server).get("/v1/me").expect(401);
  });

  it("úprava jazyka a časového pásma, jiné pole odmítne", async () => {
    const token = await registeredAndVerified();
    const auth = { Authorization: `Bearer ${token}` };
    const res = await request(t.server).patch("/v1/me").set(auth).send({ locale: "en", timeZone: "Europe/Bratislava" }).expect(200);
    expect(res.body).toMatchObject({ locale: "en", timeZone: "Europe/Bratislava" });
    await request(t.server).patch("/v1/me").set(auth).send({ birthDate: "2012-01-01" }).expect(400);
  });

  it("export obsahuje účet a souhlasy", async () => {
    const token = await registeredAndVerified();
    const res = await request(t.server).get("/v1/me/export").set("Authorization", `Bearer ${token}`).expect(200);
    expect(res.body.account.email).toBe("jana@example.cz");
    expect(res.body.consents).toHaveLength(2);
  });

  it("smazání účtu odhlásí všude a znovu se přihlásit nejde", async () => {
    const token = await registeredAndVerified();
    await request(t.server).delete("/v1/me").set("Authorization", `Bearer ${token}`).expect(204);
    await request(t.server).get("/v1/me").set("Authorization", `Bearer ${token}`).expect(401);
    await signIn().expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    const [u] = await t.db.select().from(users);
    expect(u!.status).toBe("deleted");
    expect(u!.email).not.toContain("jana");
  });

  it("odhlášení zneplatní relaci", async () => {
    const token = await registeredAndVerified();
    await request(t.server).post("/v1/auth/sign-out").set("Authorization", `Bearer ${token}`).set("Origin", "http://localhost:3000").expect(200);
    await request(t.server).get("/v1/me").set("Authorization", `Bearer ${token}`).expect(401);
  });
});
