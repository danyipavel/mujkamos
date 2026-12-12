import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/setup.js";
import { MAILER, MemoryMailer } from "../src/mail/mailer.js";
import { DB } from "../src/db/db.module.js";
import type { Db } from "../src/db/client.js";

export const dbUrl = process.env.DATABASE_URL;

/** Celá aplikace proti skutečné databázi, e-maily se ukládají do paměti. */
export async function createTestApp() {
  const mailer = new MemoryMailer();
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(MAILER).useValue(mailer).compile();
  const app = configureApp(mod.createNestApplication({ bodyParser: false }));
  await app.init();
  const db = app.get<Db>(DB);
  return { app, mailer, db, server: app.getHttpServer() };
}

export async function resetDb(db: Db) {
  await db.execute(sql`TRUNCATE users, verifications CASCADE`);
}
