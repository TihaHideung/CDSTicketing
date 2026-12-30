import fs from 'node:fs';
import { parse } from 'csv-parse';
import ExcelJS from 'exceljs';

const norm = (s) => String(s ?? '').trim().toLowerCase();

// Nilai sel exceljs bisa object (formula / richText / hyperlink)
function cellValue(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') {
    if (v instanceof Date) return v;
    if ('result' in v) return v.result;
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return v.text;
    return null;
  }
  return v;
}

// Ubah "99.18", "99,18", 99.18 jadi angka. "-" / kosong jadi NaN
function parseNum(v) {
  if (typeof v === 'number') return v;
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim().replace(',', '.');
  if (s === '' || s === '-') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function newReader(filePath) {
  return new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    sharedStrings: 'cache',
    hyperlinks: 'ignore',
    styles: 'ignore',
    worksheets: 'emit',
  });
}

/**
 * Baca master Site Summary & Data Potency.
 * Ambil: SITE_ID, NOP, CLASS, dan kolom tier (default "Tier Adjustment").
 * Return: Map site_id -> { nop, cls, tier }
 */
async function parseMaster(filePath) {
  const sheetName = norm(process.env.MASTER_SHEET || 'raw');
  const tierCol = norm(process.env.MASTER_TIER_COLUMN || 'Tier Adjustment');
  const result = new Map();
  let found = false;
  // Header dibandingkan tanpa spasi/garis bawah, jadi "Sub District" = "SUBDISTRICT"
  const bare = (s) => norm(s).replace(/[^a-z0-9]/g, '');
  const subCols = [bare(process.env.MASTER_SUBDISTRICT_COLUMN || ''), 'subdistrict', 'kecamatan', 'subdistrictname', 'namakecamatan'];
  const cityCols = ['city', 'kabupaten', 'kabkota', 'kota', 'kabupatenkota'];
  const nameCols = ['sitename', 'namasite'];
  const text = (vals, i) => (i ? String(cellValue(vals[i]) ?? '').trim() : null);

  for await (const ws of newReader(filePath)) {
    if (norm(ws.name) !== sheetName) {
      for await (const _ of ws) { break; }
      continue;
    }
    found = true;
    let idx = null;
    for await (const row of ws) {
      const vals = row.values; // 1-based
      if (!idx) {
        idx = {};
        vals.forEach((v, i) => {
          const h = norm(cellValue(v));
          if (h === 'site_id') idx.site = i;
          else if (h === 'nop') idx.nop = i;
          else if (h === 'class') idx.cls = i;
          else if (h === 'area') idx.area = i;
          else if (h === tierCol) idx.tier = i;
          const b = bare(cellValue(v));
          if (b && subCols.includes(b)) idx.sub ??= i;
          if (cityCols.includes(b)) idx.city ??= i;
          if (nameCols.includes(b)) idx.name ??= i;
        });
        if (!idx.site || !idx.tier || !idx.area) {
          throw new Error(
            `Sheet "${ws.name}" harus punya kolom SITE_ID, AREA, dan "${process.env.MASTER_TIER_COLUMN || 'Tier Adjustment'}"`
          );
        }
        continue;
      }
      const site = String(cellValue(vals[idx.site]) ?? '').trim();
      const tier = String(cellValue(vals[idx.tier]) ?? '').trim();
      const area = String(cellValue(vals[idx.area]) ?? '').trim();
      if (!site || !tier) continue;
      if (norm(area) !== 'sumatera') continue;
      result.set(site, {
        nop: idx.nop ? String(cellValue(vals[idx.nop]) ?? '').trim() : null,
        cls: idx.cls ? String(cellValue(vals[idx.cls]) ?? '').trim() : null,
        tier,
        subdistrict: text(vals, idx.sub),
        city: text(vals, idx.city),
        name: text(vals, idx.name),
      });
    }
    break;
  }
  if (!found) throw new Error(`Sheet "${process.env.MASTER_SHEET || 'raw'}" tidak ditemukan di file master`);
  return result;
}

/**
 * Baca file Avail ENOM Cell Base (.csv atau .xlsx).
 * Yield objek dengan key header huruf kecil.
 */
async function* readAvail(filePath, originalName) {
  const isCsv = /\.csv$/i.test(originalName || filePath);
  if (isCsv) {
    const parser = fs.createReadStream(filePath).pipe(
      parse({
        columns: (h) => h.map(norm),
        bom: true,
        skip_empty_lines: true,
        relax_quotes: true,
        relax_column_count: true,
      })
    );
    for await (const rec of parser) yield rec;
    return;
  }

  let done = false;
  for await (const ws of newReader(filePath)) {
    if (done) { for await (const _ of ws) { break; } continue; }
    let headers = null;
    for await (const row of ws) {
      if (!headers) {
        headers = row.values.map((v) => norm(cellValue(v)));
        if (!headers.includes('site_id')) { headers = null; break; }
        continue;
      }
      const rec = {};
      for (let i = 1; i < headers.length; i++) if (headers[i]) rec[headers[i]] = cellValue(row.values[i]);
      yield rec;
    }
    if (headers) done = true;
  }
  if (!done) throw new Error('Kolom "site_id" tidak ditemukan di file Avail');
}

export { parseMaster, readAvail, parseNum };
