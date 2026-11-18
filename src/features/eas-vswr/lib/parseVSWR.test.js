import assert from 'node:assert/strict'
import test from 'node:test'
import * as XLSXModule from 'xlsx'
import { parseVSWR } from './parseVSWR.js'

const XLSX = XLSXModule.default || XLSXModule

function makeWorkbook(priorityCount) {
  const priorities = Array.from({ length: priorityCount }, (_, i) => `P${i + 1}`)
  const closedP = priorities.map((_, i) => (i + 1) * 10)
  const openP = priorities.map((_, i) => i + 1)
  const closedTotal = closedP.reduce((sum, value) => sum + value, 0)
  const openTotal = openP.reduce((sum, value) => sum + value, 0)
  const total = closedTotal + openTotal
  const header = ['Regional', 'NOP', ...priorities, null, ...priorities, null, null]
  const values = ['R01_Test', 'NOP TEST', ...closedP, closedTotal, ...openP, openTotal, total]
  const grandTotal = ['Total Keseluruhan', null, ...closedP, closedTotal, ...openP, openTotal, total]
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Count of Regional'],
    header,
    values,
    grandTotal,
  ])
  return {
    SheetNames: ['PIV_PPT'],
    Sheets: { PIV_PPT: sheet },
    closedP,
    openP,
    closedTotal,
    openTotal,
    total,
  }
}

for (const priorityCount of [5, 6]) {
  test(`parses VSWR table with P1-P${priorityCount}`, () => {
    const workbook = makeWorkbook(priorityCount)
    const parsed = parseVSWR(workbook)

    assert.equal(parsed.nopRows.length, 1)
    assert.equal(parsed.regionalTotals.length, 0)
    assert.deepEqual(parsed.nopRows[0].closedP, workbook.closedP.slice(0, 5))
    assert.deepEqual(parsed.nopRows[0].openP, workbook.openP.slice(0, 5))
    assert.equal(parsed.nopRows[0].closedTotal, workbook.closedTotal)
    assert.equal(parsed.nopRows[0].openTotal, workbook.openTotal)
    assert.equal(parsed.grandTotal.total, workbook.total)
  })
}
