// Date and time notation per output language (CLAUDE.md "Interface"): nl "25-10-2026 13:22",
// en "25 Oct 2026, 13:22". Assembled from numeric parts, so the result does not depend on the
// locale data of the browser. A value that is not a valid date is returned unchanged: it stays
// visible instead of disappearing (validation reports invalid dates before any output).

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function assemble({ year, month, day }, language) {
  if (language === 'nl') return `${pad(day)}-${pad(month)}-${year}`;
  if (language === 'en') return `${day} ${EN_MONTHS[month - 1]} ${year}`;
  throw new Error(`Unsupported language: ${language}`);
}

// Calendar date "YYYY-MM-DD" (no time zone involved).
export function formatDate(value, language) {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return value;
  const [year, month, day] = match.slice(1).map(Number);
  if (month < 1 || month > 12) return value;
  return assemble({ year, month, day }, language);
}

// Moment in time (ISO 8601) in local time; timeZone is an IANA name, default the runtime's own.
export function formatDateTime(value, language, { timeZone } = {}) {
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) return value;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    })
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)]),
  );
  const time = `${pad(parts.hour)}:${pad(parts.minute)}`;
  return language === 'en' ? `${assemble(parts, language)}, ${time}` : `${assemble(parts, language)} ${time}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

// File size in decimal units: nl "14 kB", "1,2 MB"; en "1.2 MB".
export function formatBytes(bytes, language) {
  if (language !== 'nl' && language !== 'en') throw new Error(`Unsupported language: ${language}`);
  if (bytes < 1000) return `${bytes} B`;
  const kilobytes = Math.round(bytes / 1000);
  if (kilobytes < 1000) return `${kilobytes} kB`;
  const megabytes = (bytes / 1e6).toFixed(1);
  return `${language === 'nl' ? megabytes.replace('.', ',') : megabytes} MB`;
}
