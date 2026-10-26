import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, formatDate, formatDateTime } from '../src/core/format.js';

test('calendar dates: nl dd-mm-jjjj, en "d Mon yyyy"', () => {
  assert.equal(formatDate('2026-09-14', 'nl'), '14-09-2026');
  assert.equal(formatDate('2026-09-04', 'en'), '4 Sep 2026');
  assert.equal(formatDate('2026-01-31', 'en'), '31 Jan 2026');
});

test('date and time in local time, also across the change to winter time', () => {
  const ams = { timeZone: 'Europe/Amsterdam' };
  assert.equal(formatDateTime('2026-07-01T11:22:07.983Z', 'nl', ams), '01-07-2026 13:22');
  assert.equal(formatDateTime('2026-10-25T11:22:07Z', 'nl', ams), '25-10-2026 12:22');
  assert.equal(formatDateTime('2026-10-25T11:22:07Z', 'en', ams), '25 Oct 2026, 12:22');
  assert.equal(formatDateTime('2026-12-31T23:30:00Z', 'nl', ams), '01-01-2027 00:30');
  assert.equal(formatDateTime('2026-10-25T00:05:00Z', 'en', { timeZone: 'UTC' }), '25 Oct 2026, 00:05');
});

test('a value that is not a date stays visible unchanged', () => {
  for (const value of ['', 'soon', '2026-13-01', '14-09-2026']) assert.equal(formatDate(value, 'nl'), value);
  assert.equal(formatDateTime('not a time', 'nl'), 'not a time');
  assert.equal(formatDate(undefined, 'nl'), undefined);
});

test('an unsupported language throws', () => {
  assert.throws(() => formatDate('2026-09-14', 'de'), /Unsupported language/);
  assert.throws(() => formatDateTime('2026-09-14T10:00:00Z', 'de', { timeZone: 'UTC' }), /Unsupported language/);
});

test('file sizes in decimal units, with the decimal sign of the language', () => {
  assert.equal(formatBytes(850, 'nl'), '850 B');
  assert.equal(formatBytes(14_321, 'nl'), '14 kB');
  assert.equal(formatBytes(999_600, 'en'), '1.0 MB');
  assert.equal(formatBytes(1_234_567, 'nl'), '1,2 MB');
  assert.equal(formatBytes(1_234_567, 'en'), '1.2 MB');
  assert.throws(() => formatBytes(1, 'de'), /Unsupported language/);
});
