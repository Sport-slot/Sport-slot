# Integrační testování FE a BE – Správce zobrazí rezervace svého sportoviště podle kurtů

Projekt: SportSlot  
Sprint: S3W2  
Zpracoval: Vladislav Diatel  
Automatizované ověření: 20. 12. 2026  
Verze: `da1e156`, doplněná lokálním integračním testem.

## Rozsah

Přehled `/venues/{id}/reservations` a příkaz `GET /api/reservation/listByVenue`. Kontrola zobrazení rezervací podle kurtů, souhrnů, změny data a chybových stavů.

Lokálně prošlo **23 kontrol**: 13 testů backendového endpointu, 7 testů komponenty `VenueReservations` a 3 doplněné testy propojení FE a BE. Integrační test používá skutečný frontendový klient, komponentu a Express route; transport zajišťuje Supertest. Databáze a ověřená identita od gateway jsou testovací náhrady. Nejde o end-to-end ověření nasazené databáze a přihlášení.

## Výsledky

- **Rozdělení podle kurtů – OK.** Rezervace je ve správné sekci; kurt bez rezervací zůstává v přehledu.
- **Údaje rezervace – OK.** FE zpracuje backendové DTO a zobrazí jméno hráče a čas v pražském pásmu. Testovací interval 09:00–11:00 UTC se zobrazí jako 10:00–12:00.
- **Souhrny – OK.** Aktivní dvouhodinová rezervace za 800 Kč dává 1 rezervaci, 2 h obsazenosti a tržbu 800 Kč.
- **Zrušené rezervace – OK.** Ve výchozím stavu jsou skryté, přepínač je zobrazí. Do obsazenosti a tržby se nezapočítají.
- **Výběr dne – OK.** Test komponenty ověřuje změnu URL po přepnutí dne a návrat na dnešek. Backendové testy ověřují hranice dne v Europe/Prague včetně změn letního času.
- **Prázdné sportoviště – OK.** Backend vrací prázdný seznam kurtů; FE nabízí přidání kurtu.
- **Cizí sportoviště – OK.** Skutečná odpověď BE 403 se v integračním testu promítne do zprávy „Rezervace nemůžete zobrazit“.
- **Validace a oprávnění – OK.** BE odmítá neplatné UUID a datum, chybějící ověřenou identitu i uživatele bez role MANAGER. Neexistující sportoviště vrací 404.
- **Výpadek a opakování – OK.** Po simulované chybě databáze FE zobrazí chybu; po „Zkusit znovu“ se data načtou.

## Ověření nasazené aplikace

Dne 16. 12. 2026 bylo v Chrome účtem správce otevřeno testovací sportoviště **QA Vlad S2 02-12-2026 upraveno**, ID `78b0aba1-21ac-44ac-81d0-55faaaf8ceee`.

- Otevření přes **Moje sportoviště → Rezervace – OK**.
- Zobrazení kurtu **QA Kurt S2**, nulových souhrnů a textu „Volno celý den“ – **OK**.
- Přepnutí z 16. na 17. prosince a načtení vybraného dne – **OK**.

Na těchto dnech nebyla žádná rezervace. Zobrazení naplněného přehledu bylo ověřeno lokálně testovacími daty, nikoli na nasazeném prostředí. Opakování ručního testu 20. 12. bránil problém s přihlášením přes Google; tento problém se eviduje samostatně v bug reportu.

## Spuštění kontrol

Z kořene repozitáře:

```sh
node --test services/reservation-service/test/reservationListByVenue.test.js
```

Ze složky `frontend`:

```sh
node ../node_modules/vitest/vitest.mjs run test/VenueReservations.test.tsx test/VenueReservations.integration.test.tsx --maxWorkers=1 --no-file-parallelism
```

Soubor `VenueReservations.integration.test.tsx` je součástí tohoto odevzdání a je potřeba jej uložit do `frontend/test/`.

## Závěr

V ověřeném lokálním rozsahu všechny kontroly prošly. Základní otevření přehledu a přepnutí dne byly potvrzeny také na nasazené aplikaci. Po obnovení přihlášení zbývá na nasazené verzi zopakovat scénář s existující aktivní a zrušenou rezervací.
