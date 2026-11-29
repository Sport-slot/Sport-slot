# Audit log

Audit log slouží administrátorovi k prohlížení událostí v aplikaci. Stránka je pouze ke čtení; záznamy se zde neupravují ani nemažou.

## Přístup ke stránce

Stránka je dostupná na `/admin/auditLog` z položky **Audit log** v uživatelském menu. Vyžaduje roli `ADMIN`.

O přístup se stará `RequireRole`. Během ověřování účtu zobrazí načítání, nepřihlášenému uživateli nabídne přihlášení a uživateli bez role administrátora zobrazí `NoPermission`. Oprávnění kontroluje také backend.

## Co stránka zobrazuje

Tabulka obsahuje datum a čas události, ID uživatele, akci, typ objektu a ID objektu. Čas je zobrazený česky v pásmu `Europe/Prague`. Pokud událost nemá `userId`, ve sloupci uživatele se zobrazí „Systém“. Pole `details` se v tabulce nezobrazuje.

Nad tabulkou jsou čtyři filtry:

- **Typ akce** — Výběr konkrétní akce nebo všech akcí. Nabídka vychází z načtených záznamů.
- **Uživatel** — Hledání podle části ID uživatele, bez rozlišení velkých a malých písmen.
- **Od** — Počáteční datum období.
- **Do** — Koncové datum období.

Tlačítko **Filtrovat** použije vyplněné hodnoty a vrátí přehled na první stránku. **Zrušit filtry** vymaže celý filtr i případnou validační chybu. Pokud je datum „od“ pozdější než „do“, zobrazí se zpráva „Datum „od“ musí být dřív nebo stejné jako „do“.“ a původní filtr zůstane zachovaný.

Výsledky se zobrazují po 50 záznamech. Tlačítka **Předchozí** a **Další** jsou na začátku a konci seznamu podle potřeby zakázaná. Vedle přehledu je uveden počet vyfiltrovaných a celkem načtených záznamů.

## Načítání dat a chyby

Komponenta `AuditLog` při otevření zavolá helper `getAllAuditLogs`. Ten postupně načítá stránky přes:

```http
GET /api/audit/list?pageIndex=0&pageSize=100
Authorization: Bearer <JWT>
```

Odpověď obsahuje `itemList` a `pageInfo`. Záznam má pole `id`, `userId`, `action`, `entityType`, `entityId`, `details` a `createdAt`. Backend řadí záznamy od nejnovějšího podle `createdAt`.

Helper načítá po 100 záznamech, nejvýše 50 stránek. Filtrování a stránkování výsledků pak probíhá v prohlížeči. Rozepsané filtry jsou uložené ve stavu `form`, použité filtry ve `filters` a aktuální stránka v `page`.

- Při načítání se zobrazí „Načítám záznamy…“.
- Prázdný audit zobrazí „Audit log je zatím prázdný.“.
- Pokud nic neodpovídá filtru, zobrazí se „Filtru neodpovídají žádné záznamy.“ a možnost filtry zrušit.
- Při chybě API se zobrazí zpráva z `uuAppErrorMap`. Síťová chyba má obecnou zprávu. Tlačítko **Zkusit znovu** zopakuje načtení.

## Omezení aktuální verze

Načítání končí po 5000 záznamech bez upozornění. Starší události proto nejsou dostupné ani přes filtr. Vhodným řešením je přesunout filtrování a stránkování na backend, případně omezení v rozhraní výslovně uvést.

Datumový filtr navíc počítá hranice dne v časovém pásmu prohlížeče, zatímco tabulka používá Prahu. Mimo pražské pásmo tak může událost kolem půlnoci spadnout do jiného dne filtru. Oba případy byly reprodukovány při code review.

## Soubory a testy

- [Stránka AuditLogPage](../frontend/src/app/admin/auditLog/page.tsx)
- [Komponenta AuditLog](../frontend/src/components/AuditLog.tsx)
- [API helpery](../frontend/src/lib/api.ts) — `getAuditLogList`, `getAllAuditLogs`
- [Testy AuditLog](../frontend/test/AuditLog.test.tsx) — chyba a opakování načtení, filtr uživatele, neplatné období

Při lokální kontrole prošly všechny 3 testy komponenty. Kontrola nezahrnovala ruční průchod nasazenou aplikací ani skutečnou databázi.

Dokumentace odpovídá commitu `31cf604` z větve `main`, ověřeno 29. 11. 2026.
