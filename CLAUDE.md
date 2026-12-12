# Pokyny pro agenty

- Monorepo pnpm + Turborepo. Před dokončením úkolu spusť `pnpm turbo run build typecheck test`.
- Mobil: verze balíčků Expo ber z `node_modules/expo/bundledNativeModules.json`; viz `apps/mobile/AGENTS.md`.
- Web: Next.js 16 se liší od starších verzí; viz `apps/web/AGENTS.md`.
- Sdílené typy a validace patří do `packages/contracts` (Zod 4), ne do aplikací.
- Aplikace je jen 18+. Nepřidávej logiku pro nezletilé.
- Polohu ukládej jen přes `snapToCell` a ven posílej jen `DistanceBand`.
- Komentáře a texty pro uživatele česky, identifikátory anglicky.
