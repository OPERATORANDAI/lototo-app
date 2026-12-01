// Regression baseline of every LOTOTO that can be made from the test data: the example unit, every
// failure variant (M…, F…) and every official DEXPI example, for every equipment item (not only the
// variant's target). Per LOTOTO the input hash and output hash are recorded; the output hash
// covers the whole document (isolation points, steps, issues, sections, …), so any change to the
// isolation logic or the LOTOTO content changes it.
//
// test/lototo-baseline.test.js compares against test/fixtures/lototo-baseline.json. A difference
// means the outcome of the isolation changed: stop and report it. Regenerate the file only after
// the user has agreed to that change: `node scripts/lototo-baseline.js`.
import { prepareDexpiImport } from '../../src/core/dexpi-import.js';
import { DexpiError } from '../../src/core/dexpi.js';
import { emptyProject } from '../../src/core/edit.js';
import { inputHash as computeInputHash } from '../../src/core/hash.js';
import { generateLototo } from '../../src/core/lototo.js';
import { dexpiFixtures, readFixture } from './dexpi.js';
import { loadExample, schema } from './project.js';
import { DRAWING_FILE_VARIANTS, VARIANTS } from './variants.js';

const GENERATED_AT = '2026-12-01T12:00:00.000Z';
// TEST DATA ONLY – NOT REAL. The user fills these in after a DEXPI import; the app never reads
// them from DEXPI and never fills them in itself (test/lototo-baseline-data.test.js). Without them
// every LOTOTO of an imported drawing is refused, which would hide changes to the isolation logic.
// The text fields say so themselves, so they cannot pass for a real verification anywhere.
export const TEST_MARK = 'TEST – niet echt';
export const TEST_REVISION = `${TEST_MARK} (A)`;
export const TEST_SIGNED_DRAWING = { revisionDate: '2026-10-01', asBuiltVerifiedBy: TEST_MARK, asBuiltVerifiedOn: '2026-10-20' };

async function lototosOf(project) {
  const result = {};
  const ids = project.equipment.map((e) => e.id).sort();
  for (const id of ids) {
    const doc = await generateLototo(project, id, schema, { generatedAt: GENERATED_AT });
    result[id] = { inputHash: doc.inputHash, outputHash: doc.outputHash };
  }
  return result;
}

function variantProject(variant) {
  const project = loadExample();
  variant.apply(project);
  return project;
}

export function signForTest(project) {
  for (const d of project.drawings) Object.assign(d, { revision: d.revision || TEST_REVISION, ...TEST_SIGNED_DRAWING });
}

export async function dexpiProject(path) {
  try {
    const { project } = await prepareDexpiImport(emptyProject('baseline'), path.split('/').pop(), readFixture(path));
    signForTest(project);
    return { project };
  } catch (error) {
    // A refused import is part of the baseline too (its reason).
    if (!(error instanceof DexpiError)) throw error;
    return { refused: error.code };
  }
}

// Case name -> { equipment id -> { inputHash, outputHash } }; for a DEXPI file
// { importHash, lototos: { … } } or { refused: reason }.
export async function computeBaseline() {
  const cases = { example: await lototosOf(loadExample()) };
  for (const v of [...VARIANTS, ...DRAWING_FILE_VARIANTS]) cases[`variant ${v.id}`] = await lototosOf(variantProject(v));
  for (const path of dexpiFixtures()) {
    const { project, refused } = await dexpiProject(path);
    // The hash of the imported project guards the import too, also for files without equipment.
    cases[`dexpi ${path}`] = refused ? { refused } : { importHash: await computeInputHash(project), lototos: await lototosOf(project) };
  }
  return cases;
}
