import { BadRequestException, Body, ConflictException, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { RegisterRequest } from "@kamos/contracts";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { consents, users } from "../db/schema.js";
import { AUTH, type Auth } from "./auth.js";

/**
 * Registrace e-mailem. Ověří věk 18+ a souhlasy, založí účet přes Better Auth,
 * uloží souhlasy a pošle ověřovací e-mail. Přihlásit se jde až po ověření e-mailu.
 */
@Controller("auth")
export class RegisterController {
  constructor(@Inject(AUTH) private readonly auth: Auth, @Inject(DB) private readonly db: Db) {}

  @Post("register")
  @HttpCode(201)
  async register(@Body() body: unknown) {
    const parsed = RegisterRequest.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "invalid_input", issues: parsed.error.issues });
    const r = parsed.data;

    const email = r.email.toLowerCase();
    const [existing] = await this.db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (existing) throw new ConflictException({ code: "email_taken" });

    const res = await this.auth.api.signUpEmail({
      body: { email, password: r.password, name: "", birthDate: r.birthDate, countryCode: r.country, locale: r.locale },
    });
    const userId = res.user.id;
    await this.db.insert(consents).values([
      { userId, type: "terms", documentVersion: r.acceptedTermsVersion },
      { userId, type: "privacy", documentVersion: r.acceptedPrivacyVersion },
    ]);
    return { userId, status: "pending_verification" as const };
  }
}
