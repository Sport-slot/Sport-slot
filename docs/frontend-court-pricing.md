# Ceník kurtu

Správce zde nastavuje hodinové ceny konkrétního kurtu. Pravidlo určuje den v týdnu, čas od–do a cenu za hodinu. Stejný interval a cenu lze přidat pro více dní najednou.

## Přístup ke stránce

Ceník se otevírá z detailu sportoviště na adrese:

```text
/venues/[id]/courts/[courtId]/prices
```

`id` je ID sportoviště a `courtId` ID kurtu. Stránka `CourtPricingPage` používá `RequireRole` s rolí `MANAGER`. Nepřihlášenému uživateli nabídne přihlášení. Komponenta `CourtPricing` potom ověří, že kurt patří zvolenému sportovišti a `venue.isOwner` je `true`.

Backend při vytváření pravidla kontroluje vlastnictví sportoviště a vyžaduje role `PLAYER` a `MANAGER`.

## Přehled ceníku

Po otevření se paralelně načte detail sportoviště a seznam cenových pravidel. Během načítání je zobrazený skeleton. Po načtení se otevře editor `PricingEditor` s týdenním kalendářem `PriceCalendar` a formulářem nového pravidla.

Kalendář zobrazuje sedm dní, barevná cenová pásma a úseky bez ceny. Kliknutí na nepokrytý úsek předvyplní den a čas ve formuláři. Nově přidaná pravidla jsou zvýrazněná. Souhrn ukazuje počet úseků bez ceny, případně informaci, že má cenu celá otevírací doba. Na menší obrazovce lze kalendář posouvat vodorovně.

V záhlaví je název sportoviště, odkazy na ceníky ostatních kurtů a odkaz zpět na detail sportoviště.

## Přidání pravidla

- **Dny** (`values.days`) — Alespoň jeden den, Po–Ne (1–7). Lze zvolit více dní.
- **Od** (`values.startTime`) — Čas ve formátu `HH:MM`, dřívější než „do“. Vstup má krok 15 minut.
- **Do** (`values.endTime`) — Čas ve formátu `HH:MM`, pozdější než „od“.
- **Cena za hodinu** (`values.price`) — Povinná částka od 0 do 99 999 999,99 Kč, nejvýše dvě desetinná místa. Lze použít čárku nebo tečku.

Pro výběr dní jsou k dispozici předvolby **Pracovní dny**, **Víkend** a **Celý týden**. U prázdného ceníku formulář začíná pracovními dny a rozsahem od nejdřívějšího otevření do nejpozdějšího zavření sportoviště. Pokud otevírací doba chybí, použije 08:00–22:00. U existujícího ceníku nabídne první nepokrytý úsek.

Po kliknutí na **Přidat do ceníku** proběhne kontrola povinných hodnot, pořadí časů a překryvu s pravidly každého vybraného dne. Překryv odeslání zablokuje, navazující intervaly jsou povolené. Oprávnění i překryv znovu kontroluje backend.

Požadavky se odesílají postupně, jeden pro každý den. Během ukládání jsou vstupy a tlačítko zakázané. Uložená pravidla se doplní do lokálního seznamu `rules`, zobrazí se potvrzení s dny, časem a cenou a formulář nabídne další nepokrytý úsek.

Vícedenní uložení není společná transakce. Pokud se některé dny uloží a další požadavek selže, již vytvořená pravidla zůstanou v kalendáři a odeberou se z výběru dní. Chybová zpráva uvede, které dny se podařilo uložit; rozepsané hodnoty zůstanou zachované.

Tato stránka podporuje přidávání pravidel. Úprava ani mazání existujících pravidel zde nejsou zavedené. Nové pravidlo nemění cenu již vytvořených rezervací.

## Napojení na API

- **`GET /api/venue/get?id={id}`** — Detail sportoviště, jeho kurty, otevírací doba a údaj `isOwner`.
- **`GET /api/priceRule/listByCourt?courtId={courtId}`** — Cenová pravidla vybraného kurtu.
- **`POST /api/priceRule/create`** — Vytvoření pravidla pro jeden den; vyžaduje Bearer JWT.

Tělo požadavku na vytvoření pravidla obsahuje `courtId`, `dayOfWeek`, `startTime`, `endTime` a `pricePerHour`. Frontend převede vyplněnou cenu na číslo a po úspěchu pracuje s pravidlem vráceným API.

## Chybové stavy

Neexistující kurt zobrazí „Kurt nenalezen“. Pokud správce sportoviště nevlastní, zobrazí se „Ceník nemůžete upravit“. Ostatní chyby při načítání zobrazí zprávu a tlačítko **Zkusit znovu**.

Při ukládání se zpráva zobrazí přes `ErrorBanner`. Platí to i pro konflikt `priceRuleOverlap` (HTTP 409). Při chybě zůstane formulář vyplněný; u částečného úspěchu se zachovají již uložená pravidla.

## Soubory a testy

- [Stránka CourtPricingPage](../frontend/src/app/venues/[id]/courts/[courtId]/prices/page.tsx)
- [Komponenty CourtPricing, PricingEditor a PriceCalendar](../frontend/src/components/court-form/CourtPricing.tsx)
- [Pomocné funkce pro cenová pravidla](../frontend/src/lib/priceRules.ts)
- [Testy CourtPricing](../frontend/test/CourtPricing.test.tsx)
- [Testy priceRules](../frontend/test/priceRules.test.ts)

Při lokální kontrole prošlo 6 testů `CourtPricing` a 9 testů `priceRules`. Kontrola nezahrnovala ruční průchod nasazenou aplikací ani skutečnou databázi.

Dokumentace odpovídá commitu `31cf604` z větve `main`, ověřeno 29. 11. 2026.
