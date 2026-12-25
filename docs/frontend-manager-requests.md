# Schválení správce

Administrátor zde vyřizuje žádosti hráčů o roli správce sportoviště. Může žádost schválit nebo zamítnout a prohlížet dříve vyřízené žádosti. Samotné schválení ani zamítnutí se neprovede bez potvrzení v dialogu.

## Podání žádosti

Hráč podá žádost na stránce `/managerRequest`. Vede na ni odkaz **Stát se správcem** v uživatelském menu, v mobilní navigaci a na úvodní stránce v části pro správce. Nepřihlášenému uživateli stránka nabídne přihlášení a po něm pokračuje na stejném místě.

Formulář `ManagerRequestForm` má jedno nepovinné pole **Zpráva pro administrátora** (nejvýše 1000 znaků, s počítadlem). Helper `createManagerRequest` ho odešle na `POST /api/managerRequest/create`; prázdnou zprávu do požadavku nevkládá.

- **Úspěch** — Místo formuláře se zobrazí **Žádost je odeslaná** s dalším postupem.
- **`managerRequestAlreadyPending`** — Zobrazí se **Vaše žádost už čeká na vyřízení**.
- **`alreadyManager`** — Žádost byla mezitím schválena. Stránka vyzve k odhlášení a novému přihlášení, aby se role projevila.
- **HTTP 401** — Otevře se přihlášení, text zprávy zůstane vyplněný.
- **Jiná chyba** — Formulář zůstane vyplněný, zobrazí se hlášení a žádost lze odeslat znovu.

Správce místo formuláře uvidí odkaz na založení sportoviště a administrátor odkaz na vyřizování žádostí.

API nemá endpoint, kterým by si hráč zjistil stav své žádosti. Po obnovení stránky se proto znovu zobrazí formulář a čekající žádost se pozná až po odeslání.

## Přístup ke stránce

V uživatelském menu administrátora je odkaz **Žádosti správců** na `/admin/managerRequests`. Stránka `ManagerRequestsPage` používá `RequireRole` s rolí `ADMIN`.

Nepřihlášenému uživateli nabídne přihlášení s vysvětlením, že žádosti vyřizuje jen administrátor. Přihlášený uživatel bez role `ADMIN` uvidí `NoPermission`. Samotná role `MANAGER` k této stránce nestačí. Oprávnění znovu ověřuje také API.

## Přehled žádostí

Stránka `ManagerRequests` má záložky **Čekající**, **Schválené** a **Zamítnuté**. Po otevření načte čekající žádosti. Přepnutí záložky odešle nový požadavek s odpovídajícím stavem a smaže předchozí oznámení. Tlačítko **Obnovit** načte aktuální záložku znovu.

Každá karta obsahuje:

- **Žadatel** — Jméno z `user.name`. Pokud chybí, použije se e-mail a nakonec `userId`.
- **E-mail** — Zobrazí se, pokud jej odpověď obsahuje.
- **Podáno** — Datum a čas vytvoření z `createdAt`.
- **Vyřízeno** — U rozhodnuté žádosti datum a čas z `decidedAt`.
- **Zpráva** — Text `message`, včetně zalomení řádků. Prázdná zpráva se zobrazí jako **Bez zprávy.**
- **Schválit a Zamítnout** — Dostupné pouze u stavu `PENDING`.

Datumy a časy se formátují česky v pásmu `Europe/Prague`. API vrací seznam od nejstarší žádosti. Frontend v této verzi nemá vyhledávání ani stránkování.

## Schválení žádosti

Kliknutí na **Schválit** otevře dialog **Schválit žádost o roli správce?**. Obsahuje identifikaci žadatele a vysvětlení, že získá možnost zakládat a spravovat sportoviště. Nová role se projeví po dalším přihlášení žadatele.

Tlačítko **Zpět** zavře dialog bez změny. Potvrzení **Schválit** odešle ID žádosti na API. Při ukládání se zobrazí **Schvaluji…** s indikátorem a tlačítka se zablokují.

Po úspěchu se dialog zavře, karta se odstraní z čekajících žádostí a zobrazí se oznámení, že uživatel je nově správcem a novou roli uvidí po dalším přihlášení. Schválený záznam lze načíst na záložce **Schválené**.

Přidání role `MANAGER`, změna stavu žádosti a zápis schválení i zamítnutí do audit logu probíhají na backendu. Frontend sám nemění oprávnění žadatele ani nepřepisuje jeho přihlašovací token.

## Zamítnutí žádosti

Kliknutí na **Zamítnout** otevře samostatný potvrzovací dialog. Vysvětluje, že uživatel roli nezíská a může o ni požádat znovu. Důvod zamítnutí se v tomto formuláři nevyplňuje.

Po potvrzení se zobrazí **Zamítám…**. Úspěšně zamítnutá žádost zmizí z čekajících a stránka zobrazí potvrzení zamítnutí. Historii lze načíst na záložce **Zamítnuté**.

## Napojení na API

Stránka používá helpery `listManagerRequests` a `decideManagerRequest` z `lib/managerRequests.ts`. Chráněné požadavky posílají Bearer JWT.

- **`GET /api/managerRequest/list?status=PENDING`** — Čekající žádosti. Další záložky posílají `APPROVED` nebo `REJECTED`. Helper z odpovědi převezme `itemList`.
- **`POST /api/managerRequest/approve`** — Schválení vybrané žádosti.
- **`POST /api/managerRequest/reject`** — Zamítnutí vybrané žádosti.

Obě rozhodovací operace posílají stejné tělo:

```js
const dtoIn = {
  id: request.id,
};
```

Backend přijme rozhodnutí jen u existující čekající žádosti. Po schválení je stav `APPROVED`, po zamítnutí `REJECTED`.

URL používají společné `apiBaseUrl`. Při zapnutém `NEXT_PUBLIC_MOCK_ROLE` helpery místo API použijí ukázkové žádosti v paměti. Tento režim slouží k ukázce rozhraní a neuděluje skutečná oprávnění.

## Načítání, prázdné seznamy a chyby

Při načítání se zobrazují tři skeletony karet a stav **Načítání žádostí…**. Tlačítko **Obnovit** je během načítání zakázané. Při rychlém přepínání záložek se pozdní odpověď starého požadavku do aktuálního seznamu nezapíše.

Prázdný seznam má text odpovídající záložce: **Žádné čekající žádosti**, **Zatím žádné schválené žádosti** nebo **Zatím žádné zamítnuté žádosti**. U čekajících je vysvětleno, že nové položky přibudou po podání žádosti hráčem.

Pokud načtení selže, zobrazí se zpráva a **Zkusit znovu**. Selhání rozhodnutí se řeší podle odpovědi:

- **HTTP 404** — Žádost už neexistuje. Dialog se zavře, karta zmizí z lokálního seznamu a zobrazí se zpráva API.
- **HTTP 409** — Žádost už vyřídil jiný administrátor. Dialog se stejně zavře, karta se odebere a stránka vysvětlí konflikt. Pro aktuální výpis lze použít **Obnovit**.
- **Jiná chyba API** — Dialog zůstane otevřený a zobrazí se zpráva serveru. Rozhodnutí lze opakovat.
- **Síťová chyba** — Dialog zůstane otevřený se zprávou „Žádost se nepodařilo vyřídit. Zkuste to znovu.“.

## Ovládání a přístupnost

Potvrzovací dialog používá společný `ModalShell` a nativní `<dialog>`. Má přístupný nadpis. Mimo probíhající ukládání jej lze zavřít tlačítkem **Zpět**, klávesou Escape nebo kliknutím mimo obsah. Během ukládání jsou Escape i zavření kliknutím mimo dialog blokované.

Tlačítka na kartách mají přístupný název se jménem žadatele. Aktivní záložku označuje `aria-pressed`, potvrzení používá `role="status"` a chyby `role="alert"`. Text zprávy se vykresluje jako běžný text, nikoli jako HTML.

## Soubory a ověření

- [Stránka s žádostí](../frontend/src/app/managerRequest/page.tsx)
- [Formulář žádosti](../frontend/src/components/ManagerRequestForm.tsx)
- [Stránka administrace](../frontend/src/app/admin/managerRequests/page.tsx)
- [Seznam a potvrzovací dialogy](../frontend/src/components/ManagerRequests.tsx)
- [API helpery a ukázková data](../frontend/src/lib/managerRequests.ts)
- [Společný dialog](../frontend/src/components/ModalShell.tsx)
- [Kontrola rolí](../frontend/src/components/RequireRole.tsx)
- [Testy formuláře žádosti](../frontend/test/ManagerRequestForm.test.tsx)
- [Testy komponenty](../frontend/test/ManagerRequests.test.tsx)
- [Testy API helperů](../frontend/test/managerRequests.test.ts)

Při lokálním ověření prošlo 5 testů komponenty a 3 testy API helperů. Pokrývají potvrzení schválení, zavření zamítnutí bez odeslání, přepínání stavů, konflikt rozhodnutí a zachování dialogu při chybě.

Dokumentace vychází z kódu větve `main`, commit `065dd16a5e6c561094e739eabfffeddd186bfb33`, kontrola 13. 12. 2026. Testy používají simulované odpovědi. Ruční integrační test s administrátorským účtem není součástí tohoto dokumentu.
