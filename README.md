# LOTOTO-app

Open-source web app that generates **draft LOTOTO** (Lock Out, Tag Out, Try Out) procedures
from the process documentation of an installation. The P&ID is required; the heat and mass
balance, HAZOP, alarm list, cause & effect matrix and SFC are optional and make the LOTOTO more
complete. Any process company can enter its own installation. Every LOTOTO ends with a mandatory
Try Out, signed off per check.

> **Status:** in development (in ontwikkeling). Not for use on a real installation yet.

Website: https://operatorandai.github.io/lototo-app/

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

## The schema

The Check and Make LOTOTO steps show the entered P&ID as an automatically laid-out schema (a view
for checking the connections, not a drawing tool). It opens fitted to its panel and can be zoomed
(scroll wheel around the pointer, pinch, the + and − buttons or keys) and panned (drag, arrow
keys); "Fit" (key 0) and "100%" (key 1) reset the view. Clicking a finding's button ("Choose
side", "Add tag", "Show in schema", …) brings the item to the middle of the schema and rings it.
The isolation envelope and the isolation points stay marked at every zoom level. The zoom is
display only: it is never stored in the project.

## Offline use

After the app has been opened once, it works fully without a network, also after restarting the
browser: a service worker (`sw.js`) keeps a copy of every file of the app. It never touches the
project data (that stays in IndexedDB) and sends nothing anywhere. The header shows when the
browser is offline.

A new version never switches by itself while you work. The header then shows "New version
available – reload"; you choose the moment. With changes that are not saved in the browser yet,
the button does not reload but explains why. A tab running an older version never saves over a
project saved by a newer version.

## Version and fingerprints

Every LOTOTO shows the app version that made it ("Made with LOTOTO generator v0.1.0"), its
**input fingerprint** (the project data it was made from) and its **output fingerprint** (the
LOTOTO itself: isolation points, sections, steps and issues, without date, language or version).
An approval stays valid only with the same input and output fingerprint. The version number is
for traceability; whether an approval is still valid is decided by the outcome, never by the
version number. The Dutch and the English LOTOTO have the same output fingerprint.

Versions follow semver, 0.x until the first publication; any change to the isolation logic raises
at least the minor version. The version is set with `node scripts/version.js <version>`
(package.json is the source; `src/version.js` and `sw.js` follow).

## Development

No build step and no dependencies. Node.js 22+ is only needed for development.

Run the app locally (ES modules do not load from `file://`), then open http://localhost:8000/:

```sh
npm start
```

On the development server the service worker is off, so you always see the files as they are.
To test offline use, open http://localhost:8000/?sw=on (remembered in that browser; the header
shows "Service worker on (test)"); switch it off again with `?sw=off`.

Run the tests:

```sh
npm test
```

The tests include a regression baseline: the input and output fingerprint of every LOTOTO that can
be made from the example unit, all failure variants and all official DEXPI examples
(`test/fixtures/lototo-baseline.json`). A change that alters any of them fails the tests. Regenerate
the baseline (`node scripts/lototo-baseline.js`) only for a deliberate, agreed change to the
isolation outcome.

Print a draft LOTOTO for a piece of equipment as Markdown (`nl` or `en`):

```sh
node scripts/lototo.js examples/unit-101.json P-101 nl
```

A DEXPI export is read in with "Add P&ID" (Documents step): DEXPI 1.x (Proteus XML, root
`<PlantModel>`) and DEXPI 2.x (root `<Model>`). Both give the same project; the official DEXPI 2.0
reference P&ID gives the same project as its 1.3 version (C01). The app first shows what it
recognised and what not. Revision date and as-built verification never come from DEXPI. The same
overview on the command line:

```sh
node scripts/dexpi.js "test/fixtures/dexpi/1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml"
node scripts/dexpi.js test/fixtures/dexpi/2.0/reference_pid.xml
```

The official DEXPI example files used as test data are in [`test/fixtures/dexpi/`](test/fixtures/dexpi/)
(CC BY 4.0, DEXPI Initiative).

The data model is defined in [`schema/project.schema.json`](schema/project.schema.json).
A sample unit (V-101 → P-101 → E-101) is in [`examples/unit-101.json`](examples/unit-101.json).

## Author and license

Made by Wouter de Weerd. Released under the [MIT License](LICENSE), copyright (c) 2026
Wouter de Weerd. The DEXPI example files in `test/fixtures/dexpi/` keep their own license
(CC BY 4.0).
