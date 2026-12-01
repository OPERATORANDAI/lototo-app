# Concept-LOTOTO T4750
_Lock Out, Tag Out, Try Out_

> **CONCEPT — alleen te gebruiken na controle ter plaatse en goedkeuring door een bevoegd persoon.**

## Algemeen

- Installatie: DEXPI C01 – praktijktest A (TEST – fictief aangevuld)
- Apparaat: T4750 — tank
- Status: **CONCEPT**
- Gegenereerd op: 01-12-2026 13:00
- Invoerkenmerk: `sha256:a930f8b0a2cd5290332ad47702047deef0df2cf928a8254feda2f313a88f1055`
- Uitvoerkenmerk: `sha256:b2851f290fd8b5316d1e08936b68cf243c6d27e23e8be56dafc8728ecf23e524`
- Gemaakt met LOTOTO-generator v0.5.0

## Tekeningen (P&ID)

- 123/A93 rev. R2.2 van 01-12-2026 — as-built geverifieerd door TEST – fictief aangevuld op 01-12-2026; bestand C01V04-VER.EX01.png, SHA-256 7d757752996f0fb75a76110ce1e50eee085c4d37a8fac60c2a7951bc8cef2ded; DEXPI-bestand C01V04-VER.EX01.xml, SHA-256 7f062ec122e76c07627c2d56d7879ddfee1e96f36496dc3c7a8ee39c47826c0d

## Lagen

Gebruikt: P&ID.

Niet meegenomen: massa- en energiebalans (HMB) (niet aanwezig), HAZOP (niet aanwezig), alarmlijst (niet aanwezig), interlock-/C&E-matrix (niet aanwezig), SFC (niet aanwezig).

## Meldingen

- **WAARSCHUWING** — Geen drukmeter in sectie 1 (47123, 47124, 47125, 47127, T4750 (Chamber 1)): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **WAARSCHUWING** — Geen drukmeter in sectie 2 (T4750 (Chamber 2)): controleer bij de try-out dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is.
- **INFO** — Geraakte instrumenten: TICSA4750.03.
- **INFO** — Isolatie met enkelvoudige afsluiting (HV4712.04, HV4712.13, HV4750.12, HV4750.21). Beoordeel of dubbele afsluiting met tussenaftap (double block & bleed) nodig is; medium en druk (HMB) zijn niet meegenomen.

_Elke waarschuwing moet bij goedkeuring afzonderlijk worden afgevinkt._

## ⚠ Kleptype uit DEXPI – bevestig ter plaatse

Het type van deze isolatiekleppen is afgeleid uit de DEXPI-klasse en de aandrijving, niet ingevoerd door een persoon. Controleer per klep ter plaatse dat het type klopt en vink af.

- [ ] HV4750.21 — handafsluiter (DEXPI: ButterflyValve)

## Isolatiepunten

| Tag | Type | Omschrijving | Actie |
|---|---|---|---|
| HV4712.04 | handafsluiter, schuifafsluiter | TEST – fictief aangevuld: blokafsluiter na SV 104.01, normaal vergrendeld open (CSO) | sluiten, vergrendelen, labelen |
| HV4712.13 | handafsluiter, schuifafsluiter | TEST – fictief aangevuld: blokafsluiter na regelklep PV4712.02, inlaat T4750 | sluiten, vergrendelen, labelen |
| HV4750.12 | handafsluiter, schuifafsluiter | TEST – fictief aangevuld: blokafsluiter na regelklep HV4750.01, inlaat T4750 | sluiten, vergrendelen, labelen |
| HV4750.21 | handafsluiter, vlinderklep | TEST – fictief aangevuld: tag uitlaatafsluiter T4750 | sluiten, vergrendelen, labelen |

## Energiebronnen

| Bron | Soort | Afschakelen met | Voedt |
|---|---|---|---|
| — | — | — | — |

## Secties: vents en aftappen

Terugslagkleppen, veiligheidskleppen en gesloten kleppen binnen de grens delen de grens op in secties; elke zijde van een apparaat is een eigen sectie. Elke sectie wordt apart drukloos gemaakt en geleegd: venten of aftappen via een andere sectie telt niet.

| Sectie | Omvat | Vent | Aftap |
|---|---|---|---|
| 1 | 47123, 47124, 47125, 47127, T4750 (Chamber 1) (tussen HV4712.04, HV4712.13, HV4750.12 en HV4750.21) | VT4750.01 (naar atmosfeer) | DR4750.01 (naar open riool) |
| 2 | T4750 (Chamber 2) | VT4750.02 (naar atmosfeer) | DR4750.02 (naar open riool) |

## Geraakte instrumenten

TICSA4750.03 — Deze instrumenten gaan afwijkende waarden aangeven. Houd rekening met alarmen en interlocks.

## Stappen

1. Meld bij de wachtchef en de controlekamer dat er aan T4750 gewerkt gaat worden en vraag toestemming om het apparaat uit bedrijf te nemen.
2. Sluit HV4712.04 (handafsluiter, schuifafsluiter).
3. Sluit HV4712.13 (handafsluiter, schuifafsluiter).
4. Sluit HV4750.12 (handafsluiter, schuifafsluiter).
5. Sluit HV4750.21 (handafsluiter, vlinderklep).
6. Breng een persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV4712.04, HV4712.13, HV4750.12, HV4750.21.
7. Sectie 1: open vent VT4750.01 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
8. Sectie 2: open vent VT4750.02 (naar atmosfeer) en maak drukloos. Let op restdruk van ingesloten gas (pV = nRT).
9. Sectie 1: open aftap DR4750.01 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
10. Sectie 2: open aftap DR4750.02 (naar open riool) en laat leeglopen; houd de vent open zodat lucht kan toetreden.
11. **Try-out (verplicht): voer elke controle uit en teken af met naam en datum. Ga pas verder als alle controles zijn afgetekend.**

| Nr. | Energiesoort | Controle | Naam | Datum |
|---|---|---|---|---|
| 11.1 | druk | Sectie 1: VT4750.01 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 11.2 | druk | Sectie 2: VT4750.02 open zonder uitstroming. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is. |   |   |
| 11.3 | temperatuur | Afgekoeld: T4750 en de leidingen binnen de grens zijn afgekoeld; controleer de temperatuur ter plaatse. |   |   |

12. Houd de vents en aftappen open zolang er gewerkt wordt. Reden: een isolatieklep kan doorslaan; een open aftap/vent maakt lekkage zichtbaar en voorkomt drukopbouw, ook door opwarming van ingesloten vloeistof (thermische expansie).

## Goedkeuring

Deze LOTOTO is pas geldig na controle ter plaatse en goedkeuring door een bevoegd persoon.
Opnieuw gemaakt? De goedkeuring blijft alleen geldig bij hetzelfde invoer- én uitvoerkenmerk.

Naam: ____________________   Functie: ____________________   Datum: ____________   Handtekening: ____________

_Dit document is automatisch gegenereerd uit de ingevoerde procesdocumentatie en is een concept. Het bedrijf dat de installatie exploiteert is verantwoordelijk voor controle van de invoer en de uitvoer, en voor de goedkeuring._
