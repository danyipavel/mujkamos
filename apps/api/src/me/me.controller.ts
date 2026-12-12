import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, Patch, UseGuards } from "@nestjs/common";
import { AccountUpdate } from "@kamos/contracts";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { consents, profiles, sessions, users } from "../db/schema.js";
import { CurrentUser, SessionGuard, type SessionUser } from "../auth/session.guard.js";

const publicFields = {
  id: users.id,
  email: users.email,
  emailVerified: users.emailVerified,
  status: users.status,
  birthDate: users.birthDate,
  countryCode: users.countryCode,
  locale: users.locale,
  timeZone: users.timeZone,
  createdAt: users.createdAt,
};

@Controller("me")
@UseGuards(SessionGuard)
export class MeController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async get(@CurrentUser() me: SessionUser) {
    const [u] = await this.db.select(publicFields).from(users).where(eq(users.id, me.id));
    return u;
  }

  @Patch()
  async update(@CurrentUser() me: SessionUser, @Body() body: unknown) {
    const parsed = AccountUpdate.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "invalid_input", issues: parsed.error.issues });
    const [u] = await this.db.update(users).set({ ...parsed.data, updatedAt: new Date() }).where(eq(users.id, me.id)).returning(publicFields);
    return u;
  }

  /**
   * Smazání účtu: hned odhlásí všude, anonymizuje e-mail a smaže profil.
   * Řádek uživatele zůstává kvůli vazbám na nahlášení; úplné smazání dělá pozdější úloha.
   */
  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() me: SessionUser) {
    await this.db.transaction(async (tx) => {
      await tx.delete(sessions).where(eq(sessions.userId, me.id));
      await tx.delete(profiles).where(eq(profiles.userId, me.id));
      await tx
        .update(users)
        .set({ status: "deleted", deletedAt: new Date(), email: `deleted+${me.id}@invalid.mujkamos.cz`, name: "", image: null })
        .where(eq(users.id, me.id));
    });
  }

  /** Export vlastních dat podle GDPR (čl. 15 a 20). */
  @Get("export")
  async export(@CurrentUser() me: SessionUser) {
    const [account] = await this.db.select(publicFields).from(users).where(eq(users.id, me.id));
    const [profile] = await this.db.select().from(profiles).where(eq(profiles.userId, me.id));
    const userConsents = await this.db.select().from(consents).where(eq(consents.userId, me.id));
    return { exportedAt: new Date().toISOString(), account, profile: profile ?? null, consents: userConsents };
  }
}
