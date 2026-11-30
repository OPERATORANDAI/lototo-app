// Development helper: what the DEXPI import recognises in a file (DEXPI 1.x or 2.x), and what not.
// Usage: node scripts/dexpi.js <file.xml> [--full]
import { readFileSync } from 'node:fs';
import { readDexpi, summarizeDexpi } from '../src/core/dexpi.js';

const [path, option] = process.argv.slice(2);
if (!path) {
  console.error('Usage: node scripts/dexpi.js <file.xml> [--full]');
  process.exit(2);
}
const plant = readDexpi(readFileSync(path));
const { format, application, applicationVersion, schemaVersion, origin, drawing } = plant;
console.log(JSON.stringify({ format, application, applicationVersion, schemaVersion, origin, drawing }, null, 2));
console.log(JSON.stringify(summarizeDexpi(plant), null, 2));
if (option === '--full') console.log(JSON.stringify(plant, null, 2));
else for (const note of plant.notes) console.log(note.severity.padEnd(7), note.code, note.refs.join(','), JSON.stringify(note.params ?? {}));
