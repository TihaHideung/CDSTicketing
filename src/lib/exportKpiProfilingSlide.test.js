import assert from 'node:assert/strict';
import test from 'node:test';
import { filterKpiRowsToRegionals } from './exportKpiProfilingSlide.js';

const rows = [
  { regional: 'R01', nop: 'NOP A' },
  { regional: 'R02', nop: 'NOP B' },
  { regional: 'R10', nop: 'NOP C' },
];

test('filters KPI rows to selected regional(s)', () => {
  assert.deepEqual(filterKpiRowsToRegionals(rows, ['R01', 'R10']), [rows[0], rows[2]]);
});

test('keeps all KPI rows when no regional filter is selected', () => {
  assert.equal(filterKpiRowsToRegionals(rows, null), rows);
  assert.equal(filterKpiRowsToRegionals(rows, []), rows);
});
