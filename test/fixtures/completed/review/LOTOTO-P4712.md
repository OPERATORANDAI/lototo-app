# Concept-LOTOTO P4712
_Lock Out, Tag Out, Try Out_

> **CONCEPT — alleen te gebruiken na controle ter plaatse en goedkeuring door een bevoegd persoon.**

## Algemeen

- Installatie: DEXPI C01 – praktijktest A (TEST – fictief aangevuld)
- Apparaat: P4712 — pomp
- Status: **CONCEPT**
- Gegenereerd op: 01-12-2026 13:00
- Invoerkenmerk: `sha256:a930f8b0a2cd5290332ad47702047deef0df2cf928a8254feda2f313a88f1055`
- Uitvoerkenmerk: `sha256:32bcb0f0a682cecb5b6c6ac44ccde9d8ac97905002421b674f2a3c68ffe26d2b`
- Gemaakt met LOTOTO-generator v0.5.0

## Tekeningen (P&ID)

- 123/A93 rev. R2.2 van 01-12-2026 — as-built geverifieerd door TEST – fictief aangevuld op 01-12-2026; bestand C01V04-VER.EX01.png, SHA-256 7d757752996f0fb75a76110ce1e50eee085c4d37a8fac60c2a7951bc8cef2ded; DEXPI-bestand C01V04-VER.EX01.xml, SHA-256 7f062ec122e76c07627c2d56d7879ddfee1e96f36496dc3c7a8ee39c47826c0d

## Lagen

Gebruikt: P&ID.

Niet meegenomen: massa- en energiebalans (HMB) (niet aanwezig), HAZOP (niet aanwezig), alarmlijst (niet aanwezig), interlock-/C&E-matrix (niet aanwezig), SFC (niet aanwezig).

## Meldingen

- **WAARSCHUWING** — Geen drukmeter in sectie 1 (47124, 47125, 47126, P4712, T-001 (automatisch nummer, niet op de tekening), T-002 (automatisch nummer, niet op de tekening), T-003 (automatisch nummer, niet op de tekening)): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **WAARSCHUWING** — Niet-getagd onderdeel: T-001 (automatisch nummer, niet op de tekening), T-stuk op leiding 47126 tussen P4712 en T-002 (automatisch nummer, niet op de tekening). Ter plaatse identificeren en tijdelijk labelen.
- **WAARSCHUWING** — Niet-getagd onderdeel: T-002 (automatisch nummer, niet op de tekening), T-stuk op leiding 47125 en 47126 tussen HV4712.03, T-001 (automatisch nummer, niet op de tekening) en T-003 (automatisch nummer, niet op de tekening). Ter plaatse identificeren en tijdelijk labelen.
- **WAARSCHUWING** — Niet-getagd onderdeel: T-003 (automatisch nummer, niet op de tekening), T-stuk op leiding 47126 tussen T-002 (automatisch nummer, niet op de tekening), HV4712.31 en HV4712.02. Ter plaatse identificeren en tijdelijk labelen.
- **INFO** — Isolatie met enkelvoudige afsluiting (HV4712.03, HV4712.01, HV4712.31, HV4712.02). Beoordeel of dubbele afsluiting met tussenaftap (double block & bleed) nodig is; medium en druk (HMB) zijn niet meegenomen.

_Elke waarschuwing moet bij goedkeuring afzonderlijk worden afgevinkt._

## ⚠ Kleptype uit DEXPI – bevestig ter plaatse

Het type van deze isolatiekleppen is afgeleid uit de DEXPI-klasse en de aandrijving, niet ingevoerd door een persoon. Controleer per klep ter plaatse dat het type klopt en vink af.

- [ ] HV4712.01 — handafsluiter (DEXPI: BallValve)
- [ ] HV4712.31 — handafsluiter (DEXPI: BallValve)
- [ ] HV4712.02 — handafsluiter (DEXPI: BallValve)

## Isolatiepunten

| Tag | Type | Omschrijving | Actie |
|---|---|---|---|
| HV4712.03 | handafsluiter, schuifafsluiter | TEST – fictief aangevuld: blokafsluiter vóór SV 104.01, normaal vergrendeld open (CSO) | sluiten, vergrendelen, labelen |
| HV4712.01 | handafsluiter, kogelkraan | TEST – fictief aangevuld: tag zuigafsluiter P4712 | sluiten, vergrendelen, labelen |
| HV4712.31 | handafsluiter, kogelkraan | TEST – fictief aangevuld: tag afsluiter naar manometer PI4712.01 | sluiten, vergrendelen, labelen |
| HV4712.02 | handafsluiter, kogelkraan | TEST – fictief aangevuld: tag persafsluiter P4712, toevoer H1008 | sluiten, vergrendelen, labelen |

## Energiebronnen

| Bron | Soort | Afschakelen met | Voedt |
|---|---|---|---|
| M4712 | elektrisch, 400 V | vermogensschakelaar MCC-1-4712 (TEST – fictief aangevuld: MCC-1) | P4712 |

## Secties: vents en aftappen

Terugslagkleppen, veiligheidskleppen en gesloten kleppen binnen de grens delen de grens op in secties; elke zijde van een apparaat is een eigen sectie. Elke sectie wordt apart drukloos gemaakt en geleegd: venten of aftappen via een andere sectie telt niet.

| Sectie | Omvat | Vent | Aftap |
|---|---|---|---|
| 1 | 47124, 47125, 47126, P4712, T-001 (automatisch nummer, niet op de tekening), T-002 (automatisch nummer, niet op de tekening), T-003 (automatisch nummer, niet op de tekening) (tussen HV4712.03, HV4712.01, HV4712.31 en HV4712.02) | VT4712.01 (naar atmosfeer) | DR4712.01 (naar open riool) |

## Stappen

1. Meld bij de wachtchef en de controlekamer dat er aan P4712 gewerkt gaat worden en vraag toestemming om het apparaat uit bedrijf te nemen.
2. Stop P4712 via de normale bediening.
3. Schakel M4712 (elektrisch) af met vermogensschakelaar MCC-1-4712 (TEST – fictief aangevuld: MCC-1).
4. Sluit HV4712.03 (handafsluiter, schuifafsluiter).
5. Sluit HV4712.01 (handafsluiter, kogelkraan).
6. Sluit HV4712.31 (handafsluiter, kogelkraan).
7. Sluit HV4712.02 (handafsluiter, kogelkraan).
8. Breng een persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV4712.03, HV4712.01, HV4712.31, HV4712.02, vermogensschakelaar MCC-1-4712 (M4712).
9. Sectie 1: open vent VT4712.01 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
10. Sectie 1: open aftap DR4712.01 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
11. **Try-out (verplicht): voer elke controle uit en teken af met naam en datum. Ga pas verder als alle controles zijn afgetekend.**

| Nr. | Energiesoort | Controle | Naam | Datum |
|---|---|---|---|---|
| 11.1 | elektrisch | Startproef P4712: start lokaal; de motor mag niet draaien. |   |   |
| 11.2 | elektrisch | Bedieningsschakelaar van P4712 terug op 0/uit. |   |   |
| 11.3 | elektrisch | Bij twijfel: spanningsloosheidsmeting van P4712 door een bevoegd persoon (NEN 3140). Uitgevoerd / niet nodig (doorhalen wat niet van toepassing is). |   |   |
| 11.4 | druk | Sectie 1: VT4712.01 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 11.5 | temperatuur | Afgekoeld: P4712 en de leidingen binnen de grens zijn afgekoeld; controleer de temperatuur ter plaatse. |   |   |

12. Houd de vents en aftappen open zolang er gewerkt wordt. Reden: een isolatieklep kan doorslaan; een open aftap/vent maakt lekkage zichtbaar en voorkomt drukopbouw, ook door opwarming van ingesloten vloeistof (thermische expansie).

## Goedkeuring

Deze LOTOTO is pas geldig na controle ter plaatse en goedkeuring door een bevoegd persoon.
Opnieuw gemaakt? De goedkeuring blijft alleen geldig bij hetzelfde invoer- én uitvoerkenmerk.

Naam: ____________________   Functie: ____________________   Datum: ____________   Handtekening: ____________

_Dit document is automatisch gegenereerd uit de ingevoerde procesdocumentatie en is een concept. Het bedrijf dat de installatie exploiteert is verantwoordelijk voor controle van de invoer en de uitvoer, en voor de goedkeuring._
