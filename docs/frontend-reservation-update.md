# Změna termínu rezervace

Hráč může u své aktivní rezervace vybrat nový termín na stejném kurtu. Délka rezervace zůstává stejná, cena se přepočítá podle ceníku nového termínu. Změna se ukládá do původní rezervace.

## Odkud se funkce otevírá

V uživatelském menu je odkaz **Moje rezervace** na `/reservations`. Stránka používá `RequireRole` s rolí `PLAYER`. Nepřihlášenému uživateli nabídne přihlášení, přihlášenému bez požadované role zobrazí nedostatečné oprávnění.

Na záložce **Nadcházející** je u aktivní rezervace tlačítko **Změnit termín**. Použít ho lze jen tehdy, když do původního začátku zbývá více než 24 hodin. Přesně 24 hodin před začátkem už je neaktivní a karta vysvětlí časové omezení. U odstraněného kurtu se změna termínu nenabízí.

Vlastnictví rezervace, její stav a lhůtu znovu kontroluje backend. Skrytí nebo vypnutí tlačítka tyto kontroly nenahrazuje.

## Výběr nového termínu

Tlačítko otevře dialog `ChangeReservationButton`. Dostupnost a ceník se načítají až při otevření dialogu. V záhlaví hráč vidí sportoviště, kurt, původní datum, čas a cenu. Pod nimi je informace, že délka rezervace zůstane stejná.

- **Den** — Výběr v čtrnáctidenním pásu `DayStrip` s posunem o sedm dní. Dialog začíná dnem původní rezervace, i když je vzdálenější než následujících čtrnáct dní. Při změně dne se předchozí výběr smaže.
- **Začátek** — Hodinové úseky v `DaySlots`, rozdělené na dopoledne, odpoledne a večer. Vybrat lze volný úsek s nastavenou cenou, který ještě nezačal.
- **Současný termín** — Vlastní hodiny původní rezervace jsou pro výběr uvolněné a označené „Současný termín“. Lze tak posunout rezervaci i s částečným překryvem původního intervalu.
- **Nový termín a cena** — Po výběru se zobrazí datum, časový rozsah a součet cen vybraných hodin. Liší-li se cena od původní, zobrazí se také původní částka.
- **Ponechat** — Zavře dialog bez změny rezervace.
- **Změnit termín** — Odešle vybraný interval. Tlačítko je aktivní až po výběru platného termínu odlišného od původního.

Po výběru začátku komponenta automaticky označí tolik navazujících hodin, kolik trvá původní rezervace. Pokud navazující volné hodiny s cenou chybějí, výběr zruší a požádá hráče o jiný začátek. Původní interval nelze znovu odeslat, zobrazí se „To je váš současný termín.“

Datumy a časy jsou zobrazované v pásmu `Europe/Prague`. Pro uložení se použijí přímo hodnoty `startAt` a `endAt` vrácené dostupností, nikoli datum a čas ručně přepočítané z popisků.

## Uložení změny

Po potvrzení se zavolá `updateReservation`. Během požadavku se zobrazí **Měníme…** s indikátorem a obě spodní tlačítka jsou zakázaná. Dialog v tuto chvíli nelze zavřít klávesou Escape ani kliknutím mimo něj.

Po úspěchu se dialog zavře. `MyReservations` aktualizuje u stejného ID rezervace `startAt`, `endAt` a `totalPrice` podle odpovědi serveru. Na kartě se objeví **Termín byl změněn.** a přesune se na něj fokus. Seznam se při této lokální aktualizaci znovu neřadí.

Pokud hráč dialog zavře bez uložení, fokus se vrátí na původní tlačítko. Dialog má přístupný nadpis a popis, výběr hodin používá `aria-pressed` a chyby se oznamují přes `role="alert"`.

## Napojení na API

- **`GET /api/reservation/listMy`** — Vlastní rezervace. Stránka posílá `period`, `pageIndex` a `pageSize=20`, další záznamy načítá postupně.
- **`GET /api/court/availability?courtId={courtId}&date={date}`** — Hodinové úseky vybraného dne. Datum má tvar `YYYY-MM-DD`.
- **`GET /api/priceRule/listByCourt?courtId={courtId}`** — Ceník pro výpočet ceny výběru.
- **`POST /api/reservation/update`** — Uložení změny s Bearer JWT. Tělo obsahuje `id`, `startAt` a `endAt`. Novou cenu určuje server.

```js
const dtoIn = {
  id: reservation.id,
  startAt: selection[0].startAt,
  endAt: selection[selection.length - 1].endAt,
};
```

URL používají společné `apiBaseUrl` z `lib/api.ts`. Při zapnutém `NEXT_PUBLIC_MOCK_ROLE` helpery podporují ukázkové rezervace a kurty bez skutečného uložení na server.

## Načítání a chyby

Při načítání se zobrazují skeletony a stav „Načítám termíny…“. Selhání dostupnosti nebo ceníku nabídne **Zkusit znovu**. Pozdní odpověď pro již zavřený dialog nebo dříve vybraný den se nezapíše do jeho aktuálního stavu.

- **`slotNotAvailable`** — Termín mezitím obsadil jiný hráč. Zobrazí se vysvětlení, smaže se výběr a znovu se načte dostupnost.
- **`reservationInPast`** — Nový termín již začal. Stejně se zruší výběr a obnoví dostupnost.
- **`changeTooLate`** — Server odmítl změnu po lhůtě. Zobrazí se jeho zpráva a další potvrzení v otevřeném dialogu se zablokuje.
- **Ostatní HTTP 404 nebo 409** — Zobrazí se zpráva API a další potvrzení se zablokuje, například pokud rezervace už neexistuje nebo byla zrušená.
- **Jiné klientské chyby** — Zobrazí se zpráva API. Dialog zůstane otevřený.
- **Síťová nebo serverová chyba** — Zobrazí se „Termín se nepodařilo změnit. Zkuste to znovu.“. Hráč může požadavek opakovat.

Při neúspěšném požadavku frontend neoznačí rezervaci jako změněnou. Zrušení vlastního výběru v dialogu také nemění původní rezervaci.

## Soubory a ověření

- [Stránka Moje rezervace](../frontend/src/app/reservations/page.tsx)
- [Seznam a aktualizace karty](../frontend/src/components/MyReservations.tsx)
- [Dialog změny termínu](../frontend/src/components/ChangeReservationButton.tsx)
- [Výběr dne a hodin](../frontend/src/components/FreeSlots.tsx)
- [API a pravidla změny](../frontend/src/lib/reservations.ts)
- [Testy dialogu](../frontend/test/ChangeReservationButton.test.tsx)
- [Testy seznamu rezervací](../frontend/test/MyReservations.test.tsx)
- [Testy helperů](../frontend/test/reservations.test.ts)

Při lokálním ověření prošlo 7 testů dialogu, 14 testů `MyReservations` a 20 testů helperů rezervací. Ověřují mimo jiné výběr navazujících hodin, překryv vlastního termínu, zachování délky, odeslané hodnoty a chyby při změně.

Dokumentace vychází z kódu větve `main`, commit `065dd16a5e6c561094e739eabfffeddd186bfb33`, kontrola 13. 12. 2026. Testy používají simulované odpovědi. Ruční integrační test nasazené aplikace není součástí tohoto dokumentu.
