# Dokumentace frontendu – Hráč zruší rezervaci

**Projekt:** SportSlot  
**Sprint:** S2W2 (termín 29. 11. 2026)  
**Role:** PLAYER  
**Stav dokumentu:** Popis frontendového řešení, ověřeno proti `main` k 29. 11. 2026 (stránka „Moje rezervace“)

## 1. Cíl a rozsah

Cílem je umožnit přihlášenému hráči zrušit vlastní aktivní rezervaci. Frontend zobrazí u rezervace akci **„Zrušit rezervaci“**, před odesláním vyžádá potvrzení a po úspěchu ukáže, že rezervace byla zrušena a termín je uvolněný.

Backend `reservation/cancel` je v `main` hotový. Frontend je implementovaný na stránce **Moje rezervace** (`/reservations`): zrušení se spouští ze seznamu rezervací hráče (komponenty `MyReservations` a `CancelReservationButton`, volání API ve `frontend/src/lib/reservations.ts`). Tento dokument popisuje chování, které frontend má mít, a v bodech, kde se implementace od návrhu liší, to uvádí výslovně.

## 2. Vstupní podmínky a role

- Uživatel je přihlášený a má roli `PLAYER`.
- Rezervace patří přihlášenému hráči; cizí rezervaci zrušit nelze.
- Zrušit lze pouze rezervaci ve stavu `ACTIVE`.
- Rezervaci lze zrušit nejpozději **24 hodin před jejím začátkem** (`startAt`). Po tomto čase je tlačítko neaktivní a backend zrušení odmítne.

## 3. Navrhovaný uživatelský scénář

1. Hráč otevře **Moje rezervace** (odkaz v menu účtu a v mobilní navigaci, `/reservations`) a zůstane na záložce „Nadcházející“.
2. U aktivní rezervace, která začíná za více než 24 hodin, vidí aktivní tlačítko **„Zrušit rezervaci“** a vedle něj termín, do kdy lze zrušit („Zrušit můžete do po 14. 12. 18:00.“).
3. U rezervace, která začíná za méně než 24 hodin, zůstane tlačítko viditelné, ale neaktivní (šedé), a hráč vidí vysvětlení „Zrušit lze nejpozději 24 h před začátkem.“
4. Po kliknutí se zobrazí potvrzovací dialog „Zrušit rezervaci?“ s údaji o rezervaci (sportoviště, kurt, datum, čas, cena) a tlačítky **„Zrušit rezervaci“** a **„Ponechat“**.
5. Po potvrzení frontend odešle `POST /api/reservation/cancel` s `id` rezervace a během čekání zabrání opakovanému odeslání.
6. Při úspěšné odpovědi se dialog zavře, karta rezervace zůstane v seznamu se štítkem **„Zrušeno“** a zobrazí se zpráva „Rezervace byla zrušena.“
7. Při chybě zůstane dialog otevřený, zobrazí se v něm zpráva z API (nebo obecná zpráva při výpadku sítě) a hráč může akci zopakovat, nebo zvolit „Ponechat“.

## 4. Prvky rozhraní

| Prvek | Úloha | Základní stavy |
| --- | --- | --- |
| Tlačítko „Zrušit rezervaci“ | Spuštění zrušení u rezervace v seznamu | aktivní (začíná za více než 24 h) / neaktivní (do 24 h) / skryté (již zrušená, probíhající nebo proběhlá) |
| Text u tlačítka | Kdy lze rezervaci zrušit | „Zrušit můžete do …“ (víc než 24 h před začátkem) / „Zrušit lze nejpozději 24 h před začátkem.“ (do 24 h) |
| Potvrzovací dialog | Potvrzení nevratné akce | otevřený / zavřený / odesílání |
| Štítek stavu rezervace | Zobrazení stavu v seznamu | Nadcházející / Probíhá / Odehráno / Zrušeno |
| Zpráva o výsledku | Úspěch: „Rezervace byla zrušena.“ na kartě; chyba: hlášení v dialogu | úspěch / chyba |

Dialog i zprávy musí být čitelné na mobilu i desktopu a ovladatelné klávesnicí. Dialog je nativní prvek `<dialog>`, zavírá se klávesou Esc nebo kliknutím mimo něj a po zavření se focus vrací na tlačítko, které ho otevřelo.

## 5. API a datové kontrakty

Frontend komunikuje přes API gateway (`NEXT_PUBLIC_API_URL`, standardně prefix `/api`) a používá hlavičku `Authorization: Bearer <JWT>`.

### 5.1 `POST /api/reservation/cancel`

Vyžaduje přihlášeného hráče a platí jen pro jeho vlastní rezervaci. JSON tělo:

```json
{
  "id": "00000000-0000-4000-8000-000000000301"
}
```

Úspěšná odpověď (`200`) obsahuje `id`, `courtId`, `venueId`, `playerId`, `playerName`, `startAt`, `endAt`, `totalPrice`, `status`, `createdAt`, `cancelledAt` a `uuAppErrorMap`. Po úspěchu je `status` rovný `CANCELLED` a `cancelledAt` obsahuje čas zrušení.

Rezervace se nemaže, pouze změní stav. Opakované volání pro již zrušenou rezervaci je bezpečné a vrátí její aktuální stav (frontend ho zobrazí stejně jako úspěch).

Seznam, ze kterého se rušení spouští, načítá `GET /api/reservation/listMy?period=upcoming|past&pageIndex&pageSize` (po 20 položkách, „Načíst další“). Zrušené rezervace zůstávají v seznamu se stavem `CANCELLED` a časem zrušení (`docs/api.md`).

## 6. Validace a chybové stavy

| HTTP | Příčina | Reakce frontendu |
| --- | --- | --- |
| 400 | Neplatné `id` (`invalidDtoIn`) | Zobrazit obecnou chybu a vrátit hráče k seznamu |
| 400 | Rezervace začíná za méně než 24 hodin (`cancellationTooLate`) | Zobrazit „Rezervaci lze zrušit nejpozději 24 hodin před začátkem“ a zneaktivnit tlačítko |
| 401 | Chybí nebo vypršel JWT (`notAuthenticated`) | Nabídnout přihlášení |
| 403 | Cizí rezervace (`notAuthorized`) | Informovat uživatele, neodesílat opakovaně |
| 404 | Rezervace neexistuje (`reservationDoesNotExist`) | Upozornit a obnovit seznam rezervací |
| 5xx / síť | Nedostupnost služby | Zobrazit obecnou chybu; opakování ponechat na uživateli |

Během odesílání je potvrzovací tlačítko deaktivované (text „Rušíme…“), aby nevznikl dvojitý požadavek. Frontend nezobrazí „zrušeno“ dříve, než přijde úspěšná odpověď.

**Odchylka implementace od tabulky výše:** frontend při všech chybách zobrazí v dialogu text z `uuAppErrorMap` (případně obecnou hlášku) a dialog nechá otevřený. Zvláštní reakce (nabídka přihlášení při 401, obnovení seznamu při 404, zneaktivnění tlačítka po `cancellationTooLate`) zatím implementované nejsou; ve sloupci „Reakce frontendu“ jde o cílové chování.

## 7. Časová pásma

- Datum a čas rezervace se hráči zobrazují v časovém pásmu `Europe/Prague`.
- Dostupnost akce se určuje podle `startAt` z API (funkce `canCancel()` nabídne zrušení, jen když je rezervace `ACTIVE` a aktuální čas je dřív než `startAt` minus 24 h). Konečné rozhodnutí vždy dělá backend (`cancellationTooLate`), proto frontend počítá s chybou i u tlačítka, které bylo na obrazovce ještě dostupné.

## 8. Akceptační kritéria

- [ ] U aktivní rezervace se začátkem za více než 24 hodin je dostupná akce „Zrušit rezervaci“.
- [ ] U rezervace do 24 hodin před začátkem je tlačítko neaktivní a hráč vidí důvod.
- [ ] Zrušená rezervace nenabízí akci zrušení.
- [ ] Před zrušením se zobrazí potvrzovací dialog s údaji o rezervaci.
- [ ] Po potvrzení se odešle `POST /api/reservation/cancel` s odpovídajícím `id`.
- [ ] Po úspěchu se rezervace zobrazí jako Zrušeno a hráč dostane potvrzení.
- [ ] Chyby 400, 401, 403, 404 a síťová chyba jsou srozumitelně zobrazené bez falešného potvrzení.
- [ ] Při odesílání nelze akci spustit opakovaně.
- [ ] UI je použitelné na mobilu a ovladatelné klávesnicí.

*Checklist je pro následné testování implementace; zaškrtnutí není součástí tohoto dokumentačního úkolu.*

## 9. Doporučené ověření po implementaci

1. Zrušit aktivní rezervaci, která začíná za více než 24 hodin, a ověřit stav Zrušená.
2. Zkusit zrušit rezervaci do 24 hodin před začátkem a ověřit chybu `cancellationTooLate`.
3. Zopakovat zrušení již zrušené rezervace a ověřit, že se nic nezmění.
4. Zkusit zrušit cizí rezervaci (403) a neexistující `id` (404).
5. Ověřit chování s vypršelým tokenem a mobilní zobrazení s ovládáním klávesnicí.

## 10. Související soubory

- [`docs/api.md`](api.md) – datový a chybový kontrakt pro `reservation/cancel`.
- [`docs/openapi.yaml`](openapi.yaml) – OpenAPI definice endpointu.
- [`docs/frontend-reservation-create.md`](frontend-reservation-create.md) – navazující dokumentace vytvoření rezervace.
- [`frontend/README.md`](../frontend/README.md) – Next.js, autentizace a konfigurace API, sekce „Moje rezervace“.
- `frontend/src/components/MyReservations.tsx`, `frontend/src/components/CancelReservationButton.tsx`, `frontend/src/lib/reservations.ts` – implementace stránky, dialogu a volání API.

**Poznámka:** Dokument byl 29. 11. 2026 porovnán s implementací v `main` (PR „Moje rezervace“, 26. 11. 2026). Od PR #65 (2. 12. 2026) je tlačítko u každé nadcházející aktivní rezervace vždy vidět: před termínem aktivní s textem „Zrušit můžete do …“, do 24 h před začátkem neaktivní s vysvětlením; body výše jsou podle toho upravené.
