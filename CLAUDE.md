# LOTOTO-generator — projectbrief

Open-source webapp die uit de procesdocumentatie van een installatie automatisch
**concept-LOTO's** genereert. Bruikbaar voor elk procesbedrijf:
elk bedrijf voert zijn eigen installatie in. Niet commercieel. Licentie: MIT.

## Status (stand 2026-12-01)
Lees bij hervatten eerst deze sectie; details per stap staan onder "Bouwvolgorde".

- 2026-11-30: SOP uit het project gehaald (besluit gebruiker); repo hernoemd naar lototo-app; DB_NAME bewust ongewijzigd.
- 2026-11-30: open punten uit 7b bevestigd door de gebruiker (zie de keuzes van stap 7b); punt 4
  aangepast: een verplaatst instrument geeft nu een warning `W_INSTRUMENT_MOVED_FROM_DEXPI`.
- 2026-11-30: stap 8 (offline werken) klaar; app-versie 0.1.0; uitvoerkenmerk op elke LOTOTO.
- 2026-11-30: stap 7c (DEXPI 2.0 inlezen) klaar; app-versie 0.2.0. De zeven punten "ter bevestiging"
  zijn beoordeeld door de gebruiker en staan bij de keuzes van 7c; punt 2 en 7 aangepast en
  gebouwd in 0.3.0 (onbekende verbinding = open einde; instrument op een segment met klep/blind
  gemarkeerd als verplaatst, ook voor 1.x).
- 2026-12-01: bekende beperkingen opgelost (zoom/pan in het schema, meldingen in operatortaal); app-versie
  0.4.0. Regressie-nulmeting van alle LOTOTO-kenmerken ingevoerd (vaste regel, zie "Regressie-nulmeting").
  Keuzes onder "Ter bevestiging (beperkingen)" zijn beoordeeld (zie hieronder).
- 2026-12-01: de vier punten "ter bevestiging (beperkingen)" beoordeeld door de gebruiker (zie de keuzes
  van stap 9); punt 2 aangepast (zijdemelding noemt de zijden van het apparaat), punt 4 met gemarkeerde
  testgegevens; app-versie 0.5.0.
- 2026-12-01: praktijktest A klaar: DEXPI C01 aangevuld tot een bruikbare P&ID met een script
  (`test/fixtures/completed/`); alle vijf LOTOTO's bruikbaar; review-LOTOTO's in `review/`. Geen
  wijziging aan de app (versie blijft 0.5.0). Nog niet in de nulmeting (wacht op akkoord).

**Klaar** (alles gecommit en gepusht naar `main`, 620 tests groen, browsercontrole gedaan)
- Stap 1–4: schema, validatie, graaf, isolatie-algoritme met alle beslissingen 1–11, LOTOTO-document,
  NL/EN, Markdown-export.
- Stap 5 (5a–5d): drie schermen (Documenten, Controleren, LOTOTO maken), P&ID toevoegen met
  tekeningbestand, tagregister en editor, bevindingen per apparaat met directe herstelknoppen,
  A4-kaart (afdrukken/PDF), automatische nummers voor onderdelen zonder tag.
- Stap 6: opslag in IndexedDB (één project per browser), JSON-export/-import met vinkje
  "Tekening- en DEXPI-bestanden weglaten".
- Stap 7a: eigen XML-lezer en DEXPI 1.x-lezer (Proteus), getest op 46 officiële DEXPI-bestanden
  (`test/fixtures/dexpi/`, CC BY 4.0); `scripts/dexpi.js` toont wat herkend is.
- Stap 7b: DEXPI 1.x inlezen in het project (voorvertoning, importverslag, herstelknoppen,
  "Omzetten naar aftap/vent", kader "Kleptype uit DEXPI – bevestig ter plaatse").
- Stap 7c: DEXPI 2.0 inlezen (`src/core/dexpi-model.js`) naar hetzelfde tussenmodel als 1.x; de
  2.0-referentie geeft hetzelfde project als 1.3 C01.
- Stap 8: offline werken (service worker), melding "Nieuwe versie beschikbaar – herladen",
  versienummer en uitvoerkenmerk op elke LOTOTO (zie stap 8 onder "Bouwvolgorde" en "Versiebeleid").
- Stap 9: bekende beperkingen opgelost: zoom en pan in het schema (Controleren en LOTOTO maken), het
  schema springt naar het onderdeel bij een bevinding of herstelknop, meldingen in operatortaal.
- Faalvarianten M1…M48 en F1…F8 (`test/helpers/variants.js`).
- Regressie-nulmeting: invoer- en uitvoerkenmerk van 333 LOTOTO's (`test/lototo-baseline.test.js`).
- Praktijktest A: C01 aangevuld (`test/fixtures/completed/c01-completion.js`), vijf bruikbare
  LOTOTO's als Markdown in `test/fixtures/completed/review/` (`test/completed-c01.test.js`).

**Volgende stappen** (volgorde besloten door de gebruiker, 2026-10-26; bijgewerkt 2026-12-01)
1. **Beoordeling van de review-LOTOTO's** van praktijktest A door de gebruiker (als operator), en
   oordeel over "Ter bevestiging (praktijktest A)" en de "Bevindingen (praktijktest A)".
2. **Praktijktest met een echte P&ID** (deel B).
3. **Daarna HMB-laag** (massa- en energiebalans: druk, temperatuur, medium per leiding). Plan
   voorleggen: invoerformaat, koppeling aan leidingen, massabalanscontrole, en wat dit voor de
   LOTOTO betekent (bv. double block & bleed, afkoelen, restdruk).

**Open punten**
- De lijsten "Ter bevestiging (praktijktest A)" en "Bevindingen (praktijktest A)" hieronder wachten op
  het oordeel van de gebruiker.
- Bekende beperkingen:
  - Vendorexports in DEXPI 1.2 hebben vaak lege `<Connection>`-elementen: veel open einden, die
    de gebruiker met de hand moet aanvullen.
  - In C01 heeft de tank twee chambers zonder koppeling aan de nozzles: zijde moet met de hand.
  - De service worker dekt de app onder `/lototo-app/`; het adres zonder slash aan het eind
    (`/lototo-app`) is een doorverwijzing van GitHub Pages en werkt offline niet.
- Zie ook "Later (na de MVP)" onderaan, o.a. de optionele AI-koppeling, de projectinstelling
  "handkleppen hebben geen eigen tag", DEXPI opnieuw importeren, meerdere projecten per browser.

## Ter bevestiging (praktijktest A)
Keuzes bij het aanvullen van C01 (`test/fixtures/completed/c01-completion.js`, elke wijziging met reden);
alles fictief en gemarkeerd "TEST – fictief aangevuld". Gebouwd met de voorzichtigste optie.
1. **Het aangevulde project is NIET in de nulmeting opgenomen** (vaste regel: alleen na akkoord). Voorstel:
   opnemen als eigen geval (`completed C01`, vijf LOTOTO's), in een eigen commit. Ook niet getest: dat de
   bestanden in `review/` gelijk zijn aan de huidige uitvoer (dat zou een tweede nulmeting zijn); ze worden
   gemaakt met `node test/fixtures/completed/review.js`.
2. **Tank T4750 met twee chambers**: alle vier leidingen en TICSA4750.03 op Chamber-1; Chamber-2 krijgt een
   eigen aftap en vent (eigen sectie). DEXPI zegt niet wat de chambers zijn (beide DN 20000, ontwerpdruk 0,1
   en 0,05 bar). **Alternatief:** de zijden weghalen (tank als één ruimte), of een andere verdeling.
   **Na vergelijking met de originele tekening** (`review/AANVULLINGEN.md`): geen mantel of spiraal getekend,
   geen leiding op Chamber 2; het enige in de tank is vermoedelijk een thermowell (N7, TICSA4750.03). Het
   alternatief (zijden weghalen) past beter; niet gewijzigd.
3. **Dertien handafsluiters toegevoegd** (C01 heeft geen afsluiters bij de off-page-aansluitingen en rond de
   regelkleppen): zuig- en persafsluiter P4711, blokafsluiters vóór en na HV4750.01 en PV4712.02, vóór en
   na SV 104.01, afvoer naar X-002, koelwateraanvoer en -retour bij H1007 en H1008. Zonder deze is elke
   LOTOTO onbruikbaar (open eind off-page) of omvat hij de hele installatie. **Alternatief:** alleen
   afsluiters bij de off-page-aansluitingen (dan grenzen over meerdere apparaten).
4. **Veiligheidsklep SV 104.01**: blokafsluiter vóór én na (normaal vergrendeld open, CSO), zodat de
   PSV-leiding in geen enkele grens een eigen sectie wordt. **Alternatief:** één afsluiter plus aftap en vent
   op het stuk tussen PSV en afsluiter. Let op bevinding 3.
5. **Instrumentafsluiters V-005 (naar PI4712.01) en V-007 (naar PICSA4712.02)** blijven isolatiepunten: de
   LOTOTO sluit en vergrendelt ze, de meters vallen buiten de grens (`W_NO_PRESSURE_GAUGE` in elke sectie).
   Niet omgezet en niet verplaatst (de app verplaatst niets uit zichzelf). **Alternatief:** het instrument op
   het T-stuk zetten en de aftak verwijderen (wijzigt de DEXPI-topologie). Zie bevinding 1.
6. **Aftappen naar open riool, vents naar atmosfeer**: medium onbekend (geen HMB). **Alternatief:** gesloten
   afvoer (dan per sectie een vent naar atmosfeer verplicht, beslissing 10).
7. **Chamber-2 van H1007 en H1008 = koelwater**, de vier onbekende aansluitingen off-page (koelwaternet).
   Gekozen omdat TV4750.03 open faalt (koeling). **Alternatief:** battery-limit, of een ander medium.
8. **Tekeninggegevens**: revisie R2.2 blijft zoals in het DEXPI-bestand; as-built door "TEST – fictief
   aangevuld"; revisiedatum en as-built op 01-12-2026 (een datumveld kan geen markering dragen).
9. **Niet aangevuld** (niet nodig voor bruikbaarheid): tags van T-stukken (warning "niet-getagd T-stuk" in de
   LOTOTO's van P4712 en H1008), terugslagklep V-002 en de blindflenzen (in geen grens). Kleptypen uit
   DEXPI en instrumentplaatsen niet bevestigd (veldcontroles).
10. **Actuatorlucht ook voor HV4750.01 en PV4712.02** (gevraagd), hoewel ze in geen grens liggen; voor
    TV4750.03 nodig (FO binnen de grens van H1008).

## Bevindingen (praktijktest A)
Wat opviel tijdens het aanvullen; nog niets voor gebouwd.
1. **Instrumentafsluiter wordt isolatiepunt** (veiligheid/bruikbaarheid): een manometer achter zijn
   afsluiter (DEXPI: klep + blindflens met instrument) maakt van die afsluiter een isolatiepunt; de LOTOTO
   sluit hem en de meter valt buiten de grens. Gevolg: in geen enkele sectie een drukmeter, de druk-try-out
   steunt alleen op "vent open zonder uitstroming". Er is geen manier om "instrumentafsluiter, open laten"
   vast te leggen. Het sluiten van de afsluiter van PICSA4712.02 (regeling/alarm) kan bovendien een regeling
   of interlock beïnvloeden; de app waarschuwt daar niet voor.
2. **Geen "afsluiter in een leiding invoegen"**: in de editor zijn dat drie handelingen (klep toevoegen,
   leidingeinde omzetten, nieuwe leiding met de juiste zijde). Hier dertien keer nodig.
3. **Blokafsluiter van een veiligheidsklep als isolatiepunt, zonder waarschuwing** (veiligheid): in de LOTOTO
   van T4750 wordt HV4712.04 (na SV 104.01, normaal CSO) gesloten, terwijl de perszijde van P4712, die de PSV
   beveiligt, in die LOTOTO niet geïsoleerd is: de overdrukbeveiliging valt weg. De app kent geen normale
   stand (LO/LC/CSO) en meldt dit niet. Ook ontbreekt bij een CSO-klep de stap "verzegeling verbreken met
   toestemming".
4. **Volgorde van sluiten**: isolatiepunten staan op volgorde van tag, niet in een proceslogische volgorde
   (bv. persafsluiter vóór zuigafsluiter, PSV-blokafsluiter apart).
5. **Zijden heten "Chamber 1 / Chamber 2"** (uit DEXPI): voor een operator betekenisloos; er is geen
   eenvoudige manier om ze "proceszijde / koelwaterzijde" te noemen.
6. **Delen van een leidingnummer**: een sectie noemt "47123" ook als alleen het stuk na HV4750.12 erin
   ligt; alleen de grenzen ("tussen …") maken duidelijk welk stuk.
7. **"(automatisch nummer, niet op de tekening)"** staat bij elk niet-getagd T-stuk telkens opnieuw, ook
   meermaals per melding en in de sectietabel: lastig leesbaar.
8. **Schema**: terminal, leiding en T-stuk hebben geen omschrijving; fictieve gegevens zijn daar alleen via
   "sluit aan op" (terminal) te markeren.
9. **Zijde kiezen per leiding**: vijf keer "Zijde kiezen" voor dezelfde tank; geen manier om alle
   aansluitingen van een apparaat in één keer een zijde te geven.
10. **Medium onbekend**: de keuze open/gesloten afvoer voor aftappen is zonder HMB willekeurig.
11. **Geraakte instrumenten**: in de LOTOTO van T4750 staat TICSA4750.03, maar niet dat die TV4750.03 op
    H1008 regelt (buiten de grens); zonder interlock-/regelkringlaag kan de app dat niet weten.

**Werkomgeving**
- Er wordt op twee laptops gewerkt: begin elke sessie met `git pull`.
- Windows; Python is niet beschikbaar. Tests: `npm test`. App: `npm start` → http://localhost:8000/.
- Browsercontroles draaiden via een eigen script over het DevTools-protocol (headless Edge) in de
  sessie-scratchpad; die scripts staan niet in de repository en moeten zo nodig opnieuw gemaakt worden.
- Repository: `OPERATORANDAI/lototo-app` (privé).

## Doelgroep
- Procesbedrijven van elke omvang (ook klein, zonder dure engineeringsoftware)
- Operators, wachtchefs, procestechnologen, veiligheidskundigen
- Opleiders (laten zien hoe procesdocumenten samenhangen)

## Invoer — lagenmodel
Elk document is een laag; meer lagen = rijkere en veiligere output.

| Laag | Rol |
|---|---|
| P&ID | Topologie: apparaten, leidingen, kleppen, instrumenten, energiebronnen |
| HMB (massa- en energiebalans) | Druk, temperatuur, medium, flow per lijn |
| HAZOP | Gevaren en maatregelen |
| Alarmlijst | Alarmen per tag |
| Interlock- / C&E-matrix | Oorzaak → actie |
| SFC | Stappen en transities (opstarten, afschakelen) |

**Minimumeisen**
- **LOTO vereist een P&ID.** Zonder P&ID geen LOTO, nooit.
- Een **gedeeltelijke P&ID** is toegestaan (het stuk rond het apparaat tot de isolatiegrenzen).
- Elke P&ID heeft verplicht: **revisienummer, revisiedatum, "as-built geverifieerd door / op"**.
  Deze gegevens staan zichtbaar op elke gegenereerde LOTO.
- Een **volledigheidsmeter** toont welke lagen aanwezig zijn; elke output vermeldt welke lagen
  níet zijn meegenomen.

**P&ID-invoer**
1. DEXPI-import (XML) — eerste prioriteit
2. Handmatige editor — eerste prioriteit
3. PDF/scan-herkenning via AI — later, altijd gevolgd door een verificatiescherm

## Uitvoer
- **Concept-LOTOTO** (Lock Out, Tag Out, Try Out; besluit gebruiker 2026-10-25): isolatiepunten
  (kleppen, blinden, breakers), aftap- en ventpunten, drukloos maken / afkoelen, geraakte
  interlocks en alarmen, en een verplichte try-out met aftekening (beslissing 11).
  "LOTO" elders in dit document betekent deze LOTOTO-uitvoer. In code heet het `lototo`; de
  repository heet `lototo-app` (hernoemd 2026-11-30; daarvoor `lototo-sop-app`). De IndexedDB-naam
  (`DB_NAME` in `src/ui/storage.js`) blijft `lototo-sop-app`, zodat opgeslagen projecten te vinden blijven.
- Altijd status **CONCEPT** tot goedkeuring door een bevoegd persoon (naam, datum)
- Export: print/PDF-vriendelijke weergave, projectbestand (JSON)

## Veiligheidsregels (niet onderhandelbaar)
1. **Isolatielogica is deterministisch** (graafalgoritme op de P&ID). Herhaalbaar en testbaar.
2. **AI bepaalt nooit isolatiepunten.** AI mag alleen: tekst formuleren, inconsistenties
   signaleren, vragen beantwoorden.
3. **Nooit stil falen.** Een stroompad dat niet geïsoleerd kan worden, een onbekend kleptype
   of een ontbrekende verbinding → expliciete fout/waarschuwing in de output.
4. Duidelijke disclaimer in app en README: output is een concept; het bedrijf is
   verantwoordelijk voor controle en goedkeuring.
5. Bij twijfel over veiligheidslogica: vraag het aan de gebruiker, niet aannemen.

## Natuurwetten en normen (expliciet in code en uitleg verwerken)
- Massabalans: Σṁ_in − Σṁ_uit = dm/dt (HMB-sluitingscontrole)
- Energiebalans: Σ(ṁ·h)_in − Σ(ṁ·h)_uit + Q − W = dE/dt
- Restdruk ingesloten gas: pV = nRT; thermische expansie van ingesloten vloeistof → drukopbouw
- Afkoelen: Q = m·c_p·ΔT
- Normen: ISA-5.1 (P&ID-symbolen), DEXPI, IEC 61131-3 (SFC), ISA-18.2 / IEC 62682 (alarmen),
  IEC 61511 (SIS/interlocks), Arbobesluit en NEN 3140 (isolatie / elektrisch)

## Architectuur
- **Volledig statisch**, gehost op **GitHub Pages** — geen backend, geen server-database.
- Vanilla JavaScript met ES-modules, **geen build-stap**. Eenvoudig te onderhouden.
- Opslag: IndexedDB in de browser + export/import van projectbestand (JSON).
- Offline bruikbaar via service worker (`sw.js`, stap 8).
- Privacy: alle plantdata blijft in de browser van de gebruiker.
- AI optioneel, later: koppeling met lokale Ollama (localhost) of model in browser (WebGPU).
  De kern werkt volledig zonder AI.
- Tests: `node --test` voor alle logica (vooral isolatie-algoritme). Node alleen voor ontwikkeling.
- Lokaal bekijken: `npm start` (= `node scripts/serve.js`) → http://localhost:8000/. ES-modules
  laden niet via `file://`. De server luistert alleen op 127.0.0.1 en serveert geen dot-bestanden.

## Datamodel (uitgangspunt, mag verfijnd worden)
- `Project` — installatie, metadata, aanwezige lagen
- `Equipment` — tag, type (vat, pomp, warmtewisselaar, kolom…), omschrijving
- `Valve` — tag, type (hand, regel, on/off, terugslag, veiligheid), fail-positie,
  `canIsolate` (terugslagklep en regelklep tellen NIET als isolatie)
- `Blind` — blindflens / brilflens
- `Drain` / `Vent` — aftap- en ventpunten
- `Instrument` — tag, type, gekoppelde alarmen/interlocks
- `EnergySource` — elektrisch (MCC/breaker), pneumatisch, hydraulisch, gekoppeld aan apparaat
- `Line` — verbinding tussen twee knooppunten, medium, (uit HMB) p, T, flow
- De P&ID wordt intern een **graaf**: knooppunten = componenten, randen = leidingen.
- Verfijnd en vastgelegd in `schema/project.schema.json` (bron van waarheid). Aanvullingen:
  `Junction` (T-stuk), `Terminal` (off-page / battery-limit / atmosfeer), aftap/vent/instrument
  als bijlage aan apparaat of leiding (`attachedTo`), ids uniek over het hele project,
  `canIsolate` afgeleid in code (zie beslissingen hieronder).

## Isolatie-algoritme (MVP)
- Start bij het gekozen apparaat; zoek (BFS) alle stroompaden naar buiten.
- Een pad stopt bij het eerste element met `canIsolate = true` → isolatiepunt.
- Paden die eindigen zonder isolatiepunt → **fout**, niet negeren.
- Verzamel aftap/vent binnen de geïsoleerde grens (drukloos maken, legen).
- Voeg elektrische en andere energiebronnen van het apparaat toe.
- Later: dubbele afsluiting met tussenaftap (double block & bleed) afhankelijk van medium/druk uit HMB.

## Vastgelegde beslissingen veiligheidslogica (akkoord gebruiker, 2026-10-25)
Wijzigen alleen na expliciet akkoord van de gebruiker.

**Uitgangspunten**
- Graaf is **ongericht**: stroomrichting telt niet (terugstroming, lekkende terugslagklep,
  thermische expansie).
- **Weigeren i.p.v. half resultaat**: geen P&ID, onvolledige P&ID-metadata (revisie, revisiedatum,
  as-built door/op) of een structuurfout → geen isolatielijst, alleen meldingen.
- **Elke structuurfout in het project blokkeert elke LOTO**, ook voor niet-gerelateerde apparaten.
- Schema = vorm (onvolledig werk mag opgeslagen worden); de **generator** dwingt volledigheid af.
- `canIsolate` staat **niet** in het projectbestand: afgeleid in code uit het kleptype
  (`src/core/valve-rules.js`). Override naar conservatiever (isolerend → niet) mag altijd.
- Deterministisch: gesorteerde buren en gesorteerde output; geschudde invoer → identieke output.
- Meldingen hebben ernst **error** (LOTO onbruikbaar, niet goed te keuren), **warning** (goedkeurder
  moet afvinken) of **info**. Meldingen zijn codes + parameters; tekst via i18n.
- Elk open leidingeinde eindigt expliciet: apparaat, terminal (off-page / battery-limit /
  atmosfeer), blindflens of isolerende afsluiter. Anders fout.
- Goedkeuring is gekoppeld aan een hash van de invoer; wijzigt de invoer → goedkeuring vervalt.

**Kleptypen**
| type | isoleert | override naar isolerend |
|---|---|---|
| manual | ja | n.v.t. |
| control, check, safety | nee (pad loopt door) | nooit |
| on-off | nee (standaard) | ja, zie beslissing 1 |
| unknown | nee (pad loopt door) + **error** | nooit |
| blind (alle typen) | ja (positieve isolatie) | n.v.t. |

**Beslissingen**
1. **On/off-klep** isoleert standaard niet. Overrule per klep alleen met reden, naam, datum én:
   - de **actuatorenergie** is geregistreerd als `EnergySource` die de klep voedt, met
     isolatievoorziening (komt als isolatiestap in de LOTO); ontbreekt die → **error**;
   - een beschreven **mechanische borging** (`mechanicalLock`); ontbreekt die → **error**.
   De LOTO toont bij deze klep altijd een waarschuwing.
2. **Andere apparatuur binnen de grens** → warning; de grens groeit mee. De LOTO toont in een
   **aparte, duidelijk zichtbare sectie** welke extra apparaten binnen de grens vallen, met het
   pad waarlangs ze zijn bereikt.
3. **Geen aftap binnen de grens → error; geen vent binnen de grens → error** (elk afzonderlijk).
   Reden: zonder aftap/vent is energieloosheid niet aantoonbaar (restdruk ingesloten gas,
   pV = nRT; thermische expansie ingesloten vloeistof). Twee aparte fouten, elk apart te
   overrulen: de aftap leegt (vloeistof), de vent maakt drukloos en laat lucht toe — zonder vent
   loopt een systeem niet leeg door onderdruk. Geldt **per sectie** (zie beslissing 7). Alleen te
   overrulen per doelapparaat en per sectie met beschreven **alternatieve methode, naam en
   datum** (`equipment.lototoOverrides.noDrain[]` / `noVent[]`); een overrule blijft als warning
   met de beschreven methode zichtbaar in de LOTO.
4. **Roterende apparatuur** (pump, compressor, fan, agitator) en **elektrische verwarmer**
   (electric-heater, akkoord gebruiker 2026-10-25) zonder energiebron → error;
   energiebron zonder isolatievoorziening → error. **Open eind naar atmosfeer** zonder
   isolatie → warning; naar off-page / battery-limit → error (met volledig pad).
5. **Zijden van een apparaat** (herzien, akkoord gebruiker 2026-10-25; was: één knooppunt).
   - Een apparaat kan **zijden** hebben (`equipment.sides`, bv. proces/koelwater bij een
     warmtewisselaar, mantel bij een reactor). Leidingen naar zo'n apparaat geven de zijde op
     (`fromSide` / `toSide`), aftap/vent/instrument op het apparaat ook (`side`), en een
     aftap/vent-overrule op het apparaat ook (`side`). Ontbreekt of onbekend → structuurfout.
   - Voor de **isolatie** blijven alle zijden van één apparaat verbonden (conservatief: een
     lekke pijp of plaat verbindt de zijden; de grens groeit over alle zijden mee). (Akkoord.)
   - Voor **secties** (beslissing 7) is elke zijde een eigen sectie: een aftap/vent op de ene
     zijde telt niet voor de andere.
   - **Warmtewisselaar (`heat-exchanger`) zonder gedefinieerde zijden binnen de grens → error**
     (`E_SIDES_NOT_DEFINED`): anders ontstaat hetzelfde gat als bij de koelwaterzijde. Een
     expliciet eenzijdig apparaat krijgt een eigen type, bv. `electric-heater`; dat heeft geen
     zijden nodig.
6. Zie uitgangspunt: elke structuurfout blokkeert elke LOTO.
7. **Splitsers delen de grens op in secties** (akkoord gebruiker, 2026-10-25).
   - Secties = de samenhangende delen van de grens (leidingen, knooppunten en apparaatzijden
     binnen de grens) als je de splitsers wegdenkt. Een splitser hoort zelf bij geen sectie.
   - **Splitsers:** terugslagklep; veiligheidsklep (PSV); isolerende klep of blind die aan beide
     kanten binnen de grens ligt (bv. warm-up-bypass, gesloten tijdens de LOTO); handklep met
     override "niet isolerend"; kleptype unknown; regelklep en on/off-klep zonder override bij
     fail-positie FC, FL, `none` (behandeld als onbekend) of onbekend. **Alleen FO splitst niet**
     (bij FL is de stand na wegvallen van de lucht onbekend), en **alleen als de actuatorenergie
     geregistreerd is** (`EnergySource` die de klep voedt): zolang de lucht erop staat kan de
     regelaar hem dichtsturen. FO zonder geregistreerde actuatorenergie splitst wel (info
     `I_FAIL_OPEN_NOT_CREDITED`). Een meegetelde FO-klep levert in de LOTO twee stappen:
     "actuatorlucht isoleren, klep gaat open" en daarna "klepstand ter plaatse controleren
     (spindel/standaanwijzer)" — een FO-klep kan vastzitten. Apparaatzijden zijn aparte secties
     (beslissing 5).
   - **Elke sectie heeft een eigen aftap én een eigen vent nodig**; ontbreekt er een → error
     per sectie (beslissing 3). Aftappen of venten **via een splitser telt niet** (bij een
     terugslagklep: restdruk door de openingsdruk, geen stroming tegen de richting in).
   - Overrule per sectie: `section` = id van een leiding of knooppunt in die sectie (bij een
     apparaat met zijden plus `side`), methode, naam, datum. Wijst `section` naar een splitser
     of naar iets buiten de grens van het doelapparaat → error (ongeldige/verouderde overrule).
   - Sectieleden in de uitvoer: ids van leidingen en knooppunten; een apparaatzijde als
     `<apparaat-id>#<zijde-id>` (bv. `E-101#cooling-water`).
   - Basisunit, LOTO P-101: secties {L-103, P-101, L-104} (aftap DR-101, vent VT-103 op het
     pomphuis) en {L-105} (vent VT-101, aftap DR-103). LOTO E-101: proceszijde (DR-102, VT-102)
     en koelwaterzijde (DR-104, VT-104).
8. **PSV-uitlaat** (akkoord gebruiker, 2026-10-25). De uitlaat van een PSV binnen de grens naar
   een fakkel- of afblaasheader (terminal off-page / battery-limit) is een extern aansluitpunt
   dat zelf geïsoleerd moet worden. Ontbreekt die isolatie → error `E_PSV_OUTLET_NOT_ISOLATED`
   (met pad). De uitlaatleiding tussen PSV en uitlaatafsluiter is een eigen sectie (de PSV
   splitst) en heeft dus een eigen aftap en vent nodig.
9. **Open eind naar atmosfeer** (terminal `atmosphere`) telt voor zijn sectie **als vent, niet als
   aftap** (hoogteligging onbekend). De aftap blijft vereist, tenzij overrule. De warning
   `W_OPEN_TO_ATMOSPHERE` blijft staan (akkoord gebruiker, 2026-10-25).
10. **Aftap naar een gesloten header** (`closed-drain` of `flare`; akkoord gebruiker 2026-10-25).
    Zo'n aftap blijft niet open: in de laatste fase luidt de stap "aftap na leeglopen sluiten en
    borgen met slot en label; drukloosheid bewaken via vent naar atmosfeer". Heeft die sectie
    geen vent naar atmosfeer (vent met afvoer `atmosphere` of open eind naar atmosfeer; een
    overrule telt niet) → error `E_NO_ATMOSPHERIC_VENT`. De warning `W_BACKFLOW_FROM_HEADER`
    blijft staan.
11. **Try Out** (akkoord gebruiker, 2026-10-25). De try-out is een **aparte, verplichte stap**
    met per controle een **aftekening (naam, datum)**, uitgesplitst per energiesoort:
    - **elektrisch** (per apparaat met elektrische voeding): startproef (lokaal starten; de motor
      mag niet draaien; bij een elektrische verwarmer een inschakelproef), **direct daarna
      "bedieningsschakelaar terug op 0/uit"**, en "bij twijfel spanningsloosheidsmeting door een
      bevoegd persoon (NEN 3140)" (uitgevoerd / niet nodig);
    - andere aandrijving (pneumatisch, hydraulisch, …): startproef en bedieningsschakelaar terug
      op 0/uit, zonder NEN 3140-regel (akkoord). Bij pneumatische of hydraulische aandrijving
      (ook naast een elektrische) eerst **opgeslagen energie drukloos maken (accumulator,
      luchtbuffervat) vóór de startproef**;
    - **druk** (per sectie, akkoord): drukmeter binnen de sectie op 0, vent open zonder
      uitstroming (ook via open eind of alternatieve methode). In een sectie **zonder drukmeter**
      de waarschuwing "controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat
      het systeem drukloos is" in de try-out-regel, én een aparte melding `W_NO_PRESSURE_GAUGE`
      (warning: de goedkeurder ziet hem en vinkt hem af; akkoord gebruiker). Drukmeter = ISA-code
      P met afleesfunctie (PI, PT, PG, PR, PC, …); PD.. (verschildruk), PS.. (schakelaar) en PE
      tellen niet;
    - **temperatuur**: alle apparatuur en leidingen binnen de grens afgekoeld (altijd opgenomen,
      ook zonder HMB).

**Eisen voor de LOTOTO-weergave (stap 4)**
- Meldingen die uit één oorzaak volgen, groeperen onder de hoofdmelding: bij
  `E_PSV_OUTLET_NOT_ISOLATED` en `E_UNISOLATED_PATH` de aftap/vent-fouten van de sectie die naar
  dezelfde terminal loopt eronder tonen (akkoord gebruiker).
- Per meegetelde FO-klep (`failOpenValves`): stap "actuatorlucht isoleren, klep gaat open",
  direct gevolgd door "klepstand ter plaatse controleren (spindel/standaanwijzer)".
- Extra apparatuur binnen de grens in een aparte, duidelijk zichtbare sectie, met pad
  (beslissing 2).
- **Volgorde van de stappen** (vastgesteld door gebruiker, 2026-10-25):
  1. melden
  2. apparaat stoppen
  3. energiebronnen afschakelen
  4. isolatiepunten sluiten / blinden (bediende klep: ook mechanisch borgen en actuatorenergie
     isoleren)
  5. FO-kleppen: actuatorlucht isoleren, klepstand ter plaatse controleren
  6. **sloten en labels aanbrengen** op alle isolatiepunten en alle afschakelvoorzieningen
     (breaker, actuatorlucht) — één aparte stap; de eerdere stappen vergrendelen niet zelf
  7. per sectie venten (drukloos)
  8. per sectie aftappen (met vent open)
  9. **Try Out** (beslissing 11): verplichte stap met aftektabel per energiesoort
  10. aftappen naar een gesloten header sluiten en borgen (beslissing 10); overige vents en
      aftappen open houden tijdens het werk. Reden (in de stap vermeld): een isolatieklep kan
      doorslaan; een open aftap/vent maakt lekkage zichtbaar en voorkomt drukopbouw.
- Een LOTO met een fout krijgt **geen stappen**, alleen meldingen en de analysetabellen met de
  banner NIET BRUIKBAAR. Een geweigerde LOTO bevat alleen meldingen.
- Invoerhash: SHA-256 over canonieke JSON van het project, zonder `documents`. Volgorde van
  arrays telt mee: elke wijziging, ook herordenen, laat een goedkeuring vervallen (conservatief).
  Van een tekeningbestand telt **alleen de `sha256`** mee, niet de naam, het type, de grootte of
  de inhoud (akkoord gebruiker 2026-10-25): hernoemen of de tekening weglaten uit een export laat
  de goedkeuring niet vervallen, een ander bestand wel.
- Secties worden benoemd met hun grenzen: "tussen HV-101 en NRV-101" (de knooppunten direct
  buiten de sectie). Zijden heten naar de woordenlijst (`side.<id>`, bv. koelwaterzijde); een
  onbekende zijde-id toont de omschrijving uit de invoer, anders de id.
- Datum en tijd in de notatie van de uitvoertaal, lokale tijd: nl "25-10-2026 13:22",
  en "25 Oct 2026, 13:22" (`src/core/format.js`).

**Tekeningbestand (PDF of afbeelding bij een P&ID; akkoord gebruiker 2026-10-25)**
- "P&ID toevoegen" accepteert elk bestand; de soort wordt bepaald uit de **inhoud**, niet uit de
  naam. DEXPI/XML wordt ingelezen (stap 7; tot dan een melding). PDF, PNG of JPEG: "Automatisch
  herkennen komt later. Voer de P&ID handmatig in; de tekening wordt ernaast getoond als hulp."
  Onbekende soort → melding, nooit stil.
- Het tekeningbestand bepaalt nooit iets aan de isolatie; het is alleen hulp bij het invoeren.
- Altijd vastgelegd: naam (alleen een label), type, grootte en **SHA-256** (`drawing.file`).
  De SHA-256 staat op elke LOTOTO bij de tekeninggegevens.
- De inhoud (`data`, base64) gaat standaard mee in de JSON-export, met een vinkje "tekening
  weglaten (kleiner bestand)" (stap 6). Zonder inhoud: info `I_DRAWING_FILE_NOT_INCLUDED`.
- Klopt de inhoud niet met de vastgelegde SHA-256, grootte of soort → error
  `E_DRAWING_FILE_MISMATCH`; onleesbare inhoud → error `E_DRAWING_FILE_DATA_INVALID`. Zo'n fout
  blokkeert elke LOTOTO, zoals elke fout in het project.
- Een tekeningnummer dat uit de bestandsnaam is voorgesteld, wordt gemarkeerd
  (`numberFromFileName`) en zichtbaar getoond als "uit bestandsnaam – controleer".

**Verbindingsregels (aantal leidingen per element)**
| element | verwacht | afwijking |
|---|---|---|
| doorlaatklep (check/control/safety/on-off/unknown, handklep met override "niet isolerend") | 2 | error |
| isolerende klep | 2 | 1 = warning (andere zijde niet getekend); > 2 = error |
| blindflens | 1 | > 1 = error |
| bril-/spadeflens | 2 | error |
| junction | ≥ 2 | error |
| terminal | 1 | error |
| apparaat | ≥ 0 | 0 bij doelapparaat = warning |

## Bouwvolgorde
1. Skelet, `package.json`, schema, voorbeeldunit
2. `validate.js` + `graph.js` met tests
3. `isolation.js` met alle faalgevallen
4. `lototo.js` + i18n
5. Tagregister + eenvoudige P&ID-editor (klaar). Keuzes:
   - Formulieren worden afgeleid uit `schema/project.schema.json` (`src/ui/form.js`); keuzelijsten
     voor verwijzingen komen uit het project. Zijde-velden verschijnen alleen bij een apparaat
     met zijden.
   - Bewerken via `src/core/edit.js` (puur, getest): id hernoemen werkt alle verwijzingen bij;
     verwijderen van iets waarnaar verwezen wordt, wordt **geweigerd** met de lijst verwijzers.
   - Het P&ID-schema is een automatisch ingedeelde **weergave** van de topologie (geen
     tekenprogramma); klikken opent het bewerkformulier; een gegenereerde LOTOTO wordt
     gemarkeerd (grens en isolatiepunten). Leidingen worden haaks getekend (horizontaal/verticaal,
     ISA-5.1); labels staan boven of onder het symbool, naast de leiding (akkoord gebruiker
     2026-10-26).
   - Een **id wordt nooit getypt** (akkoord gebruiker 2026-10-26): het id-veld is verborgen; een
     nieuw onderdeel krijgt zijn id uit de tag (tekening: uit het nummer). Een T-stuk of leiding
     zonder tag krijgt een automatisch nummer (T-001, L-001, …), overal zichtbaar gemarkeerd als
     "automatisch nummer". Sinds stap 7 geldt dat ook voor apparaat (E-), klep (V-), blind (B-) en
     terminal (X-), met strengere regels voor isolatiepunt en doelapparaat (zie stap 7b). Een
     bestaand onderdeel houdt zijn id (interne sleutel).
   - **Niet-getagd onderdeel op de LOTOTO** (akkoord gebruiker 2026-10-26): een automatisch
     nummer staat op de kaart en in de Markdown overal als "T-001 (automatisch nummer, niet op de
     tekening)". Elk niet-getagd T-stuk of elke niet-getagde leiding binnen de grens geeft een
     warning (afvinkvakje) met de plaats: `W_UNTAGGED_JUNCTION` ("T-stuk op leiding 2"-P-105
     tussen HV-102 en NRV-101") en `W_UNTAGGED_LINE` ("leiding tussen P-101 en NRV-101"), met de
     tekst "ter plaatse identificeren en tijdelijk labelen". Bij Controleren opent "Tag invullen"
     het formulier met de cursor in het tagveld. Varianten M42…M42d.
   - Het controlepaneel toont live `validateProject` en de volledigheidsmeter.
   - Wijzigingen worden bewaard in de browser (stap 6); de bovenbalk toont of dat gelukt is.
   Herziening van de interface (akkoord gebruiker 2026-10-25), zie "Interface" hieronder:
   - 5a. Vastleggen en kernfuncties zonder UI: tekeningbestand in het schema, invoerhash,
     bestandscontrole, gereed-status, sectiegrenzen, zijdenamen, datumnotatie.
   - 5b. Schermopbouw en stap 1 Documenten, inclusief "P&ID toevoegen" (klaar). Keuzes:
     - Eén scherm: bovenbalk (stappen, menu Project, "Niet bewaard", taal), werkgebied op
       vensterhoogte, onderaan de disclaimer. Onder 1000 px breed of 560 px hoog schuift de pagina
       gewoon (liever scrollen dan afsnijden).
     - Stap 3 is pas te kiezen als de LOTOTO gereed is; zolang de tekeningbestanden nog worden
       gecontroleerd, staat bij Uitvoer "Controleren…" en niet "Gereed".
     - "P&ID toevoegen": een bestand met het nummer van een bestaande tekening wordt standaard aan
       die tekening gekoppeld (keuze blijft aanpasbaar); anders een nieuwe tekening met nummer uit
       de bestandsnaam, gemarkeerd tot de gebruiker "Klopt" kiest of het nummer wijzigt. Id en bron
       vult de app zelf in. Een PDF verschijnt in de ingebouwde PDF-viewer van de browser, een
       afbeelding met eigen zoomknoppen.
     - Een tekeningnummer uit de bestandsnaam dat niet is gecontroleerd, is een warning
       `W_DRAWING_NUMBER_UNCHECKED` op elke LOTOTO (akkoord gebruiker 2026-10-25; variant M41).
     - Stap 2 en 3 hergebruiken tijdelijk de bestaande onderdelen (schema, controlepaneel,
       tagregister, tekstweergave); hun opbouw volgt in 5c en 5d.
   - 5c. Stap 2 Controleren (schema/tekening, bevindingen, details / bewerken) (klaar). Keuzes:
     - Streng (akkoord gebruiker 2026-10-25): een tekening zonder revisie, revisiedatum of
       as-built-verificatie (door/op) maakt de LOTOTO "Niet gereed". Elke reden noemt precies wat
       ontbreekt ("Revisie ontbreekt bij tekening X"), in de volgorde van het formulier, met een
       knop "Invullen" die het tekeningformulier bij Documenten opent met de cursor in dat veld.
     - Bevindingen komen uit dezelfde isolatielogica als de LOTOTO (`src/core/findings.js`):
       eerst wat de hele tekening betreft (één keer getoond), dan per apparaat "LOTOTO mogelijk" /
       "Niet mogelijk" met fouten en punten om te controleren; "ter info" ingeklapt.
     - Klikken op een onderdeel in het schema selecteert het in Details / bewerken en omcirkelt
       het; wijzigen opent het formulier in het paneel, het schema blijft zichtbaar.
     - "Tekening" toont het tekeningbestand zelf (alleen als de inhoud in het project zit).
   - 5d. Stap 3 LOTOTO maken en de A4-kaart (afdrukken, Markdown-export) (klaar). Keuzes:
     - Eerst het apparaat kiezen (in het schema of de lijst; er is geen standaardkeuze), met de
       taal van de LOTOTO en een voorlopige uitkomst uit hetzelfde isolatie-algoritme (afsluiten,
       afschakelen, extra apparatuur, aantal secties); het schema toont grens en isolatiepunten.
     - De kaart wordt opgebouwd uit het LOTOTO-document via `src/core/lototo-card.js` (getest):
       het slotnummer staat op de rij waar het punt wordt gesloten of afgeschakeld (bij een
       bediende klep ook de actuatorenergie, bij een FO-klep de actuatorlucht, bij een aftap naar
       een gesloten header de aftap); de stap "sloten en labels" verwijst naar die rijen. De
       try-out is gegroepeerd per energiesoort zonder de volgorde of nummering te wijzigen.
     - Warnings in "Let op" met afvinkvakje, infos in "Ter info" zonder; extra apparatuur binnen
       de grens in een eigen kader. Een LOTOTO met fouten toont de banner NIET BRUIKBAAR, de
       fouten en de analysetabellen, zonder stappen en zonder goedkeuringsblok.
     - Zinnen komen uit dezelfde renderer als de Markdown-export (`lototoText`); de kaart is
       papier (licht, ook in donkere modus) en afdrukken toont alleen de kaart op A4.
6. IndexedDB + JSON-export/import (tekening standaard mee, vinkje "tekening weglaten") (klaar).
   Keuzes:
   - Eén project per browser, na elke wijziging automatisch opgeslagen in IndexedDB
     (`src/ui/storage.js`). De bovenbalk toont "Opgeslagen in deze browser" of rood "Niet
     opgeslagen" met uitleg (opslaan niet mogelijk, mislukt, gewijzigd in ander tabblad, opgeslagen
     project opent niet). Nooit stil: een nieuw probleem opent de uitleg; verlaten van de pagina
     met niet-opgeslagen wijzigingen vraagt eerst bevestiging.
   - Twee tabbladen: elke opslag controleert een volgnummer; heeft een ander tabblad intussen
     opgeslagen, dan slaat dit tabblad niets meer op (niet overschrijven) en vraagt om herladen.
   - Een opgeslagen project dat niet leesbaar is of niet aan het schema voldoet, wordt **niet**
     overschreven: de voorbeeldunit wordt getoond, de opgeslagen versie is te exporteren, en pas
     een bewuste keuze (openen, nieuw project, voorbeeldunit) vervangt het.
   - Menu Project: "Exporteren als bestand…" (dialoog met vinkje "Tekening weglaten (kleiner
     bestand)" en de bestandsgrootte; naam `<project>-<datum>.json`) en "Openen uit bestand…".
     Vervangen vraagt altijd eerst bevestiging.
   - Openen neemt alleen een bestand dat aan `schema/project.schema.json` voldoet
     (`src/core/project-file.js`, getest). Geen JSON, geen projectbestand, andere schemaversie of
     schemafouten → geweigerd met de reden (maximaal vijf schemafouten, de rest geteld); het
     huidige project blijft staan. Onvolledig werk dat aan het schema voldoet, opent wel;
     Controleren meldt wat ontbreekt.
7. DEXPI-import (akkoord gebruiker 2026-10-26). Testdata: de officiële DEXPI-voorbeelden
   (gitlab.com/dexpi/TrainingTestCases: DEXPI 1.2 en 1.3, ook exports uit AVEVA, AutoCAD P&ID,
   Comos en SmartPlant; gitlab.com/dexpi/Specification: DEXPI 2.0.1 `reference_pid.xml`),
   ongewijzigd in `test/fixtures/dexpi/` met bronvermelding (CC BY 4.0).
   - 7a. Lezen: eigen XML-lezer (`src/core/xml.js`, geen DOCTYPE/entities) en DEXPI 1.x
     (Proteus-XML) → tussenmodel met de lijst herkend / niet herkend. Nog geen UI. (klaar)
     Keuzes:
     - Leidingtopologie: per segment de onderdelen in volgorde tussen de twee einden uit
       `<Connection>`; poortnummers tellen niet (ongerichte graaf). Ontbrekend einde → error
       `E_DEXPI_OPEN_END`; einde dat geen leidingonderdeel of apparaat is → error
       `E_DEXPI_UNKNOWN_REFERENCE`; onderdeel zonder id houdt zijn plaats in de leiding (info
       `I_DEXPI_ITEM_WITHOUT_ID`).
     - `PipingComponentNumber` (C1, C2, … per leiding) is **geen tag** en wordt apart gehouden.
       Tag = PositionNumber, TagName of het nummer van de aandrijving (ActuatingSystem).
     - **Bediend, conservatief**: een klep geldt als bediend (dus `control`, niet isolerend) bij
       elke aanwijzing: ActuatingSystem dat ernaar verwijst, "is referenced by", een
       Actuator/Diaphragm/Positioner in de klep, een ActuatingFunction op de klep, of op het
       leidingsegment (dan warning `W_DEXPI_ACTUATOR_UNCLEAR` per klep).
     - Apparaat met meer dan één chamber en een nozzle zonder chamber → error
       `E_DEXPI_NOZZLE_CHAMBER_UNKNOWN` (zijde onbekend; komt voor in de DEXPI-referentie zelf).
     - Instrument: type = categorie + functies (bv. PI), tag = type + nummer; het meetpunt komt
       uit ProcessSignalGeneratingFunction ("is located in"). Zonder meetpunt niet overgenomen
       (info); meetpunt niet te vinden → warning.
     - `scripts/dexpi.js <bestand>` toont wat herkend is en wat niet.
   - 7b. Omzetten naar het project, importverslag in de tekening, meldingen bij Controleren,
     "P&ID toevoegen" met XML (klaar). Keuzes:
     - Alles wat de veiligheid raakt, staat **in de projectgegevens** zelf, zodat de gewone
       controles het melden en de melding verdwijnt zodra het is opgelost (`src/core/dexpi-import.js`):
       open einde of einde aan iets wat geen leidingonderdeel is → terminal `kind: unknown`
       (structuurfout `E_TERMINAL_KIND_UNKNOWN`, knop "Aansluiting kiezen"); nozzle zonder chamber
       → leiding zonder zijde (`E_SIDE_REQUIRED`, knop "Zijde kiezen"); klep zonder tag →
       automatisch nummer V-…; klasse buiten de specificatie → kleptype `unknown`.
     - Het importverslag (`drawing.dexpi.notes`) is wat bij het inlezen is gevonden, ingeklapt bij
       Controleren; het blokkeert nooit iets. Het DEXPI-bestand zelf staat in `drawing.dexpi.file`.
     - Een bestand met dubbele ids wordt geweigerd (verbindingen niet eenduidig), net als een
       tekeningnummer dat al bestaat, een DEXPI-versie anders dan 1.x of 2.x en ongeldige XML; er wordt dan niets
       ingelezen. Vóór het inlezen toont een venster wat herkend is, wat niet, en wat daarna te doen is.
     - Doorlaatonderdelen (reducer, flens, filter, …) met twee aansluitingen gaan op in hun leiding
       (leidingnummer en diameter samengevoegd, bv. "DN 80 / DN 50"); aan een leidingeinde worden ze
       een terminal `unknown` met de DEXPI-klasse. Een leidingstuk zonder onderdelen en zonder
       aansluitingen wordt niet overgenomen (staat in het verslag).
     - Instrument op een nozzle → op het apparaat (met zijde uit de chamber).
     - **Isolatieklep of blind zonder tag → error** `E_UNTAGGED_ISOLATION_POINT` (met
       `_NUMBERED`: leidingnummer en DEXPI-volgnummer, bv. "leiding 47124, C4"), knop "Tag
       invullen"; doelapparaat zonder tag → error `E_UNTAGGED_TARGET`; ander onderdeel zonder tag
       binnen de grens → warning `W_UNTAGGED_ITEM`. Varianten M43…M43f.
     - **Kleptype uit DEXPI**: per isolatieklep met `typeFromDexpi` warning
       `W_VALVE_TYPE_FROM_DEXPI`, op de kaart en in de Markdown in een eigen kader "Kleptype uit
       DEXPI – bevestig ter plaatse" met een afvinkvakje per klep (telt mee bij de punten voor de
       goedkeurder). Het merkteken verdwijnt alleen als de gebruiker het type zelf wijzigt
       (`keepUserType`), niet bij opslaan zonder wijziging. Varianten M45, M45b.
     - Apparaat met type `other` en een DEXPI-klasse binnen de grens → warning
       `W_EQUIPMENT_TYPE_FROM_DEXPI` (energiebronnen controleren), knop "Type kiezen". M46, M46b.
     - Open einde met onbekende aansluiting blokkeert elke LOTOTO (variant M44).
     - **Omzetten naar aftap/vent** (`src/core/branch.js`): bij Details › Afsluiters en kleppen
       voor een handklep in een aftak van een T-stuk of apparaat, met daarachter een blindflens, een
       open einde of niets. Klep, leidingen en blindflens verdwijnen; de aftap/vent komt op het T-stuk
       of apparaat (met zijde). Hangt er nog iets aan de aftak (bv. een drukmeter op de blindflens),
       dan wordt het geweigerd met de lijst: de app verplaatst niets uit zichzelf.
     - De SHA-256 van het DEXPI-bestand staat op elke LOTOTO bij de tekeninggegevens; alleen die
       telt mee voor de invoerhash. Export: vinkje "Tekening- en DEXPI-bestanden weglaten".
     **Bevestigd door gebruiker 2026-11-30** (waren open punten):
     1. Doelapparaat zonder tag → error `E_UNTAGGED_TARGET`; ander onderdeel zonder tag binnen de
        grens → warning `W_UNTAGGED_ITEM`.
     2. "Omzetten naar aftap/vent" weigert zolang er iets aan de aftak hangt (bv. drukmeter
        PI4712.01 op de blindflens in C01). De app verplaatst niets uit zichzelf.
     3. Fitting aan een leidingeinde (plug, trechter) → terminal `unknown` met de DEXPI-klasse; een
        leeg leidingstuk zonder onderdelen en aansluitingen wordt niet overgenomen (wel in het
        importverslag).
     4. **Instrument op een klep, blind of terminal** → op de leiding ervan (validatie weigert
        bijlagen op een klep), maar **niet stil**: het instrument krijgt `placedFromDexpi`
        (`from` = id van de klep/blind/terminal, `sourceType` = DEXPI-klasse) en elke LOTOTO
        waarin het binnen de grens valt, krijgt per instrument de warning
        `W_INSTRUMENT_MOVED_FROM_DEXPI` ("Instrument {tag} zat in DEXPI op {onderdeel} en is op
        leiding {leiding} gezet. Controleer ter plaatse aan welke zijde het zit."), op de kaart onder
        "Let op" met afvinkvakje en in de Markdown bij de meldingen. **Reden:** een klep scheidt twee
        secties. Staat een drukmeter op de verkeerde zijde, dan toont de druk-try-out mogelijk 0 bar
        terwijl de sectie aan de andere kant nog onder druk staat (restdruk ingesloten gas, pV = nRT).
        - Bij Controleren knop "Plaats controleren": opent het instrument in Details / bewerken met de
          cursor in "Zit op". Het formulier toont waar het vandaan komt, met de knop "Plaats
          gecontroleerd: {tag} zit op leiding {leiding}" (`confirmPlacement`). Alleen per instrument,
          zonder naam en datum; er is bewust geen knop om alle verplaatste instrumenten tegelijk te
          bevestigen (zelfde reden als bij het kleptype: voorkomt blind aanklikken).
        - Het merkteken verdwijnt ook als de gebruiker "Zit op" of de zijde wijzigt
          (`keepUserPlacement`), niet bij opslaan zonder wijziging. Bevestigen wijzigt de invoer,
          dus een goedkeuring vervalt.
        - `from` volgt een hernoeming maar blokkeert het verwijderen van dat onderdeel niet (zachte
          verwijzing). Schema: optioneel veld, daarom geen nieuwe `schemaVersion` (bestaande
          bestanden blijven geldig).
        - Varianten M47, M47b. In de officiële voorbeelden: C01, C02 en I13 (instrument achter een
          isolatieklep, buiten elke grens: geen warning), I01 (LI01, LOTOTO T01) en I03 (LICSA03,
          LOTOTO E-001).
     5. Fouten per isolatiepunt verschijnen bij Controleren pas als de structuurfouten weg zijn.
   - 7c. DEXPI 2.0-lezer naar hetzelfde tussenmodel (klaar; besluit gebruiker 2026-11-30). Keuzes:
     - `src/core/dexpi-model.js` leest het `<Model>`-formaat (objecten met Data, Components en
       References) naar hetzelfde tussenmodel als `dexpi-proteus.js`; `readDexpi` kiest op het
       hoofdelement. De omzetting naar het project (`dexpi-import.js`) en alle controles zijn
       dezelfde; alleen een instrument op een leidingstuk gaat naar precies die leiding (zie
       bevestigde punten hieronder). Klassenamen zonder pakket ("Plant/Piping.BallValve" → BallValve);
       `dexpi-classes.js` hoefde niet te worden uitgebreid (2.0 gebruikt in de referentie dezelfde
       namen als 1.3). Niet herkend blijft nooit stil, met dezelfde codes als bij 1.x.
     - Topologie: elke verbinding (`Pipe`, `DirectPipingConnection`) wordt een link tussen de
       onderdelen aan haar einden; een nozzle verwijst naar zijn apparaat en chamber. Eerst worden
       alle onderdelen en aansluitpunten gelezen, dan pas de verbindingen (een verbinding kan naar
       een onderdeel verderop in het bestand wijzen).
     - Bediende klep: `ActuatingSystem` → `OperatedValveReference` → klep, met `FailAction` als
       enumeratie (FailClose → FC, FailOpen → FO, FailRetainPosition → FL).
     - Tekeninggegevens uit `PlantMetaData` (DrawingNumber, DrawingName, RevisionNumber);
       revisiedatum en as-built nooit uit DEXPI. Formaat in het project: `drawing.dexpi.format` =
       `dexpi2` (schema-enum uitgebreid, geen nieuwe `schemaVersion`).
     - Grafische objecten (`Diagram`) worden geteld als "tekeningopmaak en symbolen" (info).
     - **Kruiscontrole** (`test/dexpi-model.test.js`): de 2.0-referentie geeft hetzelfde project als
       1.3 C01 (apparaten, kleppen met type, blinds, T-stukken, terminals, leidingen met zijden,
       instrumenten met `placedFromDexpi`), dezelfde validatie en dezelfde isolatie voor elk
       apparaat. Verschillen, elk in de test benoemd: de tekeningtitel ("Example" / "example", zo in
       de bestanden), het DEXPI-bestand zelf (SHA-256, formaat), DEXPI-ids in het importverslag
       ("Nozzle-12" / "Nozzle12") en het aantal grafische elementen. Het uitvoerkenmerk is gelijk zodra
       het tekeningrecord gelijk is; zonder dat verschilt het, omdat de SHA-256 van het DEXPI-bestand
       op elke LOTOTO staat (bedoeld).
     - Wat de lezer meldt, komt via de bestaande regels in het project (terminal `unknown`, kleptype
       `unknown`, ontbrekende zijde). Varianten M47c (verplaatst vanaf een segment) en M48 (open einde
       door een onbekende verbinding).
     **Bevestigd door gebruiker 2026-11-30** (waren "ter bevestiging"):
     1. **Verbinding waarvan onderdeel en aansluitpunt niet bij elkaar horen** → dat einde wordt een
        open einde, error `E_DEXPI_CONNECTION_AMBIGUOUS`; in het project een terminal `unknown` die elke
        LOTOTO blokkeert tot de gebruiker kiest. Noemt een einde alleen een aansluitpunt, dan wordt het
        onderdeel daarvan gebruikt (eenduidig).
     2. **Verbindingsklasse buiten de specificatie** (bekend: `Pipe`, `DirectPipingConnection`) → elk einde
        ervan wordt een open einde met error: in het verslag `E_DEXPI_CONNECTION_CLASS_UNKNOWN`, in het
        project per einde een terminal `unknown` met de DEXPI-klasse (`sourceType`); de melding
        `E_TERMINAL_KIND_UNKNOWN` noemt die klasse. **Reden:** een onbekende verbinding kan in
        werkelijkheid open of losneembaar zijn (bv. een slangkoppeling); doorlaten zou een mogelijk open
        einde verbergen (zoals "onbekend in een leiding = error" bij kleptypen). (Was voorgesteld:
        doorgaande leiding met warning; niet gekozen.)
     3. **Leidingonderdeel zonder id** → overgenomen zonder verbindingen, warning
        `W_DEXPI_ITEM_WITHOUT_ID` in het importverslag; de leidingen eromheen zijn open einden (errors).
     4. **Instrument op een leidingstuk** (2.0: `SensingLocation` = een `Pipe`) → op precies de leiding van
        dat stuk, zonder markering "verplaatst" (de plaats is eenduidig).
     5. **Bediende klep, conservatief zoals bij 1.x**: bediend (type `control`, niet isolerend) als een
        `ActuatingSystem` hem noemt (`OperatedValveReference`), als een ander actuatorobject
        (ActuatingFunction, ControlledActuator, Positioner, Actuator) naar hem verwijst, of als zo'n
        object in de klep zit.
     6. **DEXPI `<Model>` van een andere hoofdversie dan 2** → geweigerd met uitleg, niets ingelezen.
     7. **Instrument met alleen een segment als meetpunt** (1.x én 2.0; het gedrag van 1.x verandert,
        gewenst): zit er in dat segment een klep (elk type, ook terugslag-, veiligheids- of regelklep)
        of blind, dan komt het op de eerste leiding van het segment en krijgt het `placedFromDexpi`
        (`from` = die klep of blind, `sourceType` = `PipingNetworkSegment`) met
        `W_INSTRUMENT_MOVED_FROM_DEXPI` en dezelfde bevestigknop; de tekst zegt "zat op of naast {klep}".
        Zonder klep of blind in het segment blijft het zoals het was (één leiding, geen markering). Een
        T-stuk telt niet (scheidt geen secties). Beide lezers geven per segment de onderdelen erin mee
        (`plant.segments`). **Reden:** een drukmeter aan de verkeerde zijde van een klep toont bij de
        druk-try-out 0 bar terwijl de andere sectie nog onder druk staat (restdruk ingesloten gas,
        pV = nRT). In de officiële voorbeelden: 1.3 I05 (FI031.2) en I06 (FIC032), flowmeters op een
        segment met een regelklep; I07, I08 en I10 hebben geen klep in het segment.
   Keuzes voor heel stap 7 (1.x en 2.0):
   - Alleen klassen uit de DEXPI-specificatie worden herkend (`src/core/dexpi-classes.js`). Niet
     herkend is nooit stil: in een leiding → klep type `unknown` (error); apparaat → type `other`
     + warning (energiebronnen controleren); verbinding naar onbekend id of open leidingeinde →
     error; motor → warning (energiebron handmatig invoeren); overige inhoud (grafiek, labels,
     signaallijnen, regelkringen, plantstructuur) → één info per soort met aantallen.
   - **Kleptype uit DEXPI afgeleid**: OperatedValve-familie zonder aandrijving → `manual`; met
     aandrijving → `control` met fail-positie uit FailAction. Geen algemene "Klopt"-knop: elke
     LOTOTO toont de isolatiekleppen met een uit DEXPI afgeleid type apart, met "kleptype uit
     DEXPI – bevestig ter plaatse" en een afvinkvakje per klep (besluit gebruiker 2026-10-26;
     voorkomt blind aanklikken van alle kleppen tegelijk).
   - **Aftap en vent** zijn geen DEXPI-klasse: de aftak (T-stuk, klep, blindflens) wordt
     letterlijk overgenomen; bij Controleren zet de gebruiker hem om met "Omzetten naar
     aftap/vent". Geen automatische herkenning.
   - **Klep of blind zonder tag**: automatisch nummer (V-001, …), gemarkeerd zoals T-stukken;
     binnen de grens warning, als isolatiepunt **error** (geen slot en label op iets dat niet te
     identificeren is). Streng gehouden (besluit gebruiker 2026-10-26): in de praktijk hebben
     handkleppen een eigen tag en dat is nodig om een LOTOTO betrouwbaar te lopen. De fout is
     makkelijk op te lossen: de melding toont leidingnummer en volgnummer uit DEXPI (bv. "leiding
     47126, C5") als hulp om de klep op de tekening te vinden, met een knop "Tag invullen" die
     direct naar het tagveld gaat.
   - Revisiedatum en "as-built door/op" komen nooit uit DEXPI; de gebruiker vult ze in.
   - Tekening met een bestaand nummer → import geweigerd met melding (opnieuw importeren: Later).
   - Het DEXPI-bestand wordt bewaard zoals de PDF: standaard in de export, met het vinkje om het
     weg te laten; de SHA-256 altijd. Nozzles worden geen aparte onderdelen; de zijde komt uit de
     chamber van de nozzle.
8. Offline werken en versienummer (klaar; akkoord gebruiker 2026-11-30). Keuzes:
   - **Service worker** `sw.js` in de hoofdmap, geregistreerd met een relatief pad: op GitHub Pages
     scope `/lototo-app/` (alleen deze app). Alle bestanden van de app (`APP_FILES`) gaan bij het
     installeren in de cache `lototo-app-v<versie>`, opgehaald langs de HTTP-cache heen en elk
     direct uitgelezen (een onuitgelezen antwoord houdt bij `no-store` de verbinding bezet en de
     installatie bleef hangen), met een tijdslimiet. De installatie faalt zichtbaar (console) en
     wordt later opnieuw geprobeerd als `src/version.js` niet de versie van de worker draagt: nooit
     een mengsel van twee versies. Ophalen: alleen GET binnen de eigen scope uit de cache, de rest
     naar het netwerk. Oude caches van deze app worden bij activeren verwijderd. De worker raakt
     IndexedDB niet aan en stuurt niets naar buiten.
   - **Nieuwe versie** wisselt nooit vanzelf tijdens het werk (geen automatische `skipWaiting`).
     De bovenbalk toont "Nieuwe versie beschikbaar – herladen". De knop herlaadt niet zolang er
     wijzigingen niet in de browser zijn opgeslagen (of een opslag loopt) en legt dan uit waarom,
     met "Exporteren als bestand". Anders activeert hij de nieuwe versie en herlaadt. Zijn alle
     tabbladen gesloten, dan is de nieuwe versie bij de volgende start actief (standaardgedrag).
   - **Meerdere tabbladen**: het opslagrecord krijgt `appVersion`; een tabblad van een oudere
     versie slaat nooit op over een record van een nieuwere versie, ook niet geforceerd (status
     `newerVersion`, uitleg met Herladen en Exporteren). De volgnummercontrole uit stap 6 blijft:
     schrijft het oude tabblad eerst, dan krijgt het nieuwe een conflict en herlaadt het (nieuwer
     leest ouder). `DB_NAME` en `DB_VERSION` ongewijzigd. Een geweigerde opslag (`conflict` of
     `newerVersion`) krijgt zijn eigen uitleg, met "Exporteren als bestand…" en "Pagina herladen", en
     stopt het opslaan (`statusAfterSaveError`); daarvoor werd `newerVersion` bij het opslaan
     ten onrechte als "opslaan mislukt" getoond (opgelost in 0.2.0; het werk was wel te exporteren).
   - **Ontwikkelen**: op localhost/127.0.0.1 geen service worker (een eerder geregistreerde wordt
     afgemeld en zijn cache opgeruimd). Offline testen: `?sw=on` (onthouden in deze browser, de
     bovenbalk toont "Service worker aan (test)"), uitzetten met `?sw=off`.
   - **Offline-aanduiding**: "Offline – de app werkt volledig" alleen als een service worker de
     pagina beheert; anders "Offline – de app is nog niet opgeslagen voor offline gebruik". Met een
     melding in de bovenbalk wordt die compacter (geen woord "Interfacetaal", opslagstatus op meer
     regels), zodat alles op 1366 px past.
   - **Versienummer** (besluit B): bron is `version` in package.json; kopieën in `src/version.js`
     (de app) en `sw.js` (de browser vindt een nieuwe versie alleen als `sw.js` verandert).
     `node scripts/version.js <versie>` zet alle drie; `test/offline.test.js` controleert dat ze
     gelijk zijn. De kaart en de Markdown tonen naast het invoerkenmerk "Gemaakt met
     LOTOTO-generator v<versie>". **Reden:** de invoerhash legt de invoer vast, maar niet met welke
     versie van de isolatielogica de LOTOTO is gemaakt; bij een audit moet dat herleidbaar zijn.
   - **Uitvoerkenmerk** (optie e, besluit gebruiker 2026-11-30): SHA-256 over de canonieke JSON van
     het LOTOTO-document zonder `generatedAt`, `inputHash`, `appVersion` en zichzelf
     (`src/core/hash.js`); al het andere telt mee, ook velden die later bijkomen. Van tekening- en
     DEXPI-bestanden telt alleen de SHA-256 (zoals bij het invoerkenmerk; de info "bestand niet
     meegenomen" telt niet). Het document bevat geen taal: NL en EN geven hetzelfde kenmerk. Op de
     kaart en in de Markdown naast het invoerkenmerk, met bij het goedkeuringsblok "De goedkeuring
     blijft alleen geldig bij hetzelfde invoer- én uitvoerkenmerk". **Reden:** het versienummer
     blijft voor de herleidbaarheid, maar de geldigheid van een goedkeuring mag niet afhangen van
     correct nummeren; de isolatielogica is deterministisch, dus de app vergelijkt de uitkomst.
     `compareWithApproved` (`src/core/lototo.js`, getest) geeft `unchanged` / `changed` (met
     isolatiepunten en meldingen erbij/eraf) / `inputChanged`; de interface ervoor volgt later
     (zie "Later"). Schema: een document kreeg de optionele velden `outputHash`, `appVersion` en
     `summary` (geen nieuwe `schemaVersion`).
   - Goedkeuring werd tot nu toe alleen op papier vastgelegd (goedkeuringsblok op de kaart); er is
     nog geen knop in de app die een goedkeuring opslaat.

9. Bekende beperkingen oplossen (klaar; besluit gebruiker 2026-12-01). Keuzes:
   - **Vooraf de nulmeting** (zie "Regressie-nulmeting"); na afloop alle kenmerken gelijk.
   - **Zoom en pan** (`src/ui/viewport.js`, rekenwerk zonder DOM, getest; `src/ui/diagram.js`):
     scrollwiel zoomt rond de muisaanwijzer, slepen verschuift (een sleep telt niet als klik), knijpen met
     twee vingers, knoppen +, −, "Passend" en "100%" met het percentage, toetsen + − 0 1 en de pijltjes als
     het schema de focus heeft. Standaard passend bij openen van een stap (nooit groter dan 100 %); past
     opnieuw als het paneel van grootte verandert, zolang de gebruiker niet zelf heeft gezoomd; daarna
     blijft het midden op zijn plaats. Een andere indeling (import, andere verbindingen) opent weer passend.
   - De zoomstand is alleen weergave: in het geheugen per stap, nooit in het project, IndexedDB of de
     invoerhash (test controleert dat). De automatische indeling is ongewijzigd.
   - **Naar het onderdeel springen**: een herstelknop (Tag invullen, Zijde kiezen, Plaats controleren, …),
     de apparaatnaam bij de bevindingen, een onderdeel in het register en de nieuwe knop "Toon in schema"
     (bij een bevinding zonder herstelknop over een onderdeel in het schema) zetten het onderdeel
     omcirkeld in het midden op minstens 100 %. Een aftap, vent of instrument staat niet in het schema:
     dan gaat het schema naar waar het op zit. Klikken in het schema zelf verschuift niets.
   - **Meldingen in operatortaal** (alleen tekst; code, ernst en parameters gelijk, dus kenmerken gelijk):
     geen veldnamen of codewoorden meer (fromSide, toSide, "base64", schema-sleutelwoorden, "id",
     "knooppunt"). De zijdemeldingen (`E_SIDE_REQUIRED`, `_UNKNOWN`, `_NOT_APPLICABLE`) hebben een tekst per
     soort: leiding, aftap/vent/instrument, of overrule aftap/vent (`MESSAGE_VARIANTS` in
     `src/core/lototo-render.js`). Leidingeinden, soorten onderdelen, datumvelden van overrules en
     schemafouten worden in woorden genoemd (woordenlijst: `lineEnd`, `schemaKeyword`, `field`).
     `test/messages.test.js` weert technische veldnamen uit alle meldingen. "Overrule" blijft, omdat de
     formulieren dat woord gebruiken.
   **Bevestigd door gebruiker 2026-12-01** (waren "ter bevestiging (beperkingen)"):
   1. **Labels vallen weg onder 45 %, markeringen nooit** (zoals voorgesteld). Onder 45 % zoom (tags kleiner
      dan ca. 5 px) worden alle tags verborgen. Isolatiepunten krijgen vanaf 60 % en kleiner een rode ring
      die meegroeit (op het scherm nooit kleiner dan 18 px); grens en isolatiepunten houden hun lijndikte bij
      elke zoomstand. **Reden:** onleesbare tags geven schijnzekerheid; een isolatiepunt moet altijd te zien zijn.
   2. **`E_SIDE_REQUIRED` noemt de zijden van dat apparaat** (alternatief gekozen; gebouwd in 0.5.0): de
      weergave zoekt ze op in de zijdenlijst die al in het document en het project staat
      (`sideDescriptions`) en zet ze in de tekst, bv. "op welke zijde (Chamber 1 of Chamber 2)". Een zijde
      met een term uit de woordenlijst heet daarnaar, met de omschrijving uit de invoer erachter
      ("proceszijde (Shell side, process liquid)"); anders de omschrijving, anders de id. Een apparaat zonder
      zijden krijgt het algemene voorbeeld "bijvoorbeeld proceszijde of koelwaterzijde". Code, parameters,
      document en kenmerken zijn ongewijzigd (nulmeting gecontroleerd); geldt voor de kaart, de Markdown,
      Controleren, Documenten en de DEXPI-voorvertoning. Tests in `test/messages.test.js`.
   3. **Zoomgrenzen** (zoals voorgesteld): uitzoomen tot de helft van "passend" (nooit verder dan 5 %),
      inzoomen tot 400 %. Springen naar een onderdeel zet het in het midden op minstens 100 %.
   4. **Nulmeting van DEXPI-voorbeelden** (zoals voorgesteld, met voorwaarde): voor de meting worden revisie,
      revisiedatum en as-built ingevuld, anders wordt elke LOTOTO geweigerd en ziet de meting geen wijziging in
      de isolatie. Die gegevens staan **alleen in de test** (`test/helpers/baseline.js`), zichtbaar gemarkeerd:
      as-built door "TEST – niet echt", revisie (indien leeg in het bestand) "TEST – niet echt (A)"; de datums
      blijven geldige datums. `test/lototo-baseline-data.test.js` controleert dat het inlezen van elk
      DEXPI-voorbeeld nooit revisiedatum of as-built invult en een revisie alleen zoals die in het bestand staat,
      dat de markering niet in de app zelf voorkomt en wel zichtbaar op de LOTOTO staat. Een geweigerde import
      (1.2 I11, dubbele ids) staat er met de reden in; per bestand ook het kenmerk van het ingelezen project.
      De markering veranderde de kenmerken van de 45 ingelezen DEXPI-voorbeelden (alleen door de testgegevens;
      met de oude testgegevens bleef de nulmeting gelijk); ververst in 0.5.0 **zonder expliciet akkoord** (zie
      "Regressie-nulmeting": achteraf aangetoond dat het verschil alleen uit de testgegevens komt).

10. Praktijktest A (klaar; besluit gebruiker 2026-12-01). Keuzes:
   - Voorbeeld: 1.3 C01 (de DEXPI-referentie; ook basis van de 2.0-kruiscontrole), geschikt bevonden.
   - **Aanvullen met een script, nooit met de hand**: `test/fixtures/completed/c01-completion.js` neemt het
     ingelezen project en past een lijst wijzigingen toe (elk met reden) via `src/core/edit.js` en
     `src/core/branch.js` ("Omzetten naar aftap/vent" voor V-004). Alles fictief, gemarkeerd
     "TEST – fictief aangevuld" in de omschrijving (terminal: "sluit aan op"; tekening: as-built door).
     Bron, licentie (CC BY 4.0) en samenvatting van de wijzigingen in `test/fixtures/completed/README.md`.
   - Resultaat: alle vijf LOTOTO's bruikbaar (H1007, H1008, P4711, P4712, T4750), alleen warnings;
     `review/LOTOTO-<apparaat>.md` in het Nederlands met vaste tijd (`node test/fixtures/completed/review.js`).
   - `test/completed-c01.test.js`: geen fouten, elke LOTOTO bruikbaar met stappen en secties, alles wat is
     toegevoegd gemarkeerd, kleptypen uit DEXPI niet bevestigd, reproduceerbaar, het ingelezen project
     onveranderd. Niet in de nulmeting en de reviewbestanden niet vergeleken (zie "Ter bevestiging").
   - Browsercontrole: het aangevulde project geopend in de app, LOTOTO P4712 gereed, kaart met hetzelfde
     uitvoerkenmerk als het reviewbestand.
   - Voor de beoordeling in de app: `test/fixtures/completed/c01-completed.json` (projectbestand, te openen
     met "Openen uit bestand…") met de originele tekening als tekeningbestand: de SVG uit de bron
     (`C01V04-VER.EX01.svg`, CC BY 4.0) omgezet naar PNG (`C01V04-VER.EX01.png`), gekoppeld zoals "P&ID
     toevoegen" doet. Daardoor veranderden invoer- en uitvoerkenmerk van de review-LOTOTO's (de SHA-256 van
     het tekeningbestand staat op elke LOTOTO); verder is de inhoud gelijk. `review/AANVULLINGEN.md`: elke
     aanvulling met plaats op de tekening (vakken 1–12 / A–H) en reden, en de rol van Chamber 2, TICSA4750.03
     en TV4750.03. Geen van beide in de nulmeting.

## Regressie-nulmeting (vaste regel, besluit gebruiker 2026-12-01)
- `test/lototo-baseline.test.js` rekent bij elke `npm test` het invoer- en uitvoerkenmerk opnieuw uit van
  elke LOTOTO uit de voorbeeldunit, alle faalvarianten (M…, F…) en alle officiële DEXPI-voorbeelden, voor
  elk apparaat, plus het kenmerk van elk ingelezen DEXPI-project, en vergelijkt met
  `test/fixtures/lototo-baseline.json` (`test/helpers/baseline.js`).
- **Na elke stap moeten de kenmerken gelijk blijven, tenzij de stap bewust de isolatielogica wijzigt.**
  Een verschil = stoppen en melden.
- **Verversen alleen na akkoord van de gebruiker**: `node scripts/lototo-baseline.js`. Een nieuwe variant of
  een nieuw DEXPI-bestand vraagt ook om verversen (de test meldt dan dat er gevallen bij zijn gekomen); de
  bestaande kenmerken moeten dan gelijk blijven.
- **Vaste regel (besluit gebruiker 2026-12-01):** De nulmeting wordt nooit ververst zonder expliciet akkoord
  van de gebruiker voor die specifieke verversing. In een sessie die doorwerkt zonder te vragen: niet
  verversen, maar stoppen bij de regressietest, het verschil tonen en het op de lijst 'Ter bevestiging'
  zetten. Een verversing gebeurt altijd in een eigen commit, met in het commitbericht waarom.
  **Aanleiding:** in 0.5.0 (commit cd9e31a) is de nulmeting ververst zonder dat akkoord, samen met de
  code. Achteraf aangetoond: voor alle 45 ingelezen DEXPI-voorbeelden (52 LOTOTO's) verschillen de
  documenten veld voor veld alleen in de gemarkeerde testgegevens (revisie, as-built door) en de twee
  kenmerken daarover; isolatiepunten, secties, stappen en meldingen (codes en parameters) zijn identiek, en
  het uitvoerkenmerk zonder die tekeninggegevens is gelijk. Met de oude testgegevens geeft de huidige code
  exact de oude nulmeting. Kanttekening: geen van die LOTOTO's is bruikbaar (geweigerd of met fouten), dus
  stappen zijn in alle gevallen leeg en de vergelijking rust vooral op de meldingen.

## Versiebeleid (akkoord gebruiker 2026-11-30)
- Semver: `MAJOR.MINOR.PATCH`. **0.x tot de publicatie**, daarna 1.0.0. Start: 0.1.0 (stap 8).
- **MINOR** (minstens) bij **elke wijziging aan de isolatielogica**, de validatie, de meldingen, de
  stappen of inhoud van de LOTOTO, het schema (ook optionele velden) en bij nieuwe functies.
- **PATCH** bij fixes die de uitkomst van de isolatie niet raken: interface, teksten, opmaak,
  documentatie, service worker.
- Na 1.0: **MAJOR** bij een nieuwe `schemaVersion` (oude projectbestanden openen niet meer) of een
  gewijzigde vastgelegde veiligheidsbeslissing.
- Het nummer bepaalt nooit of een goedkeuring geldig is; dat doet het uitvoerkenmerk.
- Ophogen: `node scripts/version.js <versie>`, in dezelfde commit als de wijziging.

Na elke (deel)stap: tests draaien (inclusief de regressie-nulmeting: kenmerken gelijk), browsercontrole,
commit en push, stoppen voor controle door de gebruiker.

Faalvarianten van de voorbeeldunit (M1…M48, en F1…F8 voor het tekeningbestand) met verwachte
uitkomst staan centraal in `test/helpers/variants.js`; nieuwe veiligheidsregels krijgen daar
altijd een variant.

## Interface (herzien, akkoord gebruiker 2026-10-25)
Schets: claude.ai-artifact "LOTOTO-app schermontwerp".
- **Eén scherm zonder scrollen** op laptops van 1366×768 en 1920×1200 (venster ca. 1366×630 en
  1920×1060). Bovenbalk met de drie stappen; het werkgebied heeft schermhoogte. Alleen panelen
  scrollen binnen zichzelf (lange lijsten), en de LOTOTO-kaart scrolt als A4.
- Documentgerichte flow in drie stappen, met operatortermen in plaats van datamodeltermen:
  1. **Documenten**: zes gelijke kaarten in één raster (P&ID, HMB, HAZOP, alarmlijst,
     interlockmatrix, SFC), elk met status en knop Toevoegen. Labels: P&ID rood "Verplicht voor
     LOTOTO"; alle andere lagen, ook SFC, "Maakt vollediger" (`LAYER_ROLES`). Naast het raster
     de uitvoer: "LOTOTO maken" gereed / niet gereed met de redenen (`outputReadiness`).
  2. **Controleren**: schema en wat de app herkent, bevindingen per apparaat; tagregister en
     editor onder "Details / bewerken"; wisselen tussen schema en tekening (PDF).
  3. **LOTOTO maken**: apparaat kiezen in het schema of de lijst; de LOTOTO als opgemaakte kaart
     in de stijl van een werkvergunning, printbaar op A4; Markdown-export blijft als optie.
- **Gereed**: LOTOTO is gereed als het project zonder fouten door de validatie komt (P&ID met
  volledige metadata, geen structuurfout) en de tekeningbestanden kloppen. Niet gereed → stap 3
  is niet te kiezen en de reden staat bij de uitvoer, met een link naar Controleren.
- **LOTOTO-kaart**: kopblok (installatie, apparaat, P&ID-revisie met tekening-SHA-256,
  invoerkenmerk, rode CONCEPT-balk, leeg veld werkvergunningnummer); energiesoorten met kleur
  en icoon (elektrisch, druk, temperatuur); "Let op"-kaders met afvinkvakje voor warnings,
  "Ter info" zonder vakje; isolatietabel (stap, tag, omschrijving, handeling, stand, slotnr.,
  afvinkvakje; het slotnummer staat op de rij van het punt zelf); try-out per energiesoort
  (naam, datum, paraaf).

## Tweetaligheid (NL/EN)
- Geen hardcoded teksten: sleutels + `i18n/nl.json` en `i18n/en.json`.
- Taal interface en taal output apart instelbaar; standaard browsertaal.
- **Tags worden nooit vertaald.** Vakterminologie via een vaste woordenlijst.

## MVP-afbakening
**Wel:** tagregister, handmatige P&ID-editor (eenvoudig), DEXPI-import (basis), graaf,
basis-LOTO, NL/EN, opslag + export, tests met een voorbeeldunit
(V-101 → P-101 → E-101 met handafsluiters, terugslagklep, aftap, vent en motor via MCC).
**Niet in MVP:** PDF-herkenning, AI, HAZOP/alarm/interlock/SFC-lagen.

## Later (na de MVP)
- **Luchtkoeler (fin-fan)** als expliciet eenzijdig apparaattype, inclusief de energiebron van
  de ventilator (besluit gebruiker 2026-10-25: niet in de MVP).
- Dubbele afsluiting met tussenaftap (double block & bleed) op basis van medium/druk uit HMB.
- Nozzles per aansluiting (verfijning van de zijden uit beslissing 5).
- **Goedkeuring vastleggen in de app** (deel 2 van optie e, besluit gebruiker 2026-11-30), samen
  met het afvinken van warnings bij goedkeuring in het projectbestand:
  - Knop "Goedkeuring vastleggen" (naam, datum) op een bruikbare LOTOTO; bewaart een document met
    invoer- en uitvoerkenmerk, app-versie, samenvatting (`lototoSummary`) en de afgevinkte warnings.
  - Bij opnieuw maken vergelijkt de app met `compareWithApproved`: zelfde invoer- én uitvoerkenmerk
    → goedkeuring blijft geldig, met info "Gemaakt met v{oud}, opnieuw berekend met v{nieuw}: uitkomst
    ongewijzigd". Anders → **"Goedkeuring vervallen"**: een duidelijke balk bovenaan de kaart (geen
    kleine info-regel), het goedkeuringsblok leeg, en het overzicht van wat er veranderd is
    (isolatiepunten en meldingen erbij/eraf) direct zichtbaar. Dit is een goedkeuringsmelding, geen
    isolatie-error: de nieuwe LOTOTO houdt zijn stappen.
- Meerdere projecten per browser (nu één project; wisselen via exporteren en openen).
- DEXPI opnieuw importeren (nieuwe revisie van een bestaande tekening) met vergelijking.
- **Projectinstelling "handkleppen hebben geen eigen tag"** (besluit gebruiker 2026-10-26): voor
  bedrijven waar dat zo is, wordt een isolatieklep zonder tag een warning in plaats van een
  error, met verplichte identificatie ter plaatse.
- **Opheffen van de LOTOTO** (vrijgave na het werk), in deze volgorde: alle persoonlijke sloten
  verwijderd → vents en aftappen sluiten → isolatiepunten openen in de juiste volgorde → breaker
  in → bedieningsschakelaar controleren.
- **Persoonlijk slot per werknemer**: elke werknemer brengt een eigen slot aan (groepsvergrendeling).
- **Optionele AI-koppeling via instellingen** (besluit gebruiker 2026-10-26), standen **Uit**
  (standaard) / **Lokaal** (Ollama op localhost) / **Online** (eigen API-sleutel van de gebruiker).
  - Toepassingen: PDF-P&ID herkennen, HAZOP / alarmlijst / interlockmatrix inlezen, uitleg.
  - AI bepaalt nooit isolatiepunten (veiligheidsregel 2). Alle AI-uitvoer gaat door dezelfde
    validatie als handmatige invoer en wordt gemarkeerd "AI-voorstel – controleer".
  - Online is de enige uitzondering op "alle plantdata blijft in de browser", alleen na
    expliciete keuze: duidelijke waarschuwing dat procesdata de computer verlaat. De API-sleutel
    staat alleen lokaal in de browser, nooit in de export (projectbestand) of de repository.
- **Isolatiegrens en slotjes op het P&ID-schema** tonen (welke afsluiters/breaker op slot, welk
  deel binnen de grens valt), afgeleid uit de gegenereerde LOTOTO (besluit gebruiker 2026-10-25).

## Werkwijze voor Claude
- Eerst een plan voorleggen en akkoord vragen, dan pas bouwen.
- Kleine stappen; na elke stap testen.
- Code, commentaar en commit-berichten in het **Engels** (internationaal open-source project).
  Uitleg aan de gebruiker in het **Nederlands**.
- Isolatielogica altijd met tests, inclusief faalgevallen.
