import pptxgen from 'pptxgenjs';
import JSZip from 'jszip';
import { addWeeklyTrendSlide, injectDataLabels } from './exportWeeklyTrendPpt.js';
import { addAvailabilitySlide, fixAvailabilityCharts, buildAvailabilitySeries } from './exportAvailabilityPpt.js';
import { addKpiProfilingSlide, availableKpiMonths, filterKpiRowsToMonth, filterKpiRowsToRegionals, idDateLabel } from './exportKpiProfilingSlide.js';
import { addEasValidationSlide, buildEasPeriodData } from './exportEasValidationSlide.js';
import { addVswrSlide, buildVswrPeriodData, buildVswrBackground } from './exportVswrSlide.js';
import { addVswrTrackingSlide, fixVswrTrackingChart } from './exportVswrTrackingSlide.js';
import { getPeriodBucket } from './aggregate.js';
import { getSlideChartPaths, loadLogoDataUrl, downloadPptx } from './pptxUtils.js';

/*
 * Export "Weekly Huddle", "Biweekly Huddle", dan "Monthly Report" = 1 file PPTX berisi 6 slide (urutan sama dengan PPT Huddle):
 *   Slide 1 : Profiling KPI                          (Rekap Distribusi Kategori KPI SON L1 & SOMSA L0)
 *   Slide 2 : Trend Weekly Availability | Area 1     (data Availability yang diupload)
 *   Slide 3 : Trend Weekly/Monthly Cell Down | Area 1 & Regional (sumber: data Cell Down / trend log)
 *   Slide 4 : EAS Validation | Area 1                (sumber: riwayat halaman EAS & VSWR, minggu/bulan dipilih)
 *   Slide 5 : Tracking & Performance VSWR | Area 1  (sumber: riwayat halaman EAS & VSWR, data VSWR terakhir di periode dipilih)
 *   Slide 6 : Tracking & Performance VSWR | Time Plan OPEN 5 minggu ke depan + placeholder Top 5 Site Open with Long Aging
 * Mode 'weekly'  : Slide 3-6 per minggu (Jumat-Kamis).
 * Mode 'biweekly': sama seperti weekly, tapi membahas 2 minggu (minggu terpilih + 1 minggu sebelumnya);
 *                  tabel/summary dan teks Background dibanding 2 minggu sebelumnya, Slide 3 dan 4 mencakup 2 minggu.
 * Mode 'monthly' : Slide 3-6 per bulan kalender; Slide 1 dan 2 sama persis dengan mode weekly.
 * Layout tiap slide sama persis dengan exporter masing-masing; di sini hanya digabung dalam satu deck.
 */

const MODES = {
  weekly: { title: 'Weekly Huddle', periodWord: 'minggu', file: 'Weekly_Huddle' },
  biweekly: { title: 'Biweekly Huddle', periodWord: 'minggu', file: 'Biweekly_Huddle' },
  monthly: { title: 'Monthly Report', periodWord: 'bulan', file: 'Monthly_Report' },
};

function addDaysISO(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Rentang tanggal periode + pembandingnya (periode sebelumnya).
 * weekly : key = tanggal Jumat awal minggu 'YYYY-MM-DD'; monthly : key = 'YYYY-MM'.
 */
export function periodSpec(mode, key) {
  if (mode === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    const from = `${key}-01`;
    const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const prevFrom = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    return {
      key, from, to, prevFrom, prevTo: addDaysISO(from, -1),
      label: getPeriodBucket(from, 'monthly').label,
      prevLabel: getPeriodBucket(prevFrom, 'monthly').label,
    };
  }
  if (mode === 'biweekly') {
    // Yang dibahas = minggu terpilih (W49) dan 1 minggu sebelumnya (W48); pembanding = 2 minggu sebelum minggu terpilih (W47).
    //  - Tabel/Overall Summary dan teks Background: W49 dibanding W47 (rincian per minggu lewat mid*: W48).
    //  - EAS mencakup 2 minggu (W48-W49).
    const midKey = addDaysISO(key, -7);
    const prevKey = addDaysISO(key, -14);
    const label = getPeriodBucket(key, 'weekly').label;
    const midLabel = getPeriodBucket(midKey, 'weekly').label;
    return {
      key, from: key, easFrom: midKey, to: addDaysISO(key, 6),
      prevFrom: prevKey, prevTo: addDaysISO(key, -8),
      midFrom: midKey, midTo: addDaysISO(key, -1), midLabel,
      label, easLabel: `${midLabel}-${label}`, prevLabel: getPeriodBucket(prevKey, 'weekly').label,
    };
  }
  const prevKey = addDaysISO(key, -7);
  return {
    key, from: key, to: addDaysISO(key, 6), prevFrom: prevKey, prevTo: addDaysISO(key, -1),
    label: getPeriodBucket(key, 'weekly').label,
    prevLabel: getPeriodBucket(prevKey, 'weekly').label,
  };
}

export async function buildHuddlePptx({ mode = 'weekly', kpi, trend, availability, eas, logoData }) {
  // eas.label = label slide EAS; eas.vswrLabel = label slide VSWR (default sama).
  const info = MODES[mode] || MODES.weekly;
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33" x 7.5"
  pptx.author = 'CDS Monitoring';
  pptx.subject = info.title;
  pptx.title = info.title;
  pptx.theme = { headFontFace: 'Poppins', bodyFontFace: 'IBM Plex Sans', lang: 'id-ID' };

  // Urutan slide: 1 = Profiling KPI, 2 = Availability, 3 = Trend Cell Down, 4 = EAS Validation, 5 = VSWR.
  addKpiProfilingSlide(pptx, { kpiRows: kpi.rows, monthTo: kpi.monthTo, regionals: kpi.regionals, dateLabel: kpi.dateLabel, logoData });
  const availabilitySpecs = addAvailabilitySlide(pptx, { ...availability, logoData });
  const trendResult = addWeeklyTrendSlide(pptx, { ...trend, period: mode === 'monthly' ? 'monthly' : 'weekly', compareBack: mode === 'biweekly' ? 2 : 1, logoData });
  addEasValidationSlide(pptx, { data: eas.data, weekLabel: eas.label, logoData });
  addVswrSlide(pptx, { data: eas.vswrData, weekLabel: eas.vswrLabel || eas.label, logoData });
  const trackingResult = addVswrTrackingSlide(pptx, { data: eas.vswrData, weekLabel: eas.vswrLabel || eas.label, logoData });

  const buffer = await pptx.write({ outputType: 'arraybuffer' });
  const zip = await JSZip.loadAsync(buffer);
  // Slide 1 (KPI) tidak butuh perbaikan XML; chart-nya sudah lengkap dari pptxgenjs.
  await fixAvailabilityCharts(zip, await getSlideChartPaths(zip, 2), availabilitySpecs);
  await injectDataLabels(zip, await getSlideChartPaths(zip, 3), trendResult.chartSpecs, trendResult.table);
  for (const path of await getSlideChartPaths(zip, 6)) {
    zip.file(path, fixVswrTrackingChart(await zip.file(path).async('string'), trackingResult));
  }
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

export const exportBiweeklyHuddlePpt = (args) => exportHuddlePpt({ ...args, mode: 'biweekly' });
export const buildWeeklyHuddlePptx = (args) => buildHuddlePptx({ ...args, mode: 'weekly' });

/**
 * @param mode          'weekly' | 'monthly'
 * @param kpi           { rows, monthTo }                         (rows = kategori KPI dari getKpi; monthTo = bulan terakhir 1-12)
 * @param trend         { rows, dailyNopRows, dailyRows, dailyNopByRegion, fromWeek, toWeek }
 *                      (rows = rata-rata per minggu / per bulan; fromWeek/toWeek = key awal/akhir rentang)
 * @param availability  { rows, weekFrom, weekTo }                (input exportAvailabilityPpt)
 * @param eas           { history, weekKey, vswrWeekKey }         (riwayat EAS & VSWR; weekKey = key periode Slide EAS, vswrWeekKey = key periode
 *                                                                 Slide VSWR (default sama); Jumat awal minggu atau 'YYYY-MM')
 */
export async function exportHuddlePpt({ mode = 'weekly', kpi, trend, availability, eas, fileName }) {
  const info = MODES[mode] || MODES.weekly;
  const selected = trend.rows.filter((row) => row.key >= trend.fromWeek && row.key <= trend.toWeek);
  if (!selected.length) throw new Error(`Tidak ada data Cell Down pada rentang ${info.periodWord} yang dipilih.`);
  buildAvailabilitySeries(availability.rows, availability); // validasi lebih awal supaya pesan error jelas
  // Validasi KPI lebih awal: kedua jenis (SON L1 & SOMSA L0) harus ada sampai bulan yang dipilih.
  const kpiRows = filterKpiRowsToRegionals(filterKpiRowsToMonth(kpi.rows, kpi.monthTo), kpi.regionals);
  if (!availableKpiMonths(kpiRows).length) {
    throw new Error('Data KPI belum ada di database. Upload dulu file KPI List Export di menu Upload > KPI.');
  }

  // Slide EAS Validation dan slide VSWR masing-masing punya periode pilihan sendiri (default: periode terakhir Trend Cell Down).
  const defaultKey = selected[selected.length - 1].key;
  const easKey = eas?.weekKey || defaultKey;
  const vswrKey = eas?.vswrWeekKey || easKey;
  const easPeriod = periodSpec(mode, easKey);
  const vswrPeriod = periodSpec(mode, vswrKey);
  const easData = buildEasPeriodData(eas?.history, { from: easPeriod.easFrom || easPeriod.from, to: easPeriod.to });
  if (!easData) {
    throw new Error(`Belum ada data EAS Validation untuk ${easPeriod.easLabel || easPeriod.label}. Upload dulu di menu EAS & VSWR (tanggal di ${info.periodWord} tersebut).`);
  }
  const vswrData = buildVswrPeriodData(eas?.history, vswrPeriod);
  if (!vswrData) {
    throw new Error(`Belum ada data VSWR untuk ${vswrPeriod.label}. Upload file VSWR dulu di menu EAS & VSWR (tanggal di ${info.periodWord} tersebut).`);
  }
  vswrData.background = buildVswrBackground(eas?.history, mode, vswrPeriod, vswrData.grand?.total);

  const logoData = await loadLogoDataUrl(mode === 'biweekly' ? 'biweekly' : 'default');
  const buffer = await buildHuddlePptx({
    mode,
    kpi: { ...kpi, dateLabel: kpi.dateLabel || idDateLabel() },
    trend,
    availability,
    eas: { data: easData, vswrData, label: easPeriod.easLabel || easPeriod.label, vswrLabel: vswrPeriod.label },
    logoData,
  });
  downloadPptx(buffer, fileName || `CDS_Monitoring_${info.file}_${selected[0].label.replace(/\s+/g, '')}_${selected[selected.length - 1].label.replace(/\s+/g, '')}.pptx`);
}

export const exportWeeklyHuddlePpt = (args) => exportHuddlePpt({ ...args, mode: 'weekly' });
export const exportMonthlyReportPpt = (args) => exportHuddlePpt({ ...args, mode: 'monthly' });
