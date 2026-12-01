# Completed DEXPI example (practical test part A)

**Test data only. Everything added here is fictitious ("TEST – fictief aangevuld") and does not
describe a real plant.** The LOTOTOs in `review/` are for reviewing the app, never for use.

## Source and license

- Source: DEXPI reference P&ID, DEXPI 1.3, `1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml` in
  `test/fixtures/dexpi/` (from [gitlab.com/dexpi/TrainingTestCases](https://gitlab.com/dexpi/TrainingTestCases),
  commit `a23d61e2e089eb2ca464cd552f9ae580a2785963`).
- Copyright the DEXPI Initiative and the contributing companies. Licensed under the
  [Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/);
  license text in `test/fixtures/dexpi/LICENSE`. Use does not imply endorsement by the DEXPI Initiative.
- **This is a modified version.** The XML file itself is unchanged; the project read from it is
  changed by `c01-completion.js` (each change with its reason in the script).
- Drawing image `C01V04-VER.EX01.png`: the original drawing `dexpi 1.3/example pids/C01 DEXPI
  Reference P&ID/C01V04-VER.EX01.svg` from the same repository and commit (same license), **converted**
  from SVG to PNG (4200 × 2970 px, white background, rendered with headless Microsoft Edge) because the
  app accepts PDF, PNG and JPEG as drawing file. Otherwise unchanged; the fictitious additions are not
  on it. SHA-256 of the source SVG:
  `49696872639b2f99a9da72cd83adb0ae29e427c24c75ad374d33e3382e1db047`.

## Summary of the changes

1. Drawing 123/A93: revision date and as-built verification filled in (as-built by
   "TEST – fictief aangevuld"); revision R2.2 is the one in the DEXPI file.
2. Tank T4750: all four lines and TICSA4750.03 on side Chamber-1 (the DEXPI file links no nozzle to a
   chamber); Chamber-2 gets its own drain and vent.
3. The four unknown open ends (X-003 … X-006) are the cooling water supply and return of H1007 and
   H1008: off-page.
4. Thirteen hand valves added: suction and discharge of P4711; block valves before and after control
   valves HV4750.01 and PV4712.02; block valves before and after safety valve SV 104.01 (normally
   locked open, CSO); outlet to X-002; cooling water supply and return of H1007 and H1008.
5. Tags for the untagged hand valves that are isolation points (V-001, V-003, V-005, V-006, V-007).
6. Valve V-004 (nothing beyond it) converted into drain DR4712.01 with "Omzetten naar aftap/vent";
   fifteen drains and vents added, one per section (drain at the low point, vent at the high point).
7. Energy sources: motors M4711 and M4712 via MCC breakers; actuator air for HV4750.01, PV4712.02 and
   TV4750.03.
8. The drawing image is attached to drawing 123/A93 (as "P&ID toevoegen" with the existing drawing
   chosen), so "Tekening" at Controleren shows it.
9. Not changed: valve types derived from DEXPI (stay "bevestig ter plaatse"), instrument locations,
   untagged tees, check valve V-002 and the blind flanges.

## Files

- `c01-completion.js` — the changes, applied to the imported project through `src/core/edit.js` and
  `src/core/branch.js`.
- `review.js` — writes `review/LOTOTO-<equipment>.md` (Dutch, fixed time) and `c01-completed.json`:
  `node test/fixtures/completed/review.js`.
- `c01-completed.json` — the completed project as a project file (with drawing image and DEXPI file);
  open it in the app with Project › "Openen uit bestand…".
- `C01V04-VER.EX01.png` — the original drawing (see above).
- `review/` — one draft LOTOTO per equipment item, for review by an operator, and
  `AANVULLINGEN.md` (Dutch): every addition with its place on the drawing and reason.
- Tested in `test/completed-c01.test.js`. Not part of the regression baseline.
