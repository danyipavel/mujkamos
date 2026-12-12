# 04 – Klienti web a mobil (fáze 1: MVP seznamování 18+)

Autor: senior frontend / mobilní vývoj · Stav k 12. 12. 2026 · Vstup: `spec-snapshot.txt`

Rozsah fáze 1 podle specifikace: registrace (e-mail, telefon, Apple, Google), profil s fotkami a zájmy, hledání podle zájmů a vzdálenosti, žádosti o přátelství, chat 1:1 v reálném čase, push a webové notifikace, blokování a nahlášení, smazání účtu a export dat, web + iOS + Android, jazyky CS, SK a EN. Doprovod (M2) a nezletilí (fáze 3) nejsou v rozsahu fáze 1, ale klienti na ně musí být připravení: měny, věkové prostory, RTL.

---

## 0. Shrnutí rozhodnutí

| Oblast | Rozhodnutí |
|---|---|
| Mobil | Expo **SDK 58** (React Native 0.88, React 19.3), Expo Router 58, jen New Architecture. Na SDK 59 přejít, až vyjde stabilní verze (nejspíš ještě před spuštěním). |
| Web | Next.js **16.5** App Router, React Server Components, Turbopack. Patch verze sledovat podle měsíčních bezpečnostních vydání. |
| Sdílení UI | Každá platforma má **vlastní UI vrstvu**. Sdílí se logika, typy, API klient, dotazy TanStack Query, validace, překlady a design tokeny. **Žádný** Tamagui, react-native-web ani Solito pro produktové UI. |
| Styly | Web: Tailwind CSS v4 + React Aria Components (přístupné primitivy). Mobil: react-native-unistyles 3. Obojí čte tokeny z jednoho balíčku `@kamos/tokens` (formát DTCG → Style Dictionary). |
| i18n | **i18next** (web i mobil, `react-i18next`), sdílené JSON zdroje v `@kamos/i18n`, formáty přes `Intl`, příprava na RTL přes logické vlastnosti (start/end). |
| Data | OpenAPI → generovaný typovaný klient + hooky TanStack Query v5 (sdílené). WebSocket pro chat. |
| Offline | Mobil: **expo-sqlite** (šifrované přes SQLCipher) pro konverzace, zprávy a odchozí frontu, **MMKV** pro nastavení a perzistenci cache dotazů. |
| Push | Mobil: expo-notifications s **nativními tokeny**, backend posílá přímo přes FCM HTTP v1 a APNs. Web: Service Worker + Push API (VAPID). |
| Přístupnost | WCAG 2.2 AA jako kritérium hotovosti (DoD). Automatické testy (axe, lint) a ruční testy s VoiceOver a TalkBack před každým vydáním. |
| Obchody | Smazání účtu v aplikaci i na webu, nahlášení a blokace z každého profilu a zprávy, hodnocení 18+, Sign in with Apple včetně odvolání tokenu, distribuce jen do CZ/SK, EAS Build/Submit/Update s `fingerprint` runtime verzí. |

---

## 1. Aktuální stav technologií (ověřeno webovým vyhledáním, prosinec 2026)

### Expo SDK a Expo Router
- **Expo SDK 58** vyšlo 15. 10. 2026. Obsahuje **React Native 0.88**, je postavené pro iOS 27 SDK a nástroje vyžadují Node.js 22.13+ / 24.3+ / 26+. Zdroje: https://expo.dev/changelog/sdk-58, https://expo.dev/sdk/58
- Tabulka kompatibility SDK 58: RN 0.88, **React 19.3.0**, **min. iOS 16.4**, min. Android 7, compile/target SDK 37. Zdroj: https://docs.expo.dev/versions/v58.0.0
- Na npm je teď `expo@58.1.3` (`latest`) a `expo@59.0.1` s tagem `next`, takže **SDK 59 je v předběžném vydání**. Jeho dokumentace uvádí RN 0.89, React 19.3.0, react-native-web 0.22, min. iOS 16.4 a target SDK 37. Zdroj: https://docs.expo.dev/versions/v59.0.0 (stav npm ověřen dotazem na registry.npmjs.org 12. 12. 2026).
- **Expo Router v SDK 58**: nové navigační jádro, **nativní taby jsou stabilní** (`expo-router/native-tabs`), stabilní `Stack.Toolbar`, na iOS 26 nativní vzhled Liquid Glass, stabilní data loadery, SSR a middleware pro web a asynchronní routy na webu. Zdroj: https://expo.dev/blog/expo-router-sdk-58-even-more-native. Migrační průvodce: https://docs.expo.dev/router/migrate/sdk-57-to-58/
- Změny v SDK 58, které se nás týkají: expo-notifications zobrazuje notifikace na popředí ve výchozím stavu, na iOS umí seskupovat přes `threadIdentifier` (seskupení podle konverzace). Z expo-sqlite zmizela podpora libSQL. Zdroj: https://expo.dev/changelog/sdk-58

### React Native a New Architecture
- Od **RN 0.82** (10/2025) je New Architecture **jedinou** architekturou a příznaky `newArchEnabled=false` / `RCT_NEW_ARCH_ENABLED=0` se ignorují. Zdroj: https://reactnative.dev/blog/2025/10/08/react-native-0.82
- RN 0.86 (6/2026) pokračuje v odstraňování starého kódu a repozitář se přestěhoval do organizace `react` (React Foundation). Zdroj: https://reactnative.dev/blog/2026/06/11/react-native-0.86
- **RN 0.89** (9. 12. 2026): bridgeless je vždy zapnutý, z Androidu i iOS zmizela další API staré architektury, používá React 19.3.0. Zdroj: https://reactnative.dev/blog/2026/12/09/react-native-0.89
- **Důsledek:** každá nativní knihovna musí podporovat Fabric a TurboModules. Před zařazením knihovny do projektu to ověřit, nejlépe přes React Native Directory.

### Next.js
- Poslední stabilní verze je **Next.js 16.5** (2. 12. 2026, na npm `16.5.1`). Přináší rychlejší buildy Turbopacku, cache napříč nasazeními pro `'use cache: remote'`, `next build --analyze`, `<Link prefetch="navigation">` a experimentální bezpečný režim optimalizace obrázků (`imgOptSafeMode`). Zdroj: https://nextjs.org/blog/next-16-5
- Next.js 16.4 (6. 10. 2026) přinesl React 19.3 a vylepšení Cache Components. Next.js 16.3 přinesl Instant Navigations. Next.js má od 7/2026 formální **měsíční bezpečnostní vydání** a další je ohlášené na 15. 12. 2026. Zdroj: https://nextjs.org/blog
- App Router je výchozí a doporučený model (Server Components, Cache Components, Turbopack jako výchozí bundler od verze 16). Zdroj: https://nextjs.org/blog/next-16

### Další knihovny (verze na npm k 12. 12. 2026)
| Balíček | Verze `latest` | Poznámka |
|---|---|---|
| `react-native` | 0.89.0 | Expo 58 používá 0.88 |
| `next` | 16.5.1 | 16.6 je v canary |
| `@tanstack/react-query` | 5.108.x | stabilní v5 |
| `i18next` / `react-i18next` | 27.2 / 18.0 | aktivně vyvíjené |
| `next-intl` | 4.17 | jen pro Next.js |
| `@lingui/core` | 6.13 | |
| `react-native-mmkv` | 4.3 | Nitro Modules, jen New Arch |
| `nativewind` | 4.2.7 (latest), **5.0.0-rc.2** | v5 je od 9/2026 stále RC. Zdroj: https://github.com/nativewind/nativewind/discussions/1818 |
| `tamagui` | **3.3.x** | v2 RC vyšlo 12/2025 (https://tamagui.dev/blog/version-two) a během roku 2026 následovala v2 i v3 (velké verze se rychle střídají) |
| `react-native-unistyles` | 3.9 | stabilní, jen New Arch |
| `solito` | 5.0.0 | poslední vydání 10/2025 |
| `react-native-web` | 0.21.4 (0.22 RC) | |

### Rozpor se specifikací
Specifikace uvádí **iOS 16+**, ale Expo SDK 58 a 59 vyžadují **iOS 16.4+**. Navrhuji ve specifikaci opravit na iOS 16.4+, protože jde o zanedbatelný podíl zařízení. Pro Android specifikace uvádí 10+, Expo podporuje 7+. Nastavíme `minSdkVersion 29` (Android 10), aby odpovídal specifikaci a zmenšila se testovací matice.

---

## 2. Sdílení UI mezi webem a mobilem

### Posuzované varianty
| Varianta | Pro | Proti |
|---|---|---|
| **Tamagui** (jedno UI pro RN i web, optimalizující kompilátor) | Jedna sada komponent, dobrý výkon díky kompilátoru | Během ~12 měsíců velké verze v2 i v3, tedy riziko migrací pro tým 3–4 lidí. Web se renderuje přes RN primitivy, takže sémantické HTML a WCAG na webu jsou těžší. Malá komunita, závislost na jednom autorovi. |
| **NativeWind** (Tailwind pro RN) | Stejný slovník tříd jako web | v5 (Tailwind v4) je od září stále RC a v4 stojí na Tailwind v3, takže web a mobil by měly různé verze Tailwindu. Sdílí se jen styly, ne komponenty. |
| **React Native Web + Solito** (jedny komponenty pro obě platformy, sdílená navigace) | Maximum sdíleného kódu | Výstupem webu jsou `div`y s ARIA místo nativních prvků, což je slabší přístupnost a SEO. Hůř se využijí Server Components. Solito nemá od 10/2025 nové vydání. Webová UX (hover, klávesnice, dvoupanelový chat na desktopu) se stejně píše zvlášť. |
| **Expo Router i pro web** (zahodit Next.js) | Jeden router a jeden kód | Specifikace volí Next.js kvůli SEO. SSR v Expo Routeru je stabilní teprve od SDK 58. Ekosystém pro marketingové stránky, obrázky a cache je v Next.js výrazně dál. |
| **Oddělené UI, sdílená logika** | Nativní UX na každé platformě, sémantické HTML a snadné WCAG na webu, Server Components, žádná závislost na rychle se měnícím UI frameworku | Komponenty se píšou dvakrát (odhad +15–20 % práce na UI) |

### Doporučení: oddělené UI, sdílená logika, sdílené tokeny
Odůvodnění:
1. **Přístupnost a právní riziko.** Web musí splnit WCAG 2.2 AA podle EAA. Nativní HTML prvky a React Aria Components to splní spolehlivěji než RN primitivy renderované přes react-native-web.
2. **SEO a výkon webu.** Veřejné stránky (landing, pravidla, bezpečnost) budou Server Components s minimem JS. Splníme tak požadavek „načtení do 3 s na 4G“.
3. **Stabilita.** Next.js, Expo a TanStack Query mají předvídatelné cykly vydání. UI frameworky pro obě platformy v roce 2026 měnily velké verze (Tamagui) nebo zůstávají v RC (NativeWind 5).
4. **Rozdílná UX.** Na desktopu je chat dvoupanelový a ovládá se klávesnicí. Mobil má nativní taby, gesta a bottom sheety. Sdílené komponenty by vedly k nejmenšímu společnému jmenovateli.
5. **Většina hodnoty sdílení leží v logice**, ne ve vzhledu: API klient, hooky dotazů, validace, stavové automaty (onboarding, žádosti o přátelství), formátování a překlady.

### Struktura monorepa (pnpm + Turborepo)
```
apps/
  web/        Next.js 16 – veřejný web + přihlášená aplikace (www.mujkamos.cz)
  admin/      Next.js 16 – moderace a administrace (zvláštní subdoména, zvláštní nasazení)
  mobile/     Expo SDK 58 – iOS + Android
  api/        NestJS (mimo tento dokument)
packages/
  api-client/ generovaný z OpenAPI (typy + fetch klient + hooky TanStack Query)
  schemas/    Zod schémata (formuláře, validace vstupů), sdílená s backendem
  domain/     čisté TS funkce: věk a věkový prostor, vzdálenost, ceny v nejmenších jednotkách, stavové automaty
  query/      sdílené hooky (useDiscover, useConversation, useFriendRequests…) nad api-client
  i18n/       zdrojové překlady (JSON), konfigurace i18next, formátovací helpery
  tokens/     design tokeny (DTCG JSON) → CSS proměnné, Tailwind téma, TS téma pro Unistyles
  config/     eslint, tsconfig, prettier
```
Pravidlo: balíčky v `packages/*` (kromě `tokens`) neimportují `react-native` ani `next`. Hlídá to lint (`no-restricted-imports`).

### Styly a komponenty
- **Web:** Tailwind CSS v4 (CSS-first konfigurace, téma z CSS proměnných vygenerovaných z tokenů) + **React Aria Components** jako nestylované přístupné primitivy (dialog, menu, combobox, tabs). Ikony jako SVG komponenty.
- **Mobil:** **react-native-unistyles 3** (stabilní, napsané pro New Architecture, témata a breakpointy, bez re-renderů při změně tématu). Navigace a nativní prvky z Expo Routeru (native tabs, `Stack.Toolbar`, formSheet). Seznamy přes `@shopify/flash-list` v2 a pro chat `@legendapp/list` (udrží pozici při načítání starších zpráv; ověřit v PoC). Obrázky přes `expo-image`.
- Ke zvážení: NativeWind 5 až bude stabilní, pokud tým bude chtít stejný slovník tříd jako na webu. Tokeny jsou nezávislé na stylovací knihovně, takže výměna je levná.

---

## 3. Vícejazyčnost (i18n), formáty, RTL

### Volba knihovny: i18next (+ react-i18next) na webu i mobilu
| Knihovna | Hodnocení |
|---|---|
| **next-intl** | Výborná pro Next.js, ale jen pro web. Mobil by potřeboval jinou knihovnu, a tedy dva formáty a dvě sady helperů. **Zamítnuto.** |
| **Lingui 6** | Malý runtime, extrakce z kódu, ICU. Vyžaduje makra nebo kompilační plugin pro SWC/Turbopack i Babel/Metro, což přidává složitost buildu na dvou platformách. Dobrá alternativa. |
| **i18next 27 + react-i18next 18** | Funguje stejně v RSC (instance na požadavek), v klientských komponentách i v RN. Největší ekosystém (detekce jazyka, backendy, TMS integrace jako Crowdin, Lokalise, Tolgee). Plurály přes `Intl.PluralRules` (CS/SK: one/few/many/other). **Doporučeno.** |

Pravidla:
- Zdroje jsou v `packages/i18n/locales/{cs,sk,en}/{common,auth,profile,discover,chat,safety,settings,errors}.json`. Klíče jsou sémantické (`chat.composer.placeholder`), nikdy věty. Výchozí a zdrojový jazyk je **čeština**, záložní jazyk pro chybějící klíče je **angličtina**.
- **Typová bezpečnost** klíčů přes deklaraci `CustomTypeOptions` v i18next. CI selže na chybějícím klíči v kterémkoli spouštěném jazyce (skript porovná klíče).
- Překlady spravuje administrace (spec: „Správa překladů“), případně TMS. Pro fázi 1 stačí build-time bundling. Pro opravy bez vydání aplikace se překlady dají doplnit přes EAS Update na mobilu a nové nasazení na webu. Načítání překladů z API za běhu nechávám na později.
- **Web:** segment `app/[locale]/…` s locale `cs`, `sk`, `en`. Middleware/proxy vybírá jazyk podle cookie, pak `Accept-Language`, jinak `cs`. Pro SEO `hreflang` a lokalizovaná metadata. V RSC se volá `createInstance()` na požadavek a klientovi se posílají jen potřebné jmenné prostory.
- **Mobil:** jazyk z `expo-localization` (`getLocales()`) s možností ručního přepnutí v Nastavení. Volba se ukládá do MMKV a synchronizuje do `PATCH /v1/me` (jazyk účtu řídí i jazyk push notifikací a e-mailů generovaných serverem). Pro iOS nastavit `CFBundleLocalizations` přes config plugin, aby šel jazyk aplikace měnit i v systémovém Nastavení.
- API dostává `Accept-Language` z aktivního jazyka. Chybové zprávy API mají kódy a texty překládá klient.

### Formáty dat, času, čísel a měn
- Vždy přes **`Intl`** (`DateTimeFormat`, `RelativeTimeFormat`, `NumberFormat`, `PluralRules`, `ListFormat`) obalené helpery v `@kamos/i18n/format`, nikdy ruční skládání řetězců. Na RN (Hermes) v PoC ověřit úplnost `Intl` pro `cs`/`sk`, zejména `RelativeTimeFormat` a `PluralRules`. Kde něco chybí, použít polyfilly FormatJS jen pro dotčená API.
- Čas se z API přijímá v UTC (ISO 8601) a zobrazuje v časovém pásmu uživatele (`timeZone` z profilu, výchozí podle zařízení). V chatu se zobrazují relativní časy („před 5 min“) a oddělovače dnů.
- **Měny** (příprava na Doprovod): částka v nejmenších jednotkách + ISO 4217. Helper `formatMoney(amountMinor, currency, locale)` určí počet desetinných míst podle `Intl.NumberFormat(…, {style:'currency', currency}).resolvedOptions().maximumFractionDigits` (JPY 0, CZK 2). V klientech se s penězi nikdy nepočítá ve float.
- Vzdálenost: km nebo míle podle regionu (`Intl.NumberFormat` s `unit: 'kilometer'`). Zobrazujeme jen zaokrouhleně („do 5 km“), protože poloha je ze zákona i ze specifikace přibližná.
- Jména a adresy: žádné povinné dělení na jméno a příjmení, jen „Přezdívka“.

### RTL (příprava od začátku, nasazení v expanzní fázi)
- **Web:** `<html lang dir>` podle locale. Výhradně **logické CSS vlastnosti** (Tailwind v4: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`). Směrové ikony (šipky, „odeslat“) se zrcadlí přes `rtl:` variantu. Lint zakazuje `ml-`, `mr-`, `left-`, `right-` (pravidlo pro Tailwind).
- **Mobil:** v `app.json` nastavit `extra.supportsRTL: true` (expo-localization). Ve stylech používat `marginStart/End`, `paddingStart/End`, `start/end`. Změna směru vyžaduje restart (`I18nManager.forceRTL` + `Updates.reloadAsync()`) a zobrazí se při přepnutí jazyka.
- **Obousměrný text v chatu:** uživatelský obsah renderovat s `dir="auto"` (web) a `writingDirection: 'auto'` (RN), aby arabská zpráva v české konverzaci vypadala správně.
- QA: pseudo-locale `en-XA` (dlouhé texty) a `ar-XB` (pseudo-RTL) v development buildu, aby se rozbité layouty odhalily dřív než skutečný jazyk.

---

## 4. Stav, data, offline, notifikace

### Rozdělení stavu
| Druh stavu | Nástroj |
|---|---|
| Serverová data (profily, discover, přátelé, konverzace) | **TanStack Query v5**, sdílené hooky v `@kamos/query` |
| Zprávy chatu na mobilu | **SQLite** jako zdroj pravdy, nad ním reaktivní dotazy. TanStack Query jen orchestruje synchronizaci. |
| Lokální UI stav (filtry, rozepsaná zpráva, onboarding) | React state, případně **Zustand** pro globální malý stav |
| Formuláře | react-hook-form + Zod schémata ze `@kamos/schemas` |
| Session | Mobil: `expo-secure-store` (refresh token), access token jen v paměti. Web: viz níže. |

### API klient
- Z OpenAPI specifikace backendu generovat **typy, fetch klient i TanStack Query options** (doporučuji `@hey-api/openapi-ts` s pluginy TanStack Query a Zod, alternativa Orval). Generuje se v CI a commit s rozdílem v API klienta selže, pokud neodpovídá specifikaci.
- Společný `fetch` wrapper:
  - přidává `Authorization`, `Accept-Language`, `X-Client` (platforma a verze aplikace) a `Idempotency-Key` u POST;
  - při 401 jednou obnoví token (s jediným běžícím refresh požadavkem) a požadavek zopakuje;
  - normalizuje chyby na `{code, message, fields}` a obsluhuje 429 (rate limit) s `Retry-After`;
  - při `426 Upgrade Required` / `min_supported_version` vynutí aktualizaci aplikace (obrazovka „Aktualizujte aplikaci“).
- **Web, autentizace:** refresh token v cookie `HttpOnly; Secure; SameSite=Lax` na doméně API (nebo přes BFF route handler v Next.js), access token v paměti. Žádné tokeny v `localStorage`. Pro WebSocket se vydává krátkodobý ticket přes REST.
- **WebSocket `/v1/ws`:** jedna sdílená třída `RealtimeClient` v `@kamos/query` (exponenciální backoff s jitterem, heartbeat, resubscribe). Na mobilu se při přechodu do pozadí odpojí (`AppState`) a doručení převezmou push notifikace. Události (`message.created`, `message.read`, `friend_request.*`, `typing`) se zapisují do cache TanStack Query (web) nebo do SQLite (mobil).

### Offline cache zpráv (mobil, požadavek specifikace)
- **expo-sqlite** s **SQLCipher** (konfigurační plugin `useSQLCipher`). Klíč databáze se generuje náhodně a ukládá do `expo-secure-store`. Při odhlášení a smazání účtu se databáze smaže.
- Schéma (spravované přes Drizzle ORM pro expo-sqlite s migracemi v aplikaci):
  - `conversations(id, peer_user_id, last_message_id, unread_count, updated_at)`;
  - `messages(id, client_id, conversation_id, sender_id, body, attachments_json, status[pending|sent|delivered|read|failed|hidden], created_at, server_seq)`;
  - `outbox(client_id, conversation_id, payload_json, attempts, next_attempt_at)`;
  - `sync_state(conversation_id, last_server_seq)`.
- **Odeslání offline:** zpráva dostane `client_id` (UUIDv7) a zapíše se do `messages` (stav `pending`) i do `outbox`. Fronta se odesílá při obnovení spojení (`@react-native-community/netinfo`, návrat do popředí) jako POST s `Idempotency-Key = client_id`, takže nevznikají duplicity. Server vrátí `id` a `server_seq`.
- **Synchronizace:** po připojení se pro každou konverzaci stáhne `GET …/messages?after_seq=` (delta). Ukládá se jen posledních ~200 zpráv na konverzaci a starší se dotahují stránkováním.
- **Moderace:** zprávy skryté moderací přijdou jako událost `message.hidden` a lokálně se smažou nebo nahradí textem („Zpráva byla odstraněna“). Blokace uživatele smaže lokální konverzaci z UI.
- **MMKV** (react-native-mmkv 4, šifrovaná instance) slouží pro nastavení (jazyk, motiv, filtry) a pro `persistQueryClient` (discover, profil, přátelé), aby aplikace po spuštění hned něco ukázala. Fotky se cachují přes `expo-image` (disk cache).
- **Web:** ve fázi 1 bez offline režimu, jen cache TanStack Query v paměti a optimistické odeslání. IndexedDB je možné doplnit později.

### Push notifikace
- **Mobil:** `expo-notifications` pro oprávnění, kanály, příjem a obsluhu kliknutí. **Token se získává přes `getDevicePushTokenAsync()` (nativní FCM/APNs token)** a registruje přes `POST /v1/me/devices` (doplnit do API). Backend posílá přímo přes **FCM HTTP v1** (Android) a **APNs** (iOS, token .p8), jak předpokládá specifikace. Nezávisíme tak na Expo Push Service a obsah notifikací neprochází další třetí stranou. Expo Push Service je přijatelná zkratka pro interní buildy.
- **Obsah:** ve výchozím stavu „Nová zpráva od {přezdívka}“ s náhledem textu. V Nastavení jde náhled vypnout (soukromí na zamčené obrazovce). Payload obsahuje `url` (deep link `kamos://chat/{id}`, univerzální odkaz `https://www.mujkamos.cz/…`), který Expo Router otevře.
- **Android kanály:** `messages` (vysoká priorita), `friend_requests`, `safety_and_account`, `digest`. **iOS:** `threadIdentifier` = ID konverzace (seskupení, SDK 58), kategorie s akcí „Odpovědět“ (textový vstup) a „Označit jako přečtené“.
- **Oprávnění** se žádá kontextově (po první odeslané žádosti o přátelství nebo první zprávě), ne při prvním spuštění. Na Androidu 13+ to je runtime oprávnění `POST_NOTIFICATIONS`.
- **Odznak a počty:** server posílá `badge` (počet nepřečtených konverzací). Aplikace ho při otevření synchronizuje.
- **Web push:** Service Worker (`app/sw.ts` přes Serwist nebo ručně psaný) + Push API + **VAPID**. Backend posílá standardním Web Push protokolem a ukládá subscription přes stejný endpoint zařízení (`platform=web`). O oprávnění žádá tlačítko, ne automatický prompt. Na iOS/iPadOS funguje web push jen u webu přidaného na plochu (Safari 16.4+), proto je vždy k dispozici **e-mailový souhrn** jako záloha (ve specifikaci).
- **Tichá doba a frekvence:** nastavení „Nerušit“ a sdružování notifikací řeší server. Klient jen poskytuje UI.

---

## 5. Navigace a routy (fáze 1)

### Mobilní aplikace (Expo Router, souborové routy)
```
app/
  _layout.tsx                  Providers (Query, i18n, téma, SafeArea, Sentry), Stack.Protected podle session
  +not-found.tsx
  (auth)/                      nepřihlášený uživatel
    _layout.tsx                Stack
    welcome.tsx                úvod + volba jazyka, odkaz na pravidla
    sign-in.tsx                e-mail / telefon / Apple / Google
    sign-up.tsx
    verify.tsx                 OTP (e-mail/SMS), autofill kódu
    forgot-password.tsx
  (onboarding)/                přihlášený, nedokončený profil (Stack.Protected)
    birthdate.tsx              datum narození → pod 18 let: informační obrazovka (fáze 1 jen 18+)
    terms.tsx                  souhlas s podmínkami, zásadami a pravidly komunity (Consent)
    nickname.tsx
    photos.tsx                 nahrání + stav kontroly fotky
    interests.tsx
    languages.tsx
    location.tsx               přibližná poloha (coarse) nebo ruční volba města
    privacy.tsx                kdo mě najde / kdo mi smí napsat
    safety-tips.tsx            rady pro bezpečné setkání
  (app)/                       hlavní aplikace (Stack.Protected)
    _layout.tsx                Stack (nad taby otevírá detailní a modální obrazovky)
    (tabs)/_layout.tsx         NativeTabs: Objevovat · Kámoši · Zprávy · Profil
      discover/index.tsx       návrhy kámošů (karty + tlačítka, žádné ovládání jen tahem)
      friends/index.tsx        přátelé + segment „Žádosti“ (příchozí/odeslané), odznak počtu
      chats/index.tsx          seznam konverzací
      me/index.tsx             můj profil (náhled, jak mě vidí ostatní)
    discover/filters.tsx       formSheet: vzdálenost, věk, zájmy, jazyk
    user/[userId].tsx          profil jiného uživatele, žádost o přátelství, ⋯ menu (nahlásit, blokovat)
    chat/[conversationId].tsx  vlákno 1:1 (zprávy, fotky, emoji, stav přečtení, offline fronta)
    chat/[conversationId]/media/[messageId].tsx  prohlížeč fotky
    report.tsx                 modal: cíl (uživatel/zpráva/fotka) + důvod + poznámka (params)
    block-confirm.tsx          modal: potvrzení blokace
    me/edit.tsx                úprava profilu, fotek, zájmů
    settings/
      index.tsx
      account.tsx              e-mail, telefon, heslo, propojené účty (Apple/Google – odpojení)
      security.tsx             2FA (volitelné), aktivní zařízení, odhlásit všude
      privacy.tsx              viditelnost, kdo mi smí napsat, náhled v notifikacích
      notifications.tsx        typy notifikací, e-mailový souhrn
      language.tsx
      appearance.tsx           systém / světlý / tmavý, velikost písma respektuje systém
      blocked.tsx              seznam blokovaných + odblokování
      safety.tsx               rady pro bezpečí, kontakt na podporu, pravidla komunity
      data-export.tsx          žádost o export (GET /v1/me/export → e-mail/odkaz)
      delete-account.tsx       smazání účtu (vysvětlení, potvrzení, re-autentizace, odvolání Apple tokenu)
      legal.tsx                podmínky, zásady ochrany soukromí, licence, kontakt (UGC požadavek Apple)
  update-required.tsx          vynucená aktualizace
```
Deep linky: `kamos://` a univerzální odkazy (iOS Associated Domains, Android App Links) pro `/u/{id}`, `/chat/{id}`, `/friends/requests` a ověřovací odkazy z e-mailu.

### Web (Next.js App Router)
```
app/
  [locale]/                          cs | sk | en, <html lang dir>
    layout.tsx
    (marketing)/                     Server Components, SEO, minimum JS
      page.tsx                       landing (+ sběr e-mailů před spuštěním)
      jak-to-funguje/ bezpecnost/ pravidla-komunity/ podminky/ ochrana-soukromi/
      pristupnost/                   prohlášení o přístupnosti (EAA)
      kontakt/ faq/
      smazani-uctu/                  veřejný postup smazání účtu (požadavek Google Play)
    (auth)/
      prihlaseni/ registrace/ overeni/ zapomenute-heslo/
    (onboarding)/onboarding/[step]/  stejné kroky jako na mobilu
    (app)/                           přihlášený uživatel, klientsky interaktivní části
      layout.tsx                     levé menu: Objevovat · Kámoši · Zprávy · Profil · Nastavení
      objevovat/                     návrhy + panel filtrů
      kamosi/ kamosi/zadosti/
      zpravy/layout.tsx              dvoupanelové rozložení (seznam | vlákno)
      zpravy/page.tsx                prázdný stav
      zpravy/[conversationId]/page.tsx
      u/[userId]/                    profil uživatele (jen pro přihlášené, noindex)
      ja/ ja/upravit/
      nastaveni/{ucet,zabezpeceni,soukromi,notifikace,jazyk,vzhled,blokovani,export-dat,smazat-ucet}/
    @modal/(.)nahlasit/              intercepting route: modal nahlášení nad aktuální stránkou
  api/                               jen BFF: refresh cookie, WebSocket ticket, revalidace
  sw.ts / manifest.ts / robots.ts / sitemap.ts
```
Poznámky:
- Lokalizované cesty (`/cs/zpravy`, `/en/messages`) se mapují v proxy přes tabulku pathnames. Interně jsou routy pojmenované česky jako výchozí jazyk. Na odkazy se používá helper, nikdy natvrdo psaný řetězec.
- Přihlášená část má `noindex`. Veřejné profily ve fázi 1 **neexistují** (soukromí).
- `apps/admin` (moderace, správa uživatelů, překlady, země) je samostatná Next.js aplikace na vlastní subdoméně, s povinným 2FA a bez sdíleného bundlu s uživatelským webem. Detailní návrh patří k analýze administrace.

---

## 6. Přístupnost, design tokeny, tmavý režim

### WCAG 2.2 AA: co konkrétně hlídat
| Kritérium | Opatření v Kámošovi |
|---|---|
| 1.4.3 / 1.4.11 Kontrast | Kontrast párů tokenů se kontroluje v CI (text 4,5 : 1, UI prvky a fokus 3 : 1) ve světlém i tmavém režimu |
| 1.4.4 / 1.4.10 Změna velikosti, reflow | Web v `rem`, reflow do 320 px. Mobil respektuje Dynamic Type / systémové písmo (`allowFontScaling`, `maxFontSizeMultiplier` jen výjimečně), layouty testované na 200 % |
| 2.1.1 Klávesnice | Web: celý chat, filtry i nahlášení ovladatelné klávesnicí. React Aria řeší fokus v dialozích a menu. |
| 2.4.7 / **2.4.11 Fokus není zakrytý** | Viditelný fokusový kroužek (token `focus.ring`), sticky lišty nesmí zakrýt fokus (`scroll-padding`) |
| **2.5.7 Pohyby tažením** | Karty v „Objevovat“ mají vždy tlačítka „Přidat“ a „Přeskočit“. Žádná akce není dostupná jen tahem. |
| **2.5.8 Velikost cíle (24×24)** | Interně minimum 44×44 pt (iOS) / 48×48 dp (Android) a 44 px na webu |
| **3.2.6 Konzistentní nápověda** | Odkaz „Pomoc a bezpečí“ na stejném místě na všech obrazovkách |
| **3.3.7 Nadbytečné zadávání** | Onboarding si pamatuje vyplněné údaje a nežádá je znovu |
| **3.3.8 Přístupná autentizace** | Povolené vkládání a správci hesel (`autoComplete`, `textContentType`), automatické vyplnění OTP (`one-time-code`), přihlášení přes Apple/Google, žádné kognitivní testy (CAPTCHA jen neinteraktivní, např. Turnstile nebo App Attest / Play Integrity) |
| 4.1.3 Stavové zprávy | Nová zpráva v otevřeném vlákně: `aria-live="polite"` (web) / `AccessibilityInfo.announceForAccessibility` (RN). Chyby formulářů jsou propojené s poli. |
| Pohyb | `prefers-reduced-motion` / `useReducedMotion` vypíná animace karet a přechodů |

- Mobil: u všech ovládacích prvků `accessibilityRole`, `accessibilityLabel` a `accessibilityState`, seskupení bublin zpráv (autor + čas + text jako jeden čtený prvek) a vlastní akce (`accessibilityActions`: Nahlásit, Kopírovat) místo dlouhého stisku jako jediné cesty.
- Fotky v profilu: alt text generovaný z kontextu („Fotka 2 z 4, profil Jana“), volitelný popis od uživatele.
- **Testování:** `eslint-plugin-jsx-a11y` a `@axe-core/playwright` v CI (web), `eslint-plugin-react-native-a11y` a Maestro flow s kontrolou popisků (mobil). Ruční test s VoiceOver (iOS, macOS), TalkBack a NVDA před každým vydáním hlavní verze. Audit přístupnosti externí firmou před spuštěním. Prohlášení o přístupnosti na webu (EAA).

### Design tokeny
- Zdroj pravdy: `packages/tokens/src/*.json` ve formátu **W3C Design Tokens (DTCG)**. Pokud vznikne Figma, synchronizace přes Figma Variables (export a import pluginem, tokeny jsou vždy v gitu).
- Tři vrstvy:
  1. **primitivní** (`color.teal.600`, `space.4`, `radius.lg`, `font.size.300`);
  2. **sémantické** (`color.bg.surface`, `color.text.primary`, `color.action.primary.bg`, `color.border.focus`, `color.feedback.danger.*`), které mají hodnotu pro `light` a `dark`;
  3. **komponentové** jen výjimečně (`chat.bubble.own.bg`).
- Build přes **Style Dictionary** generuje:
  - `tokens.css` s CSS proměnnými a blokem `[data-theme="dark"]` / `@media (prefers-color-scheme: dark)`;
  - `@theme` blok pro Tailwind v4;
  - `theme.ts` (typovaný objekt `light`/`dark` pro Unistyles, hodnoty v dp);
  - report kontrastů (CI test).
- Typografie: jedna variabilní rodina s latin-ext (čeština a slovenština) a s rezervou pro arabštinu a hebrejštinu později (např. rodina Noto/IBM Plex se skripty). Na mobilu přes `expo-font` s config pluginem (vložení do buildu).
- Velikosti písma se škálují (web `rem`, mobil Dynamic Type), mezery jsou v násobcích 4.

### Tmavý režim
- Režimy: **Systém** (výchozí) / Světlý / Tmavý v Nastavení → Vzhled.
- **Web:** volba se ukládá do cookie, aby server vyrenderoval správné `data-theme` bez probliknutí (FOUC). Bez cookie se použije `prefers-color-scheme` přes CSS. `color-scheme: light dark` nastaví nativní ovládací prvky a scrollbary.
- **Mobil:** `userInterfaceStyle: "automatic"` v `app.json`. Unistyles `adaptiveThemes` sleduje systém, ruční volba se drží v MMKV. Na iOS 26 se nativní taby a hlavičky (Liquid Glass) přizpůsobí samy. Tmavá varianta ikony aplikace (iOS 18+) a splash screen (`expo-splash-screen` s `dark` konfigurací).
- Tmavý režim není jen inverze: povrchy se odlišují světlostí (elevation), sytost akcentních barev se snižuje a kontrast se testuje zvlášť.

---

## 7. Publikace do App Store a Google Play

### Pozicování
Kámoš je **sociální síť pro přátelství**, ne seznamka. Apple podle 4.3(b) nepřijímá nové **seznamovací** aplikace, pokud nepřinášejí něco výrazně odlišného (https://developer.apple.com/app-store/review/guidelines/). Metadata (název, podtitul, popis, screenshoty, klíčová slova) i UI proto musí důsledně mluvit o přátelství, zájmech a společných aktivitách, ne o „matchování“ a romantice. Do poznámek pro App Review napsat vysvětlení a přidat odkaz na pravidla komunity, která romantické a sexuální použití zakazují.

### Požadavky Apple (App Review Guidelines)
Zdroj: https://developer.apple.com/app-store/review/guidelines/
- **1.2 Obsah od uživatelů:** povinně (a) filtrování nevhodného obsahu před zveřejněním (automatická kontrola fotek a zpráv, už ve specifikaci), (b) **nahlášení** obsahu a „včasná reakce“ (moderační fronta do 24 h, cíl fáze 1), (c) **blokace** uživatelů, (d) **zveřejněný kontakt** (v aplikaci v Nastavení → Právní informace / Kontakt, na webu `/kontakt`). Apple výslovně vylučuje aplikace typu „random or anonymous chat“ a Chatroulette. Proto: žádný náhodný anonymní chat, chat až po přijetí žádosti o přátelství (ve specifikaci), profil s fotkou a přezdívkou.
- **1.1.4:** aplikace usnadňující prostituci nebo „hookup“ jsou zakázané. To je relevantní pro budoucí Doprovod, který potřebuje pečlivé pozicování a samostatnou revizi.
- **5.1.1(v):** pokud aplikace umožňuje vytvořit účet, **musí umožnit jeho smazání přímo v aplikaci**. Apple upřesňuje, že nestačí jen dočasná deaktivace a že aplikace se Sign in with Apple mají („should“) **odvolat tokeny přes Sign in with Apple REST API**. Zdroj: https://developer.apple.com/support/offering-account-deletion-in-your-app a https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
- **4.8 Přihlašovací služby:** při použití Google Sign-In je nutné nabídnout i rovnocennou službu chránící soukromí. Sign in with Apple (ve specifikaci) to splňuje.
- **Věkové hodnocení:** Apple má od 2025 kategorie 4+, 9+, 13+, 16+, 18+ a nový dotazník (sekce *Messaging and Chat*, *User-Generated Content*, *Age Assurance*, *Dating and Relationships*…). Zdroje: https://developer.apple.com/help/app-store-connect/reference/age-ratings, https://developer.apple.com/news/?id=ks775ehf. Pro fázi 1 vyplnit pravdivě (chat a UGC ano, dating ne) a **ručně zvýšit hodnocení na 18+**, protože služba je pro dospělé. Před fází 3 (13–17) bude hodnocení potřeba přehodnotit.
- **Declared Age Range API:** Apple ukládá vývojářům povinnost ověřovat věk tam, kde to vyžaduje zákon, **i u aplikací 18+**. Od iOS 26.2 existuje `isEligibleForAgeFeatures` / `requiredRegulatoryFeatures`. Zdroj: https://developer.apple.com/support/age-assurance. Pro CZ/SK zatím povinné není, ale nativní modul (Expo Module ve Swiftu, malý rozsah) naplánovat před vstupem do zemí, kde je vyžadováno (USA – některé státy, Austrálie aj.), a jako doplněk k datu narození.
- Další: Privacy Nutrition Labels v App Store Connect, privacy manifest (`ios.privacyManifests` v app configu, včetně manifestů knihoven), **statut obchodníka podle DSA** v App Store Connect (nutný pro distribuci v EU), testovací účet pro App Review s připravenými daty (přátelé, konverzace), URL zásad ochrany soukromí a podpory.

### Požadavky Google Play
- **Smazání účtu:** cesta **v aplikaci** + **webový odkaz**, kde jde o smazání požádat bez instalace aplikace (u nás `/[locale]/smazani-uctu`), vyplněná sekce *Data deletion* v Data safety a popis toho, co se ponechává (např. záznamy moderace ze zákonných důvodů). Zdroj: https://support.google.com/googleplay/android-developer/answer/13327111
- **Politika UGC:** uživatel musí přijmout podmínky **před** vytvořením obsahu, podmínky definují zakázaný obsah, moderace musí být průběžná, v aplikaci musí být **nahlášení obsahu i uživatelů** a u funkcí 1:1 komunikace **blokace**. Odpovědi na UGC v dotazníku hodnocení musí být pravdivé. Zdroj: https://support.google.com/googleplay/android-developer/answer/9876937
- **Hodnocení obsahu (IARC dotazník):** interakce uživatelů, sdílení obsahu a přibližná poloha. V sekci *Target audience* deklarovat **18+** (mimo politiku Families).
- **Play Age Signals API:** věkové signály od Google Play (globální rozšíření ohlášené na druhou polovinu 2026). Zdroj: https://android-developers.googleblog.com/2026/07/google-play-age-signals-api-safer-experiences.html. Naplánovat spolu s Declared Age Range jako jeden modul `@kamos/age-signals` s nativní částí pro obě platformy.
- **Target API:** od 31. 8. 2026 musí nové aplikace a aktualizace cílit na Android 16 (API 36). Zdroj: https://support.google.com/googleplay/android-developer/answer/11926878. Expo SDK 58 cílí na API 37, takže požadavek splňuje.
- **Vývojářský účet zakládat jako organizace** (D-U-N-S), ne jako soukromou osobu. Nové osobní účty mají povinné uzavřené testování s minimem testerů před produkčním vydáním (ověřit aktuální podmínky v Play Console). Stejně Apple Developer Program jako organizace (podmínka pro statut obchodníka a jméno firmy v obchodě).
- Oprávnění: jen `ACCESS_COARSE_LOCATION` (ne fine), `POST_NOTIFICATIONS`, fotky přes systémový Photo Picker (bez `READ_MEDIA_IMAGES`, což Google vyžaduje u aplikací bez trvalé potřeby přístupu ke galerii), kamera.

### Kontrolní seznam funkcí pro obchody (fáze 1)
- [ ] Smazání účtu v aplikaci (Nastavení → Smazat účet) a na webu. Re-autentizace, jasné vysvětlení důsledků, odvolání Apple tokenu, potvrzení e-mailem.
- [ ] Nahlásit / Blokovat z profilu, z hlavičky chatu i z kontextového menu zprávy a fotky, vše na jedno klepnutí (požadavek specifikace).
- [ ] Seznam blokovaných s možností odblokovat.
- [ ] Souhlas s podmínkami a pravidly komunity před prvním obsahem (Consent s verzí dokumentu).
- [ ] Kontakt a odkaz na podporu v aplikaci i na webu, rady pro bezpečné setkání.
- [ ] Odůvodnění moderačních zásahů a možnost odvolání (DSA) v aplikaci: obrazovka „Zpráva/fotka byla odstraněna, proč, odvolat se“.
- [ ] Testovací účet pro recenzenty, seed data a poznámky k recenzi.
- [ ] Distribuce omezená na **CZ a SK** (Availability v App Store Connect a Countries v Play Console).
- [ ] Privacy manifest, Data safety, Nutrition Labels v souladu se skutečným zpracováním (Sentry, push, analytika).

### EAS Build / Submit / Update
- **Profily v `eas.json`:** `development` (dev client, interní distribuce), `preview` (interní testeři, kanál `preview`), `production` (obchody, kanál `production`). Varianty aplikace přes `APP_VARIANT` v `app.config.ts` (jiné bundle ID a ikona pro dev/preview, aby šly instalovat vedle sebe).
- **Build:** EAS Build v cloudu (správa certifikátů a keystoru přes EAS credentials, upload key pro Play App Signing). Spouští se z GitHub Actions nebo EAS Workflows při tagu `mobile-v*`. Verze aplikace (`version`) se řídí ručně, `buildNumber`/`versionCode` přes `autoIncrement` s `appVersionSource: remote`.
- **Submit:** `eas submit` → TestFlight (interní, pak externí testeři) a Google Play **internal → closed → production** se staged rolloutem (10 % → 50 % → 100 %). Metadata obchodů verzovat v repu (EAS Metadata pro App Store, popisky pro Play).
- **Update (OTA):**
  - `runtimeVersion: { policy: "fingerprint" }`, takže se update nikdy nedostane na binárku s jiným nativním kódem;
  - kanály `production`/`preview`, **postupné nasazení** (`eas update --rollout-percentage`) a rychlý rollback (`eas update:rollback`);
  - **podepisování updatů** (expo-updates code signing) jako ochrana proti podvrženým bundlům;
  - updaty slouží jen k opravám JS a textů a k drobným úpravám UI. Nové funkce a změny oprávnění jdou přes recenzi obchodu (Apple 3.3.1/2.5.2: stažený kód nesmí měnit primární účel aplikace). Tvrzení ve specifikaci „aktualizace bez schvalování obchodu“ proto platí jen pro tento rozsah;
  - kontrola při spuštění: `checkAutomatically: ON_LOAD` s fallbackem na cache, kritické opravy se aplikují při dalším studeném startu nebo přes `Updates.reloadAsync()` s dialogem;
  - updaty neobsahují osobní data, takže hosting bundlů mimo EU (Expo CDN) nekoliduje s požadavkem na rezidenci dat. Přesto to uvést v záznamech o zpracování.
- **Monitoring:** `@sentry/react-native` (Expo plugin, upload source map při EAS Build i EAS Update, tag `update.id`), Sentry pro Next.js (web). Výkonové cíle: cold start pod 3 s na střední třídě Android přes 4G, doručení zprávy pod 1 s měřené end-to-end (OpenTelemetry trace ID v hlavičce).

---

## 8. Rizika a otevřené body
1. **SDK 59:** je v předběžném vydání. Start vývoje na SDK 58 a upgrade na 59 naplánovat do sprintu před betou (Expo vydává SDK zhruba třikrát ročně, upgrade počítat ~3–5 dní).
2. **Hermes `Intl`:** úplnost pro CS/SK (plurály, relativní čas) ověřit v PoC v prvním sprintu.
3. **Chatový seznam:** Legend List vs. FlashList v2 pro obousměrné stránkování. Rozhodnout v PoC (měřit plynulost na Androidu nižší třídy).
4. **Apple 4.3(b):** riziko zamítnutí jako „další seznamka“. Pozicování přátelství a kvalitní poznámky pro recenzi. Ideálně poslat TestFlight build na externí testování brzy, aby proběhla první recenze.
5. **Ověřování věku v obchodech** (Declared Age Range, Play Age Signals): nyní není pro CZ/SK povinné, ale bude potřeba pro fázi 3 a expanzi. Navrhnout API a backend tak, aby šlo signál uložit jako `Verification(type=age, provider=apple|google)`.
6. **Endpointy chybějící ve specifikaci API:** `POST/DELETE /v1/me/devices` (push tokeny a web push subscription), `GET /v1/conversations/{id}/messages?after_seq=` (delta synchronizace), `POST /v1/realtime/ticket`, `GET /v1/app-config` (minimální verze, feature flagy, konfigurace země), `POST /v1/moderation/appeals` (odvolání podle DSA). Předat backendovému týmu.
7. **iOS 16 vs. 16.4:** upravit nefunkční požadavky ve specifikaci.

## Zdroje
- Expo SDK 58 changelog: https://expo.dev/changelog/sdk-58
- Expo SDK 58 přehled: https://expo.dev/sdk/58
- Expo SDK 58 reference (kompatibilita): https://docs.expo.dev/versions/v58.0.0
- Expo SDK 59 reference: https://docs.expo.dev/versions/v59.0.0
- Expo Router SDK 58: https://expo.dev/blog/expo-router-sdk-58-even-more-native
- Expo Router migrace 57→58: https://docs.expo.dev/router/migrate/sdk-57-to-58/
- React Native 0.82 (jen New Architecture): https://reactnative.dev/blog/2025/10/08/react-native-0.82
- React Native 0.86: https://reactnative.dev/blog/2026/06/11/react-native-0.86
- React Native 0.89: https://reactnative.dev/blog/2026/12/09/react-native-0.89
- Next.js blog (přehled vydání): https://nextjs.org/blog
- Next.js 16.5: https://nextjs.org/blog/next-16-5
- Next.js 16: https://nextjs.org/blog/next-16
- NativeWind 5 stav vydání: https://github.com/nativewind/nativewind/discussions/1818
- Tamagui v2: https://tamagui.dev/blog/version-two
- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Apple – smazání účtu: https://developer.apple.com/support/offering-account-deletion-in-your-app, https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
- Apple – věková hodnocení: https://developer.apple.com/help/app-store-connect/reference/age-ratings, https://developer.apple.com/news/?id=ks775ehf
- Apple – age assurance / Declared Age Range: https://developer.apple.com/support/age-assurance
- Google Play – smazání účtu: https://support.google.com/googleplay/android-developer/answer/13327111
- Google Play – UGC: https://support.google.com/googleplay/android-developer/answer/9876937
- Google Play – target API: https://support.google.com/googleplay/android-developer/answer/11926878
- Google Play Age Signals API: https://android-developers.googleblog.com/2026/07/google-play-age-signals-api-safer-experiences.html
- Verze balíčků: npm registry (registry.npmjs.org), dotaz 12. 12. 2026
