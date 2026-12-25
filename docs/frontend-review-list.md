# Dokumentace frontendu – Návštěvník zobrazí hodnocení sportoviště

**Projekt:** SportSlot  
**Sprint:** S3W3 (termín 27. 12. 2026)  
**Role:** kdokoli (i nepřihlášený návštěvník)  
**Stav dokumentu:** Popis frontendového řešení, větev `bugfix/venue-detail-reviews-and-text`

## 1. Cíl a rozsah

Návštěvník na detailu sportoviště (`/venues/{id}`) vidí hodnocení, která hráči zadali po odehrané rezervaci. Oprava navazuje na zjištění 1 a 2 z [`code-review-S3.md`](code-review-S3.md): backend `review/listByVenue` existoval, ale frontend ho nevolal, a detail sportoviště i úvodní stránka uváděly, že online rezervace se teprve připravuje.

Backend endpoint je popsán v [`api-review-list-by-venue.md`](api-review-list-by-venue.md).

## 2. Uživatelský scénář

1. Návštěvník otevře detail sportoviště.
2. Pod otevírací dobou je sekce **„Hodnocení“** se souhrnem: průměr (např. 4,3), hvězdičky a počet hodnocení.
3. Hodnocení jsou karty ve dvou sloupcích (na mobilu v jednom). Každé ukazuje hvězdičky (1–5), datum (pásmo Europe/Prague) a komentář, nebo „Bez komentáře.“. Nejnovější jsou nahoře.
4. Načítá se 20 hodnocení; pokud jich je víc, tlačítko **„Načíst další hodnocení“** připojí další stránku.
5. Bez hodnocení se zobrazí „Sportoviště zatím nikdo neohodnotil.“ s nápovědou, že hodnotit jde po odehrané rezervaci v Mých rezervacích. Při prvním načítání se ukáže kostra karet.
6. Při chybě načtení se zobrazí hláška a tlačítko **„Zkusit znovu“**, které načte stejnou stránku znovu (žádná se nepřeskočí).

## 3. Implementace

| Soubor | Úloha |
| --- | --- |
| `frontend/src/lib/reviews.ts` | `listReviewsByVenue(venueId, pageIndex)` – `GET /api/review/listByVenue`, bez přihlášení |
| `frontend/src/components/VenueReviews.tsx` | Sekce hodnocení, stránkování, chybové a prázdné stavy |
| `frontend/src/components/VenueDetail.tsx` | Zařazení sekce; nový text u adresy |
| `frontend/src/app/page.tsx` | Krok 3 na úvodní stránce bez štítku „Připravujeme“ |

Hvězdičky mají pro čtečky obrazovky popisek „4 z 5 hvězdiček“, chyby se oznamují přes `role="alert"`.

Průměr počítá backend ze všech hodnocení sportoviště (`averageRating` v odpovědi `review/listByVenue`), takže sedí i u více než 20 hodnocení.

## 4. Opravené texty

- Detail sportoviště: místo „Online rezervace tohoto sportoviště připravujeme…“ se u aktivního sportoviště s kurty zobrazí „Volný termín si můžete rezervovat online v sekci Volné termíny.“, bez kurtů „Online rezervace bude dostupná, jakmile správce přidá kurty.“
- Úvodní stránka, krok 3: „Vyber volný termín na detailu sportoviště a rezervuj online.“

## 5. Ověření

Automaticky: `npx vitest run test/VenueReviews.test.tsx` ve složce `frontend` – 5 testů (zobrazení, souhrn s průměrem, prázdný stav, další stránka a opakování po chybě, opakování první stránky).

Ručně:

1. Otevřít detail sportoviště s hodnocením – sekce „Hodnocení“ ukazuje hvězdičky, datum a komentář.
2. Otevřít sportoviště bez hodnocení – zobrazí se „Sportoviště zatím nikdo neohodnotil.“
3. Ověřit, že detail sportoviště ani úvodní stránka už neuvádí, že se online rezervace připravuje.
