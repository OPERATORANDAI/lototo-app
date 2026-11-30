# LOTOTO generator

Open-source web app that generates **draft LOTOTO** (Lock Out, Tag Out, Try Out) procedures
from the process documentation of an installation. The P&ID is required; the heat and mass
balance, HAZOP, alarm list, cause & effect matrix and SFC are optional and make the LOTOTO more
complete. Any process company can enter its own installation. Every LOTOTO ends with a mandatory
Try Out, signed off per check.

> **Status:** early development. Nothing is usable yet.

## Disclaimer

**EN** — All output of this software is a **draft (CONCEPT)**. It is not a valid isolation
procedure until it has been checked and approved by a competent person of the company
that operates the installation. That company remains fully responsible for verifying the input
data (including as-built status of the P&ID), the generated output and its use. The software is
provided without any warranty (see [LICENSE](LICENSE)).

**NL** — Alle uitvoer van deze software is een **concept**. Het is geen geldige
isolatieprocedure totdat een bevoegd persoon van het bedrijf dat de installatie exploiteert
deze heeft gecontroleerd en goedgekeurd. Dat bedrijf blijft volledig verantwoordelijk voor de
controle van de invoer (inclusief de as-built-status van de P&ID), de gegenereerde uitvoer en het
gebruik ervan. De software wordt geleverd zonder enige garantie (zie [LICENSE](LICENSE)).

## Principles

- Isolation logic is **deterministic** (graph algorithm on the P&ID), repeatable and tested.
- AI never decides isolation points.
- Never fail silently: every unisolated path, unknown valve type or missing connection is
  reported explicitly.
- Fully static (GitHub Pages), no backend. All plant data stays in the user's browser: the
  project is saved in that browser (IndexedDB) and can be exported and opened as a JSON project
  file. Browser storage is per browser and per computer; export the project to keep or share it.

## Development

No build step and no dependencies. Node.js 22+ is only needed for development.

Run the app locally (ES modules do not load from `file://`), then open http://localhost:8000/:

```sh
npm start
```

Run the tests:

```sh
npm test
```

Print a draft LOTOTO for a piece of equipment as Markdown (`nl` or `en`):

```sh
node scripts/lototo.js examples/unit-101.json P-101 nl
```

A DEXPI 1.x (Proteus XML) export is read in with "Add P&ID" (Documents step); the app first shows
what it recognised and what not. The same overview on the command line:

```sh
node scripts/dexpi.js "test/fixtures/dexpi/1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml"
```

The official DEXPI example files used as test data are in [`test/fixtures/dexpi/`](test/fixtures/dexpi/)
(CC BY 4.0, DEXPI Initiative).

The data model is defined in [`schema/project.schema.json`](schema/project.schema.json).
A sample unit (V-101 → P-101 → E-101) is in [`examples/unit-101.json`](examples/unit-101.json).

## License

[MIT](LICENSE)
