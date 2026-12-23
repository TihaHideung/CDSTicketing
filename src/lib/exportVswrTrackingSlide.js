import { getPeriodBucket } from './aggregate.js';
import { addStandardHeaderFooter, normalizeComboXml } from './pptxUtils.js';

/*
 * Slide "Tracking & Performance VSWR | Area 1" (slide kedua setelah slide VSWR) untuk Weekly Huddle.
 *
 * Isi:
 *   - Time Plan - OPEN : grafik batang (per regional) + garis (Grand Total) untuk 5 minggu, MULAI 2 MINGGU
 *     setelah minggu terpilih (minggu W49 -> W51, W52, W53, W01, W02). Angka plan = jumlah OPEN per regional
 *     (dari slide VSWR) dibagi 5 minggu. Kalau tidak habis dibagi, sisanya dibagikan 1 per minggu mulai dari
 *     minggu TERAKHIR mundur (contoh 8 -> 1, 1, 2, 2, 2). Nomor minggu = minggu ISO dari tanggal Jumat awal minggu,
 *     jadi Jumat 1 Januari 2027 masih W53 dan W01 baru mulai 8 Januari.
 *   - Top 5 Site Open with Long Aging : placeholder (judul saja, isi dikosongkan).
 * Header, font, dan warna sama dengan slide Weekly Huddle lainnya.
 */

const FONT = 'IBM Plex Sans';
const AREA_LABEL = 'Area 1';
export const PLAN_WEEKS = 5;
export const PLAN_START_OFFSET = 2; // plan mulai 2 minggu setelah minggu terpilih

const C = {
  card: 'FCFCFA',
  cardLine: 'E1E0D9',
  ink: '14202B',
  muted: '66707C',
  accent: '1C5CAB',
  axis: '66707C',
  axisLine: 'D5D8DC',
  grid: 'ECEDEF',
  line: 'E8710A', // Grand Total
};
// Warna batang per regional (urutan sama dengan slide Trend Cell Down: Sumbagut, Sumbagteng, Sumbagsel).
const BAR_COLORS = ['E0301E', '0070C0', '00B050', '64748B', '911EB4'];

const fmt = (n) => new Intl.NumberFormat('id-ID').format(Math.round(Number(n) || 0));

function addDaysISO(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Bagi `total` jadi `parts` bagian bulat. Sisa dibagikan 1 per bagian dari bagian TERAKHIR mundur
 * (tidak ditumpuk di satu minggu). 8 / 5 -> [1, 1, 2, 2, 2].
 */
export function splitPlan(total, parts = PLAN_WEEKS) {
  const n = Math.max(0, Math.round(Number(total) || 0));
  const base = Math.floor(n / parts);
  const rest = n % parts;
  return Array.from({ length: parts }, (_, i) => base + (i >= parts - rest ? 1 : 0));
}

/** Label W untuk `count` minggu yang dimulai `startOffset` minggu setelah minggu dasar (key Jumat 'YYYY-MM-DD'). */
export function planWeekLabels(baseKey, count = PLAN_WEEKS, startOffset = PLAN_START_OFFSET) {
  return Array.from({ length: count }, (_, i) => getPeriodBucket(addDaysISO(baseKey, 7 * (startOffset + i)), 'weekly').label);
}

/**
 * Data Time Plan dari data VSWR (buildVswrPeriodData).
 * @returns { weekLabel, labels, series: [{name, values}], total: number[] }
 */
export function buildVswrPlanData(data) {
  const baseKey = getPeriodBucket(data.dateISO, 'weekly').key;
  const baseLabel = getPeriodBucket(baseKey, 'weekly').label; // 'W49'
  const labels = planWeekLabels(baseKey);
  const series = data.groups.map((g) => ({
    name: g.regional,
    open: g.total.openTotal,
    values: splitPlan(g.total.openTotal),
  }));
  const total = labels.map((_, i) => series.reduce((s, r) => s + r.values[i], 0));
  return { baseLabel, labels, series, total, openTotal: series.reduce((s, r) => s + r.open, 0) };
}

function addCaption(slide, text, x, y, w, name) {
  slide.addText(text, {
    x, y, w, h: 0.22, margin: 0,
    fontFace: FONT, fontSize: 11, bold: true, color: C.accent, charSpacing: 1,
    isTextBox: true, objectName: name,
  });
}

/** Tambahkan slide ke deck. Mengembalikan spec untuk fixVswrTrackingChart. */
export function addVswrTrackingSlide(pptx, { data, weekLabel, logoData }) {
  const plan = buildVswrPlanData(data);
  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };

  addStandardHeaderFooter(pptx, slide, {
    title: 'Tracking & Performance VSWR',
    subtitle: `${AREA_LABEL.toUpperCase()} – ${weekLabel}`,
    logoData,
  });

  const x = 0.45;
  const w = 12.43;

  // ---- Time Plan - OPEN
  addCaption(slide, `TIME PLAN - OPEN · ${plan.labels[0]} - ${plan.labels[plan.labels.length - 1]}`, x, 0.92, 7, 'Judul Time Plan');
  const cardY = 1.2;
  const cardH = 3.55;
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y: cardY, w, h: cardH, rectRadius: 0.08,
    fill: { color: C.card }, line: { color: C.cardLine, width: 0.75 }, objectName: 'Kartu Time Plan',
  });

  const maxBar = Math.max(1, ...plan.series.flatMap((s) => s.values), ...plan.total);
  const step = maxBar <= 10 ? 2 : maxBar <= 30 ? 5 : maxBar <= 60 ? 10 : maxBar <= 150 ? 20 : 50;
  const axisMax = Math.ceil((maxBar * 1.15) / step) * step;
  const colors = plan.series.map((_, i) => BAR_COLORS[i % BAR_COLORS.length]);

  slide.addChart(
    [
      {
        type: pptx.ChartType.bar,
        data: plan.series.map((s) => ({ name: s.name, labels: plan.labels, values: s.values })),
        options: {
          chartColors: colors,
          barGrouping: 'clustered',
          barGapWidthPct: 70,
          showValue: true,
          dataLabelPosition: 'outEnd',
          dataLabelFontSize: 9,
          dataLabelFontFace: FONT,
          dataLabelColor: C.ink,
          dataLabelFormatCode: '#,##0',
        },
      },
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Grand Total', labels: plan.labels, values: plan.total }],
        options: { chartColors: [C.line], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7 },
      },
    ],
    {
      x: x + 0.1, y: cardY + 0.1, w: w - 0.2, h: cardH - 0.2,
      showTitle: false,
      showLegend: true,
      legendPos: 'b',
      legendFontFace: FONT,
      legendFontSize: 10,
      legendColor: C.ink,
      valAxisMinVal: 0,
      valAxisMaxVal: axisMax,
      valAxisMajorUnit: step,
      valAxisLabelFontFace: FONT,
      valAxisLabelFontSize: 9,
      valAxisLabelColor: C.axis,
      valAxisLineShow: false,
      valGridLine: { color: C.grid, size: 0.5 },
      catGridLine: { style: 'none' },
      catAxisLabelFontFace: FONT,
      catAxisLabelFontSize: 10,
      catAxisLabelColor: C.ink,
      catAxisLineShow: true,
      catAxisLineColor: C.axisLine,
      showBorder: false,
      objectName: 'Grafik Time Plan OPEN',
    }
  );

  slide.addText(
    `Plan = total OPEN per regional (${plan.openTotal} site, data ${plan.baseLabel}) dibagi ${PLAN_WEEKS} minggu, mulai ${plan.labels[0]}; sisa pembagian ditaruh merata di minggu-minggu terakhir.`,
    {
      x, y: cardY + cardH + 0.05, w, h: 0.2, margin: 0,
      fontFace: FONT, fontSize: 8, color: C.muted, isTextBox: true, objectName: 'Catatan Time Plan',
    }
  );

  // ---- Top 5 Site Open with Long Aging (placeholder)
  const topY = 5.12;
  addCaption(slide, 'TOP 5 SITE OPEN WITH LONG AGING', x, topY, 7, 'Judul Top 5 Site Open');
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y: topY + 0.28, w, h: 1.85, rectRadius: 0.08,
    fill: { color: C.card }, line: { color: C.cardLine, width: 0.75 }, objectName: 'Placeholder Top 5 Site Open',
  });

  return { plan, colors };
}

// Garis Grand Total di atas batang: rapikan XML combo (valid untuk PowerPoint) + angka di atas titik.
export function fixVswrTrackingChart(xml, spec) {
  const n = spec.plan.labels.length;
  const dLbls =
    `<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>` +
    `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000" b="1"><a:solidFill><a:srgbClr val="${C.line}"/></a:solidFill>` +
    `<a:latin typeface="${FONT}"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>` +
    `<c:dLblPos val="t"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/>` +
    `<c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
  void n;
  return normalizeComboXml(xml, { color: C.line, width: 31750, marker: true, markerSize: 7, dLbls }).xml;
}
