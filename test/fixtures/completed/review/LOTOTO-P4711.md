# Concept-LOTOTO P4711
_Lock Out, Tag Out, Try Out_

> **CONCEPT — alleen te gebruiken na controle ter plaatse en goedkeuring door een bevoegd persoon.**

## Algemeen

- Installatie: DEXPI C01 – praktijktest A (TEST – fictief aangevuld)
- Apparaat: P4711 — pomp
- Status: **CONCEPT**
- Gegenereerd op: 01-12-2026 13:00
- Invoerkenmerk: `sha256:a930f8b0a2cd5290332ad47702047deef0df2cf928a8254feda2f313a88f1055`
- Uitvoerkenmerk: `sha256:29f5ac9e84074c24c44f6c9330e1247886201f9b3046becbfa27404b8e13af8a`
- Gemaakt met LOTOTO-generator v0.5.0

## Tekeningen (P&ID)

- 123/A93 rev. R2.2 van 01-12-2026 — as-built geverifieerd door TEST – fictief aangevuld op 01-12-2026; bestand C01V04-VER.EX01.png, SHA-256 7d757752996f0fb75a76110ce1e50eee085c4d37a8fac60c2a7951bc8cef2ded; DEXPI-bestand C01V04-VER.EX01.xml, SHA-256 7f062ec122e76c07627c2d56d7879ddfee1e96f36496dc3c7a8ee39c47826c0d

## Lagen

Gebruikt: P&ID.

Niet meegenomen: massa- en energiebalans (HMB) (niet aanwezig), HAZOP (niet aanwezig), alarmlijst (niet aanwezig), interlock-/C&E-matrix (niet aanwezig), SFC (niet aanwezig).

## Meldingen

- **WAARSCHUWING** — Geen drukmeter in sectie 1 (47121, 47122, P4711): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **INFO** — Isolatie met enkelvoudige afsluiting (HV4711.01, HV4711.02). Beoordeel of dubbele afsluiting met tussenaftap (double block & bleed) nodig is; medium en druk (HMB) zijn niet meegenomen.

_Elke waarschuwing moet bij goedkeuring afzonderlijk worden afgevinkt._

## Isolatiepunten

| Tag | Type | Omschrijving | Actie |
|---|---|---|---|
| HV4711.01 | handafsluiter, kogelkraan | TEST – fictief aangevuld: zuigafsluiter P4711 | sluiten, vergrendelen, labelen |
| HV4711.02 | handafsluiter, kogelkraan | TEST – fictief aangevuld: persafsluiter P4711 | sluiten, vergrendelen, labelen |

## Energiebronnen

| Bron | Soort | Afschakelen met | Voedt |
|---|---|---|---|
| M4711 | elektrisch, 400 V | vermogensschakelaar MCC-1-4711 (TEST – fictief aangevuld: MCC-1) | P4711 |

## Secties: vents en aftappen

Terugslagkleppen, veiligheidskleppen en gesloten kleppen binnen de grens delen de grens op in secties; elke zijde van een apparaat is een eigen sectie. Elke sectie wordt apart drukloos gemaakt en geleegd: venten of aftappen via een andere sectie telt niet.

| Sectie | Omvat | Vent | Aftap |
|---|---|---|---|
| 1 | 47121, 47122, P4711 (tussen HV4711.01 en HV4711.02) | VT4711.01 (naar atmosfeer) | DR4711.01 (naar open riool) |

## Stappen

1. Meld bij de wachtchef en de controlekamer dat er aan P4711 gewerkt gaat worden en vraag toestemming om het apparaat uit bedrijf te nemen.
2. Stop P4711 via de normale bediening.
3. Schakel M4711 (elektrisch) af met vermogensschakelaar MCC-1-4711 (TEST – fictief aangevuld: MCC-1).
4. Sluit HV4711.01 (handafsluiter, kogelkraan).
5. Sluit HV4711.02 (handafsluiter, kogelkraan).
6. Breng een persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV4711.01, HV4711.02, vermogensschakelaar MCC-1-4711 (M4711).
7. Sectie 1: open vent VT4711.01 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
8. Sectie 1: open aftap DR4711.01 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
9. **Try-out (verplicht): voer elke controle uit en teken af met naam en datum. Ga pas verder als alle controles zijn afgetekend.**

| Nr. | Energiesoort | Controle | Naam | Datum |
|---|---|---|---|---|
| 9.1 | elektrisch | Startproef P4711: start lokaal; de motor mag niet draaien. |   |   |
| 9.2 | elektrisch | Bedieningsschakelaar van P4711 terug op 0/uit. |   |   |
| 9.3 | elektrisch | Bij twijfel: spanningsloosheidsmeting van P4711 door een bevoegd persoon (NEN 3140). Uitgevoerd / niet nodig (doorhalen wat niet van toepassing is). |   |   |
| 9.4 | druk | Sectie 1: VT4711.01 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 9.5 | temperatuur | Afgekoeld: P4711 en de leidingen binnen de grens zijn afgekoeld; controleer de temperatuur ter plaatse. |   |   |

10. Houd de vents en aftappen open zolang er gewerkt wordt. Reden: een isolatieklep kan doorslaan; een open aftap/vent maakt lekkage zichtbaar en voorkomt drukopbouw, ook door opwarming van ingesloten vloeistof (thermische expansie).

## Goedkeuring

Deze LOTOTO is pas geldig na controle ter plaatse en goedkeuring door een bevoegd persoon.
Opnieuw gemaakt? De goedkeuring blijft alleen geldig bij hetzelfde invoer- én uitvoerkenmerk.

Naam: ____________________   Functie: ____________________   Datum: ____________   Handtekening: ____________

_Dit document is automatisch gegenereerd uit de ingevoerde procesdocumentatie en is een concept. Het bedrijf dat de installatie exploiteert is verantwoordelijk voor controle van de invoer en de uitvoer, en voor de goedkeuring._
