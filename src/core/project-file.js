// The project file (JSON): export and import, and the check for a project read back from browser
// storage (CLAUDE.md step 6). Only a file that matches schema/project.schema.json is taken in; any
// other file is refused with the reason, never half read. Incomplete work that matches the schema
// is accepted: the Check step reports what is missing.
import { ERROR, issue } from './issues.js';
import { itemsOf } from './model.js';
import { validateAgainstSchema } from './schema-check.js';

export const PROJECT_SCHEMA_VERSION = 1;
// How many schema problems a refusal lists; the rest is counted.
const LISTED_PROBLEMS = 5;

export class ProjectFileError extends Error {
  constructor(code, params = {}) {
    super(`${code} ${JSON.stringify(params)}`);
    this.code = code;
    this.params = params;
  }
}

// Text of a project file -> project. Throws ProjectFileError:
//   notJson   the text is not JSON (params.message: the parser's reason)
//   notProject  JSON, but not a project file of this app
//   version   a project file of another schema version (params.version)
//   schema    a project file that does not match the schema (params.issues: E_SCHEMA issues,
//             at most LISTED_PROBLEMS; params.more: how many more)
export function parseProjectFile(text, schema) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new ProjectFileError('notJson', { message: error.message });
  }
  return checkProjectData(data, schema);
}

// A project as data (from a file or from browser storage) -> the same project, or a
// ProjectFileError as in parseProjectFile.
export function checkProjectData(data, schema) {
  if (data === null || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(data, 'schemaVersion')) {
    throw new ProjectFileError('notProject');
  }
  if (data.schemaVersion !== PROJECT_SCHEMA_VERSION) {
    throw new ProjectFileError('version', { version: String(data.schemaVersion) });
  }
  const problems = validateAgainstSchema(data, schema);
  if (problems.length > 0) {
    throw new ProjectFileError('schema', {
      issues: problems.slice(0, LISTED_PROBLEMS).map((p) => issue(ERROR, 'E_SCHEMA', [], p)),
      more: Math.max(0, problems.length - LISTED_PROBLEMS),
    });
  }
  return data;
}

// Project -> text of the project file. With omitDrawingFiles the content of each drawing file and
// DEXPI file is left out; name, type, size and SHA-256 stay, so the input hash and any approval
// stay the same (CLAUDE.md "Tekeningbestand").
export function serializeProject(project, { omitDrawingFiles = false } = {}) {
  const data = omitDrawingFiles ? withoutDrawingData(project) : project;
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function hasDrawingData(project) {
  return itemsOf(project, 'drawings').some((d) => typeof d.file?.data === 'string' || typeof d.dexpi?.file?.data === 'string');
}

function withoutDrawingData(project) {
  if (!Array.isArray(project.drawings)) return project;
  const withoutData = (file) => {
    if (file === null || typeof file !== 'object' || !Object.hasOwn(file, 'data')) return file;
    const { data, ...rest } = file;
    return rest;
  };
  return {
    ...project,
    drawings: project.drawings.map((d) => {
      if (d === null || typeof d !== 'object') return d;
      const result = { ...d };
      if ('file' in d) result.file = withoutData(d.file);
      if (d.dexpi !== null && typeof d.dexpi === 'object' && 'file' in d.dexpi) result.dexpi = { ...d.dexpi, file: withoutData(d.dexpi.file) };
      return result;
    }),
  };
}

// File name for an export: the project name and the local date, e.g. "Example-unit-101-2026-10-26.json".
export function projectFileName(project, now = new Date()) {
  const name = String(project.project?.name ?? '').trim().replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/^-+|-+$/g, '');
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `${name || 'project'}-${date}.json`;
}
