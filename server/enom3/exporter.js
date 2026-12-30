import ExcelJS from 'exceljs';

// Warna disamakan dengan tampilan web
const NAVY = 'FF0A1A33';
const CLASS_HEAD = { Diamond: 'FF0E7490', Platinum: 'FF475569', Gold: 'FFA16207', Silver: 'FF6B7280', Bronze: 'FF5C2A0C' };
const CLASS_CELL = {
  Diamond: ['FFCFFAFE', 'FF155E75'], Platinum: ['FFE2E8F0', 'FF334155'], Gold: ['FFFEF3C7', 'FF92400E'],
  Silver: ['FFF3F4F6', 'FF4B5563'], Bronze: ['FFE7C3A5', 'FF4A2008'],
};
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const monthName = (p) => (/^\d{6}$/.test(p) && MONTHS[p.slice(4) - 1] ? `${MONTHS[p.slice(4) - 1]} ${p.slice(0, 4)}` : p || '-');

const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const line = { style: 'thin', color: { argb: 'FFCBD5E1' } };
const border = { top: line, left: line, bottom: line, right: line };

function paint(cell, { bg, color, bold, align = 'center', numFmt } = {}) {
  cell.border = border;
  cell.alignment = { vertical: 'middle', horizontal: align };
  if (bg) cell.fill = fill(bg);
  if (color || bold) cell.font = { bold: !!bold, color: { argb: color || 'FF1E293B' } };
  if (numFmt) cell.numFmt = numFmt;
}

// Sheet dengan judul di baris 1 dan keterangan di baris 2
function sheet(wb, name, title, subtitle, widths) {
  const ws = wb.addWorksheet(name, { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  ws.columns = widths.map((width) => ({ width }));
  ws.addRow([title]).font = { bold: true, size: 15, color: { argb: NAVY } };
  ws.addRow([subtitle]).font = { color: { argb: 'FF475569' } };
  ws.addRow([]);
  return ws;
}

function header(ws, labels, colors = {}) {
  const row = ws.addRow(labels);
  row.height = 20;
  labels.forEach((label, i) => paint(row.getCell(i + 1), { bg: colors[label] || NAVY, color: 'FFFFFFFF', bold: true }));
  return row;
}

// Tabel datar: header dibekukan dan bisa difilter
function filterable(ws, headRow, columns) {
  ws.views = [{ state: 'frozen', ySplit: headRow.number }];
  ws.autoFilter = { from: { row: headRow.number, column: 1 }, to: { row: ws.rowCount, column: columns } };
  ws.pageSetup.printTitlesRow = `${headRow.number}:${headRow.number}`;
}

const frac = (c) => (c ? `${c.pass}/${c.total}` : '-');
const totalOf = (w) => {
  const t = Object.values(w.tiers);
  return t.length ? { pass: t.reduce((s, x) => s + x.pass, 0), total: t.reduce((s, x) => s + x.total, 0) } : null;
};
const wallName = (s, wali) => (wali === '(belum dipetakan)' ? '-' : s.auto ? `Otomatis (${s.auto})` : 'File Wali Site');

// Buat file Excel: Ringkasan, NOP, Wali Site, Detail Site (urutan sama dengan drill-down di web)
async function buildWorkbook(run, tree) {
  const wb = new ExcelJS.Workbook();
  const period = monthName(String(run.period || ''));
  const sub = `Periode ${period}`;

  // ---------- Ringkasan ----------
  const s1 = sheet(wb, 'Ringkasan', 'KPI Availability ENOM', sub, [26, 16, ...tree.tiers.map(() => 16), 14]);
  s1.addRow(['File sumber', run.source_file]);
  s1.addRow(['Site dihitung', Number(run.matched_rows)]).getCell(2).alignment = { horizontal: 'left' };
  s1.addRow([]);
  if (!tree.hasWali || !tree.hasSites) {
    s1.addRow(['Data belum lengkap: upload file Wali Site, lalu upload ulang file Availability.']);
    return wb;
  }
  header(s1, ['Regional', 'Jumlah Site', ...tree.tiers, 'Tanpa Data']);
  for (const r of tree.regionals) {
    const row = s1.addRow([r.regional, r.siteCount, ...tree.tiers.map((t) => frac(r.tiers[t])), r.noData]);
    row.eachCell((c, i) => paint(c, { align: i === 1 ? 'left' : 'center', bold: i === 1 }));
  }
  s1.addRow([]);
  s1.addRow(['Angka Tier = site Complete / jumlah site yang dihitung.']);
  s1.addRow(['Sheet NOP: Ava Final per NOP dan Tier.']);
  s1.addRow(['Sheet Wali Site: rekap tiap Wali Site per NOP.']);
  s1.addRow(['Sheet Detail Site: availability, target, dan status tiap site. Gunakan filter di header.']);

  // ---------- NOP ----------
  const nopCols = ['NOP', 'Tier', 'Target', ...tree.classes, 'Geomean', 'Ava Final'];
  const s2 = sheet(wb, 'NOP', 'Ava Final per NOP', sub, [30, 9, 11, ...tree.classes.map(() => 12), 12, 13]);
  const nopHead = header(s2, nopCols, { ...CLASS_HEAD, 'Ava Final': 'FF1D4ED8' });
  s2.views = [{ state: 'frozen', ySplit: nopHead.number }];
  s2.pageSetup.printTitlesRow = `${nopHead.number}:${nopHead.number}`;
  for (const r of tree.regionals) {
    const section = s2.addRow([`${r.regional}   |   ${r.siteCount} site   |   ${tree.tiers.map((t) => `${t}: ${frac(r.tiers[t])}`).join('   |   ')}`]);
    s2.mergeCells(section.number, 1, section.number, nopCols.length);
    paint(section.getCell(1), { bg: 'FFE5E7EB', bold: true, align: 'left' });
    for (const n of r.nops) {
      const first = s2.rowCount + 1;
      for (const f of n.final) {
        const row = s2.addRow([n.nop, f.tier, f.target,
          ...tree.classes.map((c) => (f.classes[c] ? f.classes[c].pass / f.classes[c].total || 0.01 : null)),
          f.geomean, f.ava_final]);
        for (let i = 1; i <= nopCols.length; i++) {
          const last = i === nopCols.length;
          paint(row.getCell(i), {
            numFmt: i >= 3 ? '0.00%' : undefined,
            bg: last ? 'FFBFDBFE' : i === 1 ? 'FFEFF6FF' : undefined,
            bold: last || i === 1,
            align: i === 1 ? 'left' : 'center',
          });
        }
      }
      if (s2.rowCount > first) s2.mergeCells(first, 1, s2.rowCount, 1);
    }
  }

  // ---------- Wali Site ----------
  const s3 = sheet(wb, 'Wali Site', 'Rekap Wali Site', `${sub}. Complete = site Complete / jumlah site yang dihitung.`, [20, 28, 30, 14, 14, 13]);
  const waliCols = ['Regional', 'NOP', 'Wali Site TO', 'Jumlah Site', 'Complete', 'Tanpa Data'];
  const waliHead = header(s3, waliCols);
  // ---------- Detail Site ----------
  const s4 = sheet(wb, 'Detail Site', 'Detail Site', `${sub}. Urutan per Wali Site: Under Target, Complete, lalu tidak dihitung.`,
    [20, 28, 28, 12, 32, 12, 9, 12, 16, 17, 24]);
  const detailCols = ['Regional', 'NOP', 'Wali Site TO', 'Site ID', 'Nama Site', 'Class', 'Tier', 'Target', 'Availability', 'Status', 'Sumber Wali'];
  const detailHead = header(s4, detailCols);
  const rank = (s) => (!s.tier ? 2 : s.achieved ? 1 : 0);

  for (const r of tree.regionals) {
    for (const n of r.nops) {
      for (const w of n.walis) {
        const row = s3.addRow([r.regional, n.nop, w.wali, w.siteCount, frac(totalOf(w)), w.noData]);
        row.eachCell((c, i) => paint(c, { align: i <= 3 ? 'left' : 'center', bold: i === 5 }));

        const sites = [...w.sites].sort((a, b) => rank(a) - rank(b) || a.availability - b.availability || a.site_id.localeCompare(b.site_id));
        for (const s of sites) {
          const status = s.tier ? (s.achieved ? 'Complete' : 'Under Target') : 'Tidak dihitung';
          const d = s4.addRow([r.regional, n.nop, w.wali, s.site_id, s.name, s.cls, s.tier || '-',
            s.target, s.availability, status, wallName(s, w.wali)]);
          for (let i = 1; i <= detailCols.length; i++) {
            paint(d.getCell(i), {
              align: i <= 5 || i === 11 ? 'left' : 'center',
              numFmt: i === 8 || i === 9 ? '0.00"%"' : undefined,
            });
          }
          const cls = CLASS_CELL[s.cls];
          if (cls) paint(d.getCell(6), { bg: cls[0], color: cls[1], bold: true });
          if (s.tier) paint(d.getCell(10), s.achieved ? { bg: 'FFDCFCE7', color: 'FF15803D', bold: true } : { bg: 'FFFEE2E2', color: 'FFC5221F', bold: true });
        }
      }
    }
  }
  filterable(s3, waliHead, waliCols.length);
  filterable(s4, detailHead, detailCols.length);
  return wb;
}

export { buildWorkbook };
