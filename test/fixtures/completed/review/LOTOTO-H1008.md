# Concept-LOTOTO H1008
_Lock Out, Tag Out, Try Out_

> **CONCEPT — alleen te gebruiken na controle ter plaatse en goedkeuring door een bevoegd persoon.**

## Algemeen

- Installatie: DEXPI C01 – praktijktest A (TEST – fictief aangevuld)
- Apparaat: H1008 — warmtewisselaar
- Status: **CONCEPT**
- Gegenereerd op: 01-12-2026 13:00
- Invoerkenmerk: `sha256:a930f8b0a2cd5290332ad47702047deef0df2cf928a8254feda2f313a88f1055`
- Uitvoerkenmerk: `sha256:50ce3655dae9c798bb26a4bfd7def8adf27063c4ac5d4e8170ab31ade93a373e`
- Gemaakt met LOTOTO-generator v0.5.0

## Tekeningen (P&ID)

- 123/A93 rev. R2.2 van 01-12-2026 — as-built geverifieerd door TEST – fictief aangevuld op 01-12-2026; bestand C01V04-VER.EX01.png, SHA-256 7d757752996f0fb75a76110ce1e50eee085c4d37a8fac60c2a7951bc8cef2ded; DEXPI-bestand C01V04-VER.EX01.xml, SHA-256 7f062ec122e76c07627c2d56d7879ddfee1e96f36496dc3c7a8ee39c47826c0d

## Lagen

Gebruikt: P&ID.

Niet meegenomen: massa- en energiebalans (HMB) (niet aanwezig), HAZOP (niet aanwezig), alarmlijst (niet aanwezig), interlock-/C&E-matrix (niet aanwezig), SFC (niet aanwezig).

## Meldingen

- **WAARSCHUWING** — Geen drukmeter in sectie 1 (47126, 47127, H1008 (Chamber 1), T-004 (automatisch nummer, niet op de tekening), T-005 (automatisch nummer, niet op de tekening)): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **WAARSCHUWING** — Geen drukmeter in sectie 2 (47140, 47141, H1008 (Chamber 2), TV4750.03): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **WAARSCHUWING** — Niet-getagd onderdeel: T-004 (automatisch nummer, niet op de tekening), T-stuk op leiding 47126 tussen H1008, T-005 (automatisch nummer, niet op de tekening) en HV4712.02. Ter plaatse identificeren en tijdelijk labelen.
- **WAARSCHUWING** — Niet-getagd onderdeel: T-005 (automatisch nummer, niet op de tekening), T-stuk op leiding 47126 tussen HV4712.21, T-004 (automatisch nummer, niet op de tekening) en HV4712.32. Ter plaatse identificeren en tijdelijk labelen.
- **INFO** — TV4750.03 (regelklep) ligt binnen de grens en telt niet als isolatie.
- **INFO** — Isolatie met enkelvoudige afsluiting (HV1008.01, HV1008.02, HV4712.12, HV4712.21, HV4712.02, HV4712.32). Beoordeel of dubbele afsluiting met tussenaftap (double block & bleed) nodig is; medium en druk (HMB) zijn niet meegenomen.

_Elke waarschuwing moet bij goedkeuring afzonderlijk worden afgevinkt._

## ⚠ Kleptype uit DEXPI – bevestig ter plaatse

Het type van deze isolatiekleppen is afgeleid uit de DEXPI-klasse en de aandrijving, niet ingevoerd door een persoon. Controleer per klep ter plaatse dat het type klopt en vink af.

- [ ] HV4712.02 — handafsluiter (DEXPI: BallValve)
- [ ] HV4712.32 — handafsluiter (DEXPI: BallValve)

## Isolatiepunten

| Tag | Type | Omschrijving | Actie |
|---|---|---|---|
| HV1008.01 | handafsluiter, vlinderklep | TEST – fictief aangevuld: koelwateraanvoer H1008 | sluiten, vergrendelen, labelen |
| HV1008.02 | handafsluiter, vlinderklep | TEST – fictief aangevuld: koelwaterretour H1008, na TV4750.03 | sluiten, vergrendelen, labelen |
| HV4712.12 | handafsluiter, schuifafsluiter | TEST – fictief aangevuld: blokafsluiter vóór regelklep PV4712.02 | sluiten, vergrendelen, labelen |
| HV4712.21 | handafsluiter, kogelkraan | TEST – fictief aangevuld: afsluiter afvoer naar X-002 | sluiten, vergrendelen, labelen |
| HV4712.02 | handafsluiter, kogelkraan | TEST – fictief aangevuld: tag persafsluiter P4712, toevoer H1008 | sluiten, vergrendelen, labelen |
| HV4712.32 | handafsluiter, kogelkraan | TEST – fictief aangevuld: tag afsluiter naar druktransmitter PICSA4712.02 | sluiten, vergrendelen, labelen |

## Energiebronnen

| Bron | Soort | Afschakelen met | Voedt |
|---|---|---|---|
| IA-TV4750.03 | pneumatisch, 6 barg | afsluiter IA-TV4750.03-HV (TEST – fictief aangevuld: instrumentluchtafsluiter bij TV4750.03) | TV4750.03 |

## Secties: vents en aftappen

Terugslagkleppen, veiligheidskleppen en gesloten kleppen binnen de grens delen de grens op in secties; elke zijde van een apparaat is een eigen sectie. Elke sectie wordt apart drukloos gemaakt en geleegd: venten of aftappen via een andere sectie telt niet.

| Sectie | Omvat | Vent | Aftap |
|---|---|---|---|
| 1 | 47126, 47127, H1008 (Chamber 1), T-004 (automatisch nummer, niet op de tekening), T-005 (automatisch nummer, niet op de tekening) (tussen HV4712.12, HV4712.21, HV4712.02 en HV4712.32) | VT1008.01 (naar atmosfeer) | DR1008.01 (naar open riool) |
| 2 | 47140, 47141, H1008 (Chamber 2), TV4750.03 (tussen HV1008.01 en HV1008.02) | VT1008.02 (naar atmosfeer) | DR1008.02 (naar open riool) |

## Stappen

1. Meld bij de wachtchef en de controlekamer dat er aan H1008 gewerkt gaat worden en vraag toestemming om het apparaat uit bedrijf te nemen.
2. Sluit HV1008.01 (handafsluiter, vlinderklep).
3. Sluit HV1008.02 (handafsluiter, vlinderklep).
4. Sluit HV4712.12 (handafsluiter, schuifafsluiter).
5. Sluit HV4712.21 (handafsluiter, kogelkraan).
6. Sluit HV4712.02 (handafsluiter, kogelkraan).
7. Sluit HV4712.32 (handafsluiter, kogelkraan).
8. Isoleer de actuatorlucht van TV4750.03: IA-TV4750.03 (pneumatisch) — afsluiter IA-TV4750.03-HV (TEST – fictief aangevuld: instrumentluchtafsluiter bij TV4750.03). De klep gaat open (FO).
9. Controleer de klepstand van TV4750.03 ter plaatse (spindel/standaanwijzer): de klep moet open staan. Een FO-klep kan vastzitten.
10. Breng een persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV1008.01, HV1008.02, HV4712.12, HV4712.21, HV4712.02, HV4712.32, afsluiter IA-TV4750.03-HV (IA-TV4750.03).
11. Sectie 1: open vent VT1008.01 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
12. Sectie 2: open vent VT1008.02 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
13. Sectie 1: open aftap DR1008.01 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
14. Sectie 2: open aftap DR1008.02 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
15. **Try-out (verplicht): voer elke controle uit en teken af met naam en datum. Ga pas verder als alle controles zijn afgetekend.**

| Nr. | Energiesoort | Controle | Naam | Datum |
|---|---|---|---|---|
| 15.1 | druk | Sectie 1: VT1008.01 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 15.2 | druk | Sectie 2: VT1008.02 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 15.3 | temperatuur | Afgekoeld: H1008 en de leidingen binnen de grens zijn afgekoeld; controleer de temperatuur ter plaatse. |   |   |

16. Houd de vents en aftappen open zolang er gewerkt wordt. Reden: een isolatieklep kan doorslaan; een open aftap/vent maakt lekkage zichtbaar en voorkomt drukopbouw, ook door opwarming van ingesloten vloeistof (thermische expansie).

## Goedkeuring

Deze LOTOTO is pas geldig na controle ter plaatse en goedkeuring door een bevoegd persoon.
Opnieuw gemaakt? De goedkeuring blijft alleen geldig bij hetzelfde invoer- én uitvoerkenmerk.

Naam: ____________________   Functie: ____________________   Datum: ____________   Handtekening: ____________

_Dit document is automatisch gegenereerd uit de ingevoerde procesdocumentatie en is een concept. Het bedrijf dat de installatie exploiteert is verantwoordelijk voor controle van de invoer en de uitvoer, en voor de goedkeuring._
