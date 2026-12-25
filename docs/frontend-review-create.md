# Dokumentace frontendu – Hráč ohodnotí sportoviště

**Projekt:** SportSlot  
**Sprint:** S3W2 (termín 20. 12. 2026)  
**Role:** PLAYER  
**Stav dokumentu:** Popis frontendového řešení, ověřeno čtením kódu v `main` k 18. 12. 2026 (stránka „Moje rezervace“, merge PR #83)

## 1. Cíl a rozsah

Cílem je umožnit přihlášenému hráči ohodnotit sportoviště po odehrané rezervaci počtem hvězdiček (1–5) a volitelným komentářem (US 8). Hodnocení se váže ke sportovišti a k rezervaci; jedna rezervace může mít nejvýše jedno hodnocení.

Backend `review/create` je v `main` hotový ([`docs/api.md`](api.md), oddíl 9). Frontend je implementovaný na stránce **Moje rezervace** (`/reservations`): hodnocení se spouští z karty odehrané rezervace (komponenty `MyReservations` a `ReviewReservationButton`, volání API v `frontend/src/lib/reviews.ts`).

Mimo rozsah tohoto dokumentu je zobrazení hodnocení u sportoviště (průměr, seznam recenzí). To patří k úkolu „Návštěvník zobrazí hodnocení sportoviště“ a endpointu `review/listByVenue` ([`docs/api-review-list-by-venue.md`](api-review-list-by-venue.md)).

## 2. Vstupní podmínky a role

- Uživatel je přihlášený a má roli `PLAYER`.
- Rezervace patří přihlášenému hráči.
- Hodnotit lze jen rezervaci ve stavu `ACTIVE`, jejíž konec (`endAt`) už uplynul. Stav „odehraná“ samostatně neexistuje, určuje se z `status` a `endAt` (funkce `canReview()` v `frontend/src/lib/reviews.ts`).
- Rezervace ještě nemá hodnocení. Seznam `reservation/listMy` vrací u každé rezervace pole `review` (`{ rating }`, nebo `null`).

## 3. Uživatelský scénář

1. Hráč otevře **Moje rezervace** (`/reservations`) a přepne na proběhlé rezervace.
2. U odehrané aktivní rezervace, kterou ještě neohodnotil, vidí text „Jak se vám hrálo? Ohodnoťte sportoviště.“ a tlačítko **„Ohodnotit“**.
3. Po kliknutí se otevře dialog **„Ohodnotit sportoviště“** s názvem sportoviště a kurtu, datem a časem rezervace.
4. Hráč vybere počet hvězdiček od 1 do 5 (pod hvězdami se zobrazí popis: Špatné, Nic moc, Ucházející, Dobré, Výborné) a může doplnit komentář (nepovinný, nejvýše 2000 znaků, s počítadlem znaků).
5. V dialogu je upozornění „Hodnocení se po odeslání už nedá změnit ani smazat.“
6. Po kliknutí na **„Odeslat hodnocení“** frontend odešle `POST /api/review/create` a během čekání zabrání opakovanému odeslání (tlačítko ukazuje „Odesílám…“).
7. Při úspěchu se dialog zavře a na kartě rezervace se místo tlačítka zobrazí „Děkujeme za hodnocení“ s hvězdičkami. Focus se přesune na tuto zprávu.
8. Při příštím načtení seznamu už karta ukazuje „Vaše hodnocení“ a hvězdičky podle pole `review.rating`; tlačítko se nenabízí.
9. Tlačítko **„Zpět“** dialog zavře bez odeslání a focus se vrátí na tlačítko „Ohodnotit“.

## 4. Prvky rozhraní

| Prvek | Úloha | Základní stavy |
| --- | --- | --- |
| Tlačítko „Ohodnotit“ | Otevření dialogu u odehrané rezervace | viditelné (aktivní odehraná rezervace bez hodnocení) / skryté (jinak) |
| Dialog „Ohodnotit sportoviště“ | Zadání hodnocení | otevřený / zavřený / odesílání / zablokovaný po chybě |
| Výběr hvězdiček | Povinné 1–5 | nevybráno / vybráno / chyba „Vyberte počet hvězdiček od 1 do 5.“ |
| Pole „Komentář“ | Volitelný text | prázdné / vyplněné, počítadlo `n / 2000` |
| Chybová zpráva v dialogu | Hlášení z API nebo z validace | skrytá / zobrazená |
| Stav na kartě rezervace | Výsledek hodnocení | „Jak se vám hrálo?“ + tlačítko / „Děkujeme za hodnocení“ / „Vaše hodnocení“ / „Tuto rezervaci už jste ohodnotili.“ |

Dialog používá společný prvek `ModalShell`. Hvězdičky jsou přepínače (radio) s popisky „3 z 5 – Ucházející“, ovladatelné klávesnicí a s dostatečně velkou plochou pro dotyk na mobilu. Chyby se oznamují čtečkám obrazovky (`role="alert"`).

## 5. API a datové kontrakty

Frontend komunikuje přes API gateway (`NEXT_PUBLIC_API_URL`, standardně prefix `/api`) a používá hlavičku `Authorization: Bearer <JWT>`.

### 5.1 `POST /api/review/create`

Vyžaduje přihlášeného hráče a platí jen pro jeho vlastní rezervaci. JSON tělo:

```json
{
  "reservationId": "00000000-0000-4000-8000-000000000301",
  "rating": 5,
  "comment": "Skvělý povrch."
}
```

`comment` se neposílá, pokud je po oříznutí mezer prázdný. `venueId` ani `playerId` frontend neposílá, určí je služba.

Úspěšná odpověď (`200`) obsahuje `id`, `reservationId`, `venueId`, `playerId`, `rating`, `comment`, `createdAt` a `uuAppErrorMap`. Frontend z ní používá `rating` pro zobrazení hvězdiček na kartě.

### 5.2 `GET /api/reservation/listMy`

Seznam, ze kterého se hodnocení spouští, vrací u každé rezervace pole `review` (`{ rating }` nebo `null`). Podle něj frontend pozná, že rezervace je už ohodnocená (`docs/api.md`, oddíl Reservation).

### 5.3 Režim bez backendu

Při nastavené proměnné `NEXT_PUBLIC_MOCK_ROLE` frontend volá náhradní implementaci (`createReviewMock`), která po krátké prodlevě vrátí hodnocení a při opakovaném hodnocení stejné rezervace simuluje chybu `reviewAlreadyExists`.

## 6. Validace a chybové stavy

| Situace | Příčina | Reakce frontendu |
| --- | --- | --- |
| Není vybrán počet hvězdiček | Klientská validace | Zobrazit „Vyberte počet hvězdiček od 1 do 5.“, nic neodesílat, focus na první hvězdičku |
| Komentář je delší než 2000 znaků | Pole omezuje `maxLength` (2000); backend vrací `invalidDtoIn` (400) | Zobrazit zprávu z API v dialogu, hráč může opravit a odeslat znovu |
| 409 `reviewAlreadyExists` | Rezervace už je ohodnocená | Dialog se zavře, na kartě se zobrazí „Tuto rezervaci už jste ohodnotili.“ |
| 403 `notAuthorized` | Cizí rezervace nebo chybí role `PLAYER` | Zobrazit zprávu z API, odeslání se zablokuje |
| 404 `reservationDoesNotExist` | Rezervace neexistuje | Zobrazit zprávu z API, odeslání se zablokuje |
| 409 `reservationNotActive` | Zrušená rezervace | Zobrazit zprávu z API, odeslání se zablokuje |
| 400 `reservationNotFinished` | Rezervace ještě neskončila | Zobrazit zprávu z API, odeslání se zablokuje |
| Jiná chyba 4xx (např. 400 `invalidDtoIn`, 401 `notAuthenticated`) | Neplatný vstup, vypršelé přihlášení | Zobrazit zprávu z API, hráč může odeslat znovu |
| 5xx / síť | Nedostupnost služby | „Hodnocení se nepodařilo uložit. Zkontrolujte připojení a zkuste to znovu.“ Opakování ponechat na uživateli |

Během odesílání jsou pole i tlačítka dialogu deaktivovaná, aby nevznikl dvojitý požadavek. Frontend nezobrazí „Děkujeme za hodnocení“ dříve, než přijde úspěšná odpověď.

**Odchylka implementace od cílového chování:** při `401` frontend zatím jen zobrazí zprávu z API a nenabízí přihlášení.

## 7. Časová pásma

- Datum a čas rezervace se hráči zobrazují v časovém pásmu `Europe/Prague`.
- Nabídka „Ohodnotit“ se určuje podle `endAt` z API a aktuálního času v prohlížeči (`canReview()`). Konečné rozhodnutí dělá backend (`reservationNotFinished`), proto frontend počítá s chybou i u tlačítka, které bylo na obrazovce dostupné.

## 8. Akceptační kritéria

- [ ] U odehrané aktivní rezervace bez hodnocení je dostupné tlačítko „Ohodnotit“.
- [ ] U budoucí, probíhající nebo zrušené rezervace se tlačítko nenabízí.
- [ ] Dialog vyžaduje vybrat 1–5 hvězdiček; komentář je nepovinný a omezený na 2000 znaků.
- [ ] Po odeslání se zavolá `POST /api/review/create` s odpovídajícím `reservationId`, `rating` a případným `comment`.
- [ ] Po úspěchu karta rezervace ukáže „Děkujeme za hodnocení“ a hvězdičky; po obnovení stránky „Vaše hodnocení“.
- [ ] Rezervaci nelze ohodnotit podruhé (409 se zobrazí jako „už jste ohodnotili“).
- [ ] Chyby 400, 401, 403, 404, 409 a síťová chyba jsou srozumitelně zobrazené bez falešného potvrzení.
- [ ] Při odesílání nelze akci spustit opakovaně.
- [ ] UI je použitelné na mobilu a ovladatelné klávesnicí.

*Checklist je pro následné testování implementace; zaškrtnutí není součástí tohoto dokumentačního úkolu.*

## 9. Doporučené ověření po implementaci

1. Přihlásit se jako hráč s odehranou aktivní rezervací, otevřít „Ohodnotit“, vybrat hvězdičky, odeslat a ověřit zprávu „Děkujeme za hodnocení“.
2. Obnovit stránku a ověřit, že karta ukazuje „Vaše hodnocení“ a tlačítko zmizelo.
3. Odeslat dialog bez výběru hvězdiček a ověřit chybu „Vyberte počet hvězdiček od 1 do 5.“
4. Ověřit, že budoucí a zrušená rezervace tlačítko „Ohodnotit“ nenabízí.
5. Zkusit ohodnotit stejnou rezervaci znovu (například ve dvou záložkách) a ověřit hlášku „Tuto rezervaci už jste ohodnotili.“
6. Ověřit chování s vypršelým tokenem, mobilní zobrazení a ovládání klávesnicí.

## 10. Související soubory

- [`docs/api.md`](api.md) – datový a chybový kontrakt pro `review/create` (oddíl 9) a `reservation/listMy`.
- [`docs/openapi.yaml`](openapi.yaml) – OpenAPI definice endpointů.
- [`docs/api-review-list-by-venue.md`](api-review-list-by-venue.md) – zobrazení hodnocení sportoviště (navazující úkol).
- [`docs/frontend-reservation-cancel.md`](frontend-reservation-cancel.md) – stejná stránka „Moje rezervace“, zrušení rezervace.
- `frontend/src/components/MyReservations.tsx`, `frontend/src/components/ReviewReservationButton.tsx`, `frontend/src/lib/reviews.ts` – implementace stránky, dialogu a volání API.
- `frontend/test/ReviewReservationButton.test.tsx`, `frontend/test/MyReservations.test.tsx` – automatické testy.

**Poznámka:** Dokument byl porovnán s implementací v `main` (commity `edc9034` a PR #83, 16.–18. 12. 2026). Popisuje chování podle kódu; aplikace nebyla při psaní dokumentu spuštěna.
