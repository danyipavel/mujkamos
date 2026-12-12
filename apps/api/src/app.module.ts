import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";
import { CoreModule } from "./db/db.module.js";
import { RegisterController } from "./auth/register.controller.js";
import { SessionGuard } from "./auth/session.guard.js";
import { MeController } from "./me/me.controller.js";

/**
 * Modulární monolit. Další moduly fáze 1 přibudou postupně:
 * profiles, discovery, chat, notifications, moderation, admin.
 * Každý modul vlastní své tabulky; ostatní s ním mluví jen přes jeho službu nebo události.
 */
@Module({
  imports: [CoreModule, HealthModule],
  controllers: [RegisterController, MeController],
  providers: [SessionGuard],
})
export class AppModule {}
