import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { createDb } from "./client.js";
import { AUTH, createAuth } from "../auth/auth.js";
import { createMailer, MAILER, type Mailer } from "../mail/mailer.js";

export const DB = Symbol("DB");
export const DB_POOL = Symbol("DB_POOL");

const connection = { provide: "DB_CONNECTION", useFactory: () => createDb() };

/** Sdílené služby: databáze, odesílání e-mailů a přihlašování. */
@Global()
@Module({
  providers: [
    connection,
    { provide: DB, useFactory: (c: ReturnType<typeof createDb>) => c.db, inject: ["DB_CONNECTION"] },
    { provide: DB_POOL, useFactory: (c: ReturnType<typeof createDb>) => c.pool, inject: ["DB_CONNECTION"] },
    { provide: MAILER, useFactory: () => createMailer() },
    { provide: AUTH, useFactory: (c: ReturnType<typeof createDb>, m: Mailer) => createAuth(c.db, m), inject: ["DB_CONNECTION", MAILER] },
  ],
  exports: [DB, DB_POOL, MAILER, AUTH],
})
export class CoreModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly pool: { end(): Promise<void> }) {}
  async onApplicationShutdown() {
    await this.pool.end();
  }
}
