import { getPeriodBucket } from './aggregate.js';
import { addStandardHeaderFooter } from './pptxUtils.js';

/*
 * Slide "VSWR | Area 1" untuk Weekly Huddle (header, font, dan kartu disamakan dengan slide lain).
 *
 * Sumber data: riwayat halaman EAS & VSWR (record.raw.vswr, hasil parseVSWR). Yang dipakai adalah
 * record VSWR TERAKHIR di minggu yang dipilih (Jumat s/d Kamis, sama dengan Trend Weekly):
 *   - Tabel VSWR per Regional > NOP (Closed P1-P5 | Open P1-P5 | Total)
 *   - Tabel Priority Alarm AREA (A35:H42) dan Priority Alarm Regional (A50:E57) dari sheet VSWR
 *   - Overall Summary: Total Sites, Total Closed, Total Open (+ % dari total sites), rincian per regional
 *     (site, open, closed, % closed) dan pembanding closed vs record VSWR terakhir minggu sebelumnya.
 */

const FONT = 'IBM Plex Sans';
const AREA_LABEL = 'Area 1';

const C = {
  card: 'FCFCFA',
  cardLine: 'E1E0D9',
  ink: '14202B',
  muted: '66707C',
  accent: '1C5CAB',
  navy: '002060',
  closed: '548235',
  open: 'C55A11',
  rowFill: 'DDEBF7',
  totalFill: 'A9D08E',
  white: 'FFFFFF',
  up: '1E7B34',
  down: 'BE133E',
};

const fmt = (n) => new Intl.NumberFormat('id-ID').format(Math.round(Number(n) || 0));
const fmtPct = (n) =>
  n == null || !Number.isFinite(n)
    ? '-'
    : `${new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)}%`;
const pct = (part, whole) => (whole > 0 ? (part / whole) * 100 : null);
const key = (v) => String(v ?? '').trim().toUpperCase();
// "R01_Sumbagut" -> "SUMBAGUT"
const regionalLabel = (v) => String(v ?? '').replace(/^R\d+_/i, '').trim().toUpperCase();
const fmtDelta = (n) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `-${fmt(Math.abs(n))}` : '0');

function addDaysISO(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const hasVswr = (r) => Array.isArray(r?.raw?.vswr?.nopRows) && r.raw.vswr.nopRows.length > 0;

/**
 * Susun data slide VSWR dari riwayat EAS & VSWR.
 * @param history  array record (getEasVswrHistory)
 * @param weekKey  tanggal awal minggu (Jumat) 'YYYY-MM-DD'
 * @returns null kalau minggu itu tidak punya data VSWR.
 */
export function buildVswrWeekData(history, weekKey) {
  const prevKey = addDaysISO(weekKey, -7);
  return buildVswrPeriodData(history, {
    from: weekKey,
    to: addDaysISO(weekKey, 6),
    prevFrom: prevKey,
    prevTo: addDaysISO(weekKey, -1),
    prevLabel: getPeriodBucket(prevKey, 'weekly').label,
  });
}

/**
 * Data slide VSWR untuk periode [from, to] dan periode pembanding [prevFrom, prevTo]
 * (minggu atau bulan). Yang dipakai = record VSWR TERAKHIR di masing-masing periode.
 */
export function buildVswrPeriodData(history, { from: weekKey, to: weekEnd, prevFrom, prevTo, prevLabel }) {
  const inRange = (r, from, to) => r?.dateISO >= from && r.dateISO <= to && hasVswr(r);
  const sorted = (history || []).slice().sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const cur = sorted.filter((r) => inRange(r, weekKey, weekEnd)).pop();
  if (!cur) return null;
  const prev = sorted.filter((r) => inRange(r, prevFrom, prevTo)).pop() || null;

  const v = cur.raw.vswr;
  const regionalOrder = [];
  for (const n of v.nopRows) if (!regionalOrder.includes(n.regional)) regionalOrder.push(n.regional);
  const totalOf = (list, regional) => (list || []).find((t) => key(t.regional) === key(regional));

  const groups = regionalOrder.map((regional) => {
    const nops = v.nopRows.filter((n) => n.regional === regional);
    const total =
      totalOf(v.regionalTotals, regional) ||
      nops.reduce(
        (a, n) => ({
          closedP: a.closedP.map((x, i) => x + n.closedP[i]),
          openP: a.openP.map((x, i) => x + n.openP[i]),
          closedTotal: a.closedTotal + n.closedTotal,
          openTotal: a.openTotal + n.openTotal,
          total: a.total + n.total,
        }),
        { closedP: [0, 0, 0, 0, 0], openP: [0, 0, 0, 0, 0], closedTotal: 0, openTotal: 0, total: 0 }
      );
    return { regional, label: regionalLabel(regional), nops, total };
  });

  const grand = v.grandTotal;
  const prevV = prev?.raw?.vswr;
  const prevClosedOf = (regional) => totalOf(prevV?.regionalTotals, regional)?.closedTotal;

  const regionals = groups.map((g) => {
    const prevClosed = prevV ? prevClosedOf(g.regional) ?? null : null;
    return {
      regional: g.label,
      total: g.total.total,
      open: g.total.openTotal,
      closed: g.total.closedTotal,
      closedPct: pct(g.total.closedTotal, g.total.total),
      prevClosed,
      deltaClosed: prevClosed == null ? null : g.total.closedTotal - prevClosed,
    };
  });

  return {
    weekKey,
    dateISO: cur.dateISO,
    prevDateISO: prev?.dateISO || null,
    prevLabel,
    groups,
    grand,
    priorityArea: v.priorityArea || null,
    priorityRegional: v.priorityRegional || null,
    summary: {
      total: grand.total,
      closed: grand.closedTotal,
      open: grand.openTotal,
      closedPct: pct(grand.closedTotal, grand.total),
      openPct: pct(grand.openTotal, grand.total),
      prevClosed: prevV ? prevV.grandTotal?.closedTotal ?? null : null,
      deltaClosed: prevV && prevV.grandTotal ? grand.closedTotal - prevV.grandTotal.closedTotal : null,
      regionals,
    },
  };
}


// ---------------------------------------------------------------- background

const BG_RED = 'C00000';
const enNum = (n) => new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0));
const weekWord = (label) => (/^W\d+$/i.test(label) ? `Week ${Number(label.slice(1))}` : label);
const signed = (n) => (n < 0 ? `-${enNum(Math.abs(n))}` : enNum(n));

// Total site VSWR (Grand Total) dari record VSWR TERAKHIR di rentang tanggal; null kalau tidak ada.
function latestVswrTotal(history, from, to) {
  const rec = (history || [])
    .filter((r) => r?.dateISO >= from && r.dateISO <= to && hasVswr(r))
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
    .pop();
  const total = rec?.raw?.vswr?.grandTotal?.total;
  return Number.isFinite(Number(total)) ? Number(total) : null;
}

/**
 * Teks rangkuman "Background" slide VSWR, dalam bentuk runs berwarna (angka kunci tebal merah, rincian tebal hitam).
 * @param mode 'weekly' | 'biweekly' | 'monthly'
 * @param spec hasil periodSpec: from/to = periode terpilih, prevFrom/prevTo = periode pembanding (Weekly 1 minggu, Biweekly 2 minggu, Monthly 1 bulan),
 *             midFrom/midTo/midLabel = minggu di tengah (hanya Biweekly), label, prevLabel
 *   weekly   : dibanding 1 minggu sebelumnya
 *   biweekly : dibanding 2 minggu sebelumnya, rincian kenaikan per minggu (W-1 dan W)
 *   monthly  : dibanding bulan sebelumnya
 * @returns array runs [{ text, options }] untuk slide.addText
 */
export function buildVswrBackground(history, mode, spec, currentTotal) {
  const cur = currentTotal ?? latestVswrTotal(history, spec.from, spec.to);
  const monthly = mode === 'monthly';
  const when = monthly ? spec.label : weekWord(spec.label);
  const plain = (text) => ({ text, options: {} });
  const red = (text) => ({ text, options: { bold: true, color: BG_RED } });
  const bold = (text) => ({ text, options: { bold: true } });

  const runs = [
    plain(`Based on site data with recurring VSWR alarms, ${AREA_LABEL} has `),
    red(enNum(cur)),
    plain(' sites with a recurring VSWR alarm profile in '),
    red(when),
  ];

  if (mode === 'biweekly') {
    const base = latestVswrTotal(history, spec.prevFrom, spec.prevTo);
    if (base != null) {
      const mid = latestVswrTotal(history, spec.midFrom, spec.midTo);
      const diff = cur - base;
      if (diff === 0) {
        runs.push(plain(', with no change in the number of sites over the past 2 weeks'));
      } else {
        runs.push(plain(`, reflecting ${diff > 0 ? 'an increase' : 'a decrease'} of `), red(`${enNum(Math.abs(diff))} sites`), plain(' over the past 2 weeks'));
        if (mid != null) {
          runs.push(
            plain(' ('),
            bold(`${signed(mid - base)} sites in ${weekWord(spec.midLabel)}`),
            plain(' & '),
            bold(`${signed(cur - mid)} sites in ${when}`),
            plain(')')
          );
        }
      }
    }
  } else {
    const base = latestVswrTotal(history, spec.prevFrom, spec.prevTo);
    if (base != null) {
      const diff = cur - base;
      const prevWord = monthly ? spec.prevLabel : weekWord(spec.prevLabel);
      if (diff === 0) {
        runs.push(plain(`, with no change in the number of sites compared to ${prevWord}`));
      } else {
        runs.push(
          plain(`, reflecting ${diff > 0 ? 'an increase' : 'a decrease'} of `),
          red(`${enNum(Math.abs(diff))} sites`),
          plain(` compared to ${prevWord} (`),
          bold(`${enNum(base)} sites in ${prevWord}`),
          plain(')')
        );
      }
    }
  }
  runs.push(plain('. The following is the tracking status of these sites, grouped by their assigned priority.'));
  return runs;
}

// ---------------------------------------------------------------- slide

const cell = (text, o = {}) => ({ text: String(text), options: { align: 'center', valign: 'middle', ...o } });
const BORDER = { type: 'solid', pt: 0.5, color: 'FFFFFF' };

function addCaption(slide, text, x, y, w, name) {
  slide.addText(text, {
    x, y, w, h: 0.22, margin: 0,
    fontFace: FONT, fontSize: 11, bold: true, color: C.accent, charSpacing: 1,
    isTextBox: true, objectName: name,
  });
}

// Tabel VSWR per Regional > NOP
/*
 * Lebar kolom + tinggi baris Tabel VSWR (hasil rapihan manual di PowerPoint, dibakukan di sini):
 *   Regional 0.959 | NOP 1.202 | P1-P5 0.369 | Total Closed 0.405 | P1-P5 0.369 | Total Open 0.369 | Total 0.46  (jumlah 7.086").
 * Angka tidak boleh turun ke baris bawah: kolom angka dilebarkan otomatis kalau ada angka panjang
 * (>= 5 karakter, mis. "1.928"), selisihnya diambil dari kolom NOP. Nama NOP panjang (>= 16 karakter)
 * membungkus jadi 2 baris, jadi tinggi barisnya ditambah supaya tabel tetap menempel ke bawah dengan benar.
 */
const VSWR_COL_BASE = [0.959, 1.202, 0.369, 0.369, 0.369, 0.369, 0.369, 0.405, 0.369, 0.369, 0.369, 0.369, 0.369, 0.369, 0.46];
const VSWR_TABLE_W = 7.086;
const WRAP_EXTRA = 0.047; // tambahan tinggi untuk 1 baris teks ekstra (8 pt)

function vswrTableLayout(data, { w = VSWR_TABLE_W, rowH }) {
  const nums = (r) => [...r.closedP.map(fmt), fmt(r.closedTotal), ...r.openP.map(fmt), fmt(r.openTotal), fmt(r.total)];
  const lists = [];
  for (const g of data.groups) {
    for (const n of g.nops) lists.push(nums(n));
    lists.push(nums(g.total));
  }
  lists.push(nums(data.grand));
  const colW = VSWR_COL_BASE.slice();
  for (let c = 0; c < 13; c++) {
    const longest = Math.max(...lists.map((r) => r[c].length));
    colW[c + 2] = Math.max(colW[c + 2], 0.115 + 0.058 * longest);
  }
  const fixed = colW.reduce((a, n, i) => (i === 1 ? a : a + n), 0);
  colW[1] = Math.max(0.9, VSWR_TABLE_W - fixed);
  const scale = w / colW.reduce((a, n) => a + n, 0);
  const scaled = colW.map((n) => n * scale);

  const perLine = Math.max(6, Math.floor((scaled[1] - 0.08) / 0.0745));
  const heights = [rowH, rowH];
  for (const g of data.groups) {
    for (const n of g.nops) {
      const lines = Math.ceil(String(n.nop).replace(/^NOP\s+/i, '').length / perLine);
      heights.push(rowH + WRAP_EXTRA * Math.max(0, lines - 1));
    }
    heights.push(rowH);
  }
  heights.push(rowH);
  return { colW: scaled, rowHeights: heights };
}

const vswrTableRows = (data) => 2 + data.groups.reduce((n, g) => n + g.nops.length + 1, 0) + 1;

function addVswrTable(slide, { data, x, y, w, rowH }) {
  const base = { fontFace: FONT, fontSize: 8, color: C.ink, border: BORDER };
  const head = (text, fill, extra = {}) => cell(text, { ...base, bold: true, color: C.white, fill: { color: fill }, ...extra });
  const P = ['P1', 'P2', 'P3', 'P4', 'P5'];

  const row1 = [
    head('Regional', C.navy, { rowspan: 2, align: 'left' }),
    head('NOP', C.navy, { rowspan: 2, align: 'left' }),
    head('Closed', C.closed, { colspan: 6 }),
    head('Open', C.open, { colspan: 6 }),
    head('Total', C.navy, { rowspan: 2 }),
  ];
  const row2 = [
    ...P.map((p) => head(p, C.closed)),
    head('Total', C.closed),
    ...P.map((p) => head(p, C.open)),
    head('Total', C.open),
  ];

  const nums = (r) => [...r.closedP.map(fmt), fmt(r.closedTotal), ...r.openP.map(fmt), fmt(r.openTotal), fmt(r.total)];
  const body = [];
  for (const g of data.groups) {
    g.nops.forEach((n, i) => {
      const cells = [];
      if (i === 0) cells.push(cell(g.label, { ...base, bold: true, align: 'left', rowspan: g.nops.length + 1, fill: { color: C.rowFill } }));
      cells.push(cell(String(n.nop).replace(/^NOP\s+/i, ''), { ...base, align: 'left' }));
      nums(n).forEach((v, k) => cells.push(cell(v, { ...base, bold: k === 5 || k === 11 || k === 12 })));
      body.push(cells);
    });
    body.push([
      cell('Total', { ...base, bold: true, align: 'left', fill: { color: C.rowFill } }),
      ...nums(g.total).map((v) => cell(v, { ...base, bold: true, fill: { color: C.rowFill } })),
    ]);
  }
  body.push([
    cell('Total Keseluruhan', { ...base, bold: true, align: 'left', colspan: 2, fill: { color: C.totalFill } }),
    ...nums(data.grand).map((v) => cell(v, { ...base, bold: true, fill: { color: C.totalFill } })),
  ]);

  const { colW, rowHeights } = vswrTableLayout(data, { w, rowH });
  slide.addTable([row1, row2, ...body], {
    x, y, w,
    colW,
    rowH: rowHeights,
    margin: [0, 0.04, 0, 0.04],
    objectName: 'Tabel VSWR',
  });
  return y + rowHeights.reduce((a, b) => a + b, 0);
}

// Tabel mentah dari sheet VSWR (Priority Alarm AREA / Regional): baris pertama = header, baris "Total" ditebalkan.
function addGridTable(slide, { grid, fallbackTitle, x, y, w, rowH, name }) {
  let rows = grid.map((r) => r.slice());
  let title = fallbackTitle;
  // Baris judul (hanya satu sel terisi) dijadikan caption, bukan bagian tabel.
  if (rows.length > 1 && rows[0].filter((v) => v !== '').length === 1) {
    title = rows[0].find((v) => v !== '') || fallbackTitle;
    rows = rows.slice(1);
  }
  addCaption(slide, title.toUpperCase(), x, y, w, `Judul ${name}`);

  const base = { fontFace: FONT, fontSize: 8, color: C.ink, border: BORDER };
  const cols = Math.max(...rows.map((r) => r.length));
  const table = rows.map((r, ri) => {
    const padded = Array.from({ length: cols }, (_, ci) => r[ci] ?? '');
    const isHead = ri === 0;
    const isTotal = !isHead && /total/i.test(padded[0]);
    return padded.map((v, ci) =>
      cell(v, {
        ...base,
        align: ci === 0 ? 'left' : 'center',
        bold: isHead || isTotal || ci === 0,
        color: isHead ? C.white : C.ink,
        fill: { color: isHead ? C.navy : isTotal ? C.totalFill : C.rowFill },
      })
    );
  });
  const firstW = cols > 5 ? 1.0 : 1.25;
  const otherW = (w - firstW) / (cols - 1);
  const colW = [firstW, ...Array(cols - 1).fill(otherW)];
  // Header pivot bisa panjang (mis. "Material Ready - Waiting Team"): tinggi baris header ikut jumlah baris teks.
  const wrapLines = (text, width) => {
    const perLine = Math.max(4, Math.floor((width - 0.12) / 0.062));
    let lines = 1;
    let used = 0;
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      if (used && used + 1 + word.length > perLine) {
        lines += 1;
        used = word.length;
      } else {
        used += (used ? 1 : 0) + word.length;
      }
    }
    return lines;
  };
  const headLines = Math.max(...rows[0].map((t, ci) => wrapLines(t, ci === 0 ? firstW : otherW)));
  let heights = [Math.max(rowH, 0.13 * headLines + 0.07), ...Array(table.length - 1).fill(rowH)];
  // Tabel Priority Alarm Area (8 kolom tetap dari sheet VSWR): lebar kolom dan tinggi header hasil rapihan manual.
  if (cols === 8) {
    const fixedW = [1.089, 0.681, 0.488, 0.701, 0.598, 0.616, 0.514, 0.514];
    const sum = fixedW.reduce((a, n) => a + n, 0);
    colW.splice(0, colW.length, ...fixedW.map((n) => (n * w) / sum));
    heights = [0.85, ...Array(table.length - 1).fill(rowH)];
  }
  slide.addTable(table, { x, y: y + 0.25, w, colW, rowH: heights, margin: [0, 0.05, 0, 0.05], objectName: name });
  return y + 0.25 + heights.reduce((a, b) => a + b, 0);
}

const SUMMARY_BOTTOM = 7.284;
// Tinggi kartu Overall Summary: judul + 3 kartu angka (1.2) + header + baris regional + baris Area + ruang bawah.
const summaryHeight = (data) => 1.2 + 0.34 + 0.22 * (data.summary.regionals.length + 1) + 0.12;

function addSummary(pptx, slide, { data, weekLabel, x, y, w }) {
  const s = data.summary;
  const tableRows = s.regionals.length + 2; // header + tiap regional + baris Area
  const tableY = y + 1.2;
  const HEAD_H = 0.34; // header 2 baris (mis. "Closed" / "Sep 2026")
  const tableEnd = tableY + HEAD_H + 0.22 * (tableRows - 1);
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h: tableEnd + 0.12 - y, rectRadius: 0.08,
    fill: { color: C.card }, line: { color: C.cardLine, width: 0.75 }, objectName: 'Kartu Summary',
  });
  slide.addText('Overall Summary', {
    x: x + 0.15, y: y + 0.07, w: 2.4, h: 0.26, margin: 0,
    fontFace: FONT, fontSize: 13, bold: true, color: C.ink, isTextBox: true, objectName: 'Summary Judul',
  });

  // 3 kartu angka: Total Sites | Total Closed | Total Open
  const kpis = [
    { label: 'Total Sites', value: fmt(s.total), sub: AREA_LABEL, color: C.ink },
    { label: 'Total Closed', value: fmt(s.closed), sub: `${fmtPct(s.closedPct)} dari total sites`, color: C.closed },
    { label: 'Total Open', value: fmt(s.open), sub: `${fmtPct(s.openPct)} dari total sites`, color: C.open },
  ];
  const gap = 0.1;
  const kw = (w - 0.3 - gap * 2) / 3;
  kpis.forEach((k, i) => {
    const kx = x + 0.15 + i * (kw + gap);
    const ky = y + 0.38;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: kx, y: ky, w: kw, h: 0.72, rectRadius: 0.06,
      fill: { color: C.white }, line: { color: C.cardLine, width: 0.75 }, objectName: `KPI ${k.label}`,
    });
    slide.addText(k.label, { x: kx + 0.08, y: ky + 0.04, w: kw - 0.16, h: 0.18, margin: 0, fontFace: FONT, fontSize: 9, color: C.muted, isTextBox: true, objectName: `KPI ${k.label} Label` });
    slide.addText(k.value, { x: kx + 0.08, y: ky + 0.19, w: kw - 0.16, h: 0.32, margin: 0, fontFace: FONT, fontSize: 19, bold: true, color: k.color, isTextBox: true, objectName: `KPI ${k.label} Nilai` });
    slide.addText(k.sub, { x: kx + 0.08, y: ky + 0.52, w: kw - 0.16, h: 0.18, margin: 0, fontFace: FONT, fontSize: 8, color: C.muted, isTextBox: true, objectName: `KPI ${k.label} Sub` });
  });

  // Rincian per regional + pembanding closed vs minggu sebelumnya
  const base = { fontFace: FONT, fontSize: 8, color: C.ink, border: BORDER };
  const head = (t) => cell(t, { ...base, fontSize: 7.5, bold: true, color: C.white, fill: { color: C.navy } });
  const prev = data.prevLabel;
  const deltaCell = (d, o = {}) =>
    d == null
      ? cell('-', { ...base, ...o })
      : cell(fmtDelta(d), { ...base, ...o, bold: true, color: d > 0 ? C.up : d < 0 ? C.down : C.ink });
  const rows = [
    [head('Regional'), head('Total Site'), head('Open'), head('Closed'), head('% Closed'), head(`Closed ${prev}`), head(`Δ vs ${prev}`)],
    ...s.regionals.map((r) => [
      cell(r.regional, { ...base, bold: true, align: 'left', fill: { color: C.rowFill } }),
      cell(fmt(r.total), { ...base, fill: { color: C.rowFill } }),
      cell(fmt(r.open), { ...base, fill: { color: C.rowFill } }),
      cell(fmt(r.closed), { ...base, fill: { color: C.rowFill } }),
      cell(fmtPct(r.closedPct), { ...base, bold: true, fill: { color: C.rowFill } }),
      cell(r.prevClosed == null ? '-' : fmt(r.prevClosed), { ...base, fill: { color: C.rowFill } }),
      deltaCell(r.deltaClosed, { fill: { color: C.rowFill } }),
    ]),
    [
      cell(AREA_LABEL, { ...base, bold: true, align: 'left', fill: { color: C.totalFill } }),
      cell(fmt(s.total), { ...base, bold: true, fill: { color: C.totalFill } }),
      cell(fmt(s.open), { ...base, bold: true, fill: { color: C.totalFill } }),
      cell(fmt(s.closed), { ...base, bold: true, fill: { color: C.totalFill } }),
      cell(fmtPct(s.closedPct), { ...base, bold: true, fill: { color: C.totalFill } }),
      cell(s.prevClosed == null ? '-' : fmt(s.prevClosed), { ...base, bold: true, fill: { color: C.totalFill } }),
      deltaCell(s.deltaClosed, { fill: { color: C.totalFill } }),
    ],
  ];
  const tw = w - 0.3;
  const colW = [0.97, 0.5, 0.48, 0.52, 0.58, 0.75, 0.75].map((n) => (n * tw) / 4.55);
  slide.addTable(rows, { x: x + 0.15, y: tableY, w: tw, colW, rowH: [HEAD_H, ...Array(rows.length - 1).fill(0.22)], margin: [0, 0.04, 0, 0.04], objectName: 'Tabel Summary Regional' });
}

/** Tambahkan slide VSWR ke deck `pptx`. `data` dari buildVswrWeekData; `weekLabel` mis. 'W41'. */
export function addVswrSlide(pptx, { data, weekLabel, logoData }) {
  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };

  // Header + footer sama dengan slide Profiling KPI dan Trend Weekly Availability
  addStandardHeaderFooter(pptx, slide, {
    title: 'Tracking & Performance VSWR',
    subtitle: `${AREA_LABEL.toUpperCase()} – ${weekLabel}`,
    logoData,
  });

  // Kiri: Background (rangkuman) di atas, lalu tabel Status Week yang menempel ke bawah slide.
  const leftX = 0.45;
  const leftW = VSWR_TABLE_W;
  const bottom = 7.26;
  const top = 0.9;
  const bgRuns = Array.isArray(data.background) ? data.background : data.background ? [{ text: String(data.background), options: {} }] : null;
  const bgText = bgRuns ? bgRuns.map((r) => r.text).join('') : '';
  const perLine = 86; // perkiraan karakter per baris (10.5 pt, lebar teks 6.7")
  const bgH = bgText ? Math.ceil(bgText.length / perLine) * 0.2 + 0.2 : 0;
  const bgBlock = bgText ? 0.27 + bgH + 0.12 : 0;
  const rows = vswrTableRows(data);
  const rowH = Math.max(0.14, Math.min(0.214, (bottom - top - bgBlock - 0.25) / rows));
  const { rowHeights } = vswrTableLayout(data, { rowH });
  const tableY = bottom - rowHeights.reduce((a, n) => a + n, 0);
  const statusTitle = /^W\d+$/i.test(weekLabel) ? `STATUS WEEK ${Number(weekLabel.slice(1))}` : `STATUS ${String(weekLabel).toUpperCase()}`;
  addCaption(slide, statusTitle, leftX, tableY - 0.25, 5, 'Judul Tabel Status Week');
  addVswrTable(slide, { data, x: leftX, y: tableY, w: leftW, rowH });
  if (bgText) {
    const cardY = tableY - 0.25 - 0.12 - bgH;
    addCaption(slide, 'BACKGROUND', leftX, cardY - 0.27, 5, 'Judul Background');
    slide.addShape(pptx.ShapeType.roundRect, {
      x: leftX, y: cardY, w: leftW, h: bgH, rectRadius: 0.08,
      fill: { color: C.card }, line: { color: C.cardLine, width: 0.75 }, objectName: 'Kartu Background',
    });
    slide.addText(bgRuns.map((r) => ({ text: r.text, options: { fontFace: FONT, fontSize: 10.5, color: C.ink, ...r.options } })), {
      x: leftX + 0.15, y: cardY + 0.05, w: leftW - 0.3, h: bgH - 0.1, margin: 0,
      fontFace: FONT, fontSize: 10.5, color: C.ink, valign: 'middle', isTextBox: true, objectName: 'Teks Background',
    });
  }

  // Kanan: Priority Alarm AREA, Priority Alarm Regional, lalu Overall Summary
  const rightX = 7.6;
  const rightW = 5.2;
  let cursor = 0.9;
  const grids = [
    { grid: data.priorityArea, fallbackTitle: 'Priority Alarm Area', name: 'Tabel Priority Alarm Area' },
    { grid: data.priorityRegional, fallbackTitle: 'Priority Alarm Regional', name: 'Tabel Priority Alarm Regional' },
  ];
  for (const g of grids) {
    if (g.grid) {
      cursor = addGridTable(slide, { ...g, x: rightX, y: cursor, w: rightW, rowH: 0.17 }) + 0.08;
    } else {
      addCaption(slide, g.fallbackTitle.toUpperCase(), rightX, cursor, rightW, `Judul ${g.name}`);
      slide.addText('Data tidak ditemukan di file VSWR (sheet VSWR).', {
        x: rightX, y: cursor + 0.27, w: rightW, h: 0.25, margin: 0, fontFace: FONT, fontSize: 9, italic: true, color: C.muted, isTextBox: true, objectName: `${g.name} Kosong`,
      });
      cursor += 0.65;
    }
  }
  // Overall Summary menempel ke bawah (sejajar dasar tabel Status Week).
  const summaryY = Math.max(cursor, SUMMARY_BOTTOM - summaryHeight(data));
  addSummary(pptx, slide, { data, weekLabel, x: rightX, y: summaryY, w: rightW });
}
