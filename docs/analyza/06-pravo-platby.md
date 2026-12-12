# 06 – Právo, GDPR a platby (podklad pro právníka)

**Projekt:** Kámoš (www.mujkamos.cz) · **Stav ke dni:** 12. 12. 2026 · **Autor:** analytik (není právník)

> **Upozornění:** Jde o rešerši a pracovní podklad, ne o právní ani daňové stanovisko. Každý bod označený **[OVĚŘIT]** musí potvrdit advokát (IT/GDPR, trestní a pracovní právo) nebo daňový poradce. Zdroje jsou uvedené u každého tvrzení; stav legislativy se rychle mění (DSA adaptace v ČR, PSD3/PSR, EU KIDS Act, Digital Omnibus, směrnice o platformové práci).

---

## 0. Shrnutí v 10 bodech

1. **Fáze 1 (zdarma, 18+, CZ/SK)** je právně zvládnutelná: kromě obchodních podmínek a zásad ochrany osobních údajů je potřeba **záznam o činnostech zpracování, DPIA (doporučujeme ano) a pověřenec (velmi pravděpodobně ano)**, opt-in cookies/SDK souhlas a minimální sada povinností DSA (kontaktní místa, oznamování obsahu, odůvodnění zásahů).
2. Jako **mikro/malý podnik** (< 50 zaměstnanců a ≤ 10 mil. EUR obratu/bilance) je Kámoš podle **čl. 19 DSA osvobozen od oddílu 3 DSA** (interní systém vyřizování stížností, mimosoudní spory, dark patterns, transparentnost doporučování, **ochrana nezletilých čl. 28**) a podle čl. 29 i od pravidel pro on-line tržiště. Doporučujeme je přesto plnit dobrovolně – jsou levné a budou potřeba při růstu a ve fázi 3.
3. V ČR se DSA adaptuje **zákonem o digitální ekonomice**, který nahradí zákon č. 480/2004 Sb.; Sněmovna ho schválila 4. 11. 2026, k datu analýzy byl v Senátu [OVĚŘIT stav].
4. **Fáze 2 „kámoš na čas“** má hlavní riziko v **záměně se sexuálními/eskortními službami** (trestní riziko kuplířství pro platformu, ztráta Stripe účtu – Stripe eskortní služby výslovně zakazuje, reputace). Řešení musí být v produktu (veřejná místa, katalog aktivit, filtry, KYC, check-in), ne jen v podmínkách.
5. Poskytovatelé v ČR spadají pod volnou živnost **„Poskytování služeb osobního charakteru…“**, která výslovně zahrnuje „doprovodné služby (hostesky, společnice a podobně)“ a vylučuje sexuální služby → doporučujeme **vyžadovat IČO** (nebo jasně vymezit příležitostnou činnost).
6. **Pracovněprávní riziko:** směrnice o platformové práci (EU 2024/2831) měla být transponována do 2. 12. 2026 a zavádí vyvratitelnou domněnku zaměstnaneckého poměru při řízení a kontrole platformou. Platforma nesmí určovat ceny, vynucovat přijímání zakázek apod.
7. **DAC7:** „osobní služby“ jsou relevantní činnost → povinné sbírat daňové údaje poskytovatelů a do 31. 1. hlásit Finanční správě (pokuta až 1,5 mil. Kč).
8. **Platby:** Stripe Connect s konfigurací typu **Express** (hosted onboarding, platforma nese ztráty/spory) je pro MVP správná volba; Stripe dnes doporučuje místo „typů účtů“ Accounts v2 / controller properties. Ceny pro CZ: standardní EHP karty **1,5 % + 6,50 Kč**, Connect „You handle pricing“ **2 € / aktivní účet / měsíc + 0,25 % + 0,10 € za výplatu**.
9. **Licence platební instituce není potřeba, pokud peníze drží výhradně Stripe** (platforma na ně nikdy „nesáhne“). Na výjimku „obchodního zástupce“ (PSD2 čl. 3 b) se nespoléhat – PSD3/PSR ji pro platformy jednající za obě strany dále zužuje (konečné hlasování EP plánováno na 14.–15. 12. 2026, použitelnost cca konec 2028/2029).
10. **Fáze 3 (13–17)** je nejrizikovější: věk digitálního souhlasu **ČR 15, SK 16**; Komise 17. 9. 2026 navrhla **EU KIDS Act** (COM(2026) 681), podle kterého by sociální sítě nesměly umožnit **samostatný účet pod 15 let**, sebedeklarace věku nestačí a **malé podniky nejsou vyňaty**. Do UK vstupovat jen po splnění Online Safety Act (pokuty až 18 mil. GBP / 10 % obratu); do té doby doporučujeme UK geoblokovat.

---

## 1. Co musí být hotové před spuštěním fáze 1 (18+, zdarma, CZ/SK)

### 1.1 Provozovatel a základní právní rámec

- **Založit s.r.o.** (provozovatel, správce osobních údajů, smluvní strana Stripe). Bez právnické osoby nelze uzavřít smlouvy se zpracovateli ani podepsat Stripe Connect platformní smlouvu. Živnosti platformy: volná živnost (např. „Zprostředkování obchodu a služeb“, „Poskytování software…“) [OVĚŘIT obory].
- Ověřit, že společnost splňuje definici **mikro/malého podniku** podle doporučení 2003/361/ES – počítají se i **propojené a partnerské podniky** (investor s podílem může status zrušit). Na tom závisí výjimky v DSA a EAA.

### 1.2 GDPR

| Povinnost | Závěr pro Kámoše | Zdůvodnění |
|---|---|---|
| **Zásady zpracování osobních údajů** (čl. 13–14 GDPR) | **ANO**, povinné | Vrstvené: krátká verze v aplikaci + plné znění; účely, právní tituly, příjemci (cloud, moderace, SMS, push, Sentry), předávání mimo EHP, doby uložení, práva, profilování (návrhy kámošů). |
| **Záznamy o činnostech zpracování** (čl. 30) | **ANO** | Výjimka pro < 250 zaměstnanců neplatí, protože zpracování není příležitostné a týká se potenciálně citlivých údajů. |
| **DPIA** (čl. 35) | **ANO – doporučujeme provést před spuštěním fáze 1** a aktualizovat před fází 2 a 3 | Kumuluje se více kritérií WP248: hodnocení/profilování (matching), systematické monitorování (automatická kontrola zpráv), údaje vysoce osobní povahy (soukromé zprávy, fotky, zájmy mohou odhalit orientaci, náboženství, zdraví), polohová data (PostGIS), inovativní technologie (AI moderace, odhad věku ze selfie = biometrie ve fázi 2/3), zranitelné osoby (fáze 3). Český seznam ÚOOÚ výslovně vyjímá z „bez-DPIA“ operací zpracování s hodnocením/systematickým monitorováním, vysoce osobními údaji a zranitelnými subjekty. |
| **Pověřenec (DPO)** (čl. 37) | **Velmi pravděpodobně ANO** – doporučujeme externího DPO od spuštění | Hlavní činnost = pravidelné a systematické monitorování ve velkém rozsahu (profilování pro doporučování, poloha, automatická moderace chatu). WP243 uvádí sledování polohy a profilování jako příklady. „Velký rozsah“ při 10 000 uživatelích je hraniční [OVĚŘIT], ale s cílem 1 mil. a fází 3 je DPO nevyhnutelný. Externí DPO stojí řádově tisíce Kč měsíčně. |
| **Smlouvy se zpracovateli** (čl. 28) | ANO | AWS/GCP, e-mail/SMS, FCM/APNs, Sentry, Hive/Rekognition, Veriff/Onfido, Stripe (u Stripe částečně samostatný správce). |
| **Předávání mimo EHP** | ANO, zmapovat | US poskytovatelé → EU-US Data Privacy Framework nebo SCC + TIA. |
| **Právní tituly** | Smlouva (čl. 6/1/b) pro základní službu; oprávněný zájem pro bezpečnost/moderaci; **souhlas** pro marketing, nepovinné cookies, případně přesnou polohu | Údaje zvláštní kategorie (orientace, náboženství, zdraví vyplývající ze zájmů nebo bio) → nevyžadovat, v UI upozornit, případně čl. 9/2/a (výslovný souhlas) [OVĚŘIT]. |
| **Data dětí** | Ve fázi 1 nepřijímat < 18 | Datum narození + detekce zjevně nezletilých (moderace) + postup na smazání. |
| **Retenční politika** | ANO | Zprávy, nahlášení, auditní log, záznamy KYC (fáze 2). |
| **Incidenty** (čl. 33–34) | ANO, interní postup 72 h | |
| **Rejstřík trestů (fáze 2)** | **Pozor – čl. 10 GDPR** | Zpracování údajů o odsouzeních je možné jen pod dohledem orgánu veřejné moci nebo pokud to povoluje právo EU/členského státu. Plošné vyžadování výpisu od poskytovatelů a jeho ukládání nemusí mít oporu v zákoně → **[OVĚŘIT u právníka]**; alternativa: poskytovatel výpis jen předloží, platforma uloží pouze „zkontrolováno dne X“. |

Zdroje: EDPB – český seznam operací nepodléhajících DPIA: https://edpb.europa.eu/system/files/2023-03/cz_art35-5_gdpr_list_final.pdf ; metodika ÚOOÚ k DPIA: https://uoou.gov.cz/index.php/media/publikace/dokumnety/04-2023-dpia-4web.pdf ; Guidelines on DPOs (WP243): https://gdpr-text.com/de/guidelines/dpo/ ; EDPB Guidelines 3/2025 k vztahu DSA a GDPR: https://www.edpb.europa.eu/system/files/2026-09/edpb_guidelines_202503_interplay-dsa-gdpr_v2_en.pdf

> **Výhled:** Digital Omnibus (změny GDPR/ePrivacy) je v jednání – Rada přijala mandát 21. 10. 2026, Parlament zatím nemá postoj; pravidla cookies se zatím nemění. https://www.europarl.europa.eu/legislative-train/spotlight-JD26/file-digital-package

### 1.3 Cookies a SDK v mobilní aplikaci

- ČR: od 1. 1. 2022 **opt-in** podle § 89 odst. 3 zákona č. 127/2005 Sb. o elektronických komunikacích – souhlas je potřeba pro vše, co není nezbytně nutné (analytika, marketing, A/B testy). Platí i pro **SDK v mobilní aplikaci** (přístup ke koncovému zařízení). Lišta musí nabízet „Odmítnout vše“ stejně snadno jako „Přijmout vše“ (ÚOOÚ trestá dark patterns).
- SK: obdobně opt-in (§ 109 zákona o elektronických komunikacích) [OVĚŘIT].
- Doporučení: na webu jen nezbytné cookies + analytika bez cookies/self-hosted; v aplikaci CMP pro SDK; Sentry/OpenTelemetry nastavit bez osobních údajů.

Zdroje: https://insightplus.bakermckenzie.com/bm/data-technology/czech-republic-changes-to-the-electronic-communications-act-new-rules-relating-to-cookies-and-telemarketing-effective-as-of-1-january-2022 ; ÚOOÚ – praxe v oblasti cookies (2024): https://uoou.gov.cz/media/seminare-uoou/prezentace/2024-06-12-p04-praxe-uoou-v-oblasti-cookies.pdf

### 1.4 DSA (nařízení 2022/2065) – malá platforma vs. výjimky

**Kvalifikace:** Kámoš je **hostingová služba a on-line platforma** (ukládá a šíří profily, fotky a skupinový obsah mezi uživatele). Ve fázi 2 navíc **on-line platforma umožňující uzavírat smlouvy na dálku s obchodníky** (tržiště).

| Článek DSA | Povinnost | Platí pro mikro/malý podnik? |
|---|---|---|
| čl. 11, 12 | Kontaktní místo pro úřady a pro uživatele (ne jen chatbot) | **ANO** |
| čl. 13 | Právní zástupce v EU | Ne (firma v EU) |
| čl. 14 | Podmínky: omezení obsahu, moderace (vč. algoritmické), vnitřní stížnosti, srozumitelně; u služby pro nezletilé srozumitelně pro nezletilé | **ANO** |
| čl. 15 | Výroční zpráva o transparentnosti | **NE** (výjimka čl. 15 odst. 2 pro mikro/malé) |
| čl. 16 | Mechanismus oznamování nezákonného obsahu | **ANO** |
| čl. 17 | Odůvodnění každého omezení (blokace, smazání, snížení viditelnosti) | **ANO** |
| čl. 18 | Oznámení podezření z trestného činu ohrožujícího život/bezpečnost orgánům | **ANO** – zásadní pro SOS a fázi 3 |
| čl. 20–28 (oddíl 3) | Interní systém vyřizování stížností, mimosoudní řešení sporů, důvěryhodní oznamovatelé, opatření proti zneužívání, zákaz dark patterns (čl. 25), transparentnost reklamy (čl. 26), **transparentnost doporučovacích systémů (čl. 27)**, **ochrana nezletilých (čl. 28)** | **NE** – výjimka čl. 19 (kromě čl. 24 odst. 3: na žádost sdělit počet uživatelů). Výjimka trvá ještě 12 měsíců po ztrátě statusu. |
| čl. 29–32 (oddíl 4, tržiště) | Sledovatelnost obchodníků (KYB), design pro informace spotřebitelům, informování o nelegálních produktech | **NE** – výjimka čl. 29 |

**Doporučení:** I když je Kámoš osvobozen, **zavést dobrovolně** interní odvolání (spec ho má), zákaz dark patterns, popis parametrů doporučování a ověření poskytovatelů (KYC přes Stripe je beztak nutné). Výjimka zanikne při růstu nad 50 lidí / 10 mil. EUR.

**ČR – adaptace DSA:** Zákon o digitální ekonomice určuje jako koordinátora digitálních služeb **ČTÚ** (pokuty až 6 % celosvětového obratu dle DSA), **ruší zákon č. 480/2004 Sb.** a přebírá z něj pravidla pro obchodní sdělení (newslettery existujícím zákazníkům jen 2 roky od posledního sdělení; pokuty až 20 mil. EUR / 4 %). Sněmovna schválila 4. 11. 2026, účinnost 15 dnů po vyhlášení; stav v Senátu/podpis **[OVĚŘIT]**.
**SK:** koordinátorem digitálních služeb je Rada pre mediálne služby; e-commerce pravidla v zákoně č. 22/2004 Z. z. [OVĚŘIT].

Zdroje: čl. 19 DSA: https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-19/ ; FAQ Komise k DSA (CZ): https://digital-strategy.ec.europa.eu/cs/faqs/digital-services-act-questions-and-answers ; ČTÚ leták DSA: https://ctu.gov.cz/sites/default/files/obsah/soubory-ke-stazeni/Let%C3%A1k_DSA.pdf ; zákon o digitální ekonomice: https://www.sedlakovalegal.cz/zakon-o-digitalni-ekonomice , https://www.lupa.cz/aktuality/poslanci-schvalili-zakon-o-digitalni-ekonomice-navrh-na-snizeni-pokut-pro-online-platformy-neprosel/

### 1.5 Zákon č. 480/2004 Sb. o některých službách informační společnosti

Do účinnosti zákona o digitální ekonomice stále platí:
- **Obchodní sdělení (§ 7):** e-mailový/SMS marketing jen se souhlasem, nebo existujícím zákazníkům k obdobným službám s možností odhlášení; v každém sdělení označení a opt-out. Push notifikace s marketingovým obsahem řešit obdobně (souhlas).
- **Odpovědnost poskytovatele hostingu:** dnes se řídí přímo čl. 4–6 DSA (bezpečný přístav: platforma neodpovídá za obsah uživatelů, pokud po vědomí o nezákonnosti neprodleně jedná).
- Prakticky: **samostatné zaškrtávátko pro marketing** při registraci (spec má entitu Consent – dobře).

Zdroj: https://uoou.gov.cz/media/profesional/zakon-o-nekterych-sluzbach-informacni-spolecnosti.pdf

### 1.6 Obchodní podmínky a spotřebitelské právo

- **Podmínky užití** (smlouva o poskytování digitální služby; i „zdarma“ za osobní údaje spadá pod úpravu digitálního obsahu v OZ po novele č. 374/2022 Sb. – povinnosti ohledně aktualizací, vad, změn služby) [OVĚŘIT rozsah].
- Obsah: účel (přátelství, ne romantické seznamování ani sexuální služby), věk 18+, pravidla komunity, moderace a sankce (DSA čl. 14), odvolání, ukončení účtu, odpovědnost za setkání (platforma není stranou setkání), licence k obsahu uživatelů, rozhodné právo (spotřebitel neztratí ochranu svého státu – čl. 6 Řím I), ODR/ČOI jako ADR orgán.
- **Ve fázi 2 navíc** (provozovatel on-line tržiště, novela 374/2022 účinná od 6. 1. 2023): informovat, **zda je poskytovatel podnikatel** (pokud ne, spotřebitel nemá spotřebitelskou ochranu vůči němu), parametry řazení nabídek, jak se ověřují recenze, rozdělení povinností mezi platformu a poskytovatele, cena včetně všech poplatků.
- **Odstoupení od smlouvy:** u služeb volného času poskytovaných v určeném termínu je spotřebitelská 14denní lhůta vyloučena (§ 1837 písm. j) OZ) – storno podmínky ze specifikace jsou tedy smluvní volbou [OVĚŘIT aplikaci na „kámoše“].
- App Store / Google Play: povinné smazání účtu v aplikaci, moderace UGC, blokování, kontakt; Apple má zvláštní pravidla pro „hookup“ aplikace – v popisu se od seznamování distancovat.

Zdroj: https://www.taylorwessing.com/en/insights-and-events/insights/2023/01/amendment-to-the-czech-consumer-protection-act

### 1.7 EU Accessibility Act (směrnice 2019/882; v ČR zákon č. 424/2023 Sb.)

- Účinnost od **28. 6. 2025**. Služby v rozsahu: služby elektronického obchodu, bankovní/platební, e-knihy, doprava, **služby elektronických komunikací**.
- Nizozemský regulátor ACM vykládá „e-commerce službu“ i jako službu, kde spotřebitel „platí“ osobními údaji, a „chat“ uvádí mezi elektronickými komunikacemi → riziko, že **i bezplatná fáze 1** spadá do rozsahu (chat jako vedlejší funkce je ale podle EECC spíše vyloučen) [OVĚŘIT]. Fáze 2 (placená rezervace) = jasně e-commerce služba.
- **Výjimka pro mikropodniky poskytující služby:** < 10 zaměstnanců **a** roční obrat nebo bilance ≤ 2 mil. EUR – na startu pravděpodobně splněna. Pokuty v ČR až 10 mil. Kč; dozor ČOI.
- **Doporučení:** výjimku nevyužívat jako plán – WCAG 2.2 AA (už ve specifikaci) + prohlášení o přístupnosti; výjimka zanikne s 10. zaměstnancem.

Zdroje: https://www.epravo.cz/top/clanky/zakon-o-pristupnosti-120042.html ; https://www.acm.nl/en/accessibility/accessibility-e-commerce-services-and-electronic-communications-services ; https://portal.gov.cz/sluzby-vs/informovani-ceske-obchodni-inspekce-o-neplneni-pozadavku-na-pristupnost-S93683

### 1.8 Checklist před spuštěním fáze 1

**Firma a smlouvy**
- [ ] Založená s.r.o., živnostenská oprávnění, bankovní účet, ověřený status mikro/malého podniku (vč. propojených osob)
- [ ] Smlouvy se zpracovateli (DPA) a mapování předávání mimo EHP (DPF/SCC)
- [ ] Pojištění odpovědnosti (obecné + cyber)

**GDPR**
- [ ] Zásady zpracování osobních údajů (CZ, SK, EN), vrstvené v aplikaci
- [ ] Záznamy o činnostech zpracování (čl. 30)
- [ ] **DPIA** pro fázi 1 (profilování, poloha, moderace chatu, fotky)
- [ ] Jmenovaný **DPO** (externí) a jeho kontakt oznámený ÚOOÚ
- [ ] Posouzení oprávněného zájmu (LIA) pro automatickou moderaci zpráv
- [ ] Retenční politika, postup pro žádosti subjektů (export/smazání – spec má), postup pro incidenty 72 h
- [ ] Privacy by default: přibližná poloha (město), viditelnost profilu, kdo mi smí psát

**Cookies / marketing**
- [ ] CMP na webu i v aplikaci (opt-in, „Odmítnout vše“), seznam cookies/SDK
- [ ] Oddělený souhlas s marketingem; obchodní sdělení dle § 7 z. 480/2004 (resp. nového zákona)

**DSA**
- [ ] Kontaktní místo pro úřady a pro uživatele (čl. 11–12) zveřejněné
- [ ] Podmínky dle čl. 14 (pravidla obsahu, moderace, nástroje, odvolání)
- [ ] Oznamovací mechanismus (čl. 16) – i pro nepřihlášené (web formulář)
- [ ] Šablony odůvodnění zásahů (čl. 17) a interní odvolání (dobrovolně čl. 20)
- [ ] Postup hlášení trestné činnosti (čl. 18) – kontakt na Policii ČR / SK
- [ ] Dobrovolně: popis parametrů doporučování (čl. 27), bez dark patterns (čl. 25)

**Spotřebitel a obchody aplikací**
- [ ] Podmínky užití (účel přátelství, zákaz sexuálního obsahu/služeb, 18+), komunitní pravidla, rady pro bezpečné setkání
- [ ] Smazání účtu v aplikaci, UGC moderace dle pravidel Apple/Google
- [ ] Informace o mimosoudním řešení sporů (ČOI / SOI)

**Přístupnost a bezpečnost**
- [ ] WCAG 2.2 AA audit + prohlášení o přístupnosti
- [ ] Penetrační test, šifrování, auditní log (spec má)
- [ ] Geoblokace UK (do splnění OSA) a nastavení zemí v administraci

---

## 2. Fáze 2 – „kámoš na čas“: rizika a jak to řeší jiní

### 2.1 Záměna s eskortními / sexuálními službami (hlavní riziko)

- **Trestní právo ČR:** prostituce sama není trestná, ale **kuplířství (§ 189 trestního zákoníku)** postihuje toho, kdo jiného k prostituci zjedná, zláká, svede, zprostředkuje nebo **kořistí z prostituce** provozované jiným. Platforma, která bere provizi ze schůzky, jež je ve skutečnosti sexuální službou, a ví o tom nebo to toleruje, se vystavuje riziku. Obdobně SK (kupliarstvo § 367 TZ). Dále obchodování s lidmi (§ 168 TZ). **[OVĚŘIT u trestního advokáta – klíčová otázka]**
- **Platby:** Stripe má na seznamu **zakázaných** podniků „Adult services, including prostitution, **escorts**, … sexual massages“ a **„Online dating and matchmaking services“ jako restricted** (vyžaduje schválení). Při nálezu sexuálních služeb hrozí okamžité zablokování celé platformy a zmrazení výplat. Konzultovat se Stripe předem a písemně popsat model.
- **Reputační a obchodní riziko:** App Store/Google Play, média, investoři.
- **Opatření (v souladu se specifikací, doplněno):**
  - Pouze **veřejná místa** a **uzavřený katalog aktivit** (procházka, kino, muzeum, sport, jazyková konverzace, doprovod na akci/k lékaři…); zakázat hotely, byty, noc, „wellness“, alkohol jako hlavní aktivitu, schůzky po např. 22:00 v pilotu.
  - Zákaz fotek ve spodním prádle/plavkách na profilech poskytovatelů, zákaz hodnocení vzhledu, filtrů podle postavy.
  - Detekce rizikových výrazů a kódů (ve více jazycích), kontaktů a plateb mimo platformu, opakovaných rezervací stejným zákazníkem na noc.
  - Ověření identity obou stran (zákazník alespoň kartou + selfie), check-in na místě, SOS, hodnocení obou stran, rychlé trvalé vyloučení.
  - Spolupráce s policií a NNO proti obchodování s lidmi; interní eskalační postup.

### 2.2 Pracovněprávní status poskytovatelů

- ČR: závislá práce (§ 2 zákoníku práce) se smí vykonávat jen v pracovněprávním vztahu – riziko „švarcsystému“, pokud platforma poskytovatele řídí.
- **Směrnice EU 2024/2831 o platformové práci:** transpoziční lhůta **2. 12. 2026**; zavádí **vyvratitelnou domněnku zaměstnaneckého poměru**, pokud fakta ukazují na řízení a kontrolu; důkazní břemeno nese platforma; pravidla pro algoritmické řízení (transparentnost automatického hodnocení a deaktivace, lidský přezkum) platí i pro OSVČ. Stav transpozice v ČR/SK **[OVĚŘIT]**.
- **Jak riziko snížit:** poskytovatel sám určuje sazbu, dostupnost, aktivity a oblast; může odmítnout bez sankce; žádná exkluzivita, uniformy, kvóty; platforma stanoví jen bezpečnostní pravidla a minimální standardy; deaktivace s odůvodněním a lidským přezkumem.

Zdroje: https://www.lexisnexis.co.uk/legal/news/commission-calls-for-implementation-of-the-platform-work-directive ; https://legalblogs.wolterskluwer.com/global-workplace-law-and-policy/implementing-the-presumption-of-employment-of-the-platform-work-directive/

### 2.3 Živnostenský zákon (ČR)

- Volná živnost **„Poskytování služeb osobního charakteru a pro osobní hygienu“** zahrnuje mj. „činnost seznamovacích a svatebních kanceláří“ a „**Doprovodné služby (hostesky, společnice a podobně)** a poskytování základní pomoci doprovázeným osobám“; **nezahrnuje** „poskytování služeb směřujících bezprostředně k uspokojování sexuálních potřeb“.
- Soustavná činnost za úplatu = podnikání → poskytovatel potřebuje živnostenské oprávnění (ohlášení volné živnosti). Příležitostná činnost je šedá zóna (daňově § 10 ZDP) [OVĚŘIT].
- **Doporučení:** pro CZ poskytovatele vyžadovat **IČO** (nebo minimálně čestné prohlášení a omezení objemu); usnadní i spotřebitelskou ochranu zákazníka, DAC7 a daňové vztahy. U SK obdobně živnosť [OVĚŘIT].

Zdroj: https://www.businessinfo.cz/navody/poskytovani-sluzeb-osobniho-charakteru-a-pro-osobni-hygienu/

### 2.4 DAC7 – hlášení příjmů poskytovatelů

- Platforma je **oznamující provozovatel platformy**; „osobní služby“ (časově nebo úkolově vymezená práce fyzických osob zprostředkovaná platformou, i fyzicky offline) jsou **relevantní činnost**.
- Sbírat: jméno, adresa, DIČ/TIN (resp. datum narození, pokud TIN není), IČO u podnikatelů, číslo účtu, úplata a provize po čtvrtletích, počet činností. Ověřování (due diligence) a informování poskytovatelů (promítnout do zásad ochrany OÚ).
- Hlášení elektronicky do **31. 1.** následujícího roku (Specializovaný finanční úřad); právní základ § 14zk zákona č. 164/2013 Sb.; pokuta až **1 500 000 Kč**.
- De minimis výjimka (< 30 prodejů a ≤ 2 000 EUR) se podle směrnice týká **jen prodeje zboží**, ne osobních služeb [OVĚŘIT].
- Stripe Connect sbírá část údajů (KYC), ale **hlášení je povinnost platformy**; Stripe nabízí reporting podporu – ověřit pro DAC7.

Zdroje: https://www.epravo.cz/top/clanky/dac7-aneb-nova-oznamovaci-povinnost-pro-provozovatele-platforem-115934.html ; https://financnisprava.gov.cz/cs/mezinarodni-spoluprace/mezinarodni-zdanovani-prime-dane/dac7/sdeleni-oznamujicim-provozovatelum-platforem-dac7 ; https://portal.gov.cz/sluzby-vs/oznameni-o-oznamovane-cinnosti-vykonavane-oznamovanym-prodejcem-S51505

### 2.5 Jak to řeší podobné služby (krátce)

| Služba | Model | Poučení pro Kámoše |
|---|---|---|
| **RentAFriend.com** (USA, globálně) | Zákazníci platí **členství** (cca 24,95 USD/měs. nebo 69,95 USD/rok); „kamarádi“ si účtují 20–50 USD/h; služba deklaruje **jen platonické přátelství** a doporučuje veřejná místa. | Model „platíš za přístup, ne za schůzku“ by **zmenšil platební i DAC7 režim** (platforma nezprostředkovává úhradu), ale přišli bychom o kontrolu, check-in a příjem z provize. Lze zvážit jako fallback, pokud by Stripe model odmítl. |
| **Japonské rental friend / rental partner agentury** (Client Partners, Rent-Kano aj.) | Agentura má „cast“ jako své smluvní pracovníky, **přísná pravidla – žádný fyzický kontakt** (ani objetí/polibky), ceny cca 3 000–6 000 JPY/h, **minimální délka**, platba přes agenturu. | Pravidla chování musí být explicitní a vymáhaná; agenturní model (zaměstnanci) je bezpečnější z hlediska kontroly, ale dražší a pracovněprávně jiný. |

Zdroje: https://www.ajc.com/news/national/rent-home-rent-car-rent-friend-online-service-offers-platonic-friendship-price/DhG8fBBbMnG9r0tEGb2z0M ; https://www.timeout.com/tokyo/things-to-do/quick-guide-to-japans-rental-romance-agencies ; https://theweek.com/articles/631927/inside-japans-booming-rentafriend-industry ; https://www.huckmag.com/article/inside-the-moral-maze-of-friend-rental-services

---

## 3. Platby

### 3.1 Stripe Connect – typ účtu

- Stripe dnes označuje typy Standard/Express/Custom za **legacy**; pro nové platformy doporučuje **Accounts v2 / „controller properties“**, kde se konfigurace (kdo dělá onboarding, kdo nese ztráty, jaký dashboard) nastavuje jednotlivě. Express s Accounts v1 je stále podporován (changelog 11/2026).
- **Doporučení pro Kámoše: konfigurace odpovídající Express** – Stripe-hosted onboarding a KYC, lehký Express Dashboard pro poskytovatele, **destination charges nebo separate charges & transfers**, platforma řídí načasování výplat (nutné pro „úschovu“ do skončení schůzky a reklamační lhůty).
- **Custom** jen pokud chceme plně white-label UI – výrazně vyšší vývoj, platforma sama komunikuje s poskytovateli a nese i aktualizace compliance požadavků. Pro tým 3–4 lidí nevhodné.
- U Express i Custom **odpovídá platforma za podvody, spory (chargebacky) a záporné zůstatky** → nutné rezervy a pravidla pro storno/reklamace.

| | Express | Custom |
|---|---|---|
| Náročnost integrace | Nízká | Výrazně vyšší |
| Onboarding / KYC | Stripe | Platforma nebo Stripe |
| Dashboard poskytovatele | Express Dashboard | žádný (vlastní) |
| Odpovědnost za spory/ztráty | Platforma | Platforma |
| Automatické nové compliance požadavky | Ano | Ne |
| CZ, SK dostupné | Ano | Ano |

Zdroje: https://docs.stripe.com/connect/accounts?locale=en-GB ; https://docs.stripe.com/connect/migrate-to-controller-properties ; https://docs.stripe.com/changelog/endive/2026-11-18/express-accounts-v1-stripe-owned-pricing-negative-balance-liability

### 3.2 Aktuální poplatky Stripe (CZ/EU, stav 12/2026)

**Platby kartou (ceník pro ČR):**
- Standardní karty EHP: **1,5 % + 6,50 Kč**
- Prémiové karty EHP: **2,8 % + 6,50 Kč**
- Karty UK: **2,5 % + 6,50 Kč**
- Mezinárodní karty: **3,15 % + 6,50 Kč**, + 2 % při konverzi měny
- Instant Payouts: 1 % (min. 10 Kč); standardní výplaty zdarma

**Connect (EUR ceník):**
- „Stripe handles pricing“: poplatky platí poskytovatelé, platforma nic – nevhodné pro tržiště, kde chceme vlastní ceny a strhávat provizi.
- **„You handle pricing“ (doporučeno pro tržiště): 2 € za aktivní účet/měsíc** (aktivní = v měsíci mu šla výplata) **+ 0,25 % + 0,10 € za výplatu**; Instant Payouts 1 %; cross-border payouts od 0,25 %.
- **Příklad:** schůzka 2 h × 400 Kč = 800 Kč + servisní poplatek → Stripe cca 1,5 % + 6,50 Kč ≈ 18,50 Kč, výplata 0,25 % + ~2,50 Kč; měsíčně 2 € (~50 Kč) za každého aktivního poskytovatele. Pro malé částky je fixní složka citelná → zvážit **minimální cenu rezervace** a seskupování výplat (týdně).
- **Stripe Identity** (ověření dokladu + selfie) se účtuje zvlášť [OVĚŘIT aktuální cenu].

Zdroje: https://stripe.com/en-cz/payments/pricing ; https://stripe.com/ee/connect/pricing ; https://stripe.com/en-us/connect/pricing

### 3.3 Alternativy

| | **Stripe Connect** | **Adyen for Platforms** | **Mangopay** |
|---|---|---|---|
| Licence | Stripe Payments Europe (IE) | Adyen N.V. (banka, NL) | E-money institution (CSSF, Lucembursko) |
| Pro startup | Výborné, self-service, bez minima | Spíše pro vyšší objemy; **minimální měsíční faktura** dle odvětví, prodej přes sales tým | Zaměřeno čistě na tržiště; **platformní poplatek od 249 €/měs.**, karty od 1,4 % + 0,25 €, výplaty od 0,20 € (ceník již neveřejný) |
| Úschova | Zadržení výplat řízené platformou | Ano (balance platform) | **Neomezená úschova ve wallet** – nejbližší „escrow“ |
| Měny | 135+ | široké | cca 15 měn |
| Hodnocení | **Doporučeno pro MVP** | Pozdější fáze při velkém objemu | Záloha, pokud Stripe odmítne „companion“ model |

Zdroje: https://sharetribe.com/academy/marketplace-payments/adyen-for-platforms-overview ; https://docs.adyen.com/marketplaces/compliance-financial-products/pricing-and-eligibility ; https://www.sharetribe.com/academy/marketplace-payments/mangopay-overview

### 3.4 Úschova peněz a licence platební instituce

- Pokud platforma **přijímá peníze od zákazníka na svůj účet a pak je posílá poskytovateli**, poskytuje platební službu (převod peněz) a potřebuje **licenci platební instituce (ČNB)** nebo musí spadat pod výjimku.
- **Výjimka obchodního zástupce (PSD2 čl. 3 písm. b):** dle výkladu EBA (2019) se na platformy jednající **za obě strany** (kupujícího i prodávajícího) zpravidla nevztahuje. **PSD3/PSR** výjimku dále zužuje: zástupce musí mít skutečný prostor vyjednávat nebo uzavírat transakce za jednu stranu; preambule výslovně uvádí, že e-commerce platformy jednající za obě strany obchodními zástupci nejsou.
- **Stav PSD3/PSR (12/2026):** politická dohoda 27. 11. 2025; Rada přijala postoj v 1. čtení 29. 10. 2026; výbor ECON doporučil schválení 1. 12. 2026; **plenární hlasování EP plánováno na 14.–15. 12. 2026**; vyhlášení v Úř. věst. cca 12/2026–Q1 2027; PSR se použije **21 měsíců po vstupu v platnost** (cca konec 2028 – začátek 2029).
- **Závěr pro Kámoše:** **nespoléhat na výjimku**. Model, kdy peníze přijímá, drží a vyplácí výhradně **licencovaný PSP (Stripe)** v rámci Connect a platforma má jen pokyn k výplatě, je standardní cestou, jak licenci nepotřebovat. V podmínkách nepoužívat slovo „úschova/escrow“ ve smyslu, že peníze drží Kámoš – spíš „platba je uhrazena přes Stripe a poskytovateli vyplacena po skončení schůzky“. **[OVĚŘIT u advokáta specializovaného na platební styk; případně dotaz na ČNB]**
- Pozor na **dobu zadržení výplat** u Stripe (limity pro držení prostředků na connected accounts) a na **7denní platnost autorizace** karty (spec s tím počítá).

Zdroje: https://stripe.com/en-be/guides/what-platforms-and-marketplaces-can-expect-from-psd3 ; https://www.fintechweekly.com/magazine/articles/psd3-psr-final-vote-fraud-liability-timeline-2026 ; https://psd3changes.com/ ; https://www.dlapiper.com/en/insights/publications/2026/03/psd3-and-psr ; https://www.simmons-simmons.com/en/publications/cmanzeyn1009cvch0q9u61uva/relevant-exclusions-under-the-psd3-psr

### 3.5 DPH z provize (a OSS)

- **Zásadní rozhodnutí: model zprostředkovatele, ne komisionáře.** Pokud Kámoš jedná **vlastním jménem na cizí účet** (komisionář), je podle DPH považován za toho, kdo službu sám poskytl → **DPH z celé ceny schůzky**. Pokud jedná **jménem poskytovatele** (zprostředkovatel), platí DPH jen z provize/servisního poplatku. Podmínky, faktury a UI musí jasně říkat, že smlouvu o aktivitě uzavírá zákazník přímo s poskytovatelem. [OVĚŘIT u daňového poradce]
- **Místo plnění:**
  - Servisní poplatek účtovaný **zákazníkovi – spotřebiteli**: u zprostředkování pro nepodnikatele je místem plnění **místo plnění zprostředkovaného plnění**; to je u obecné služby poskytovatele (nepodnikatel/B2C) jeho sídlo/bydliště, u kulturních/zábavních/sportovních akcí místo konání. Pro pilot v Praze → **DPH ČR**. Při expanzi (např. schůzky na Slovensku se SK poskytovatelem) → DPH SK → **OSS (režim Unie)** v ČR.
  - Provize účtovaná **poskytovateli**: pokud je poskytovatel osobou povinnou k dani (živnostník, i neplátce) → B2B, místo plnění u příjemce (u zahraničního poskytovatele reverse charge); pokud nepodnikatel → B2C, místo plnění dle sídla Kámoše.
  - Otázka, zda poplatek není **elektronicky poskytovaná služba** (pak B2C dle bydliště zákazníka) – u zprostředkování s lidským prvkem spíš ne, ale **[OVĚŘIT]**.
- **Registrace k DPH v ČR:** od 2025 hranice obratu **2 mil. Kč** (okamžitě při překročení 2 536 500 Kč); pro OSS je registrace nutná → doporučujeme **dobrovolnou registraci** před fází 2 (i kvůli odpočtům).
- **ViDA (VAT in the Digital Age):** režim „deemed supplier“ pro platformy se týká jen krátkodobého ubytování a osobní dopravy → na Kámoše se nevztahuje.
- Spec počítá s „DPH podle země zákazníka“ – to **není správně obecně**; řídí se výše uvedenými pravidly. Doporučeno **Stripe Tax** nebo účetní engine s pravidly pro zprostředkování.

Zdroje: https://www.dauc.cz/clanky/6417/misto-plneni-u-jednotlivych-druhu-sluzeb ; https://www.businessinfo.cz/navody/uplatnovani-dph-pri-poskytovani-sluzeb/ ; https://financnisprava.gov.cz/cs/financni-sprava/novinky/novinky-2025/informace-ke-zmenam-v-platcovstvi-dph-2025 ; https://stripe.com/en-de/guides/understanding-the-tax-obligations-of-marketplaces-in-the-eu

---

## 4. Fáze 3 – nezletilí 13–17

### 4.1 Věk digitálního souhlasu (čl. 8 GDPR)

| Země | Věk | Právní základ |
|---|---|---|
| **ČR** | **15 let** | § 7 zákona č. 110/2019 Sb. o zpracování osobních údajů |
| **SK** | **16 let** (výchozí hranice GDPR, SK ji nesnížila) | čl. 8 GDPR; zákon č. 18/2018 Z. z. |

- Hranice se uplatní **jen tam, kde je právním titulem souhlas** (čl. 6/1/a). Základní služba může stát na smlouvě, ale u nezletilých je sporná jejich smluvní způsobilost (§ 31 OZ – právní jednání přiměřená vyspělosti) → **[OVĚŘIT]**; prakticky počítat se souhlasem rodiče pod 15 (CZ) / 16 (SK) a s ověřením rodičovské odpovědnosti.
- **Pozor na nesoulad se specifikací:** spec uvádí „hranici 13 let“ a souhlas rodiče „pod hranicí země“ – pro SK to znamená souhlas rodiče pro všechny 13–15leté.

Zdroje: https://www.podnikajte.sk/zakonne-povinnosti-podnikatela/rodicovsky-suhlas-udaje-gdpr ; https://muj-pravnik.cz/zakony/zakon-o-zpracovani-osobnich-udaju/ ; https://commission.europa.eu/law/law-topic/data-protection/rules-business-and-organisations/legal-grounds-processing-data/are-there-any-specific-safeguards-data-about-children_sk

### 4.2 DSA čl. 28 a Guidelines Komise (14. 7. 2025)

- Čl. 28 ukládá platformám přístupným nezletilým zajistit **vysokou úroveň soukromí, bezpečnosti a ochrany** a zakazuje **reklamu založenou na profilování** u nezletilých.
- **Guidelines** (14. 7. 2025): účty nezletilých **soukromé ve výchozím stavu**, ochrana před kontaktem cizích osob, možnost blokovat/ztlumit kohokoli, nepřidávat do skupin bez souhlasu, zákaz stahování/screenshotů obsahu nezletilých, doporučovací systémy upřednostňující explicitní signály, **age assurance** – ověření věku (verification) tam, kde je obsah 18+ nebo národní minimální věk; odhad věku (estimation) tam, kde podmínky stanoví minimální věk pod 18 z důvodu rizik. Referencí je EU aplikace pro ověření věku / EUDI peněženka.
- **Mikro a malé podniky jsou z guidelines (i z čl. 28) vyňaty** (čl. 19 DSA) – ale Kámoš, který chce provozovat **seznamování nezletilých s neznámými lidmi**, by je měl plnit tak jako tak; jsou také měřítkem „náležité péče“ při případném incidentu.
- **Oddělení věkových prostorů** ve spec odpovídá guidelines; je nutné i ověření dospělých **(aby dospělý nemohl vstoupit do prostoru 13–17)** – to je nejtěžší část.

Zdroje: https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-protection-minors ; https://digital-strategy.ec.europa.eu/en/news/commission-presents-guidelines-and-age-verification-app-prototype-safer-online-space-children ; https://www.taylorwessing.com/en/insights-and-events/insights/2025/07/rd-european-commission-guidelines-on-protection-of-minors-under-the-digital-services-act

### 4.3 Nové: návrh EU KIDS Act (COM(2026) 681, 17. 9. 2026)

- Rozsah: **sociální sítě**, video platformy, AI companions, chatboty, hry, obchody s aplikacemi; preambule zdůrazňuje služby, kde nezletilí **komunikují s neznámými uživateli** → Kámoš 13–17 by téměř jistě spadal pod „social networking service“.
- **Pod 15 let žádný samostatný účet**; 13–15 jen **účet založený a vlastněný zákonným zástupcem** s omezenými funkcemi; pod 13 přístup omezen.
- **Sebedeklarace věku nestačí**; členské státy musí nabídnout alespoň jedno řešení ověření věku.
- **Mikro a malé podniky nejsou vyňaty.**
- Je to **návrh** – čeká ho legislativní proces (přijetí před 2027 nepravděpodobné), parametry (hranice 15/16) se mohou změnit. V ČR se navíc diskutuje národní zákaz sociálních sítí do 15 let (vláda, 2026, bez návrhu zákona) [OVĚŘIT].
- **Dopad:** design fáze 3 by měl počítat s **minimálním věkem 15** pro samostatný účet a s „rodičovským“ účtem pro 13–14, případně fázi 3 odložit do přijetí KIDS Actu.

Zdroje: https://ec.europa.eu/newsroom/repository/document/2026-38/Proposal_for_EU_KIDS_Act__EU_Keeping_Internet_Digital_Spaces_Accountable_and_Trustworthy_wh7RxWPSibRG6UlfmCMgsZvcEgc_132530.pdf ; https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A52026SC0681 ; https://www.revera.legal/en/news-and-analytical-materials/eu-kids-act-european-commission-set-to-propose-limits-on-minors-access-to-social-media-ai-companions-and-games/ ; https://www.expats.cz/czech-news/article/czechia-may-ban-social-media-for-children-under-15-as-soon-as-this-year

### 4.4 UK Online Safety Act

- Vztahuje se na user-to-user služby **bez ohledu na sídlo, pokud cílí na uživatele z UK** (nebo mají významný počet UK uživatelů); **bez výjimky pro malé služby**.
- Povinnosti k nelegálnímu obsahu od **17. 3. 2025** (posouzení rizik, i u služby jen pro dospělé); povinnosti k ochraně dětí od **25. 7. 2025** (posouzení přístupu dětí, posouzení rizik pro děti, opatření z Codes; u nejrizikovějších služeb **„highly effective age assurance“**).
- Pokuty až **18 mil. GBP nebo 10 % celosvětového obratu**, odpovědnost vedoucích osob; Ofcom aktivně vymáhá (pokuty 2025–2026).
- **Doporučení:** do UK nevstupovat (geoblokace + podmínky vylučující UK) až do provedení posouzení rizik; služba „seznam se s cizími lidmi + chat + poloha“ je z pohledu Ofcom vysoce riziková (grooming).

Zdroje: https://www.gov.uk/government/collections/online-safety-act ; https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/age-assurance ; https://www.dlapiper.com/en/insights/publications/2025/10/online-safety-act ; https://www.whitecase.com/insight-alert/uk-online-safety-act-protection-children-codes-come-force

### 4.5 Další povinnosti fáze 3

- Nová / rozšířená **DPIA** (biometrie pro odhad věku, děti) – před spuštěním.
- PhotoDNA / CSAM: hlášení v EU (Policie ČR, NCMEC pro US služby), přechodné nařízení EU o dobrovolné detekci CSAM a návrh CSAR [OVĚŘIT stav].
- Zákaz profilované reklamy nezletilým (DSA čl. 28 odst. 2), zákaz marketingu dětem bez souhlasu.
- Podmínky srozumitelné pro děti (DSA čl. 14 odst. 3).

---

## 5. Doporučení názvu placené služby a formulace podmínek

### 5.1 Název

**Vyhnout se:** „escort“, „doprovod“ (v reklamách často eufemismus), „společnice/společník“ (v CZ inzerci typický eufemismus pro sexuální služby a navíc přímo v textu živnosti „hostesky, společnice“), „rande“, „pronájem kámoše / rent a friend“ (pronájem lidí), „**na hodinu**“ (asociace „pokoj na hodinu“), „girlfriend/boyfriend“, „VIP“, „diskrétní“.

**Doporučené varianty (seřazeno):**
1. **„Parťák na aktivitu“** – zdůrazňuje činnost, ne osobu; EN „Activity Buddy“.
2. **„Kámoš na čas“** – drží značku; v textech vždy doplnit „na společnou aktivitu“.
3. „Kámoš na výlet / na akci“ – jednoznačné, ale užší.

**Doporučení:** značka „Kámoš na čas“ + claim „Najdi si parťáka na procházku, kino nebo konverzaci“; v podmínkách právní pojem **„služba společné volnočasové aktivity“**. V anglickém rozhraní „Companion“ jen ve spojení „Activity companion“.

### 5.2 Návrh formulací do podmínek (k úpravě právníkem)

> **Čl. X – Povaha služby Kámoš na čas**
> X.1 Kámoš na čas je platforma, která zprostředkovává **společné volnočasové aktivity ve veřejném prostoru** mezi zákazníkem a poskytovatelem. Smlouvu o aktivitě uzavírá zákazník **přímo s poskytovatelem**; provozovatel není stranou této smlouvy a jedná jménem poskytovatele jako zprostředkovatel.
> X.2 Povolené jsou pouze aktivity uvedené v katalogu aktivit (příloha) a pouze na **veřejně přístupných místech**. Schůzky v bytech, hotelových pokojích, ubytovacích zařízeních, vozidlech a jiných soukromých prostorech jsou zakázány.

> **Čl. Y – Zakázané jednání**
> Y.1 Je **přísně zakázáno** nabízet, poptávat, sjednávat nebo poskytovat jakékoli **sexuální, erotické nebo intimní služby**, a to i nepřímo, v náznacích, kódovaným jazykem nebo jako „bonus“, a dále fyzický kontakt nad rámec běžného společenského pozdravu.
> Y.2 Je zakázáno: sjednávat nebo platit za aktivity mimo platformu; vyměňovat si kontaktní údaje před potvrzením rezervace; žádat nebo nabízet romantický vztah; požadovat konzumaci alkoholu či jiných návykových látek; fotografovat druhou stranu bez souhlasu.
> Y.3 Porušení vede k **okamžitému a trvalému zrušení účtu** obou zúčastněných, propadnutí nevyplacených částek v rozsahu škody, a v případě podezření na trestný čin (zejm. kuplířství, obchodování s lidmi) **předání informací orgánům činným v trestním řízení** (čl. 18 DSA).
> Y.4 Provozovatel je oprávněn automatizovaně i ručně kontrolovat profily a zprávy související s rezervací za účelem odhalení zakázaného jednání; podrobnosti jsou v Zásadách ochrany osobních údajů.

> **Čl. Z – Poskytovatel**
> Z.1 Poskytovatel je **samostatně podnikající osoba** (u poskytovatelů z ČR s platným živnostenským oprávněním), sám určuje své ceny, dostupnost, nabízené aktivity a může rezervaci bez udání důvodu odmítnout. Není zaměstnancem ani zástupcem provozovatele.
> Z.2 Poskytovatel odpovídá za plnění svých daňových a odvodových povinností; bere na vědomí, že provozovatel je povinen hlásit údaje o jeho příjmech správci daně (DAC7).

Pro poskytovatele navíc samostatný **Kodex poskytovatele** (oblečení „jako na běžnou schůzku s přáteli“, žádné sugestivní fotky, check-in povinný, postup při nevhodném chování zákazníka, SOS).

---

## 6. Otevřené otázky

### 6.1 Pro Pavla (produktová/obchodní rozhodnutí)

1. **Kdy a jakou firmu založíte**, kdo budou společníci a zda bude investor (vliv na status mikro/malého podniku a výjimky DSA/EAA)?
2. Souhlasíte s **povinným IČO** pro poskytovatele v CZ (méně poskytovatelů, nižší riziko), nebo chcete pustit i „příležitostné“ kámoše?
3. Jaký **katalog aktivit** je povolený v pilotu, a jsou zakázané večerní/noční schůzky a alkohol?
4. Vyžadujeme **ověření identity i od zákazníků** (ne jen poskytovatelů)? Doporučujeme ano.
5. **Model příjmu:** provize od poskytovatele, servisní poplatek od zákazníka, nebo obojí? (Ovlivňuje DPH i komunikaci ceny.)
6. Akceptujete **minimální věk 15** (místo 13) pro fázi 3 kvůli EU KIDS Act a SK hranici 16? Nebo fázi 3 odložit?
7. Plánujete do 2 let **UK nebo USA**? (OSA / státní zákony – bez nich lze vše jednodušeji geoblokovat.)
8. Rozpočet na **externího DPO**, advokáta, daňového poradce a pojištění?
9. Kdo bude dělat **24/7 moderaci** a SOS eskalaci ve fázi 2 (nutné pro bezpečnost i čl. 18 DSA)?
10. Je pro vás přijatelný **fallback model RentAFriend** (členství, bez zprostředkování plateb), pokud Stripe odmítne?

### 6.2 Pro právníka / daňového poradce

1. **Trestní riziko (kuplířství § 189 TZ / SK § 367)** pro platformu s provizí – jaká opatření stačí k vyloučení úmyslu a jaké vnitřní postupy (oznamování, uchovávání důkazů) doporučuje?
2. **Rejstřík trestů poskytovatelů** – je podle čl. 10 GDPR a českého práva možné ho vyžadovat/zpracovat? Jak alternativně?
3. Je pro fázi 1 **DPO povinný** (rozsah „velkého rozsahu“ při 10 000 uživatelích)? Postačí DPIA ve zjednodušené formě?
4. Spadá fáze 1 (bezplatná, s chatem) pod **EAA / zákon 424/2023 Sb.**? Platí výjimka pro mikropodnik?
5. **Kvalifikace poskytovatele bez IČO** – živnost, příležitostná činnost, spotřebitelská ochrana zákazníka vůči „nepodnikateli“.
6. **Směrnice o platformové práci** – stav transpozice v ČR/SK a které prvky produktu (hodnocení, deaktivace, storno sankce) by mohly založit domněnku zaměstnání.
7. **Platební styk:** potvrdit, že model Stripe Connect (destination charges / separate charges & transfers, zadržení výplaty do konce reklamační lhůty) nevyžaduje licenci ČNB ani podle PSD3/PSR; jak formulovat „úschovu“.
8. **DPH:** zprostředkovatel vs. komisionář; místo plnění u servisního poplatku (B2C zprostředkování vs. elektronická služba); potřeba OSS; fakturace jménem poskytovatele (self-billing).
9. **DAC7:** platí de minimis výjimka pro osobní služby? Jaké údaje sbírat při onboardingu a jak je sladit se Stripe KYC?
10. **Stav zákona o digitální ekonomice** (Senát, účinnost) a slovenské adaptace DSA; co z toho platí pro Kámoše hned při spuštění.
11. **Spotřebitelské právo:** vyloučení práva na odstoupení (§ 1837 j) OZ) u rezervací; storno podmínky a sankce vůči spotřebiteli; odpovědnost platformy za škodu při schůzce.
12. **Fáze 3:** právní titul pro zpracování údajů 13–17letých (smlouva vs. souhlas), ověření rodičovské odpovědnosti, dopad EU KIDS Act a případného českého zákazu sociálních sítí do 15 let.
13. **Rozhodné právo a soud** v podmínkách pro celosvětový provoz; potřebné lokální verze pro SK.

---

## Příloha – hlavní zdroje

- DSA čl. 19: https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-19/
- Komise – Guidelines ochrany nezletilých (7/2025): https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-protection-minors
- EU KIDS Act návrh: https://ec.europa.eu/newsroom/repository/document/2026-38/Proposal_for_EU_KIDS_Act__EU_Keeping_Internet_Digital_Spaces_Accountable_and_Trustworthy_wh7RxWPSibRG6UlfmCMgsZvcEgc_132530.pdf
- Zákon o digitální ekonomice: https://www.sedlakovalegal.cz/zakon-o-digitalni-ekonomice
- ÚOOÚ / EDPB – DPIA: https://edpb.europa.eu/system/files/2023-03/cz_art35-5_gdpr_list_final.pdf
- Cookies ČR: https://insightplus.bakermckenzie.com/bm/data-technology/czech-republic-changes-to-the-electronic-communications-act-new-rules-relating-to-cookies-and-telemarketing-effective-as-of-1-january-2022
- EAA / zákon 424/2023 Sb.: https://www.epravo.cz/top/clanky/zakon-o-pristupnosti-120042.html
- Živnost – služby osobního charakteru: https://www.businessinfo.cz/navody/poskytovani-sluzeb-osobniho-charakteru-a-pro-osobni-hygienu/
- DAC7: https://www.epravo.cz/top/clanky/dac7-aneb-nova-oznamovaci-povinnost-pro-provozovatele-platforem-115934.html
- Platform Work Directive: https://www.lexisnexis.co.uk/legal/news/commission-calls-for-implementation-of-the-platform-work-directive
- Stripe ceník CZ: https://stripe.com/en-cz/payments/pricing · Connect: https://stripe.com/ee/connect/pricing · typy účtů: https://docs.stripe.com/connect/accounts?locale=en-GB · zakázané podniky: https://stripe.com/en-gb-ca/legal/restricted-businesses
- PSD3/PSR: https://stripe.com/en-be/guides/what-platforms-and-marketplaces-can-expect-from-psd3 ; https://psd3changes.com/ ; https://www.fintechweekly.com/magazine/articles/psd3-psr-final-vote-fraud-liability-timeline-2026
- DPH místo plnění: https://www.dauc.cz/clanky/6417/misto-plneni-u-jednotlivych-druhu-sluzeb
- UK OSA: https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/age-assurance ; https://www.dlapiper.com/en/insights/publications/2025/10/online-safety-act
- Podobné služby: https://www.ajc.com/news/national/rent-home-rent-car-rent-friend-online-service-offers-platonic-friendship-price/DhG8fBBbMnG9r0tEGb2z0M ; https://www.timeout.com/tokyo/things-to-do/quick-guide-to-japans-rental-romance-agencies
