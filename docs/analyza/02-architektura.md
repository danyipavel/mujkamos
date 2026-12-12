# 02 – Architektura pro fázi 1 (MVP seznamování 18+, ČR/SK)

*Stav k 12. 12. 2026. Verze jsou ověřené v registru npm, na nodejs.org a postgresql.org, odkazy jsou uvedené na konci.*

## 1. Stack: potvrzení a úpravy

Navržený stack (TS monorepo, Next.js, Expo, NestJS modulární monolit, PostgreSQL+PostGIS, Redis, S3+CDN) **potvrzuji**. Upravuji hosting, přidávám konkrétní knihovny a fixuji verze:

| Vrstva | Volba (pin) | Poznámka |
|---|---|---|
| Runtime | **Node.js 24 LTS „Krypton“** (24.24) | Maintenance LTS do 4/2028, nejširší kompatibilita s nativními moduly. Node 26 je Active LTS od 10/2026 – přechod v Q2 2027. |
| Monorepo | **pnpm 12.x + Turborepo 2.11** | `packageManager` pin v root `package.json`, Corepack |
| Web | **Next.js 16.5** (App Router) | Landing + webová aplikace. Expo Web jako náhradu nedoporučuji kvůli SEO a desktop UX. |
| Mobil | **Expo SDK 58** (RN 0.88, React 19.3) | SDK 59 (RN 0.89) vyšlo 9. 12. 2026. Přejít až na 59.0.x po prvních opravných verzích. |
| Backend | **NestJS 12.6** | REST `/v1` + WebSocket gateway |
| DB | **PostgreSQL 18 + PostGIS 3.x** | PG 19.0 vyšlo 19. 11. 2026. Upgrade až po ~19.2 a ověření podpory u hostingu. |
| Cache/fronty | Redis-kompatibilní (Valkey) + **BullMQ 6** | fronty: moderace, notifikace, e-maily, export dat |
| Validace | **Zod 4** | jediný zdroj schémat |

## 2. Klíčová rozhodnutí

**ORM: Drizzle ORM (0.45.x stable, přechod na 1.0 po GA – nyní 1.0.0-rc).** Drizzle má nativní typy `geometry`/`geography` pro PostGIS a SQL-first přístup, takže dotazy typu „hledej v okruhu“ a filtry věkového prostoru jsou čitelné a typované. Migrace jsou čisté SQL soubory pod kontrolou. Prisma (stable 7.10, 8.0 je ve fázi RC) PostGIS nativně nepodporuje (`Unsupported` + raw SQL), takže by klíčová funkce Seznamování skončila v netypovaném SQL. Každý modul má vlastní PG schéma (`identity`, `profiles`, `chat`…) a vlastní soubor Drizzle schématu.

**Auth: Better Auth (1.7.x), self-hosted uvnitř NestJS, data v naší PG.** Pokryje všechno z MVP: e-mail/heslo, e-mail OTP, telefon + SMS OTP (plugin phone-number), Apple a Google, 2FA (TOTP), správu relací (odhlášení všude), admin/role a Expo klienta (bearer tokeny v SecureStore). Má oficiální NestJS integraci. Hash hesel přepnout na Argon2id (vlastní `password.hash/verify`), protože výchozí je scrypt. DB relace s rotací místo čistého JWT jsou jednodušší na „odhlásit všude“ a revokaci. Specifikaci v tomto bodě upravuji. Proč ne alternativy: **Clerk** je US SaaS s cenou za MAU a data účtů jsou mimo naši DB (rezidence, DPIA, lock-in). **Supabase Auth** vtahuje celou platformu a duplikuje NestJS. **Auth.js** je zaměřený na web a mobil podporuje slabě. **Vlastní řešení** je zbytečné bezpečnostní riziko pro malý tým. Auth zapouzdřit v modulu `identity`, aby šel případně vyměnit.

**Realtime: Socket.IO 4.8 přes `@nestjs/platform-socket.io` + Redis adapter.** Automatický reconnect, potvrzení (acks), místnosti na konverzace a horizontální škálování přes Redis bez dalšího dodavatele. Managed služby (Ably, Pusher, Stream) zvyšují náklady, přidávají zpracovatele osobních dat a potřebu DPA. Čisté WS by znamenalo psát reconnect a acks sami. Tok zprávy: klient vygeneruje `clientMessageId` (UUIDv7), nejdřív se uloží do PG (idempotentně), pak se rozešle do místnosti a enqueue push pro offline příjemce. To dává offline frontu na mobilu i spolehlivé „doručeno/přečteno“. Push posílá Expo Push Service (FCM/APNs).

**Hosting MVP: Render, region Frankfurt.** Služby: `api` (Docker, 2 instance kvůli 99,9 %), `worker` (BullMQ), `web` (Next.js), cron, Render Postgres (plán s HA, workspace Pro = PITR 7 dní + denní logické zálohy, splňuje NFR), Render Key Value. Soubory: **Cloudflare R2 s EU jurisdikcí** + Cloudflare CDN (nulový egress), nebo S3 eu-central-1, pokud zvolíme AWS Rekognition pro moderaci. Odhad je řádově 250–400 USD/měsíc. Proč ne alternativy: **AWS/GCP** (ECS+RDS) jsou provozně náročnější (IAM, VPC, IaC) na tým „1 člověk + agenti“. **Hetzner** je nejlevnější, ale DB, HA, PITR a patchování bychom provozovali sami. **Fly.io/Railway** jsou použitelné, ale Render má nejjednodušší kombinaci „Frankfurt + managed PG s PostGIS, HA a 7denním PITR + Redis“ v jednom účtu (Fly MPG a Railway regiony/PITR před případnou volbou ověřit). Únikový plán: vše je v Dockeru, běží na čistém PostgreSQL a infrastruktura je popsaná v `render.yaml`, takže přechod na AWS Frankfurt je otázka dní. Render je US firma: nutná DPA + SCC (stejně jako u AWS), to zapsat do DPIA.

## 3. Struktura monorepa

```
apps/
  web/            @kamos/web           Next.js – landing (SSG) + webová aplikace
  admin/          @kamos/admin         Next.js – moderace/admin, admin.mujkamos.cz, povinné 2FA
  mobile/         @kamos/mobile        Expo (expo-router), EAS
  api/            @kamos/api           NestJS; dva vstupy: main.ts (HTTP+WS), worker.ts (BullMQ)
    src/modules/  identity, profiles, discovery, chat, notifications, moderation, admin, (booking, payments = fáze 2)
                  každý: *.module.ts, public API (service + události), db/schema.ts, db/migrations
packages/
  contracts/      @kamos/contracts     Zod schémata DTO, enumy, chybové kódy, WS události
  api-client/     @kamos/api-client    generovaný klient + TanStack Query hooky (orval) z OpenAPI
  domain/         @kamos/domain        čistá logika bez I/O: věkové prostory, pravidla podle země, ceny
  i18n/           @kamos/i18n          překlady (cs, sk, en; ICU), formátování data/měny
  design-tokens/  @kamos/design-tokens barvy, typografie, spacing (web i RN). Sdílené UI komponenty ne.
  config/         @kamos/tsconfig, @kamos/eslint-config
```
Hranice modulů vynucuje `dependency-cruiser` v CI: modul nesmí importovat cizí `db/`, komunikuje jen přes exportovanou službu nebo doménovou událost.

## 4. Sdílení typů a validací

**Doporučení: Zod schémata v `@kamos/contracts` → NestJS (`nestjs-zod` 5 + `@nestjs/swagger` 12) generuje OpenAPI → `orval` generuje `@kamos/api-client` pro web i mobil.** Zod je jediný zdroj pravdy, validuje na serveru i ve formulářích klientů. OpenAPI zůstává podle specifikace (dokumentace, budoucí partneři, kontrola zpětné kompatibility). Klient je plně typovaný včetně TanStack Query. Proč ne alternativy: **tRPC** nedává REST/OpenAPI a zamyká verzování mobilních klientů. **ts-rest** nemá od 3/2025 vydání. **oRPC** je slibné, ale mladší a méně rozšířené v NestJS. CI kontroluje, že vygenerovaný klient je aktuální (`git diff --exit-code`), a hlídá breaking changes přes `oasdiff`.

## 5. Lokální vývoj, CI, prostředí

- **docker compose:** `postgis/postgis:18-3.x`, `valkey`, S3 emulátor (např. SeaweedFS/LocalStack; MinIO community už není aktivně distribuováno), `mailpit` (e-maily). API a web běží nativně přes `pnpm dev` (turbo), mobil přes Expo dev client. `pnpm db:seed` naplní syntetická data (žádná produkční).
- **CI (GitHub Actions):** na PR `turbo run lint typecheck test build --affected` s remote cache. Integrační testy API proti PostGIS přes Testcontainers. Kontroly: migrace (drizzle-kit check), aktuálnost OpenAPI klienta, dependency-cruiser, `pnpm audit`. Po merge do `main` build Docker image → deploy na staging (Render deploy hook) → smoke testy. Produkce z tagu s ručním schválením (GitHub Environments). Mobil: EAS Build (profily development/preview/production) a EAS Update s `runtimeVersion` z fingerprintu, aby OTA nikdy nešlo na nekompatibilní nativní build.
- **Prostředí:** `dev` (lokál), `staging` (Render, menší instance, vlastní DB a R2 bucket, Stripe/SMS v test módu), `prod`. Konfigurace v env proměnných validovaných Zod při startu a secrets v Render env groups. Sentry + OpenTelemetry (traces/logs) do jednoho backendu (např. Grafana Cloud EU nebo Sentry EU region).

## 6. Hlavní architektonická rizika a mitigace

1. **Únik napříč věkovými prostory (kritické pro fázi 3).** Už v MVP mít `age_space` na uživateli a každý dotaz v `discovery`/`chat` stavět přes povinný helper. Testy „adult nevidí minor“ na každém endpointu. Před fází 3 zapnout PostgreSQL Row-Level Security jako druhou pojistku.
2. **Bezpečnost auth knihovny.** Better Auth pinovat, sledovat GitHub advisories (Renovate), pen-test před spuštěním, rate-limity a CAPTCHA (Turnstile) na registraci a OTP (SMS pumping).
3. **Chat: 1 s doručení, offline, škálování.** Idempotentní zprávy, persist-then-emit, Redis adapter, zátěžový test k6 (10k souběžných spojení) před spuštěním, sticky sessions nejsou potřeba při transportu jen přes WebSocket.
4. **Kompatibilita starých mobilních verzí s API.** Verze `/v1` s pouze aditivními změnami, `oasdiff` v CI, endpoint `min-supported-version` s vynuceným updatem.
5. **Lock-in a rezidence dat u PaaS.** Docker + čistý PG + `render.yaml` + zdokumentovaný exit plán. DPA/SCC u všech zpracovatelů (Render, Cloudflare, Sentry, SMS, e-mail) v DPIA. Poloha jen zaokrouhlená (PostGIS `geography`, ~1 km grid).
6. **Moderace jako úzké hrdlo.** Fotky a zprávy asynchronně přes BullMQ se stavem `pending`/`approved`, poskytovatel detekce za rozhraním `ModerationProvider` (Rekognition/Hive vyměnitelné), fronta v adminu s SLA 24 h.
7. **Kvalita kódu od AI agentů.** Přísný TS (`strict`, bez `any`), ESLint, hranice modulů v CI, ADR v `docs/adr/`, generované kontrakty místo ručně psaných typů, povinná code review člověkem u modulů `identity` a `moderation`.

### Zdroje
- Node.js releases: https://nodejs.org/dist/index.json
- Next.js: https://registry.npmjs.org/next (latest 16.5.1) · https://nextjs.org/blog
- Expo SDK: https://registry.npmjs.org/expo (latest 58.1.3, next 59.0.1) · https://expo.dev/changelog
- React Native: https://registry.npmjs.org/react-native (latest 0.89.0)
- NestJS: https://registry.npmjs.org/@nestjs/core (12.6.3)
- pnpm / Turborepo: https://registry.npmjs.org/pnpm (12.29.0) · https://registry.npmjs.org/turbo (2.11.14)
- PostgreSQL: https://www.postgresql.org/support/versioning/ · https://www.postgresql.org/docs/19/release-19.html
- Prisma: https://registry.npmjs.org/prisma (stable 7.10.1, latest tag 8.0.0-rc.43) · https://www.prisma.io/blog/announcing-prisma-orm-7-0-0
- Drizzle: https://registry.npmjs.org/drizzle-orm (0.45.4; 1.0.0-rc.6)
- Better Auth: https://better-auth.com/docs/integrations/nestjs · https://better-auth.com/docs/integrations/expo · https://better-auth.com/docs/plugins/phone-number
- Render: https://render.com/docs/regions · https://render.com/docs/postgresql · https://render.com/docs/postgresql-backups
- Fly.io MPG: https://fly.io/docs/mpg
- Kontrakty: https://registry.npmjs.org/@ts-rest/core (poslední vydání 3/2025) · https://registry.npmjs.org/nestjs-zod · https://registry.npmjs.org/orval
