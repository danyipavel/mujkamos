# 05 – Bezpečnost, trust & safety a ochrana dětí

Analýza pro Kámoš (www.mujkamos.cz). Vychází ze specifikace `spec-snapshot.txt`. Fáze 1 je MVP seznamování 18+ v ČR/SK, fáze 2 placená služba Doprovod („Kámoš na čas“), fáze 3 nezletilí 13–17.

Ceny a stav služeb jsem ověřoval webovým vyhledáváním k 12. 12. 2026, zdroje jsou na konci dokumentu. Ceny se mění a u enterprise dodavatelů jsou neveřejné, proto je ber jako orientační. Právní body jsou technické shrnutí a musí je potvrdit právník (spec to vyžaduje ve fázi 0).

---

## 0. Shrnutí pro rozhodnutí

1. **Samotné zadání data narození nestačí ani v MVP 18+.** Ofcom výslovně říká, že vlastní prohlášení o věku není účinné ověření, a regulace jde rychle tímto směrem (pokyny k DSA čl. 28, návrh EU KIDS Act ze září 2026). Doporučuju povinný **odhad věku ze selfie s detekcí živosti** pro všechny ještě předtím, než se odemkne hledání a chat. Hranice pro automatické projití má mít rezervu (odhad ≥ 23 let). Kdo vyjde pod ni, ověří věk dokladem, později přes EU aplikaci pro ověření věku. Odhad stojí zhruba 0,10–0,30 USD na kontrolu, doklad 0,80–1,50 USD.
2. **Poloha** se nikdy neukládá ani nepoužívá přesně. Server ji přichytí do buňky mřížky o hraně ~1,2–3 km (H3) a vzdálenost ukazuje jen v pásmech. Přesně touto cestou se v letech 2024–2025 „triangulovali“ uživatelé Bumble, Hinge, Grindru a dalších aplikací.
3. **Moderace:** obrázky přes AWS Rekognition (region Frankfurt, ~0,001 USD za obrázek), text přes vlastní pravidla a OpenAI omni-moderation (zdarma, data ale jdou do USA) nebo Hive (0,50 USD za 1 000 textů). **Google Perspective API nepoužívat**: od února 2026 nepřijímá nové zájemce a 31. 12. 2026 končí.
4. **CSAM:** o PhotoDNA (zdarma, ale s prověrkou) nebo Thorn Safer požádat už ve fázi 0, protože schválení trvá. Skenování obrázků posílaných v soukromém chatu v EU stojí na dočasném nařízení 2021/1232. To v dubnu 2026 na čtyři měsíce vypadlo a nařízení 2026/1881 ho obnovilo **do 3. 4. 2028**. Je to právní riziko, které je potřeba sledovat.
5. **Oddělení věkových prostorů** se musí navrhnout do databáze už teď, i když nezletilí přijdou až ve fázi 3: sloupec `age_band` na všech relevantních tabulkách, Row Level Security v PostgreSQL s `FORCE`, aplikační role bez `BYPASSRLS` a trigger, který zakáže vazby napříč prostory. Pozdější doplnění znamená migraci živých dat a riziko, že někde zůstane díra.

---

## 1. Threat model fáze 1 (STRIDE)

### 1.1 Rozsah a aktiva

- **Systém:** Next.js web, aplikace React Native/Expo, NestJS API (REST + WebSocket), PostgreSQL/PostGIS, Redis, úložiště S3 + CDN, push služby (FCM/APNs), SMS/e-mail, externí moderace a ověřování věku, administrace.
- **Aktiva:** identita a účty, datum narození, telefon, e-mail, fotky, **poloha**, obsah zpráv, sociální graf (kdo se s kým přátelí), výsledky ověření, nahlášení a moderátorská rozhodnutí, tajemství (klíče API, JWT).
- **Útočníci:** podvodníci (romance a investiční scam, „pig butchering“), spammeři a boti, stalker nebo bývalý partner, obtěžovatel, scraper nebo data broker, útočník na účty (credential stuffing, SIM swap), nezletilý, který se chce dostat do 18+ prostoru, dospělý predátor, který hledá nezletilé (tlak poroste ve fázi 3), škodlivý zaměstnanec nebo moderátor, podvodník se SMS (SMS pumping).

### 1.2 STRIDE podle komponent (stručně)

| STRIDE | Kde | Konkrétní hrozba | Hlavní opatření |
|---|---|---|---|
| **S**poofing | registrace, profil | falešné profily, ukradené nebo AI generované fotky, vydávání se za jinou osobu | selfie s detekcí živosti, porovnání selfie s fotkami v profilu, detekce AI obrázků, limity pro nové účty |
| **S**poofing | přihlášení | převzetí účtu (credential stuffing, SIM swap, phishing) | passkeys/TOTP, kontrola uniklých hesel, limity, upozornění na nové zařízení, opětovné ověření u citlivých změn |
| **T**ampering | API, klient | podvržená poloha (GPS spoofing), změna `age_band` či `dob` přes PATCH, úprava cizích zpráv | DOB a `age_band` nesmí jít přes `/v1/me` měnit, mění je jen ověřovací tok; kontrola nemožných přesunů; kontrola vlastnictví objektu |
| **R**epudiation | chat, moderace | obtěžovatel smaže zprávy a popře je; moderátor popře zásah | nahlášení zamrazí kopii důkazů (snapshot konverzace); neměnný audit log zásahů týmu |
| **I**nformation disclosure | hledání, poloha | triangulace polohy, EXIF GPS ve fotkách, IDOR (cizí profil či zpráva podle ID), náhled zpráv na zamčené obrazovce, PII v logech a v Sentry | přichycení do mřížky a pásma vzdálenosti, odstranění EXIF, kontrola oprávnění na každém objektu, scrubbing logů |
| **I**nformation disclosure | scraping | hromadné stažení profilů a fotek, sestavení sociálního grafu | žádné veřejné profily bez přihlášení, kvóty, krátkodobé podepsané URL, ověření zařízení (App Attest / Play Integrity), honeypot profily |
| **D**enial of service | registrace, SMS, chat | SMS pumping (toll fraud), zahlcení žádostmi o přátelství, spam | CAPTCHA (Turnstile), SMS jen do povolených zemí (CZ/SK), limity podle účtu, IP, ASN a zařízení, fronty |
| **E**levation of privilege | věk, admin | nezletilý se zařadí do 18+ (lže o věku); běžný účet získá roli moderátora; IDOR v `/v1/admin` | odhad věku nebo doklad, RBAC, admin na odděleném hostu, povinné 2FA a SSO pro tým, nejmenší práva |

### 1.3 Hlavní hrozby podrobněji

| # | Hrozba | Pravděpodobnost / dopad ve fázi 1 | Útočný vektor | Opatření (detail v kap. 2) |
|---|---|---|---|---|
| T1 | **Podvodné profily** (fake, catfish, AI tváře) | vysoká / střední | hromadná registrace, ukradené fotky, AI generované tváře | ověření selfie, porovnání se fotkami v profilu, detekce AI obrázků (Hive), skóre důvěry nového účtu, limity |
| T2 | **Spam** (reklama, odkazy, krypto, OnlyFans, eskort) | vysoká / střední | boti, farmy účtů, VoIP čísla | CAPTCHA, kontrola typu čísla (zákaz VoIP), limit žádostí o přátelství za den, filtr URL a kontaktů, hashování opakovaného obsahu |
| T3 | **Romance a investiční scam** (i v aplikaci „pro přátele“, hlavně u osamělých a starších uživatelů) | střední / vysoký (finanční škoda, reputace) | rychlý přesun na WhatsApp nebo Telegram, příběh o nouzi, krypto „investice“, dárkové karty | detekce výměny kontaktů a žádostí o peníze, varování v chatu, ověřený odznak, signály geolokace a ASN (účet „z Prahy“ z nigerijské IP), sdílení vzorců mezi moderátory |
| T4 | **Obtěžování** (sexuální návrhy, nevyžádané nahé fotky, stalking) | vysoká / vysoký | chat, fotky v chatu, nové účty po blokaci (obcházení zákazu) | chat až po přijetí žádosti (spec), rozmazání fotek od neznámých, filtr nahoty, blokace jedním klepnutím, detekce obcházení zákazu |
| T5 | **Únik polohy** | střední / velmi vysoký (fyzické ohrožení) | triangulace přes filtr vzdálenosti, řazení podle vzdálenosti, EXIF, sdílené fotky | kap. 5 |
| T6 | **Převzetí účtu** (ATO) | střední / vysoký (přístup k soukromým zprávám, scam jménem oběti) | credential stuffing, SIM swap, phishing, únik refresh tokenu | kap. 2.3 |
| T7 | **Scraping** | vysoká / střední (GDPR incident, doxxing, trénování AI) | automatizované volání `/v1/discover` a `/v1/profiles/{id}`, CDN URL | kap. 2.5 |
| T8 | **Nezletilý lže o věku**, aby se dostal do 18+ | vysoká (13–17letí běžně lžou) / kritický (kontakt dospělých s dětmi, porušení DSA čl. 28 a podmínek obchodů s aplikacemi) | falešné datum narození, cizí selfie, fotka staršího sourozence, deepfake | kap. 3 |
| T9 | Insider (moderátor nebo admin zneužije přístup) | nízká / vysoký | prohlížení zpráv a poloh bez důvodu | nejmenší práva, přístup ke zprávám jen v kontextu nahlášení, audit log, pravidlo čtyř očí u exportů |
| T10 | Zneužití nahlašování (hromadné falešné nahlášení oběti) | střední / střední | koordinované nahlášení | DSA čl. 23 (postih zneužívajících oznamovatelů), vážení podle důvěryhodnosti oznamovatele, rozhoduje člověk |
| T11 | Sexuální a „eskortní“ nabídky (příprava na fázi 2) | střední / vysoký | bio, zprávy | slovníky rizikových výrazů v CZ/SK/EN, varování a zablokování profilu |

---

## 2. Opatření pro fázi 1

### 2.1 Registrace a anti-abuse

- Cloudflare Turnstile nebo hCaptcha při registraci (spec požaduje CAPTCHA) a navíc **ověření integrity zařízení**: Apple App Attest a Google Play Integrity. Na webu skóre rizika.
- SMS kódy přes službu s ochranou proti SMS pumpingu (Twilio Verify Fraud Guard, Vonage Verify apod.). **Povolit jen předvolby CZ/SK** (později podle konfigurace země), limit na číslo, IP a zařízení, odmítat VoIP a virtuální čísla (lookup typu linky).
- Jedno telefonní číslo = jeden aktivní účet. Ukládat **HMAC hash čísla** i po smazání účtu (oprávněný zájem kvůli obcházení zákazu, krátká retence, např. 12 měsíců, zapsat do DPIA).
- **Skóre důvěry nového účtu:** prvních 7 dní nanejvýš N žádostí o přátelství denně (např. 10), žádné odkazy ani fotky v chatu, odchozí zprávy přísněji filtrované. Limity se uvolní po ověření selfie a čistém chování.
- Odchylky: datacentrové ASN, VPN či Tor, nesoulad země SIM, IP a deklarované lokality, emulátor, mnoho účtů z jednoho zařízení.

### 2.2 Profil a fotky

- Fotky jsou **neveřejné, dokud neprojdou** automatickou kontrolou (nahota, násilí, extremismus, minor-like obličej, text a kontakty v obrázku přes OCR) a hash matchingem CSAM.
- **Odstranit EXIF a metadata** (GPS!) na serveru, i když to dělá i klient. Fotku přeuložit (re-encode), originál neukládat.
- Na profilové fotce musí být obličej. Volitelně (doporučuju povinně) selfie s detekcí živosti a porovnání s profilovými fotkami, výsledkem je odznak „ověřená fotka“. Pozor, jde o biometrickou identifikaci podle čl. 9 GDPR: vyžaduje výslovný souhlas a DPIA a zpracování musí být u dodavatele.
- Detekce AI generovaných a stockových fotek (Hive AI-generated detection, reverse image search u podezřelých profilů).
- Bio a přezdívka projdou stejným textovým filtrem jako zprávy (kontakty, URL, sexuální a eskortní nabídky, nenávist).

### 2.3 Účty a autentizace (proti převzetí účtu)

- Hesla Argon2id (spec) a **kontrola proti uniklým heslům** (HIBP k-anonymity API). Minimum 10 znaků, žádná pravidla o složení.
- **Passkeys (WebAuthn)** jako preferovaná metoda. TOTP volitelně pro uživatele, **povinně pro tým** (spec). SMS není druhý faktor pro tým.
- Přístupový JWT na 5–15 min. Refresh token rotovaný s **detekcí opakovaného použití** (při reuse se zneplatní celá rodina tokenů). Na webu refresh token v `HttpOnly; Secure; SameSite=Strict` cookie, v mobilu v Keychainu nebo Keystore (expo-secure-store).
- Při změně e-mailu, telefonu, hesla, při exportu nebo smazání dat a přidání zařízení: **znovu ověřit** a poslat upozornění na starý kanál s odkazem „nebyl jsem to já“ (zamkne účet).
- Detekce podezřelého přihlášení (nová země nebo zařízení, nemožný přesun) vede ke step-up ověření. Seznam relací a „odhlásit všude“ (spec).
- Ochrana proti credential stuffingu: limity podle účtu i IP, progresivní zpoždění, CAPTCHA po neúspěších, signály botů.
- Apple a Google přihlášení: ověřovat `aud`, `iss` a `nonce`, účty nepropojovat automaticky jen podle shody e-mailu bez ověření.

### 2.4 Chat a obtěžování

- Chat až po přijetí žádosti (spec). Do přijetí nelze poslat žádnou zprávu ani fotku. Opakovaně odmítnutý žadatel dostane cooldown.
- **Fotky od protistrany jsou rozmazané**, dokud je příjemce neodkryje. Nahota (skóre filtru) se blokuje úplně, nejde o sexuální aplikaci.
- „Nudge“ před odesláním zprávy, kterou filtr hodnotí jako urážlivou („Opravdu to chceš poslat?“), funguje proti impulzivnímu obtěžování.
- **Blokace** okamžitě skryje oba profily obousměrně (hledání, chat, žádosti) a je vynucená v DB dotazech, ne jen v UI.
- **Nahlášení jedním klepnutím** (spec) zamrazí důkazy: kopii posledních N zpráv a příloh do úložiště důkazů s omezeným přístupem, i kdyby je pachatel smazal.
- **Detekce obcházení zákazu:** hash telefonu, ID zařízení (App Attest key ID, Android ID hash), shoda fotek (perceptuální hash), podobnost bia.
- Push notifikace: na zamčené obrazovce bez obsahu zprávy (výchozí „Nová zpráva od X“, volitelně jen „Nová zpráva“).

### 2.5 Scraping a soukromí

- **Žádné veřejné profily** na webu (SEO jen pro úvodní stránky). `/v1/profiles/{id}` vrací profil jen přihlášenému uživateli, který ho smí vidět (stejný věkový prostor, bez blokace, podle nastavení soukromí).
- `/v1/discover` vrací stránky po malých dávkách, kvóta na počet zobrazených profilů za den (např. 200) a na rychlost.
- Fotky přes **krátkodobé podepsané URL** (CloudFront signed URLs nebo URL podepsané na úrovni S3, platnost minuty), bez enumerovatelných cest.
- API nikdy nevrací DOB (jen věk v letech), e-mail, telefon, souřadnice ani přesný čas posledního připojení (jen „aktivní dnes / tento týden“).
- Honeypot profily (vnitřně označené), které běžný uživatel téměř neuvidí. Kdo je hromadně prohlíží, je bot.
- Detekce anomálií: poměr zobrazení k interakcím, sekvenční procházení, stálé intervaly.

### 2.6 Romance scam a podvody

- Textová pravidla v CZ/SK/EN: výměna kontaktů (telefon, WhatsApp, Telegram, Signal, Instagram, i obfuskovaně „wa tsapp“, „nula sedm sedm…“), požadavky na peníze, krypto, investice, dárkové karty, „jsem v armádě / na ropné plošině“.
- **Kontextové varování** v chatu oběti („Pozor: nikdy neposílej peníze lidem, které jsi nepotkal…“) místo tvrdé blokace.
- Účet se skóre podvodu nad prahem jde do stínového omezení (zprávy se doručují jen ověřeným příjemcům, nebo se drží ve frontě moderace) a do fronty k ruční kontrole.
- Rady pro bezpečné první setkání (spec): veřejné místo, dát vědět kamarádovi, vlastní doprava.

### 2.7 Technická bezpečnost (doplnění ke spec)

- OWASP **API** Security Top 10 (nejen web Top 10), hlavně **BOLA/IDOR**: v NestJS guard nebo policy na každý objekt, testy na přístup k cizím ID.
- WebSocket: autentizace při handshake plus kontrola členství v konverzaci u každé zprávy, limity rámců a rychlosti, `Origin` check.
- Tajemství v Secrets Manageru a KMS, žádné klíče v Expo bundlu (vše v něm je veřejné).
- Šifrování citlivých polí (DOB, telefon) přes envelope encryption s KMS. Pro vyhledávání slepý index (HMAC).
- Scrubbing PII v logech, Sentry (`beforeSend`) a OpenTelemetry atributech.
- Zálohy šifrované, obnova testovaná. Smazání účtu se musí propsat do záloh v rámci jejich retence (zdokumentovat).
- Závislosti: Dependabot/Renovate, SCA, SAST (CodeQL) v GitHub Actions, podepsané buildy EAS.
- Penetrační test před spuštěním (spec) se zaměřením na IDOR, polohu, nahrávání souborů a WebSocket.
- Incident response plán: postup při úniku dat (oznámení ÚOOÚ do 72 h podle čl. 33 GDPR), hlášení CSAM a ohrožení života (DSA čl. 18), kontaktní osoby.

### 2.8 Checklist: musí být hotové před spuštěním fáze 1

**Věk a identita**
- [ ] Odhad věku ze selfie s detekcí živosti před odemknutím hledání a chatu, záložní ověření dokladem, záznam do `Verification` (bez obrázků, jen výsledek, metoda, dodavatel, čas).
- [ ] Odmítnutí a zablokování registrace pod 18 let (v MVP), hash DOB a zařízení proti opakovaným pokusům s jiným datem.
- [ ] Tlačítko „nahlásit: vypadá nezletile“ a postup pro opětovné ověření.

**Účty**
- [ ] Argon2id, kontrola uniklých hesel, rotace refresh tokenů s detekcí opakovaného použití, odhlášení všude.
- [ ] 2FA povinné pro všechny účty týmu, admin za SSO a na odděleném hostu, IP allowlist nebo VPN.
- [ ] Ochrana proti SMS pumpingu, povolené země CZ/SK.
- [ ] CAPTCHA a ověření integrity zařízení při registraci.
- [ ] Limity požadavků (registrace, login, žádosti o přátelství, zprávy, discover, nahrávání).

**Obsah a moderace**
- [ ] Automatická kontrola fotek před zveřejněním a odstranění EXIF.
- [ ] CSAM hash matching (PhotoDNA nebo Safer) zapojený, nebo aspoň žádost podaná a dočasné řešení (Hive CSAM / Safer přes partnera). Interní postup hlášení policii a NCMEC.
- [ ] Textový filtr zpráv (kontakty, peníze, obtěžování, sexuální nabídky) v CZ/SK/EN.
- [ ] Nahlášení podle DSA čl. 16, odůvodnění podle čl. 17, interní odvolání podle čl. 20 (kap. 4.4).
- [ ] Fronta moderace s SLA 24 h (podmínka spec pro přechod), pohotovost pro urgentní případy (ohrožení života, CSAM), runbook pro moderátory.
- [ ] Zamrazení důkazů při nahlášení.
- [ ] Podmínky užití a zásady komunity (DSA čl. 14 vyžaduje popis moderace včetně automatických nástrojů).

**Poloha**
- [ ] Přichycení do mřížky na serveru, pásma vzdálenosti, žádné přesné řazení podle vzdálenosti, limity změny polohy (kap. 5).
- [ ] Test triangulace v pentestu.

**Soukromí a GDPR**
- [ ] DPIA (biometrie u odhadu věku, poloha, moderace zpráv), záznamy o činnostech zpracování, smlouvy se zpracovateli (DPA) a posouzení předávání do USA (OpenAI, Hive, Twilio…).
- [ ] Export a smazání dat (spec), retenční lhůty.
- [ ] Notifikace bez obsahu zprávy na zamčené obrazovce.

**Infrastruktura**
- [ ] TLS 1.3, HSTS, CSP, šifrování v klidu, KMS, tajemství mimo repozitář a bundle.
- [ ] Audit log zásahů týmu (append-only).
- [ ] Monitoring bezpečnostních událostí a alerty (nárůst registrací z jedné ASN, nárůst nahlášení, chyby autorizace).
- [ ] Penetrační test a oprava nálezů high/critical.
- [ ] Incident response plán a kontakty (ÚOOÚ, Policie ČR, NCMEC, ČTÚ jako koordinátor digitálních služeb).

**Pro obchody s aplikacemi**
- [ ] Smazání účtu v aplikaci, blokace a nahlášení, kontakt na podporu, moderace obsahu (požadavky Apple 1.2 a Google Play UGC), věkové hodnocení 18+.

---

## 3. Ověření věku v MVP (zabránit vstupu nezletilých do 18+)

### 3.1 Regulatorní rámec (stav 12/2026)

- **DSA čl. 28 a pokyny Komise k ochraně nezletilých (14. 7. 2025):** ověření věku (verification) doporučují pro obsah pro dospělé a tam, kde národní právo stanoví minimální věk. Odhad věku (estimation) doporučují tam, kde podmínky nastavují minimální věk kvůli rizikům pro nezletilé. Metody mají být přesné, spolehlivé, robustní, neinvazivní a nediskriminační. Referencí je EU aplikace pro ověření věku a EUDI peněženka. Seznamování 18+ s fyzickými setkáními je přesně ten případ, kdy samotné prohlášení nestačí. Pozor: čl. 19 DSA vyjímá mikro a malé podniky ze sekce 3 (včetně čl. 28), ale riziko, podmínky obchodů s aplikacemi a budoucí KIDS Act to v praxi neřeší. Doporučuju se chovat, jako by se čl. 28 vztahoval. Ověří právník.
- **EU aplikace pro ověření věku:** blueprint vyšel 14. 7. 2025, od 15. 4. 2026 je „feature ready“ a 29. 4. 2026 Komise vyzvala státy k rychlému nasazení s cílem zpřístupnit ji občanům **do konce roku 2026**. Funguje jako samostatná aplikace nebo jako součást EUDI peněženky a umožní prokázat 18+ bez sdílení dalších údajů. Specifikace a zdrojový kód jsou na ageverification.dev. Konkrétní nasazení v ČR/SK jsem na oficiálních stránkách nenašel, takže na něj **při spuštění MVP nelze spoléhat**. Integraci připravit jako další metodu, až bude v ČR/SK dostupná.
- **EU KIDS Act (návrh Komise 17. 9. 2026):** pod 13 let žádné sociální sítě, 13–15 jen účet spravovaný rodičem („mini account“, omezené funkce, limit 1 h denně), od 15 let samostatný účet. Ověření věku je povinné při zakládání účtu u sociálních sítí a sdílení videí a týká se i obchodů s aplikacemi. Teprve se projednává, ale **pro fázi 3 je zásadní**: model „13–17 samostatně“ ze spec pravděpodobně nebude v EU obstát u 13–14letých.
- **UK Online Safety Act:** podle Ofcomu mohou být „vysoce účinné“ tyto metody: kreditní karta, digitální identita, odhad věku z e-mailu, **odhad věku z obličeje**, ověření u mobilního operátora, open banking, porovnání s fotodokladem. **Nestačí:** vlastní prohlášení, debetní karta a zákaz v podmínkách. Pokuty až 10 % celosvětového obratu nebo 18 mil. GBP. Vláda 8. 12. 2026 předložila nařízení o zákazu účtů na sociálních sítích pod 16 let (Ofcom konzultuje do 27. 1. 2027). Pro vstup na UK trh tedy počítat s „highly effective age assurance“ a možná s hranicí 16.

### 3.2 Možnosti a ceny

| Metoda / dodavatel | Co dělá | Cena (veřejně dostupná) | Poznámka |
|---|---|---|---|
| **Yoti Facial Age Estimation** | odhad věku ze selfie + detekce živosti, obrázek se po odhadu maže | **neveřejná** (licence přes obchod) | MAE ~1,22 roku u 18letých, ±1,3 roku u 13–17. TPR 99,3 % pro „13–17 odhadnut pod 21“. Yoti doporučuje pro hranici 18 práh „Challenge 25“. Nezávisle testováno v NIST. Uznávaný v UK. |
| **Didit** | odhad věku ze selfie, IDV | **0,10 USD** na kontrolu (list), 0,09–0,096 USD při vyšších objemech | Údaje z vlastního blogu Didit (srovnání s Yoti): MAE 1,1 roku u 16–17, 1,9 u 18–20, 96 % správně pod/nad 18. Levný start, ale ověřit DPA a zpracování v EU. |
| **Veriff** | IDV (doklad + selfie), Age Estimation | Self-serve: Essential **0,80 USD** (min. 49 USD/měs.), Plus 1,39 USD (min. 99), Premium 1,89 USD (min. 209). **Age Estimation jen Enterprise**, cena neveřejná | Spec Veriff zmiňuje. Vhodný jako záložní doklad i pro poskytovatele ve fázi 2. |
| **Stripe Identity** | doklad + selfie, kontrola rodného čísla | **1,50 USD** za ověření dokladem se selfie, 0,50 USD za kontrolu ID čísla, individuální ceny nad 2 000/měs. | Čistě věkovou kontrolu nenabízí. Výhoda: stejný dodavatel jako Stripe Connect ve fázi 2. |
| **EU aplikace pro ověření věku / EUDI peněženka** | kryptografický doklad „18+“ bez dalších údajů | předpoklad: zdarma pro platformy (cena neuvedena) | Dostupnost v ČR/SK nejistá. Nejlepší soukromí. Přidat, až bude k dispozici. |
| Apple Declared Age Range / Google Play Age Signals | signál věkového rozmezí z účtu obchodu | zdarma | Jen doplňkový signál (hlavně kvůli zákonům US států), sám nestačí. Ověřit dostupnost v EU. |
| AWS Rekognition (DetectFaces AgeRange) | obecný odhad rozmezí | ~0,001 USD | **Nepoužívat pro věkovou kontrolu**: není to produkt pro age assurance, rozmezí je široké a nikdo ho pro tento účel nehodnotil. Face Liveness 0,015 USD/kontrola (US East) lze případně použít jako vlastní detekci živosti. |

### 3.3 Doporučený tok pro fázi 1

1. **Registrace:** e-mail nebo telefon a DOB. Pokud DOB vyjde pod 18, registraci zamítnout, zobrazit neutrální hlášku (neprozrazovat, že stačí zadat jiné datum) a zapsat HMAC hash zařízení a kontaktu. Opakovaný pokus s jiným DOB ze stejného zařízení nebo čísla vede ke **ručnímu ověření dokladem**.
2. **Brána před hledáním a chatem:** selfie s detekcí živosti a **odhad věku** (Yoti, Didit nebo Veriff Enterprise podle nabídky). Obrázek se u dodavatele maže, my ukládáme jen `{method: facial_estimation, provider, result: pass/fail/refer, estimated_band, liveness: pass, at}`.
   - odhad ≥ **23 let**: projde (buffer zhruba 5 let, kompromis mezi Challenge 25 a konverzí; doladit podle dat dodavatele a podílu „refer“),
   - odhad 18–22 let nebo neprůkazný: **doklad + selfie** (Veriff nebo Stripe Identity), později EU aplikace pro ověření věku,
   - odhad pod 18 nebo neúspěšná detekce živosti: zamítnout, s možností doložit věk dokladem.
3. Stejné selfie lze (se samostatným výslovným souhlasem) použít k porovnání s profilovými fotkami a odznaku „ověřená fotka“, což zároveň řeší falešné profily (T1).
4. **Průběžná kontrola:** nahlášení „vypadá nezletile“, textové signály (třída, škola, „je mi 15“), skóre nezletilosti z moderace fotek. Při podezření se účet pozastaví a vyžádá se doklad.
5. **Odhad nákladů pro 10 000 registrací:** odhad věku 10 000 × 0,10–0,30 USD = 1 000–3 000 USD, doklad pro ~15–25 % uživatelů (2 000 × 0,80–1,50 USD) = 1 600–3 000 USD. Celkem zhruba **2 600–6 000 USD** plus měsíční minima. Selfie krok sníží konverzi registrace. Měřit a vysvětlit uživatelům, že jde o bezpečnost všech (silný argument právě u aplikace, kde se lidé fyzicky potkávají).

**GDPR:** samotný odhad věku bez identifikace se obvykle nepovažuje za biometrickou identifikaci, ale porovnání selfie s fotkami ano (čl. 9). Do DPIA, s výslovným souhlasem, retencí 0 u dodavatele a smlouvou se zpracovatelem ověřit region zpracování (EU).

---

## 4. Moderace obsahu

### 4.1 Automatické nástroje (stav 12/2026)

| Nástroj | Typ | Cena | Hodnocení pro Kámoše |
|---|---|---|---|
| **AWS Rekognition – DetectModerationLabels** | obrázky (nahota, násilí, drogy, nenávistné symboly…) | 0,0010 USD/obr. do 1 mil./měs., 0,0008 USD do dalších 4 mil., free tier 1 000 obr./měs. po 12 měsíců (ceny US East) | **Doporučeno pro obrázky v MVP**: běží v eu-central-1 (Frankfurt), takže data zůstanou v EU a sedí na hosting ze spec. Text ani CSAM neřeší. |
| **Hive** (thehive.ai, pricing nyní přesměrovává na deploy.com) | Visual Moderation, Text Moderation, AI-generated detection, CSAM (s Thorn) | Visual **3,00 USD / 1 000**, Text **0,50 USD / 1 000** (developer plán, limit 100 req/den), vyšší objemy a CSAM „contact sales“ | Kvalitní a široký rozsah včetně detekce AI tváří. Pro produkci nutný obchodní kontrakt a DPA (US firma). |
| **OpenAI omni-moderation-latest** | text + obrázky (obrázky jen pro sexual, violence, self-harm), text i harassment, hate, illicit, sexual/minors | **zdarma** | Dobrý pro text (vícejazyčný, kvalitu v CZ/SK otestovat). Data jdou do USA: potřeba DPA, posouzení předání a pseudonymizace (neposílat jména ani ID). CSAM klasifikátor jen pro schválené organizace. |
| **Google Perspective API** | toxicita textu | – | **Nepoužívat:** nové žádosti od února 2026 nepřijímá, služba končí **31. 12. 2026**. |
| Vlastní pravidla | regex a slovníky v CZ/SK/EN, URL, telefonní čísla, obfuskace, hash spamových zpráv | vývoj | **Nutné vždy.** Výměna kontaktů a peníze jsou doménově specifické, žádné API je neřeší dobře. |

**Doporučená sestava pro fázi 1:** Rekognition (fotky) + vlastní pravidla + omni-moderation nebo Hive Text (zprávy, bio) + CSAM hash matching. Abstrahovat za rozhraní `ModerationProvider`, aby šel dodavatel vyměnit (Perspective ukazuje, že služby končí).

**Pipeline:**
- Profilové fotky: synchronně před zveřejněním (stav `pending → approved/rejected/needs_review`).
- Fotky v chatu: synchronně před doručením (CSAM hash + nahota), jinak rozmazané.
- Text: synchronní rychlá pravidla (< 50 ms) a asynchronní ML. Vysoké skóre zprávu zadrží (`Message.stav moderace = held`), střední skóre ji doručí s varováním a uloží do fronty.
- Výsledky ukládat s verzí modelu a skóre (kvůli DSA čl. 17 „použité automatizované prostředky“ a kalibraci).

### 4.2 CSAM: PhotoDNA a alternativy

- **PhotoDNA Cloud Service (Microsoft):** **zdarma** pro „kvalifikované“ organizace po prověrce třetí stranou. Žádost přes odkaz APPLY na microsoft.com/photodna. **Podat ve fázi 0**, schválení trvá týdny až měsíce.
- **Thorn Safer:** hash matching známého CSAM plus klasifikátor neznámého CSAM a textu sexuálního zneužívání. Cena na dotaz. Dostupné i přes AWS Marketplace a přes Hive.
- **Právní základ v EU:** profilové fotky jsou hostovaný obsah (oprávněný zájem, DSA). **Skenování obrázků v soukromém chatu** spadá pod ePrivacy a je dovolené jen díky dočasnému nařízení 2021/1232. To **vypršelo 3. 4. 2026**, po přestávce ho obnovilo nařízení **2026/1881 (účinné ~31. 7. 2026) do 3. 4. 2028**. Podmínky: dobrovolné, jen v nezbytném rozsahu, nevztahuje se na E2E šifrovanou komunikaci. **Proto chat v MVP nedělat E2E** (spec to ani nežádá) a sledovat legislativu (návrh nařízení CSA, „chat control“).
- **Postup při shodě:** obrázek nedoručit, účet okamžitě pozastavit, moderátor obsah **neotevírá** (shoda hashe stačí), důkazy zajistit v izolovaném úložišti s omezeným přístupem (retence podle pokynu policie), oznámit **Policii ČR** (resp. Policajný zbor SR) a podle doporučení právníka i **NCMEC CyberTipline** (dobrovolně pro neamerické platformy, běžná praxe). Uživateli neposílat odůvodnění, které by mohlo zmařit vyšetřování (DSA čl. 17 to v takových případech umožňuje). Zajistit psychologickou podporu moderátorům.

### 4.3 Ruční moderace

- Fronta podle priority: P0 ohrožení života, CSAM a sebepoškozování (okamžitě, pohotovost), P1 sexuální obtěžování, nezletilý v 18+, podvod, P2 ostatní. SLA 24 h (spec).
- Moderátor vidí jen nahlášený kontext (zamrazené zprávy), ne celou historii uživatele bez důvodu. Každé otevření se zapíše do audit logu.
- Odstupňované sankce: varování, omezení funkcí, dočasné pozastavení, trvalý zákaz (s detekcí obcházení).

### 4.4 Proces nahlášení a rozhodování podle DSA

Kámoš je hostingová služba a online platforma. ČR koordinátorem digitálních služeb je **ČTÚ** (český adaptační zákon je podle ČTÚ stále v legislativním procesu).

| Článek DSA | Požadavek | Implementace v Kámošovi |
|---|---|---|
| čl. 11, 12 | kontaktní místo pro úřady a pro uživatele | e-mail a formulář, uvedené v podmínkách, jazyky CZ/SK/EN |
| čl. 14 | podmínky popisují pravidla a moderaci včetně automatizace a odvolání | zásady komunity + sekce „Jak moderujeme“ |
| **čl. 16** | mechanismus oznámení nezákonného obsahu: elektronicky, snadno, s odůvodněním, přesnou lokací obsahu (ID), jménem a e-mailem oznamovatele (kromě oznámení CSAM), prohlášením v dobré víře; **potvrzení přijetí** a **oznámení rozhodnutí** včetně možností nápravy | `POST /v1/reports` rozšířit o `legal_basis` (nezákonné vs. porušení podmínek), `explanation`, `notifier_contact`, `good_faith`. Formulář dostupný i nepřihlášeným (web). Automatický e-mail s potvrzením. |
| **čl. 17** | **odůvodnění** dotčenému uživateli u každého omezení (odstranění, omezení viditelnosti, pozastavení, zákaz): fakta, právní nebo smluvní důvod, zda šlo o automatizaci, možnosti nápravy | entita `ModerationDecision` / `StatementOfReasons` s šablonami, odesílání do aplikace a e-mailem |
| čl. 18 | oznámit úřadům podezření na trestný čin ohrožující život nebo bezpečnost | runbook a kontakt na Policii ČR |
| **čl. 20** | **interní odvolání** do 6 měsíců od rozhodnutí, zdarma, rozhoduje člověk (ne jen automat), odůvodněná odpověď | `POST /v1/appeals`, jiný moderátor než původní |
| čl. 21 | informovat o mimosoudním řešení sporů (certifikované subjekty) | odkaz v odpovědi na odvolání |
| čl. 22 | přednostně vyřizovat oznámení důvěryhodných oznamovatelů | příznak `trusted_flagger` u oznamovatele |
| čl. 23 | pozastavit časté porušovatele a zneužívající oznamovatele po varování | čítače, politika |
| čl. 24(5), 15 | odůvodnění do **DSA Transparency Database**, zprávy o transparentnosti, zveřejnit počet MAU | API Transparency DB, reporting z `ModerationDecision` |
| čl. 27 | transparentnost doporučovacího systému (hlavní parametry návrhů kámošů) | popis v podmínkách (zájmy, vzdálenost, jazyk, věkový prostor) |
| čl. 28 | vysoká úroveň soukromí a bezpečnosti nezletilých, žádná profilovaná reklama dětem | fáze 3, ale věkovou bránu dělat už teď (kap. 3) |

Čl. 19 vyjímá mikro a malé podniky z části povinností online platforem (čl. 20–28, kromě čl. 24(3)). Kámoš na začátku pravděpodobně mikro podnikem bude. **Doporučuju i tak implementovat čl. 16, 17 a 20 v plném rozsahu** (čl. 16 a 17 platí pro všechny hostingové služby, čl. 20 je levný a obchody s aplikacemi i důvěra uživatelů ho stejně vyžadují). Rozsah výjimek potvrdí právník.

---

## 5. Ochrana polohy

### 5.1 Proč na tom záleží

Výzkum Check Point (2024) ukázal, že u Badoo, Bumble, Grindru, happn, Hinge a Hily šlo uživatele lokalizovat na ~2 m útokem „oracle trilateration“. Útočník podvrhuje vlastní polohu a používá **filtr vzdálenosti jako orákulum** (je cíl v okruhu X km?). Ze tří bodů dopočítá pozici. Opravy spočívaly v zaokrouhlení na 3 desetinná místa (~100 m), což **nestačí**: Grindr i po něm umožňuje lokalizaci na ~111 m. Zaokrouhlení přesné polohy je pořád ta samá přesná poloha, jen kvantizovaná. Kámoš navíc v budoucnu bude mít nezletilé.

### 5.2 Pravidla

1. **Přesnou polohu nikdy neukládat** ani neposílat dalším klientům. Klient pošle polohu, server ji ihned **přichytí ke středu buňky mřížky** a uloží jen ID buňky a její střed. Raw souřadnice se nezapisují do DB, logů ani telemetrie.
2. **Mřížka H3** (Uber, rozšíření `h3-pg` pro PostgreSQL):
   - dospělí: **rozlišení 7** (průměrná plocha ~5 km², hrana ~1,2 km), na venkově volitelně 6,
   - nezletilí (fáze 3): **rozlišení 6** (~36 km², hrana ~3,2 km) nebo jen město či okres,
   - uživatel si může nastavit hrubší přesnost („jen město“).
3. **Vzdálenost se počítá mezi středy buněk**, nikdy z raw polohy hledajícího vůči raw poloze cíle. Útočník tak může zjistit nanejvýš buňku cíle, nikdy jeho pozici uvnitř ní.
4. **Zobrazovat jen pásma:** „< 2 km“, „2–5 km“, „5–10 km“, „10–25 km“, „25+ km“ (spec: přibližná lokalita, město). Žádné „1,3 km“.
5. **Filtr vzdálenosti jen v diskrétních krocích** (2, 5, 10, 25, 50 km) a minimum 2 km. Výsledek filtru se vyhodnocuje nad středy buněk.
6. **Žádné přesné řazení podle vzdálenosti.** Pořadí je samo orákulum. Řadit podle pásma a uvnitř pásma podle jiných kritérií (zájmy) se stabilním náhodným promícháním.
7. **Omezit změny polohy:** nová poloha se přijme nanejvýš např. 1× za 15 min a několikrát denně. Detekovat nemožné přesuny (Praha → Brno → Praha za 5 minut) jako spoofing a účet označit. Discover s jinou polohou než poslední přijatou odmítnout.
8. **Neposílat náhodný šum s každým dotazem.** Náhodný posun na požadavek se dá zprůměrovat mnoha dotazy. Pokud se šum použije (např. posun středu buňky, aby nebyl zřejmý), musí být **stabilní na uživatele** (odvozený z HMAC(user_id, tajemství)) a měnit se jen při změně buňky.
9. **EXIF a metadata** odstranit ze všech fotek (profil i chat), fotky přeuložit.
10. **Ostatní úniky:** „naposledy online“ jen hrubě, žádné „je teď blízko tebe“ notifikace v reálném čase, poloha se nesmí dát odvodit z URL nebo názvu CDN edge, v API odpovědích žádné `lat/lon` jiných uživatelů.
11. **SafetyEvent (fáze 2)** potřebuje přesnou polohu při SOS a check-inu: oddělená tabulka, zvlášť šifrovaná, přístup jen pro definované role a důvěryhodnou osobu, krátká retence (např. 30 dní, pokud nejde o spor či incident).
12. **Test v pentestu:** útok orákulem (spoofovaná poloha + filtr + řazení) proti testovacímu účtu. Kritérium úspěchu je, že nejde určit nic přesnějšího než buňku.

Spec má v modelu `Profile.lokalita (bod PostGIS, zaokrouhlený)`. Doporučuju to nahradit polem `h3_cell` (index) + `cell_center geography(Point)` a raw bod vůbec neukládat.

---

## 6. Příprava na fáze 2 a 3: co musí umět datový model a architektura už teď

### 6.1 Princip

Spec vyžaduje, aby „účet 13–17 nikdy neviděl dospělého a dospělý nikdy neviděl nezletilého … vynucuje se na úrovni databázových dotazů“. Spoléhat na to, že každý vývojář přidá `WHERE age_band = …`, je recept na incident. Oddělení musí vynucovat **databáze sama**, aby ho chyba v jednom endpointu, cache nebo exportu neprolomila. Ve fázi 1 jsou sice všichni `adult`, ale **mechanismus musí běžet od prvního dne**, aby byl otestovaný a aby se ve fázi 3 neměnila logika živého systému.

### 6.2 Datový model

- `users.age_band` enum: **`adult`, `minor`** (rozšiřitelné, např. `minor_13_14`, `minor_15_17` kvůli EU KIDS Act a rozdílným hranicím souhlasu podle zemí). Hodnota se **nesmí měnit přes běžné API**, jen přes ověřovací tok (stored procedure nebo samostatná DB role).
- `users.age_assurance_level`: `self_declared`, `facial_estimation`, `document`, `eudi_wallet`, `parental_verified` + `age_assured_at`. Pravidla („do 18+ jen s úrovní ≥ facial_estimation“) jsou pak konfigurace podle země (spec má pravidla podle země v administraci).
- **Denormalizovat `age_band`** do každé tabulky, ke které se přistupuje napříč uživateli: `profiles`, `profile_photos`, `friendships`, `conversations`, `conversation_members`, `messages`, `reports`, později `groups`, `events`. RLS pak nemusí dělat drahé JOINy.
- **Invarianty v DB (triggery a constrainty):**
  - `friendships`, `conversation_members`, `blocks`… oba účastníci musí mít stejný `age_band` (trigger při INSERT/UPDATE, chyba = výjimka),
  - `provider_profiles` a `bookings` (fáze 2): `age_band = 'adult'` + `identity_verified` (CHECK přes trigger),
  - `parental_links`: rodič `adult`, dítě `minor`. Jde o jedinou povolenou vazbu napříč prostory a **neotevírá** chat ani profil, jen nastavení soukromí (spec).
- **Přechod mezi prostory** (nezletilý dosáhne 18 let, nebo se zjistí, že dospělý je nezletilý či naopak): jedna transakční procedura `reclassify_user()`, která změní `age_band`, ukončí a archivuje (jen pro čtení) všechny vazby a konverzace napříč prostory, přepočítá indexy hledání a zapíše audit. Pro 18. narozeniny je potřeba produktové rozhodnutí (např. konverzace s nezletilými kamarády se zmrazí).
- Moderační entity pro DSA: `moderation_decisions` (statement of reasons, automatizace ano/ne, model a verze, právní či smluvní důvod), `appeals`, `notices` (čl. 16), `evidence_snapshots`, `csam_reports` (izolované).
- `verifications` bez obrázků a dokladů (spec), jen výsledek, metoda, dodavatel, reference u dodavatele a čas.

### 6.3 Row Level Security v PostgreSQL

```sql
-- typ a sloupec
CREATE TYPE age_band AS ENUM ('adult', 'minor');

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;   -- platí i pro vlastníka tabulky

-- aplikace se připojuje rolí bez BYPASSRLS, která není vlastníkem tabulek
CREATE ROLE app_rw NOLOGIN NOBYPASSRLS;

-- prostor se nastaví na začátku KAŽDÉ transakce z ověřeného JWT
-- (SET LOCAL kvůli poolingu – PgBouncer v transakčním režimu)
--   BEGIN; SET LOCAL app.age_band = 'adult'; SET LOCAL app.user_id = '…'; …; COMMIT;

CREATE POLICY same_band_select ON profiles FOR SELECT TO app_rw
  USING (age_band = current_setting('app.age_band')::age_band);
  -- bez druhého argumentu current_setting() vyhodí chybu, když proměnná chybí
  -- => fail-closed: zapomenutý SET = chyba, ne únik

CREATE POLICY same_band_write ON profiles FOR INSERT TO app_rw
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
```

- Stejné politiky na `messages`, `conversations`, `friendships` atd., u zpráv navíc podmínka členství (`app.user_id` je členem konverzace).
- **Moderace a administrace** běží pod jinou rolí (`app_moderation`) s politikou podle role a s auditem. Nikdy `BYPASSRLS` v aplikačním kódu, migrace pod samostatnou rolí.
- V NestJS interceptor nebo transakční wrapper (např. pro Prisma/Drizzle/TypeORM), který `SET LOCAL` nastaví vždy. Vývojář ho nemůže obejít, protože bez něj dotaz selže.
- **Automatické testy:** pro každý endpoint test s dvojicí `adult` × `minor` fixture, který musí vrátit 404/403/prázdno. CI kontrola, že každá nová tabulka s `user_id` má zapnuté RLS (dotaz nad `pg_class.relrowsecurity`).
- **Výkon:** index `(age_band, h3_cell)` pro discover. Pro 1 mil. uživatelů zvážit `LIST` partitioning `profiles` podle `age_band`, takže fyzicky oddělené partition jsou další pojistka.
- **Silnější varianta pro fázi 3:** úplně oddělené schéma nebo databáze pro prostor nezletilých (vyšší náklady, složitější reporting). Rozhodnout v DPIA fáze 3. RLS od začátku nechává tuto cestu otevřenou.

### 6.4 Mimo databázi (RLS tam nepomůže)

- **Redis:** klíče a kanály chatu s prefixem prostoru (`chat:adult:{conv}`, `chat:minor:{conv}`), WebSocket server odmítne odběr kanálu jiného prostoru.
- **Vyhledávání:** pokud se později přidá Elasticsearch/OpenSearch/Typesense, oddělené indexy podle prostoru, ne jen filtr.
- **S3/CDN:** prefixy podle prostoru a podepsané URL vydané jen po kontrole oprávnění. Fotky nezletilých nikdy přes veřejné cache bez podpisu.
- **Push, e-mail a doporučovací e-mailové souhrny:** generovat jen z dotazů pod RLS.
- **Analytika a logy:** žádné PII nezletilých v produktové analytice, žádná profilovaná reklama (DSA čl. 28(2)).
- **Feature flags podle země a prostoru:** Doprovod, skupiny, fotky v chatu, překlad zpráv lze vypnout pro `minor` a pro konkrétní zemi (spec).

### 6.5 Fáze 2 (Doprovod): co připravit už teď

- Role a oprávnění jako data (`user_roles`), ne booleany. Povinné 2FA vynucené podle role.
- `verifications` s typem `identity` a odkazem na Stripe Identity/Veriff. Stripe Connect KYC je oddělený od ověření věku, ale lze ho propojit.
- Textový filtr už ve fázi 1 sbírá data o eskortních a sexuálních nabídkách a o platbách mimo platformu, takže ve fázi 2 bude kalibrovaný.
- `SafetyEvent` s přesnou polohou jako samostatný šifrovaný modul (kap. 5.2, bod 11).
- Audit log už teď append-only (např. tabulka bez UPDATE/DELETE práv + periodický export do S3 Object Lock).

### 6.6 Fáze 3 (nezletilí): co je potřeba vědět už teď

- Hranice „13 let samostatně“ ze spec je v rozporu s návrhem EU KIDS Act (13–15 jen účet spravovaný rodičem) a s UK (možná 16). Datový model musí zvládnout **víc pásem** a **účet spravovaný rodičem**, `ParentalLink` musí unést víc než jen souhlas (limity času, funkce).
- Ve fázi 3 je hlavní hrozbou **dospělý, který se vydává za nezletilého**. Ověření věku tedy musí fungovat obousměrně (horní hranice pro vstup do prostoru 13–17), nejen „je mu 18+“.
- PhotoDNA a Safer, přísnější textové filtry (grooming), ruční kontrola fotek, DPIA a audit ochrany dětí (podmínka spec) navazují na pipeline z fáze 1.

---

## 7. Otevřené body pro právníka a produkt

1. Vztahuje se na Kámoše při startu výjimka podle čl. 19 DSA (mikro/malý podnik), a pokud ano, kterých povinností se vzdáme (doporučení: žádných podstatných)?
2. Právní základ pro odhad věku ze selfie a pro porovnání selfie s fotkami (čl. 9 GDPR), DPIA.
3. Skenování obrázků v chatu: spoléhat na nařízení 2026/1881 (do 3. 4. 2028), nebo fotky v chatu v MVP úplně vypnout? Vypnutí je nejjednodušší a výrazně snižuje riziko obtěžování.
4. Předání dat do USA (OpenAI, Hive, Twilio): DPF certifikace, SCC, pseudonymizace.
5. Postup hlášení CSAM v ČR/SK a spolupráce s NCMEC.
6. Produkt: práh odhadu věku (21/23/25) vs. konverze, co se stane s konverzacemi při 18. narozeninách (fáze 3).
7. Kdo moderuje (spec: 24/7 vs. ve dne). Pro P0 (ohrožení života, CSAM) je potřeba aspoň pohotovost mimo pracovní dobu.

---

## Zdroje (ověřeno 12. 12. 2026)

**Ověření věku a regulace**
- Ofcom – Age assurance duties under the Online Safety Act: https://www.ofcom.org.uk/online-safety/protecting-children/age-assurance
- Ofcom – Rapid assessment of highly effective age assurance at 16: https://www.ofcom.org.uk/online-safety/protecting-children/rapid-assessment-of-highly-effective-age-assurance-at-16
- EK – EU age verification (blueprint, stav, ageverification.dev): https://digital-strategy.ec.europa.eu/en/policies/eu-age-verification
- EK – Commission urges fast rollout of age verification app (29. 4. 2026): https://commission.europa.eu/news-and-media/news/commission-urges-fast-rollout-age-verification-app-2026-04-29_en
- EK – Guidelines on protection of minors (DSA čl. 28, 14. 7. 2025): https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-protection-minors
- EK – EU KIDS Act (17. 9. 2026): https://commission.europa.eu/news-and-media/news/eu-kids-act-helping-children-navigate-safer-online-world-2026-09-17_en
- Yoti – Age verification: https://www.yoti.com/business/age-verification
- Yoti – Facial age estimation FAQ (MAE, Challenge 25): https://yoti.com/blog/facial-age-estimation-faq-frequently-asked-questions
- Yoti Facial Age Estimation (SoftwareOne, přesnost ±1,3 r. pro 13–17): https://platform.softwareone.com/product/yoti-facial-age-estimation/PCP-3812-9714
- Didit vs Yoti (ceny Didit, MAE; zdroj od konkurenta Yoti): https://didit.me/blog/didit-vs-yoti/
- Veriff – Plans & Pricing: https://www.veriff.com/pricing
- Stripe Identity: https://www.stripe.com/identity
- Stripe – Billing for Stripe Identity: https://support.stripe.com/questions/billing-for-stripe-identity

**Moderace a CSAM**
- AWS Rekognition pricing: https://aws.amazon.com/rekognition/pricing/
- Hive pricing (přesměrováno na deploy.com): https://thehive.ai/pricing → https://deploy.com/pricing
- Hive Visual Moderation docs: https://docs.thehive.ai/docs/visual-content-moderation
- OpenAI Moderation guide: https://developers.openai.com/api/docs/guides/moderation
- Perspective API shutting down (Stream): https://getstream.io/blog/perspective-api-alternative/
- Perspective API: https://perspectiveapi.com/
- Microsoft PhotoDNA Cloud Service: https://www.microsoft.com/en-us/PhotoDNA/CloudService
- Thorn Safer for platforms: https://www.thorn.org/solutions/for-platforms/
- Eucrim – Interim rules on voluntary CSAM detection reinstated until 2028: https://eucrim.eu/news/interim-rules-on-voluntary-csam-detection-reinstated-until-2028/
- EP – extension until August 2027 (stanovisko EP 3/2026): https://www.europarl.europa.eu/news/en/press-room/20260306IPR37531/child-sexual-abuse-online-support-for-extending-rules-until-august-2027
- ČTÚ – Role of the Digital Services Coordinator: https://ctu.gov.cz/en/role-digital-services-coordinator

**Poloha**
- Check Point Research – The illusion of privacy: geolocation risks in modern dating apps: https://research.checkpoint.com/2024/the-illusion-of-privacy-geolocation-risks-in-modern-dating-apps/
- TechCrunch – Bumble and Hinge allowed stalkers to pinpoint users' locations down to 2 meters: https://techcrunch.com/2024/07/31/bumble-and-hinge-allowed-stalkers-to-pinpoint-users-locations-down-to-2-meters-researchers-say
