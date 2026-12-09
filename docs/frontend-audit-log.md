# Audit log

Audit log slouží administrátorovi k prohlížení událostí v aplikaci. Stránka je pouze ke čtení; záznamy se zde neupravují ani nemažou.

## Přístup ke stránce

Stránka je dostupná na `/admin/auditLog` z položky **Audit log** v uživatelském menu. Vyžaduje roli `ADMIN`.

O přístup se stará `RequireRole`. Během ověřování účtu zobrazí načítání, nepřihlášenému uživateli nabídne přihlášení a uživateli bez role administrátora zobrazí `NoPermission`. Oprávnění kontroluje také backend.

## Co stránka zobrazuje

V záhlaví je nadpis, krátký popis a tlačítko **Obnovit**, které znovu načte záznamy. Pod ním jsou tři přehledové karty: **Záznamů celkem**, **Za posledních 24 h** a **Uživatelů v záznamech** (počet různých `userId`).

Tabulka má sloupce:

- **Čas** — datum a pod ním čas se sekundami, česky v pásmu `Europe/Prague`.
- **Akce** — český název akce v barevném štítku (vytvoření zeleně, úprava modře, zrušení a smazání červeně, schválení fialově) a pod ním technický kód, např. `reservation/cancel`.
- **Objekt** — český název typu objektu (Rezervace, Sportoviště, Kurt, Ceník, Žádost správce) a zkrácené ID objektu.
- **Uživatel** — zkrácené ID uživatele; pokud událost nemá `userId`, zobrazí se štítek „Systém“.
- **Detail** — u záznamu s vyplněným polem `details` tlačítko, které pod řádkem rozbalí jednotlivé položky detailu (klíč a hodnota).

Dlouhá ID se zkracují na prvních 8 znaků se třemi tečkami; celé ID je vidět po najetí myší. Akce a typy objektů bez českého názvu se zobrazí technickým kódem.

Nad tabulkou je pět filtrů:

- **Typ akce** — Výběr konkrétní akce nebo všech akcí. Nabídka vychází z načtených záznamů a ukazuje české názvy.
- **Objekt** — Výběr typu objektu nebo všech objektů.
- **Uživatel** — Hledání podle části ID uživatele, bez rozlišení velkých a malých písmen.
- **Od** — Počáteční datum období.
- **Do** — Koncové datum období.

Datumový filtr porovnává pražský den záznamu, tedy stejný den, který ukazuje tabulka, bez ohledu na časové pásmo prohlížeče.

Tlačítko **Filtrovat** použije vyplněné hodnoty a vrátí přehled na první stránku. **Zrušit filtry** vymaže celý filtr i případnou validační chybu. Pokud je datum „od“ pozdější než „do“, zobrazí se zpráva „Datum „od“ musí být dřív nebo stejné jako „do“.“ a původní filtr zůstane zachovaný.

Výsledky se zobrazují po 50 záznamech. Tlačítka **Předchozí** a **Další** jsou na začátku a konci seznamu podle potřeby zakázaná. Nad tabulkou je uveden počet vyfiltrovaných a celkem načtených záznamů, při použitém filtru s poznámkou „(filtrováno)“.

## Načítání dat a chyby

Komponenta `AuditLog` při otevření zavolá helper `getAllAuditLogs`. Ten postupně načítá stránky přes:

```http
GET /api/audit/list?pageIndex=0&pageSize=100
Authorization: Bearer <JWT>
```

Odpověď obsahuje `itemList` a `pageInfo`. Záznam má pole `id`, `userId`, `action`, `entityType`, `entityId`, `details` a `createdAt`. Backend řadí záznamy od nejnovějšího podle `createdAt`.

Helper načítá po 100 záznamech, dokud nemá všechny podle `pageInfo.total`, a záznamy deduplikuje podle `id`. Filtrování a stránkování výsledků pak probíhá v prohlížeči. Rozepsané filtry jsou uložené ve stavu `form`, použité filtry ve `filters` a aktuální stránka v `page`.

- Při načítání se zobrazí skeleton ve tvaru tabulky.
- Prázdný audit zobrazí „Audit log je zatím prázdný.“ s vysvětlením, kdy záznamy přibudou.
- Pokud nic neodpovídá filtru, zobrazí se „Filtru neodpovídají žádné záznamy.“ a možnost filtry zrušit.
- Při chybě API se zobrazí „Audit log se nepodařilo načíst“ se zprávou z `uuAppErrorMap`. Síťová chyba má obecnou zprávu. Tlačítko **Zkusit znovu** zopakuje načtení.

## Omezení aktuální verze

Celá historie se načítá do prohlížeče a filtruje se tam. Při velkém počtu záznamů tak bude první načtení pomalejší; vhodným dalším krokem je přesunout filtrování a stránkování na backend (`audit/list` už filtr `action` a `entityType` podporuje).

Filtry nejsou uložené v URL, po obnovení stránky se vrátí do výchozího stavu.

## Soubory a testy

- [Stránka AuditLogPage](../frontend/src/app/admin/auditLog/page.tsx)
- [Komponenta AuditLog](../frontend/src/components/AuditLog.tsx)
- [API helpery](../frontend/src/lib/api.ts) — `getAuditLogList`, `getAllAuditLogs`
- [Testy AuditLog](../frontend/test/AuditLog.test.tsx) — chyba a opakování načtení, filtr uživatele, neplatné období, pražský den ve filtru, české názvy a rozbalení detailu, názvy akcí sportoviště a kurtu, filtr objektu

Při lokální kontrole prošlo všech 7 testů komponenty. Kontrola nezahrnovala ruční průchod nasazenou aplikací ani skutečnou databázi.

Dokumentace původně odpovídala commitu `31cf604` (29. 11. 2026). Aktualizována 9. 12. 2026 podle `main` po PR #65, #68, #69, #70, #73 a #76.
