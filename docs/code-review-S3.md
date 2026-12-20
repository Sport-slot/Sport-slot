# Code review S3

Projekt: SportSlot  
Datum: 20. 12. 2026  
Podklad pro úkol přidělený Václavu Mackovi  
Zpracoval: Vladislav Diatel  
Kontrolovaná verze: `da1e156` z větve `main`.

## Rozsah kontroly

Kontrola se zaměřila na změnu termínu rezervace, přehled rezervací sportoviště podle kurtů a backend vytvoření a výpisu hodnocení. Jde o lokální kontrolu začleněného kódu a testů; soubor sám nenahrazuje odeslané GitHub review konkrétního PR.

Hlavní soubory:

- `frontend/src/components/ChangeReservationButton.tsx`
- `frontend/src/components/MyReservations.tsx`
- `frontend/src/components/VenueReservations.tsx`
- `frontend/src/lib/reservations.ts`
- `frontend/src/lib/venueReservations.ts`
- `services/reservation-service/src/routes/reservationUpdate.js`
- `services/reservation-service/src/routes/reservationListByVenue.js`
- `services/review-service/src/routes/reviewCreate.js`
- `services/review-service/src/routes/reviewListByVenue.js`

## Výsledek kontroly

**Změna termínu rezervace**

Backend kontroluje vlastníka, aktivní stav a časový limit. Nový termín prochází stejnou kontrolou slotu jako vytvoření rezervace. Cena se počítá na serveru. Změna a požadavek na auditní zápis jsou v jedné transakci; kontroluje se výsledek podmíněného update. Frontend načítá dostupnost a ceník, zpracovává chyby a po úspěchu předává nové údaje seznamu rezervací.

**Rezervace podle kurtů**

Backend omezuje přístup na vlastní sportoviště správce, validuje vstup a počítá hranice dne v pásmu Europe/Prague. DTO odpovídá frontendovému klientu. FE rozděluje rezervace podle kurtů, počítá souhrny pouze z aktivních rezervací a nabízí opakované načtení po chybě. Doplněné integrační testy ověřily přenos skutečného DTO z backendové route do komponenty.

**Hodnocení sportoviště – backend**

Při vytvoření hodnocení se vlastník i sportoviště odvozují z rezervace. Kontroluje se dokončení rezervace, hodnota 1–5 a délka komentáře. Vytvoření hodnocení a auditní zápis probíhají v transakci; unikátní omezení řeší opakované hodnocení. Veřejný výpis má stránkování a stabilní řazení a neposílá `playerId` ani `reservationId`.

## Zjištění a návazné úkoly

1. **Nedokončený veřejný výpis hodnocení na FE.** V kontrolovaném `main` existuje backend `review/listByVenue`, ale v `VenueDetail.tsx` nebylo nalezeno jeho připojení ani sekce seznamu hodnocení. Úkol implementace zobrazení hodnocení návštěvníkům zůstává samostatně rozpracovaný.
2. **Neaktuální text na detailu sportoviště.** `VenueDetail.tsx` stále obsahuje text „Online rezervace tohoto sportoviště připravujeme“, přestože na stránce může být dostupný výběr termínu. Doporučeno upravit text podle skutečně dostupné funkce.
3. **Přihlášení na nasazené aplikaci.** Při pokusu o opakované ruční ověření přihlášení nepokračovalo. Evidovat samostatně v bug reportu. Příčina nebyla touto kontrolou určena.

## Automatizované ověření

Prošly všechny spuštěné kontroly:

- `VenueReservations.test.tsx` – 7.
- `VenueReservations.integration.test.tsx` – 3, nově doplněné.
- `ChangeReservationButton.test.tsx` – 7.
- `MyReservations.test.tsx` – 16.
- `reservations.test.ts` – 20.
- `reservationListByVenue.test.js` – 13.
- `reservationUpdate.test.js` – 11.
- `reviewCreate.test.js` – 10.
- `reviewListByVenue.test.js` – 7.

Celkem **94 kontrol, 0 selhání**. Počty zahrnují i podpůrné regresní testy. Databázové chování se v těchto sadách ověřuje pomocí testovacích náhrad; skutečný PostgreSQL, Google přihlášení ani kompletní nasazený průchod tím nebyly ověřeny.

## Závěr

V uvedeném kontrolovaném rozsahu nebyla nalezena další blokující chyba implementace. Před finálním převzetím celého S3 je potřeba dokončit veřejný frontend hodnocení a po zprovoznění přihlášení doplnit ruční ověření nasazené aplikace. Tento závěr není schválením všech PR sprintu ani potvrzením funkčnosti přihlášení.
