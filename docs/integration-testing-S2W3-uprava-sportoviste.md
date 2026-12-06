# Integrační testování FE a BE – Správce upraví sportoviště

Datum: 2. 12. 2026

Prostředí: https://sport-slot.vercel.app/, Google Chrome ve Windows

Účet: přihlášený správce MANAGER, vlastník testovacího sportoviště

Testovací sportoviště: QA Vlad S2 02-12-2026

Odkaz: https://sport-slot.vercel.app/venues/78b0aba1-21ac-44ac-81d0-55faaaf8ceee

Formulář: https://sport-slot.vercel.app/venues/78b0aba1-21ac-44ac-81d0-55faaaf8ceee/edit

Tester: Vladislav Diatel

Příprava

Bylo vytvořeno samostatné sportoviště s adresou Testovací 2026, městem Praha, testovacím popisem a otevírací dobou každý den 08:00–22:00. Následně byl přidán kurt QA Kurt S2. Existující sportoviště ostatních členů týmu nebyla měněna.

## Průběh testu

VE-01 – Předvyplnění a stav bez změn
Editor načetl název, adresu, město, popis a otevírací dobu založeného sportoviště. Zobrazil „Žádné změny“ a zakázané tlačítko Uložit změny.
Výsledek: PASS.

VE-02 – Povinný název
Po vymazání názvu a odeslání formuláře se zobrazilo „Pole je povinné.“. Formulář zůstal otevřený.
Výsledek: PASS.

VE-03 – Změna názvu a města
Název byl změněn na „QA Vlad S2 02-12-2026 upraveno“ a město na Brno. Po uložení i obnovení detailu byly nové hodnoty zachované; nezměněná adresa Testovací 2026 zůstala původní.
Výsledek: PASS.

VE-04 – Vymazání nepovinného popisu
Popis byl vymazán a uložen. Po opětovném otevření editoru bylo pole prázdné.
Výsledek: PASS.

VE-05 – Změna otevírací doby
Byla použita předvolba „Všední dny 7-22, víkend 9-20“. Po uložení a obnovení detail zobrazoval Po–Pá 07:00–22:00 a So–Ne 09:00–20:00. Stejné hodnoty byly znovu předvyplněné v editoru.
Výsledek: PASS.

VE-06 – Výběr ilustrační fotografie
Byla vybrána fotografie Fotbal. Před uložením vzrostl počet změn, po uložení a opětovném otevření editoru byla fotografie označená jako vybraná a zobrazovala se v náhledu.
Výsledek: PASS.

VE-07 – Vrácení neuložené změny
Název byl dočasně změněn na „QA neulozeny pokus“. Tlačítko Vrátit obnovilo uložený název. Počet změn se vrátil na „Žádné změny“ a ukládání bylo zakázané.
Výsledek: PASS.

VE-08 – Odebrání fotografie a nové uložení
Přes „Pokračovat bez fotky“ byla fotografie odebrána. Zároveň byl doplněn popis „Testovací objekt pro integrační testy S2. Není určen ke skutečným rezervacím.“. Po uložení, aktualizaci stránky a novém otevření editoru zůstal popis zachovaný, náhled zobrazoval „Bez fotky“ a nebyly evidovány žádné neuložené změny.
Výsledek: PASS.

VE-09 – Cizí správce
Pod stejným účtem byla otevřena editace sportoviště 00000000-0000-4000-8000-000000000101, které tomuto účtu nepatří. Zobrazilo se „Sportoviště nemůžete upravit“ a „Upravit ho může jen správce, který ho založil.“. Formulář nebyl dostupný.
Výsledek: PASS.

VE-10 – Nepřihlášený návštěvník
Editace testovacího sportoviště byla otevřena v oddělené nepřihlášené relaci. Zobrazila výzvu k přihlášení správce, nikoli editační formulář.
Výsledek: PASS.

## Automatické ověření

Lokální npm test na main ca79eb22b0be99fbcccbd774c98163cdcec3439b prošlo: celkem 319 testů. S úpravou sportoviště souvisí 4 testy VenueEditor, 11 testů venueForm a 9 testů venue/update. Backendová sada kontroluje také neplatné DTO, neexistující sportoviště, oprávnění, duplicitu a fotku nahranou jiným uživatelem.

Soubory:
- frontend/test/VenueEditor.test.tsx
- frontend/test/venueForm.test.ts
- services/venue-service/test/venueUpdate.test.js

## Závěr

V deseti provedených scénářích na nasazeném webu nebyla nalezena chyba. Uložení bylo potvrzeno novým načtením detailu a editoru. Testovala se ilustrační fotografie z nabídky; nahrání vlastního souboru nebylo ručně provedeno. Samostatný účet PLAYER, zápisy audit logu a databázové transakce nebyly ručně kontrolovány. Automatické backendové testy používají podstavenou databázi; samostatná sada test:e2e proti PostgreSQL nebyla spuštěna. Přesná revize nasazeného webu nebyla zjištěna.

Testovací sportoviště i kurt zůstaly zachované pro kontrolu výsledků. Nebyly vytvořeny žádné rezervace.
