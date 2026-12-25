# Dokumentace API – Návštěvník zobrazí hodnocení sportoviště

## Stav dokumentace

Návrh kontraktu pro `review/listByVenue`. Kontrola větve `main` k 13. 12. 2026, commit `35c219e`: gateway už řadí tento endpoint mezi veřejné, ale `review-service` zatím obsahuje pouze `/health`. Parametry, odpověď a pravidla níže jsou určeny k implementaci; nepopisují hotovou funkci. Převzatý datový model vychází z `Review` v `db/prisma/schema.prisma`, formát odpovědí z `docs/api.md`.

## Základní informace

- **Command:** `review/listByVenue`
- **HTTP metoda:** `GET`
- **URL přes gateway:** `/api/review/listByVenue`
- **Služba:** `review-service`
- **Application profiles:** návštěvník, přihlášený uživatel
- **Účel:** zobrazit hodnocení vybraného sportoviště. Přihlášení ani role správce se nevyžadují.

## Vstup

Parametry se posílají v URL, požadavek nemá JSON tělo.

- **venueId** – povinné UUID sportoviště.
- **pageIndex** – nepovinné celé číslo od 0, výchozí hodnota 0.
- **pageSize** – nepovinné celé číslo od 1 do 100, výchozí hodnota 20.

```http
GET /api/review/listByVenue?venueId=30000000-0000-4000-8000-000000000001&pageIndex=0&pageSize=20
Accept: application/json
```

Neplatné nebo chybějící `venueId`, záporná či nečíselná stránka a velikost stránky mimo povolený rozsah ukončí zpracování chybou `invalidDtoIn`. Neznámé parametry se ignorují a vrátí se varování `unsupportedKeys`.

## Zpracování

1. Zvalidovat vstupní parametry a doplnit výchozí hodnoty stránkování.
2. Ověřit existenci sportoviště u služby, která spravuje sportoviště. Neexistující sportoviště vrátí HTTP 404.
3. Načíst hodnocení s odpovídajícím `venueId`, seřadit od nejnovějšího podle `createdAt`; při shodě času použít `id` jako druhý řadicí klíč.
4. Vrátit požadovanou stránku a celkový počet hodnocení daného sportoviště. Požadavek data nemění ani nevytváří auditní záznam.

Existující sportoviště bez hodnocení i stránka za koncem seznamu vracejí HTTP 200 s prázdným `itemList`. `pageInfo.total` vždy označuje počet všech hodnocení sportoviště, nikoli délku aktuální stránky.

## Výstup

HTTP 200. Každé hodnocení obsahuje `id`, `venueId`, `rating`, `comment` a `createdAt`. `rating` je celé číslo 1–5, `comment` je text do 2 000 znaků nebo `null`. Čas je ve formátu ISO 8601. Veřejná odpověď podle tohoto návrhu neobsahuje interní `reservationId` ani `playerId`. `averageRating` je průměr ze všech hodnocení sportoviště (ne jen z aktuální stránky) zaokrouhlený na jedno desetinné místo, bez hodnocení `null`.

```json
{
  "itemList": [
    {
      "id": "70000000-0000-4000-8000-000000000001",
      "venueId": "30000000-0000-4000-8000-000000000001",
      "rating": 5,
      "comment": "Dobře udržované kurty a příjemné prostředí.",
      "createdAt": "2026-12-12T18:30:00.000Z"
    }
  ],
  "pageInfo": {
    "pageIndex": 0,
    "pageSize": 20,
    "total": 1
  },
  "averageRating": 5,
  "uuAppErrorMap": {}
}
```

## Chyby a varování

- **400 – `review/listByVenue/invalidDtoIn`**: „Vstupní data nejsou platná.“ Podrobnosti jsou v `invalidTypeKeyMap`, `invalidValueKeyMap` a `missingKeyMap`.
- **404 – `review/listByVenue/venueDoesNotExist`**: „Sportoviště nenalezeno.“ `paramMap` obsahuje `venueId`.
- **500 – `review/listByVenue/unexpectedError`**: „Neočekávaná chyba serveru.“ Interní podrobnosti se klientovi neposílají.
- **200 – `review/listByVenue/unsupportedKeys`**: varování „Vstupní data obsahují nepodporované klíče.“ `paramMap.unsupportedKeyList` obsahuje jejich názvy.

Příklad navržené odpovědi pro neexistující sportoviště:

```json
{
  "uuAppErrorMap": {
    "review/listByVenue/venueDoesNotExist": {
      "type": "error",
      "message": "Sportoviště nenalezeno.",
      "paramMap": {
        "venueId": "30000000-0000-4000-8000-000000000001"
      }
    }
  }
}
```

Gateway může při chybě konfigurace vrátit HTTP 503 s kódem `gatewayUnavailable`. Samotné zobrazení hodnocení nevyžaduje JWT.

## Ověření po implementaci

- Nepřihlášený návštěvník získá hodnocení existujícího sportoviště.
- Vrací se pouze hodnocení požadovaného sportoviště a v uvedeném pořadí.
- Stránkování zachová celkový počet záznamů a nemění pořadí při shodném čase.
- Sportoviště bez hodnocení vrátí prázdný seznam; neexistující sportoviště chybu 404.
- Neplatný vstup vrátí 400, nepodporované parametry pouze varování.
- Veřejná odpověď nezveřejňuje interní identifikátory hráče a rezervace.

Tyto scénáře jsou podklady pro testování, nikoli záznam o již provedených testech.
