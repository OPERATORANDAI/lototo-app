# Aanvullingen op DEXPI C01 (praktijktest A)

**Testgegevens. Alles wat hieronder als toegevoegd staat, is fictief ("TEST – fictief aangevuld") en
staat niet op de originele tekening.** Bron: DEXPI-referentie-P&ID C01 (CC BY 4.0, zie
`../README.md`). De wijzigingen staan met reden in `../c01-completion.js`; dit overzicht is om de
review-LOTOTO's naast de tekening na te lopen.

**Plaats op de tekening** = vakindeling van de originele tekening (kolom 1–12 van links naar rechts,
rij A–H van boven naar beneden), te zien bij Controleren › Tekening. "Tussen X en Y" = op de leiding
tussen die twee punten; de toegevoegde afsluiters staan niet op de tekening.

## 1. Tekeninggegevens

| Wat | Waarde | Waarom |
|---|---|---|
| Revisie | R2.2 (uit het DEXPI-bestand, niet gewijzigd) | — |
| Revisiedatum | 01-12-2026 (fictief) | Komt nooit uit DEXPI; zonder weigert de app elke LOTOTO. |
| As-built geverifieerd door / op | "TEST – fictief aangevuld" / 01-12-2026 | Idem. |
| Tekeningbestand | `C01V04-VER.EX01.png`, de originele tekening (SVG uit de bron, omgezet naar PNG) | Om de LOTOTO's naast de tekening te beoordelen; bepaalt niets aan de isolatie. |

## 2. Aansluitingen en zijden

| Tag / id | Wat | Plaats op de tekening | Waarom |
|---|---|---|---|
| X-003 | onbekende aansluiting → off-page "koelwateraanvoer H1007" | onderkant leiding WKa 47130, F4 | Open eind zonder bekende aansluiting blokkeert elke LOTOTO. |
| X-004 | idem → off-page "koelwaterretour H1007" | onderkant leiding WKb 47131, F5 | Idem. |
| X-005 | idem → off-page "koelwateraanvoer H1008" | onderkant leiding QSa 47140, F10 | Idem. |
| X-006 | idem → off-page "koelwaterretour H1008" | onderkant leiding QSb 47141, F11 | Idem. |
| T4750 | leidingen 47123, 47124, 47125, 47127 en TICSA4750.03 op zijde Chamber-1 | tank, C6 | DEXPI koppelt geen nozzle aan een chamber; zie vraag 1 hieronder. |

## 3. Toegevoegde handafsluiters (13)

| Tag | Wat | Plaats op de tekening | Waarom |
|---|---|---|---|
| HV4711.01 | zuigafsluiter P4711, kogelkraan | MNb 47121 tussen tekeningrand (X-001) en P4711 N1, E1–E2 | Toevoer off-page zonder afsluiter = open eind (error). |
| HV4711.02 | persafsluiter P4711, kogelkraan | MNb 47122 tussen P4711 N2 en H1007 N1, E3 | Anders valt H1007 binnen de grens van P4711 (en omgekeerd). |
| HV4750.11 | blokafsluiter vóór HV4750.01, schuifafsluiter | MNb 47123 tussen H1007 N2 en HV4750.01, D4–D5 | HV4750.01 isoleert niet (bediende klep); scheidt H1007 van de tank. |
| HV4750.12 | blokafsluiter na HV4750.01, inlaat T4750, schuifafsluiter | MNb 47123 tussen HV4750.01 en T4750 N1, B5–C5 | Scheidt de tank van de regelklep en H1007. |
| HV4712.12 | blokafsluiter vóór PV4712.02, schuifafsluiter | MNc 47127 tussen H1008 N2 en PV4712.02, C10–D10 | PV4712.02 isoleert niet; scheidt H1008 van de tank. |
| HV4712.13 | blokafsluiter na PV4712.02, inlaat T4750, schuifafsluiter | MNc 47127 tussen PV4712.02 en T4750 N6, C7–C9 | Scheidt de tank van de regelklep en H1008. |
| HV4712.03 | blokafsluiter vóór SV 104.01, normaal vergrendeld open (CSO) | MNc 47125 (DN 25) tussen persleiding 47126 en SV 104.01, D8 | Een veiligheidsklep isoleert niet: zonder afsluiters vallen P4712 en de tank in elkaars grens. |
| HV4712.04 | blokafsluiter na SV 104.01, normaal vergrendeld open (CSO) | MNc 47125 tussen SV 104.01 en T4750 N5, C7 | Idem; met afsluiters aan beide kanten wordt de PSV-leiding geen eigen sectie. **Let op:** zie bevinding 3 in CLAUDE.md (overdrukbeveiliging valt weg). |
| HV4712.21 | afsluiter afvoer naar X-002, kogelkraan | MNc 47126 tussen aftak PICSA4712.02 en de off-page-pijl, E11 | Afvoer off-page zonder afsluiter = open eind (error). |
| HV1007.01 | koelwateraanvoer H1007, vlinderklep | WKa 47130 tussen H1007 N3 en X-003, E4–F4 | Koelwater off-page zonder afsluiter = open eind (error). |
| HV1007.02 | koelwaterretour H1007, vlinderklep | WKb 47131 tussen H1007 N4 en X-004, E5–F5 | Idem. |
| HV1008.01 | koelwateraanvoer H1008, vlinderklep | QSa 47140 tussen H1008 N4 en X-005, E10–F10 | Idem. |
| HV1008.02 | koelwaterretour H1008, na TV4750.03, vlinderklep | QSb 47141 tussen TV4750.03 en X-006, E11–F11 | Idem; TV4750.03 blijft binnen de grens van H1008. |

## 4. Tags voor kleppen van de tekening (type uit DEXPI niet bevestigd)

| Tag (nieuw) | Was | Op de tekening | Plaats | Waarom |
|---|---|---|---|---|
| HV4750.21 | V-001 | vlinderklep 66KL21-80 | MNc 47124 onder T4750 N2, D6 | Isolatieklep zonder tag = error (uitlaatafsluiter tank). |
| HV4712.01 | V-003 | kogelkraan 73KH12-50 | MNc 47124 vóór P4712 N1, E7 | Idem (zuigafsluiter P4712). |
| HV4712.31 | V-005 | kogelkraan 73KH12-25 | aftak naar PI4712.01, E9 | Idem (afsluiter manometer); zie bevinding 1. |
| HV4712.02 | V-006 | kogelkraan 73KH12-50 | MNc 47126 na de aftak PI4712.01, E9 | Idem (persafsluiter P4712, toevoer H1008). |
| HV4712.32 | V-007 | kogelkraan 73KH12-25 | aftak naar PICSA4712.02, E11 | Idem (afsluiter druktransmitter); zie bevinding 1. |

Niet getagd (in geen grens of geen isolatiepunt): terugslagklep 75SA21-80 (V-002, E6), de blindflenzen
B-001 en B-002 (achter de instrumentafsluiters) en de T-stukken T-001 … T-005.

## 5. Aftappen en vents

| Tag | Wat | Plaats | Waarom |
|---|---|---|---|
| DR4712.01 | aftap persleiding P4712, naar open riool | kogelkraan 73KH12-25 onder P4712 N2 (was V-004), E8: omgezet met "Omzetten naar aftap/vent" | Op de tekening een klep met niets erachter: een aftap. |
| VT4712.01 | vent hoogste punt persleiding P4712 | T-stuk waar 47125 naar SV 104.01 aftakt, E8 | Sectie P4712 heeft een vent nodig. |
| DR4711.01 / VT4711.01 | aftap / vent pomphuis P4711 | P4711, E2–E3 | Sectie P4711 (tussen HV4711.01 en HV4711.02). |
| DR1007.01 / VT1007.01 | aftap / vent proceszijde H1007 (Chamber-1) | H1007, D4–E4 | Elke zijde is een eigen sectie. |
| DR1007.02 / VT1007.02 | aftap / vent koelwaterzijde H1007 (Chamber-2) | H1007, D4–E4 | Idem. |
| DR4750.01 / VT4750.01 | bodemaftap / vent dak T4750, Chamber-1 | T4750, C6–D6 (vrije nozzle N3 en mangat N8 zijn niet gebruikt) | Sectie tank. |
| DR4750.02 / VT4750.02 | bodemaftap / vent dak T4750, Chamber-2 | T4750, C6 | Chamber-2 is een eigen sectie. **Waarschijnlijk niet terecht**, zie vraag 1. |
| DR1008.01 / VT1008.01 | aftap / vent proceszijde H1008 (Chamber-1) | H1008, D10 | Elke zijde is een eigen sectie. |
| DR1008.02 / VT1008.02 | aftap / vent koelwaterzijde H1008 (Chamber-2) | H1008, D10 | Idem. |

Afvoer van alle aftappen: open riool; vents naar atmosfeer (medium onbekend, geen HMB).

## 6. Energiebronnen

| Tag | Wat | Afschakelen met | Waarom |
|---|---|---|---|
| M4711 | motor P4711, 400 V | breaker MCC-1-4711 | Pomp zonder energiebron = error. |
| M4712 | motor P4712, 400 V | breaker MCC-1-4712 | Idem. |
| IA-HV4750.01 | actuatorlucht HV4750.01, 6 barg | afsluiter IA-HV4750.01-HV | Gevraagd; ligt in geen grens. |
| IA-PV4712.02 | actuatorlucht PV4712.02, 6 barg | afsluiter IA-PV4712.02-HV | Gevraagd; ligt in geen grens. |
| IA-TV4750.03 | actuatorlucht TV4750.03, 6 barg | afsluiter IA-TV4750.03-HV | Nodig: TV4750.03 faalt open en ligt binnen de grens van H1008. |

## Vragen

### 1. Wat is Chamber 2 van T4750 in het origineel?

**Niet vast te stellen, en in elk geval geen mantel of spiraal op de tekening.**
- De tekening toont aan de tank geen mantel, spiraal of scheidingswand. Het enige in de tank is een
  verticale donkerrode lijn vanaf nozzle N7 (DN 25, bovenop, C6) naar beneden, waar TICSA4750.03 op
  aansluit. Dat is vermoedelijk een thermowell (dompelbuis) voor de temperatuurmeting.
- In het DEXPI-bestand heeft de tank twee Chamber-objecten zonder geometrie: Chamber 1 en Chamber 2,
  beide DN 20000, ontwerpdruk −0,1/+0,1 barg en −0,1/+0,05 barg, materiaal 1.4306 en 1.4305 (ook in
  de tabel T4750 onderaan de tekening, H6–H8). Een mantel met dezelfde diameter als de tank is
  onwaarschijnlijk.
- **Geen enkele leiding sluit in het bestand op Chamber 2 aan**: geen enkele nozzle van de tank is aan
  een chamber gekoppeld. De nozzles zijn N1 (47123, inlaat bovenop), N2 (47124, uitlaat onder), N3
  (DN 80, zijkant, niet aangesloten), N5 (47125, retour SV 104.01), N6 (47127, retour via PV4712.02),
  N7 (DN 25, TICSA4750.03) en N8 (DN 800, mangat).
- **Gevolg voor de aanvulling:** de keuze "alles op Chamber-1, Chamber-2 een eigen aftap en vent" maakt
  van Chamber-2 een sectie zonder leidingen, met een fictieve aftap en vent die er in werkelijkheid
  waarschijnlijk niet zijn. Het alternatief uit "Ter bevestiging (praktijktest A)" punt 2 (de zijden
  van de tank weghalen) past beter bij de tekening. Niet gewijzigd: wacht op uw oordeel.

### 2. Welke rol hebben TICSA4750.03 en TV4750.03?

- **TICSA4750.03** meet de temperatuur in T4750 (via N7) en is een regelaar met schakel- en alarmfunctie
  (T = temperatuur, I = aanwijzing, C = regeling, S = schakeling, A = alarm; ISA-5.1).
- De regelaar stuurt (blauwe stippellijn, B6–C10) **TV4750.03** op de uitlaat van Chamber 2 van H1008
  (QSb 47141, D10). TV4750.03 faalt open (F.O.).
- Werking: P4712 pompt product uit de tank door H1008 (Chamber 1) en via PV4712.02 terug naar de tank
  (N6). Door de stroom van het medium aan de andere zijde van H1008 te knijpen, regelt TICSA de
  temperatuur van de tankinhoud.
- Het medium is niet zeker: DEXPI geeft alleen de codes QSa/QSb (voor H1007: WKa/WKb, gebruikelijk voor
  koelwater) en isolatie "Q, 80 mm" op 47127, 47140 en 47141, zonder betekenis. Dat TV4750.03 open faalt,
  wijst op koeling (bij uitval maximaal koelen); het kan ook een warm medium zijn. Voor de LOTOTO is dat
  van belang (afkoelen of opwarmen, stoom vraagt een andere aanpak): blijft "Ter bevestiging", punt 7.
- Voor de LOTOTO: in de LOTOTO van H1008 ligt TV4750.03 binnen de grens. Na het isoleren van de
  actuatorlucht gaat de klep open en wordt de klepstand ter plaatse gecontroleerd. In de LOTOTO van
  T4750 staat TICSA4750.03 bij "Geraakte instrumenten": tijdens het werk geeft hij afwijkende waarden,
  en daardoor kan TV4750.03 (buiten de grens) verstellen.

### Andere opvallende punten op de tekening

- **HV4750.01** wordt bediend met handschakelaar HS4750.01 (D4–D5, F.C.): een op afstand bediende
  open/dicht-klep, geen regelklep. De import maakt er type "regelklep" van (voorzichtig: beide isoleren niet).
- **PICSA4712.02** (E11) regelt **PV4712.02** (F.C., C10): drukregeling van de persleiding van P4712 via
  terugvoer naar de tank. PI4712.01 (D9) is een lokale manometer.
- Tank: nozzle N3 (DN 80) en het mangat N8 zijn niet aangesloten en staan niet in het project
  (losse nozzles worden niet ingelezen).
