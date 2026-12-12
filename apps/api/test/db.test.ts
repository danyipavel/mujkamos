/**
 * Integrační testy proti skutečnému PostgreSQL s PostGIS.
 * Spouští se, když je nastavené DATABASE_URL a migrace jsou aplikované (`pnpm db:migrate`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type Db } from "../src/db/client.js";
import { consents, profiles, users } from "../src/db/schema.js";
import { distanceBand, snapToCell } from "../src/db/location.js";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("databáze", () => {
  let db: Db;
  let pool: { end(): Promise<void> };

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await db.execute(sql`TRUNCATE users, verifications CASCADE`);
  });
  afterAll(() => pool.end());

  async function createUser(email: string, nickname: string, lat: number, lng: number) {
    const [u] = await db.insert(users).values({ email: email.toLowerCase(), birthDate: "1990-05-01", countryCode: "CZ" }).returning();
    const cell = snapToCell(lat, lng);
    await db.insert(profiles).values({ userId: u!.id, nickname, city: "Praha", locationCell: { x: cell.lng, y: cell.lat }, languages: ["cs"] });
    return u!;
  }

  it("uloží uživatele s UUIDv7 a profil jen s buňkou polohy", async () => {
    const u = await createUser("Jana@Example.cz", "Jana", 50.08712, 14.42101);
    expect(u.id[14]).toBe("7");
    const [p] = await db.select().from(profiles).where(sql`${profiles.userId} = ${u.id}`);
    expect(p!.locationCell).toEqual({ x: snapToCell(50.08712, 14.42101).lng, y: snapToCell(50.08712, 14.42101).lat });
  });

  it("e-mail je unikátní a ukládá se jen malými písmeny", async () => {
    await expect(db.insert(users).values({ email: "jana@example.cz", birthDate: "1991-01-01", countryCode: "CZ" })).rejects.toThrow();
    await expect(db.insert(users).values({ email: "Novy@Example.cz", birthDate: "1991-01-01", countryCode: "CZ" })).rejects.toThrow();
  });

  it("vyhledání podle e-mailu používá index", async () => {
    const plan = await db.execute<{ "QUERY PLAN": string }>(sql`EXPLAIN SELECT id FROM users WHERE email = 'jana@example.cz'`);
    expect(plan.rows.map((r) => r["QUERY PLAN"]).join("\n")).toContain("users_email_uq");
  });

  it("PostGIS spočítá vzdálenost mezi buňkami a ven jde jen pásmo", async () => {
    await createUser("petr@example.cz", "Petr", 49.19506, 16.60684); // Brno
    const rows = await db.execute<{ nickname: string; km: number }>(sql`
      SELECT b.nickname, ST_DistanceSphere(a.location_cell, b.location_cell) / 1000 AS km
      FROM profiles a JOIN profiles b ON a.user_id <> b.user_id
      WHERE a.nickname = 'Jana'`);
    const brno = rows.rows[0]!;
    expect(brno.nickname).toBe("Petr");
    expect(Number(brno.km)).toBeGreaterThan(180);
    expect(Number(brno.km)).toBeLessThan(195);
    expect(distanceBand(Number(brno.km))).toBe("over_50km");
  });

  it("souhlas se smaže spolu s účtem", async () => {
    const u = await createUser("eva@example.cz", "Eva", 48.14816, 17.10674);
    await db.insert(consents).values({ userId: u.id, type: "terms", documentVersion: "2026-12" });
    await db.delete(users).where(sql`${users.id} = ${u.id}`);
    const left = await db.select().from(consents).where(sql`${consents.userId} = ${u.id}`);
    expect(left).toHaveLength(0);
  });
});
