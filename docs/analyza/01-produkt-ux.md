# Kámoš – analýza produktu a UX pro fázi 1 (MVP 18+, ČR/SK)

Zdroj: `spec-snapshot.txt`. Rozsah: web + iOS + Android, CS/SK/EN, jen dospělí, bez Doprovodu.

## 1. Klíčové uživatelské cesty

**A. Registrace a onboarding**
1. Landing (web) nebo spuštění aplikace → „Začít“.
2. Volba metody: Apple / Google / e-mail / telefon → ověřovací kód (e-mail/SMS), CAPTCHA.
3. Datum narození → pokud < 18: vlídné odmítnutí (fáze 1 nemá prostor 13–17), nevracet se ke zkoušení jiného data (zámek na zařízení / účet).
4. Souhlas s podmínkami + kodex „jen přátelství, žádné rande/sex. služby“ (aktivní potvrzení), GDPR, volitelně marketing.
5. Jazyk aplikace (předvyplněno z OS) a povolení notifikací (vysvětlit hodnotu až před systémovým dialogem).

**B. Profil**
6. Přezdívka → 1–6 fotek (min. 1, moderace před zveřejněním, stav „čeká na kontrolu“) → zájmy (min. 3 štítky) → jazyky → město (ne GPS bod) → krátké bio s nápovědou („Hledám parťáka na…“).
7. Soukromí: kdo mě najde (všichni / nikdo – pauza), kdo mi smí poslat žádost; ukazatel kompletnosti profilu.

**C. Objevování**
8. Feed návrhů (karty) dle zájmů, vzdálenosti, jazyka; u karty „Máte společné: běh, deskovky“.
9. Filtry: vzdálenost, věk, zájmy, jazyk. Prázdný stav = rozšíření okruhu / pozvání kamarádů.
10. Detail profilu → „Poslat žádost“ (s volitelnou krátkou zprávou/odpovědí na otázku), nebo „Přeskočit“.

**D. Žádost o přátelství**
11. Příjemce dostane push/e-mail → seznam žádostí → přijmout / odmítnout (odesílatel se o odmítnutí nedozví, žádost „vyprší“).
12. Po přijetí se otevře chat a oběma se zobrazí návrhy prvního tématu.

**E. Chat**
13. Seznam konverzací → chat 1:1 (text, fotka, emoji, přečteno, offline fronta).
14. Rady pro bezpečné první setkání (zobrazit při prvním zmínění schůzky nebo po X zprávách).

**F. Blokace / nahlášení**
15. Z profilu, chatu i konkrétní zprávy: „⋯ → Nahlásit / Blokovat“ → důvod (kategorie DSA) → volitelný popis → potvrzení „Děkujeme, ozveme se do 24 h“.
16. Blokovaný okamžitě zmizí oběma (hledání, chat, žádosti); nahlašovatel dostane výsledek a odůvodnění; nahlášený může podat odvolání.

## 2. Obrazovky MVP (web i mobil, stejná struktura)

| # | Obrazovka | Popis |
|---|---|---|
| 1 | Landing (jen web, SEO) | Hodnota „přátelé, ne rande“, jak to funguje, bezpečnost, CTA, odkazy do obchodů. |
| 2 | Registrace / přihlášení | Apple, Google, e-mail, telefon; ověřovací kód; obnova přístupu. |
| 3 | Věk + souhlasy | Datum narození, podmínky, kodex komunity, GDPR. |
| 4 | Onboarding profilu (průvodce 4–5 kroků) | Fotky, zájmy, jazyky, město, bio, notifikace. |
| 5 | Objevování (domů) | Karty návrhů, společné zájmy, prázdné stavy. |
| 6 | Filtry | Vzdálenost, věk, zájmy, jazyk. |
| 7 | Detail profilu | Fotky, bio, zájmy, „Poslat žádost“, ⋯ nahlásit/blokovat. |
| 8 | Žádosti | Příchozí/odeslané, přijmout/odmítnout. |
| 9 | Přátelé | Seznam přijatých přátel, odebrání z přátel. |
| 10 | Konverzace + Chat | Seznam, vlákno, přílohy, přečteno, icebreakery. |
| 11 | Nahlášení (modal) | Důvod, popis, potvrzení, stav hlášení. |
| 12 | Můj profil / úprava | Editace, náhled „jak mě vidí ostatní“, stav moderace fotek. |
| 13 | Nastavení | Soukromí, notifikace (vč. e-mailového souhrnu), jazyk, zařízení/odhlásit všude, 2FA, blokovaní uživatelé, export dat, smazání účtu. |
| 14 | Bezpečnost a nápověda | Rady k setkání, kodex, kontakt na podporu, moje hlášení a odvolání. |
| 15 | Notifikační centrum (web) | Žádosti, zprávy, výsledky hlášení. |
| 16 | Admin / moderace (jen web) | Fronta hlášení, detail s kontextem, zásah + odůvodnění, odvolání, správa uživatelů, překlady/země, audit. |

## 3. Mezery, nejasnosti a doporučení

**Chybí / nejasné**
- **Cold start**: při 10 000 uživatelích po celé ČR/SK bude v menších městech feed prázdný. Spec neřeší ani launch strategii. → Spustit města postupně (Praha, Brno, Bratislava), waitlist se „odemčením“ města po dosažení hustoty, prázdný stav s rozšířením okruhu a pozvánkou kamarádů (referral odkaz).
- **Motivace k první zprávě**: chat až po přijetí → riziko „mrtvých“ spojení. → Icebreakery (otázky z profilu, „oba máte rádi lezení – kdy naposled?“), připomínka po 24 h, expirace neaktivního spojení po 14 dnech (jako Bumble).
- **Mechanika objevování**: swipe vs. seznam? Limit žádostí denně (proti spamu)? Spec neurčuje. → Doporučuji karty s „Poslat žádost / Přeskočit“ a limit ~20 žádostí/den.
- **Odmítnutí žádosti**: viditelnost, možnost znovu požádat (doporučeno: ne dříve než za 90 dní / nikdy).
- **Ověření 18+**: ve fázi 1 jen deklarované datum narození. U dospělé platformy přijatelné, ale chybí ochrana proti nezletilým lhářům → nahlášení „podezření na nezletilého“ + selfie odhad věku na vyžádání (Yubo to dnes dělá všem při registraci).
- **Romantický drift**: produkt stojí na „ne romantice“, ale spec neřeší UX signály (žádné pohlaví jako filtr? jen „preferuji ženy/muže/kohokoli“ kvůli bezpečí žen?). Rozhodnout; doporučuji volitelný filtr pohlaví – je to hlavní bezpečnostní přání žen v přátelských appkách.
- **Slovenština**: spec v NFR uvádí start „čeština a angličtina“, fáze 1 ale CS/SK/EN – sjednotit.
- **Metriky úspěchu MVP** chybí (aktivace = dokončený profil, % žádostí přijatých, % spojení s ≥ 5 zprávami, D30 retence, čas vyřízení hlášení).
- **Profilové „prompty“** (otázky) chybí – pomáhají bio i první zprávě.
- **Smazání vs. pauza účtu** – přidat „Skrýt profil“.

**Vyškrtnout z MVP**: fotky v chatu (moderace + riziko nevyžádaných fotek; nechat jen text+emoji, fotky až po N zprávách nebo ve fázi 2); webové push notifikace (stačí e-mail + in-app); telefon jako registrační metoda (SMS náklady, Apple/Google/e-mail stačí) – zvážit.

**Přidat do MVP**: icebreakery a profilové prompty, referral pozvánky, waitlist/odemykání měst, „pauza profilu“, filtr pohlaví, denní limit žádostí, onboarding kodexu komunity, jednoduchý stav „Moje hlášení“ (požadavek DSA).

## 4. Inspirace z konkurence (ověřeno 12/2026)

- **Bumble BFF** – samostatná app, v 9/2025 přepracována s důrazem na skupiny (Groups tab, chat skupiny, plánování setkání, kalendář); 1:1 swipe a chat zůstává; po vzájemném match může psát kdokoli. Poučení: 1:1 nestačí, retence vychází ze skupin – Kámoš má skupiny ve fázi 4, zvážit dřívější „skupinový plán“ z existujících přátel. https://techcrunch.com/2025/09/18/bumble-bffs-revamped-app-is-here-focusing-on-friend-groups-and-community-building · https://bumble.com/the-buzz/bumble-for-friends
- **Meetup** – redesign webu 9/2025 a mobilní app 12/2025: bohatší profily, na události ukazuje složení účastníků (věk, pohlaví), AI doporučení událostí; 2026 QR check-in. Poučení: transparentnost „kdo tam bude“ snižuje ostych. https://www.businesswire.com/news/home/20250930663024/en/Meetup-Unveils-Fresh-New-Design-as-Gen-Z-and-Millennials-Crave-More-In-Person-Interactions · https://www.engadget.com/mobile/meetups-new-mobile-app-is-designed-to-make-it-easier-to-meet-people-irl-150000920.html
- **Yubo** – od 1. 11. 2025 jen 18+ (dříve teens); věk ověřuje odhadem z obličeje při registraci pro všechny, ruční kontrola dokladu při eskalaci. Poučení: pro důvěryhodný 18+ prostor zvážit odhad věku už v MVP; zároveň ukázka, jak drahé je provozovat teen prostor. https://tools.prnewswire.com/en-us/live/20823/release/20251117EN25430
- **Timeleft** – žádné profily ani swipe: kvíz osobnosti → týdenní večeře s 5 cizími lidmi, 200+ měst, placené členství. Poučení: řeší cold start i ostych z první zprávy tím, že spojuje rovnou na skupinové setkání; inspirace pro budoucí „Kámoš akce“. https://apps.apple.com/app/timeleft/id6466442949

## 5. User stories (seřazeno podle priority)

1. **Jako nový uživatel chci se zaregistrovat přes Apple/Google/e-mail, abych začal do 2 minut.** AK: ověření kódem; CAPTCHA; < 18 let = odmítnutí a blokace opakování; uložen Consent s verzí dokumentu.
2. **Jako uživatel chci potvrdit kodex „jen přátelství“, abych věděl, co je zakázané.** AK: aktivní zaškrtnutí; odkaz na plné podmínky; bez něj nelze pokračovat.
3. **Jako nový uživatel chci průvodce vytvořením profilu, abych měl rychle profil, který ostatní osloví.** AK: min. 1 fotka, 3 zájmy, město; fotka viditelná až po moderaci (stav zobrazen); lze uložit a pokračovat později.
4. **Jako uživatel chci vidět návrhy lidí s podobnými zájmy poblíž, abych našel kámoše.** AK: řazení dle shody zájmů/vzdálenosti/jazyka; zobrazeny společné zájmy; nikdy blokovaní ani zablokovaní; vzdálenost jen přibližně (město/km zaokrouhleně).
5. **Jako uživatel chci poslat žádost o přátelství, aby mi mohl dotyčný napsat.** AK: max. 1 čekající žádost na osobu; denní limit; příjemce dostane notifikaci; odmítnutí odesílateli neoznámeno.
6. **Jako příjemce chci žádosti přijmout nebo odmítnout, abych měl kontrolu, kdo mi píše.** AK: seznam žádostí s náhledem profilu; po přijetí se vytvoří konverzace; žádost vyprší po 30 dnech.
7. **Jako uživatel chci kohokoli zablokovat jedním klepnutím, abych se cítil bezpečně.** AK: dostupné z profilu i chatu; okamžitě skryje oba navzájem všude (i API); seznam blokovaných v nastavení s možností odblokovat.
8. **Jako uživatel chci nahlásit profil nebo konkrétní zprávu, aby moderátor zasáhl.** AK: výběr důvodu; přiložen kontext (zpráva); potvrzení; výsledek s odůvodněním do 24 h; možnost odvolání (DSA).
9. **Jako moderátor chci frontu hlášení s kontextem, abych rozhodl do 24 h.** AK: řazení dle závažnosti a stáří; zásahy (varování, skrytí obsahu, ban) s povinným odůvodněním; auditní log.
10. **Jako přítel chci chatovat v reálném čase, abychom se domluvili.** AK: doručení < 1 s; stav přečtení; offline zobrazení a odeslání po připojení; automatická kontrola spamu/podvodů.
11. **Jako uživatel chci dostat notifikaci o nové žádosti a zprávě, abych nic nezmeškal.** AK: push (mobil), e-mailový souhrn; jemné nastavení typů; tiché hodiny.
12. **Jako nově spojený uživatel chci návrh první zprávy, abych neměl trému.** AK: 3 icebreakery podle společných zájmů; připomínka po 24 h bez zprávy.
13. **Jako uživatel v místě s málo lidmi chci vědět, co dělat, abych aplikaci neopustil.** AK: prázdný stav nabídne rozšíření okruhu a pozvánku kamarádů; notifikace, když se v okolí objeví nový vhodný profil.
14. **Jako uživatel chci nastavit, kdo mě najde a kdo mi pošle žádost (vč. pauzy profilu), abych měl soukromí.** AK: volby všichni / jen podle filtrů / nikdo; změna se projeví okamžitě v hledání.
15. **Jako uživatel chci exportovat data a smazat účet přímo v aplikaci, abych měl kontrolu (GDPR, App Store).** AK: export do 30 dní (cíl hned); smazání s potvrzením, profil okamžitě skryt, data smazána dle retenční politiky.
