import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";

/**
 * Modulární monolit. Další moduly fáze 1 přibudou postupně:
 * identity, profiles, discovery, chat, notifications, moderation, admin.
 * Každý modul vlastní své tabulky; ostatní s ním mluví jen přes jeho službu nebo události.
 */
@Module({ imports: [HealthModule] })
export class AppModule {}
