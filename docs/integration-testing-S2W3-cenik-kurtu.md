# Integrační testování FE a BE – Správce nastaví ceník kurtu

Datum: 2. 12. 2026

Prostředí: https://sport-slot.vercel.app/, Google Chrome ve Windows

Účet: přihlášený správce MANAGER, vlastník testovacího sportoviště

Testovací kurt: QA Kurt S2

Odkaz: https://sport-slot.vercel.app/venues/78b0aba1-21ac-44ac-81d0-55faaaf8ceee/courts/e44d97bd-6d77-4f1a-8eed-0d6248836af7/prices

Tester: Vladislav Diatel

## Průběh testu

### CT-01 – Načtení prázdného ceníku

Nový kurt neměl žádná pravidla. Kalendář zobrazil sedm úseků 08:00–22:00 bez ceny a formulář pro přidání pravidla.
Výsledek: PASS.

### CT-02 – Nevyplněná cena

Odeslání s prázdnou cenou zobrazilo „Vyplňte cenu za hodinu.“. Pravidlo se nepřidalo.
Výsledek: PASS.

### CT-03 – Záporná cena

Hodnota -1 byla odmítnuta zprávou „Zadejte nezápornou částku v Kč, nejvýše se dvěma desetinnými místy.“.
Výsledek: PASS.

### CT-04 – Více než dvě desetinná místa

Hodnota 100,123 byla odmítnuta stejnou validační zprávou. Pravidlo se nepřidalo.
Výsledek: PASS.

### CT-05 – Uložení pro více dní a desetinná čárka

Pro pracovní dny byl odeslán interval 08:00–22:00 a cena 450,50 Kč. Zobrazilo se potvrzení „Uloženo: Po, Út, St, Čt, Pá 08:00–22:00 za 450,5 Kč / hod.“. V kalendáři přibylo pět pravidel a zůstaly dva úseky bez ceny.
Výsledek: PASS.

### CT-06 – Překryv existujícího pravidla

Opětovný výběr pracovních dní se stejným intervalem zobrazil upozornění na překryv s Po–Pá 08:00–22:00. Duplicitní pravidla se nepřidala.
Výsledek: PASS.

### CT-07 – Nulová cena

Pro víkend byl uložen interval 08:00–22:00 za 0 Kč. Kalendář zobrazil dvě další pravidla a text „Celá otevírací doba má cenu“.
Výsledek: PASS.

### CT-08 – Žádný vybraný den

Po zaplnění kalendáře nezůstal vybraný žádný den. Odeslání zobrazilo „Vyberte alespoň jeden den.“.
Výsledek: PASS.

### CT-09 – Zpětné načtení po aktualizaci stránky

Po obnovení stránky se znovu načetlo pět pravidel za 450,5 Kč a dvě pravidla za 0 Kč. Kalendář byl stále kompletně pokrytý. Výsledek tedy nezůstal pouze v lokálním stavu formuláře.
Výsledek: PASS.

### CT-10 – Nepřihlášený návštěvník

Stejná URL byla otevřena v oddělené nepřihlášené relaci. Stránka vyžadovala přihlášení správce a formulář pro zápis nebyl dostupný.
Výsledek: PASS.

## Automatické ověření

Lokální npm test na main ca79eb22b0be99fbcccbd774c98163cdcec3439b prošlo: celkem 319 testů. K ceníku patří 6 testů CourtPricing, 9 testů priceRules a 14 testů endpointů priceRule. Kontrolují mimo jiné také navazující intervaly, neplatné časy, cizího správce a hráče bez role MANAGER. Tyto případy nejsou vydávány za ruční test se skutečnými dalšími účty.

Soubory:
- frontend/test/CourtPricing.test.tsx
- frontend/test/priceRules.test.ts
- services/venue-service/test/priceRule.test.js

## Závěr

V deseti provedených scénářích na nasazeném webu nebyla nalezena chyba. Zápis a opětovné načtení dat byly ověřeny přes rozhraní aplikace. Backendové automatické testy používají podstavenou databázi; samostatná sada test:e2e proti PostgreSQL nebyla spuštěna. Přesná revize nasazeného webu nebyla zjištěna.

Testovací pravidla zůstala u QA Kurt S2. Pozdější test úpravy sportoviště změnil jeho otevírací dobu na Po–Pá 07:00–22:00 a So–Ne 09:00–20:00; tento stav tedy nemusí odpovídat původnímu úplnému pokrytí ceníkem.
