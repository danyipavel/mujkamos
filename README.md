# Kámoš

Aplikace pro hledání přátel podle zájmů (www.mujkamos.cz). Jen pro dospělé 18+. Web, iOS a Android.

## Struktura

| Cesta | Co to je |
| --- | --- |
| `apps/api` | Backend: NestJS modulární monolit, PostgreSQL + PostGIS přes Drizzle |
| `apps/web` | Web: Next.js 16 (App Router), Tailwind 4, adresy `/cs`, `/sk`, `/en` |
| `apps/mobile` | Mobil: Expo SDK 58, Expo Router, taby Objevovat, Kámoši, Zprávy, Profil |
| `packages/contracts` | Sdílená Zod schémata a typy pro API, web i mobil |
| `packages/tsconfig` | Společné nastavení TypeScriptu |
| `docs/` | Specifikace a analýzy týmu |

## Spuštění

```bash
pnpm install
pnpm db:up                          # PostGIS, Valkey (Redis), Mailpit v Dockeru
pnpm --filter @kamos/api db:migrate
pnpm dev                            # API na :3001, web na :3000
pnpm --filter @kamos/mobile start   # Expo
pnpm turbo run build typecheck test   # s DATABASE_URL běží i testy proti databázi
```

## Zásady

- Přesná poloha se nikdy neukládá: jen buňka mřížky ~1 km, vzdálenost se ukazuje v pásmech.
- Registrace jen od 18 let; ověření věku selfie přibude v kroku 8.
- Všechny texty v překladech (cs, sk, en), časy v UTC.
- Plán fáze 1 je v `docs/` a v projektovém dokumentu.
