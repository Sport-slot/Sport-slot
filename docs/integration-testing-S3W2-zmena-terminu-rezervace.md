# Integrační testování FE a BE – Hráč změní termín rezervace

Projekt: SportSlot  
Sprint: S3W2  
Datum: 20. 12. 2026  
Podklad pro úkol přidělený Václavu Mackovi  
Zpracoval: Vladislav Diatel  
Verze: `da1e156`.

## Rozsah

Dialog změny termínu, aktualizace seznamu vlastních rezervací, frontendový API klient a příkaz `POST /api/reservation/update`.

Lokálně prošlo **54 kontrol**: 7 testů `ChangeReservationButton`, 16 testů `MyReservations`, 20 testů knihovny `reservations` a 11 testů backendového endpointu. Testy komponent používají náhrady API; backendové testy spouštějí skutečnou Express route s testovací databázovou náhradou. Tyto výsledky ověřují jednotlivé části funkce, nikoli celý průchod prohlížeč–gateway–PostgreSQL.

## Výsledky

- **Dialog změny termínu – OK.** Prošly existující testy výběru a odeslání nového termínu a souvisejících stavů dialogu.
- **Vlastní rezervace – OK.** Prošly testy seznamu rezervací a navazujícího zobrazení změny.
- **Frontendová pravidla – OK.** Prošly testy dostupnosti změny, práce s původním termínem, sloty a časovým pásmem. Část testů knihovny používá výslovně mock režim.
- **Uložení a přepočet ceny – OK.** BE přijme nový interval, zachová kurt a přepočítá cenu podle ceníku. Testovaný nový interval 26. 11. 2026 15:00–17:00 UTC vrací cenu 1 000 Kč.
- **Audit změny – OK.** Backendový test ověřil požadavek na zápis `reservation/update` v transakci s původním i novým termínem.
- **Validace – OK.** Chybějící ID nebo neplatný interval vracejí chybu. Pokus změnit kurt přes nepodporované `courtId` je ignorován s varováním.
- **Vlastnictví – OK.** Změna cizí rezervace je odmítnuta stavem 403; neexistující rezervace stavem 404.
- **Zrušená rezervace – OK.** Změna je odmítnuta stavem 409.
- **Časový limit – OK.** Backend odmítá změnu od hranice 24 hodin před původním začátkem.
- **Obsazený termín – OK.** Kolize vrací 409. Test ověřuje také převod simulovaného porušení databázového omezení na chybu obsazeného termínu.
- **Souběh se zrušením – OK.** Test ověřuje odmítnutí aktualizace, pokud rezervaci mezitím zrušil jiný požadavek.

## Spuštění kontrol

Z kořene repozitáře:

```sh
node --test services/reservation-service/test/reservationUpdate.test.js
```

Ze složky `frontend`:

```sh
node ../node_modules/vitest/vitest.mjs run test/ChangeReservationButton.test.tsx test/MyReservations.test.tsx test/reservations.test.ts --maxWorkers=1 --no-file-parallelism
```

## Závěr

Všech 54 spuštěných lokálních kontrol prošlo bez selhání. Ruční změna skutečné rezervace na nasazené aplikaci nebyla při tomto ověření dokončena kvůli problému s přihlášením. Po jeho opravě zbývá potvrdit změnu, obnovení stránky, novou cenu a uvolnění původního termínu na nasazeném prostředí.
