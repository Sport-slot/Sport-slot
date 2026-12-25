# Integrační testování FE a BE – S3W2

**Projekt:** SportSlot  
**Sprint:** S3W2 (termín 20. 12. 2026)  
**Testoval:** Nazarii Matskiv  
**Prostředí:** nasazená aplikace (https://sport-slot.vercel.app, backend `sport-slot-api.onrender.com`, databáze Postgres)  
**Datum testování:** 20. 12. 2026

## 1. Rozsah

Ověření spolupráce frontendu, API gateway, služeb a databáze u dvou funkcí:

1. Návštěvník zobrazí hodnocení sportoviště (`review/listByVenue`).
2. Administrátor schválí správce (`managerRequest/list`, `approve`, `reject`).

Testování bylo ruční. Část 2 (hodnocení) byla jen čtecí; v části 3 (správce) byla vytvořena jedna testovací žádost z druhého testovacího účtu a schválena. Výsledek každého kroku je OK / NOK / neověřeno.

## 2. Návštěvník zobrazí hodnocení sportoviště

Role: návštěvník (endpoint je veřejný). API bylo voláno bez přihlašovacího tokenu.

| # | Krok | Očekávaný výsledek | Skutečný výsledek | OK/NOK |
| --- | --- | --- | --- | --- |
| 1 | Otevřít detail sportoviště (Sportcentrum, Praha) | Zobrazí se průměrné hodnocení a recenze | Detail ukazuje kurty, volné termíny, otevírací dobu a mapu; hodnocení ani průměr se nezobrazují. Stránka `review/listByVenue` vůbec nevolá | NOK (frontend zobrazení hodnocení není implementován) |
| 2 | `GET /api/review/listByVenue?venueId=<platné UUID>` | Odpověď 200 s `itemList`, `pageInfo`, `uuAppErrorMap` | 200, `itemList: []`, `pageInfo: { pageIndex: 0, pageSize: 5, total: 0 }`, `uuAppErrorMap: {}` | OK |
| 3 | Totéž pro dalších 9 sportovišť | Bez chyby | U všech 200, `total: 0` | OK |
| 4 | `venueId=abc` (neplatné UUID) | 400 `invalidDtoIn` | 400, `review/listByVenue/invalidDtoIn`, „venueId musí být platné UUID.“ | OK |
| 5 | Bez parametru `venueId` | 400 | 400 | OK |
| 6 | `pageSize=500` (mimo rozsah 1–100) | 400 | 400 | OK |
| 7 | Zobrazení neprázdného seznamu hodnocení | Seznam hodnocení seřazený podle data | Neověřeno: žádné sportoviště zatím nemá hodnocení (`total: 0` u všech 10 ověřených) | neověřeno |

## 3. Administrátor schválí správce

Role: `ADMIN`, stránka `/admin/managerRequests`.

| # | Krok | Očekávaný výsledek | Skutečný výsledek | OK/NOK |
| --- | --- | --- | --- | --- |
| 1 | Otevřít stránku jako administrátor | Přehled žádostí se záložkami Čekající, Schválené, Zamítnuté | Stránka „Žádosti o roli správce“ se zobrazí se všemi třemi záložkami | OK |
| 2 | Záložka Čekající bez čekajících žádostí | Prázdný stav | „Žádné čekající žádosti“ | OK |
| 3 | Záložka Schválené | Seznam vyřízených žádostí s daty | Dvě žádosti (podáno a vyřízeno 20. 11. a 22. 11. 2026, s poznámkou žadatele) | OK |
| 4 | Podat žádost jako hráč (frontend formulář chybí, volání API `POST /api/managerRequest/create` z testovacího účtu) | Žádost vznikne ve stavu `PENDING` | 200, `status: "PENDING"`, `message: "test S3W2"` | OK |
| 5 | Záložka Čekající | Nová žádost je v seznamu se jménem, e-mailem, datem a poznámkou žadatele | Žádost zobrazena (jméno, e-mail, „Podáno 20. 12. 2026 17:42“, poznámka „test S3W2“), tlačítka Schválit a Zamítnout | OK |
| 6 | Kliknout na Schválit | Potvrzovací dialog | Dialog „Schválit žádost o roli správce?“ s textem „Uživatel získá roli správce a bude moci zakládat a spravovat sportoviště. Novou roli uvidí po dalším přihlášení.“ | OK |
| 7 | Potvrdit schválení | Zpráva o úspěchu, žádost zmizí z Čekající | „… je nově správce. Novou roli uvidí po dalším přihlášení.“ a „Žádné čekající žádosti“ | OK |
| 8 | Záložka Schválené | Žádost je zde s časem vyřízení | Žádost přidána (Podáno i Vyřízeno 20. 12. 2026 17:42) | OK |
| 9 | Audit log | Nový záznam o schválení | Záznam 20. 12. 2026 17:42:47, akce „Schválení žádosti správce“ (`managerRequest/approve`), objekt „Žádost správce“ `262795fd…` (shoduje se s ID žádosti), uživatel `94eb1d3e…` (administrátor) | OK |
| 10 | Starší záznam v audit logu | Záznam o dřívějším schválení | Přítomen starší záznam ve formátu `MANAGER_APPROVED` / `manager_request` | OK |
| 11 | Žadatel obnoví stránku | Má roli `MANAGER` a vidí správu sportovišť | V menu profilu jsou role „Hráč“ a „Správce“ a nové položky „Moje sportoviště“ a „Přidat sportoviště“ (role se zobrazila už po obnovení stránky, bez odhlášení; funkčnost správcovských endpointů s novým tokenem nebyla testována) | OK |
| 12 | Čekající žádost druhého žadatele, kliknout na Zamítnout | Potvrzovací dialog | Dialog „Zamítnout žádost o roli správce?“ s textem „Uživatel roli správce nezíská. O roli může požádat znovu.“ | OK |
| 13 | Potvrdit zamítnutí | Zpráva o úspěchu, žádost zmizí z Čekající | „Žádost uživatele suf byla zamítnuta.“ a „Žádné čekající žádosti“ | OK |
| 14 | Záložka Zamítnuté | Žádost je zde s časem vyřízení | Žádost přidána (Podáno i Vyřízeno 20. 12. 2026 17:47), vedle staršího záznamu z 20. 11. 2026 | OK |
| 15 | Audit log po zamítnutí | Záznam o zamítnutí (jako u schválení) | Žádný nový záznam: nejnovější záznam je stále schválení z 17:42:47. Kód zapisuje audit jen při schválení | viz zjištění 4 |

## 4. Zjištění

1. **Zobrazení hodnocení u sportoviště chybí ve frontendu.** Backend `review/listByVenue` funguje a validuje vstup, ale detail sportoviště hodnocení ani průměr neukazuje. V S3W1 pro to nebyl ani frontendový úkol.
2. **Chybí formulář pro podání žádosti o roli správce.** `managerRequest/create` existuje jen v API, frontend ho nevolá, takže žádost nelze vytvořit z uživatelského rozhraní. Administrátor může žádosti jen vyřizovat.
3. **Chybí testovací data.** V databázi nejsou žádná hodnocení, proto nelze ověřit neprázdné zobrazení. Pro schválení správce byla žádost vytvořena přímo přes API.
4. **Zamítnutí žádosti se nezapisuje do audit logu.** `managerRequest/approve` zapisuje záznam, ale `managerRequest/reject` ne. V `docs/api.md` to u `reject` není výslovně uvedeno. Doporučuji ujasnit, zda je to záměr (zamítnutí nemění role), nebo doplnit audit také pro zamítnutí.

## 5. Závěr

Backend obou funkcí odpovídá dokumentaci (správné stavové kódy, validace, formát odpovědí). Schválení i zamítnutí správce funguje napříč frontendem, gateway, službou a databází; schválení se zapisuje do audit logu, zamítnutí ne (zjištění 4). Zobrazení hodnocení ve frontendu není implementováno. Neověřeno zůstává použití správcovských funkcí novým správcem a neprázdný seznam hodnocení; doporučuji tyto kroky po vytvoření testovacích dat zopakovat.
