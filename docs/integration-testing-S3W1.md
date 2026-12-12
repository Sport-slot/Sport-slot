# Integrační testování FE a BE – S3W1

**Projekt:** SportSlot  
**Sprint:** S3W1 (termín 6. 12. 2026)  
**Testoval:** Nazarii Matskiv  
**Prostředí:** nasazená aplikace (https://sport-slot.vercel.app, backend na Render, databáze Postgres)  
**Datum testování:** 6. 12. 2026

## 1. Rozsah

Ověření, že frontend, API gateway, služby a databáze spolupracují při dvou funkcích:

1. Hráč zruší rezervaci (`reservation/cancel`).
2. Administrátor prohlíží audit log (`audit/list`).

Testování bylo ruční, podle scénářů níže. Výsledek každého kroku je OK / NOK.

## 2. Hráč zruší rezervaci

Role: `PLAYER`. Použitá rezervace: Beach Park Poruba, Beach 1, 8. 12. 2026 19:00–21:00 (900 Kč).

| # | Krok | Očekávaný výsledek | Skutečný výsledek | OK/NOK |
| --- | --- | --- | --- | --- |
| 1 | Vytvořit rezervaci na termín za více než 24 h | Rezervace se vytvoří | Rezervace vytvořena | OK |
| 2 | Otevřít Moje rezervace → Nadcházející | Rezervace je v seznamu a má tlačítko „Zrušit rezervaci“ | Rezervace je v seznamu, tlačítko je dostupné | OK |
| 3 | Kliknout na „Zrušit rezervaci“ | Dialog „Zrušit rezervaci?“ s údaji o rezervaci | Dialog se zobrazí | OK |
| 4 | Zvolit „Ponechat“ | Dialog se zavře, rezervace zůstane beze změny | Dialog se zavřel, rezervace beze změny | OK |
| 5 | Znovu otevřít dialog a potvrdit zrušení | „Rezervace byla zrušena.“, štítek „Zrušeno“, tlačítko zmizí | Zobrazeno „Rezervace byla zrušena.“, štítek „Zrušeno“, tlačítko zmizelo | OK |
| 6 | Obnovit stránku | Rezervace zůstává se stavem Zrušeno | Stav Zrušeno zůstal zachován | OK |
| 7 | Otevřít volné termíny kurtu | Zrušený termín je znovu volný | Termín byl volný; po nové rezervaci se zobrazil jako obsazený (ověřeno i z nové stránky) | OK |
| 8 | Rezervace se začátkem za méně než 24 h | Zrušení není možné, hráč vidí důvod | Zobrazen text „Zrušit lze nejpozději 24 h před začátkem.“, tlačítko je viditelné, ale neaktivní (šedé) | OK (viz zjištění 1) |
| 9 | Audit log (administrátor) | Je zde záznam `reservation/cancel` | Záznam `reservation/cancel` ze 6. 12. 2026 18:49:57 je přítomen; detail obsahuje `startAt`, `endAt`, `courtId`, `venueId` | OK |

Zrušené rezervace zůstávají v seznamu Nadcházející se štítkem „Zrušeno“ a nenabízejí další zrušení.

## 3. Audit log

Role: `ADMIN`, stránka `/admin/auditLog`.

| # | Krok | Očekávaný výsledek | Skutečný výsledek | OK/NOK |
| --- | --- | --- | --- | --- |
| 1 | Otevřít stránku jako administrátor | Tabulka záznamů (čas, akce, objekt, uživatel) | Zobrazeno 67 záznamů, přehledové karty (celkem, za posledních 24 h, počet uživatelů) | OK |
| 2 | Otevřít stránku bez přihlášení | Data se nezobrazí | Zobrazeno „Nejdřív se přihlaste. Audit log je dostupný jen administrátorům.“ | OK |
| 3 | Filtr „Typ akce“ + „Filtrovat“ | Zobrazí jen vybranou akci | Filtr „Zrušení rezervace“ + objekt „Rezervace“ ukázal 2 z 67 záznamů | OK |
| 4 | Filtr „Uživatel“ | Hledá podle části ID uživatele | `94eb1d3e` zúžilo výpis na 7 záznamů jednoho uživatele | OK |
| 5 | Filtr „Od“ a „Do“ | Zúží období; „od“ později než „do“ zobrazí chybu | Období 6. 12. zúžilo na 16 záznamů; „od“ 7. 12. a „do“ 6. 12. zobrazí „Datum „od“ musí být dřív nebo stejné jako „do“.“ a zachová předchozí filtr; období bez záznamů zobrazí „Filtru neodpovídají žádné záznamy.“ | OK |
| 6 | „Zrušit filtry“ | Vrátí se všechny záznamy | Zobrazeno 67 z 67 | OK |
| 7 | Stránkování | Tlačítka Předchozí/Další fungují | „Strana 1 z 2“, Předchozí je na první straně neaktivní, Další a Předchozí přepínají strany | OK |
| 8 | Provést akci a znovu načíst | Nový záznam je nahoře | Vytvoření a zrušení rezervace se zapsalo (`reservation/create`, `reservation/cancel`) | OK |
| 9 | Čas záznamů | Zobrazuje se v pražském čase | Čas záznamu (18:49:57) odpovídá času provedené akce | OK |
| 10 | Rozbalit „Detail“ | Zobrazí podrobnosti záznamu | Zobrazeny pole záznamu (např. `startAt`, `endAt`, `courtId`, `venueId`) | OK |
| 11 | Filtr „Objekt“ | Zúží záznamy podle typu objektu | Filtr „Rezervace“ i „Kurt“ zúžil výpis | OK |

## 4. Závěr

Obě funkce fungují podle očekávání napříč frontendem, gateway, službami a databází. Zrušení rezervace se správně promítá do seznamu rezervací, dostupnosti termínů i audit logu.
