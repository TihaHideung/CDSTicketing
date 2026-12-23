import React, { useMemo, useState } from 'react';
import { X, FileSpreadsheet, Presentation } from 'lucide-react';
import { KPI_REGIONALS } from '../lib/kpiCategory.js';

const KPI_REGIONAL_LABELS = {
  R01: 'Sumbagut',
  R02: 'Sumbagsel',
  R10: 'Sumbagteng',
};

function Radio({ checked, onChange, disabled, children }) {
  return (
    <label className={`flex items-center gap-2 text-sm ${disabled ? 'cursor-not-allowed text-slate-400' : 'cursor-pointer text-slate-700'}`}>
      <input
        type="radio"
        name="export-choice"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="h-4 w-4 border-slate-300 text-brand-red focus:ring-brand-red/40"
      />
      {children}
    </label>
  );
}

function SelectField({ label, value, onChange, options, disabled, className = '' }) {
  return (
    <label className={`block text-xs font-medium text-slate-600 ${className}`}>
      {label}
      <select
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || !options.length}
        className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
      >
        {options.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select>
    </label>
  );
}

function KpiRegionalFilter({ selected, onChange, disabled }) {
  const toggleRegional = (regional, checked) => {
    const current = selected === 'ALL' ? [] : selected;
    const next = checked
      ? [...current, regional]
      : current.filter((value) => value !== regional);
    onChange(next.length ? next : 'ALL');
  };

  return (
    <fieldset className="mt-3">
      <legend className="mb-1 text-xs font-medium text-slate-600">Regional slide KPI</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <label className="flex items-center gap-1.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={selected === 'ALL'}
            onChange={() => onChange('ALL')}
            disabled={disabled}
            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-red focus:ring-brand-red/40"
          />
          Semua Regional
        </label>
        {KPI_REGIONALS.map((regional) => (
          <label key={regional} className="flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={selected !== 'ALL' && selected.includes(regional)}
              onChange={(event) => toggleRegional(regional, event.target.checked)}
              disabled={disabled}
              className="h-3.5 w-3.5 rounded border-slate-300 text-brand-red focus:ring-brand-red/40"
            />
            {regional} - {KPI_REGIONAL_LABELS[regional]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Pop up pilihan export Dashboard: satu pilihan saja (Excel, Report Cell Down, atau Huddle). Huddle punya pilihan lanjutan Weekly, Biweekly, atau Monthly (6 slide).
 * Report PPTX = slide Cell Down (template Tracking & Performance) untuk 1 minggu (Jumat-Kamis).
 * `getReportWeeks()` mengembalikan daftar minggu yang punya data: [{ key, label }] (terbaru dulu).
 * Komponen ini di-mount hanya saat dibuka, jadi pilihan selalu mulai dari default.
 */
export default function ExportModal({ onClose, onConfirm, exporting, error, getReportWeeks, getWeeklyTrendWeeks, getMonthlyTrendMonths, easMonths = [], vswrWeeks = [], vswrMonths = [], availabilityWeeks = [], availabilityWeeksLoading = false, availabilityWeeksError = '', easWeeks = [], easWeeksLoading = false, easWeeksError = '', kpiMonths = [], kpiMonthsLoading = false, kpiMonthsError = '' }) {
  // Satu pilihan saja: 'excel' | 'report' | 'huddle'. Huddle masih punya pilihan lanjutan: weekly | biweekly | monthly.
  const [choice, setChoice] = useState(null);
  const [huddleMode, setHuddleMode] = useState(null);
  const excel = choice === 'excel';
  const reportPpt = choice === 'report';
  const weeklyHuddle = choice === 'huddle' && huddleMode === 'weekly';
  const biweeklyHuddle = choice === 'huddle' && huddleMode === 'biweekly';
  const monthlyReport = choice === 'huddle' && huddleMode === 'monthly';
  const [uploadDateFrom, setUploadDateFrom] = useState('');
  const [uploadDateTo, setUploadDateTo] = useState('');
  const [reportKeyState, setReportKeyState] = useState(null);
  const [weekFromState, setWeekFromState] = useState(null);
  const [weekToState, setWeekToState] = useState(null);
  const [availabilityFromState, setAvailabilityFromState] = useState(null);
  const [availabilityToState, setAvailabilityToState] = useState(null);
  const [easWeekState, setEasWeekState] = useState(null);
  const [vswrWeekState, setVswrWeekState] = useState(null);
  const [kpiMonthToState, setKpiMonthToState] = useState(null);
  const [weeklyKpiRegionals, setWeeklyKpiRegionals] = useState('ALL');
  const [monthlyKpiToState, setMonthlyKpiToState] = useState(null);
  const [monthlyKpiRegionals, setMonthlyKpiRegionals] = useState('ALL');
  const [monthlyAvFromState, setMonthlyAvFromState] = useState(null);
  const [monthlyAvToState, setMonthlyAvToState] = useState(null);
  const [monthFromState, setMonthFromState] = useState(null);
  const [monthToState, setMonthToState] = useState(null);
  const [easMonthState, setEasMonthState] = useState(null);
  const [vswrMonthState, setVswrMonthState] = useState(null);

  const periodOptions = useMemo(() => (getReportWeeks ? getReportWeeks() : []), [getReportWeeks]);
  const weeklyOptions = useMemo(() => (getWeeklyTrendWeeks ? getWeeklyTrendWeeks() : []), [getWeeklyTrendWeeks]);
  // Kalau pilihan belum ada, otomatis pakai minggu terbaru.
  const reportKey = periodOptions.some((o) => o.key === reportKeyState) ? reportKeyState : periodOptions[0]?.key || null;
  const reportReady = Boolean(reportKey);
  const weekFrom = weeklyOptions.some((option) => option.key === weekFromState) ? weekFromState : weeklyOptions[0]?.key || null;
  const weekTo = weeklyOptions.some((option) => option.key === weekToState) ? weekToState : weeklyOptions[0]?.key || null;
  const weeklyReady = Boolean(weekFrom && weekTo && weekFrom <= weekTo);
  const availabilityFrom = availabilityWeeks.some((option) => option.key === availabilityFromState) ? availabilityFromState : availabilityWeeks[0]?.key || null;
  const availabilityTo = availabilityWeeks.some((option) => option.key === availabilityToState) ? availabilityToState : availabilityWeeks.at(-1)?.key || null;
  const kpiMonthTo = kpiMonths.some((option) => option.key === kpiMonthToState) ? kpiMonthToState : kpiMonths.at(-1)?.key || null;
  const easWeek = easWeeks.some((option) => option.key === easWeekState) ? easWeekState : easWeeks[0]?.key || null;
  const vswrWeek = vswrWeeks.some((option) => option.key === vswrWeekState) ? vswrWeekState : vswrWeeks[0]?.key || null;
  const easReady = Boolean(easWeek) && Boolean(vswrWeek);

  // Monthly Report: slide 1 & 2 sama seperti Weekly Huddle (pilihan sendiri), slide 3-5 per bulan.
  const monthOptions = useMemo(() => (getMonthlyTrendMonths ? getMonthlyTrendMonths() : []), [getMonthlyTrendMonths]);
  const pick = (options, state, fallback) => (options.some((option) => option.key === state) ? state : fallback);
  const monthlyKpiTo = pick(kpiMonths, monthlyKpiToState, kpiMonths.at(-1)?.key || null);
  const monthlyAvFrom = pick(availabilityWeeks, monthlyAvFromState, availabilityWeeks[0]?.key || null);
  const monthlyAvTo = pick(availabilityWeeks, monthlyAvToState, availabilityWeeks.at(-1)?.key || null);
  const monthFrom = pick(monthOptions, monthFromState, monthOptions[0]?.key || null);
  const monthTo = pick(monthOptions, monthToState, monthOptions[0]?.key || null);
  const easMonth = pick(easMonths, easMonthState, easMonths[0]?.key || null);
  const vswrMonth = pick(vswrMonths, vswrMonthState, vswrMonths[0]?.key || null);
  const monthRangeOk = Boolean(monthFrom && monthTo && monthFrom <= monthTo);
  const monthlyAvOk = Boolean(monthlyAvFrom && monthlyAvTo && Number(monthlyAvFrom) <= Number(monthlyAvTo));
  const monthlyReady = monthRangeOk && monthlyAvOk && Boolean(monthlyKpiTo) && Boolean(easMonth) && Boolean(vswrMonth)
    && !availabilityWeeksLoading && !kpiMonthsLoading && !easWeeksLoading;
  const kpiReady = Boolean(kpiMonthTo);
  const availabilityReady = Boolean(availabilityFrom && availabilityTo && Number(availabilityFrom) <= Number(availabilityTo));

  const uploadDateInvalid = excel && (!uploadDateFrom || !uploadDateTo || uploadDateFrom > uploadDateTo);
  // Biweekly cuma butuh minggu akhir (minggu sebelumnya otomatis).
  const biweeklyReady = Boolean(weekTo && availabilityTo && kpiMonthTo && easWeek && vswrWeek)
    && !availabilityWeeksLoading && !kpiMonthsLoading && !easWeeksLoading;
  const huddleReady = weeklyReady && availabilityReady && !availabilityWeeksLoading && kpiReady && !kpiMonthsLoading && easReady && !easWeeksLoading;
  const canExport = !exporting && !uploadDateInvalid && (excel || (reportPpt && reportReady) || (weeklyHuddle && huddleReady) || (biweeklyHuddle && biweeklyReady) || (monthlyReport && monthlyReady)) && !(reportPpt && !reportReady) && !(weeklyHuddle && !huddleReady) && !(biweeklyHuddle && !biweeklyReady) && !(monthlyReport && !monthlyReady);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          disabled={exporting}
          className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 disabled:opacity-40"
          aria-label="Tutup"
        >
          <X size={18} />
        </button>

        <h3 className="mb-1 font-semibold text-slate-800">Export Dashboard</h3>
        <p className="mb-4 text-sm text-slate-500">Pilih satu format export. Data mengikuti filter yang sedang aktif.</p>

        <div className="space-y-2">
          <div className="rounded-lg border border-slate-200 p-3">
            <Radio checked={excel} onChange={() => setChoice('excel')} disabled={exporting}>
              <FileSpreadsheet size={16} className="text-emerald-600" />
              <span className="font-medium">Excel (.xlsx)</span>
            </Radio>
            <p className="ml-6 mt-1 text-xs text-slate-400">Data snapshot upload, ringkasan, dan trend berdasarkan tanggal upload.</p>
            {excel && (
              <div className="ml-6 mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-slate-600">
                  Upload dari tanggal
                  <input
                    type="date"
                    value={uploadDateFrom}
                    max={uploadDateTo || undefined}
                    onChange={(event) => setUploadDateFrom(event.target.value)}
                    disabled={exporting}
                    className="mt-1 block w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm font-normal text-slate-700"
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Sampai tanggal
                  <input
                    type="date"
                    value={uploadDateTo}
                    min={uploadDateFrom || undefined}
                    onChange={(event) => setUploadDateTo(event.target.value)}
                    disabled={exporting}
                    className="mt-1 block w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm font-normal text-slate-700"
                  />
                </label>
              </div>
            )}
            {excel && uploadDateInvalid && uploadDateFrom && uploadDateTo && uploadDateFrom > uploadDateTo && (
              <p className="ml-6 mt-1 text-xs text-red-500">Tanggal awal tidak boleh melewati tanggal akhir.</p>
            )}
            {excel && (!uploadDateFrom || !uploadDateTo) && (
              <p className="ml-6 mt-1 text-xs text-slate-500">Pilih tanggal awal dan akhir upload untuk ekspor Excel.</p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-3">
            <Radio checked={reportPpt} onChange={() => setChoice('report')} disabled={exporting}>
              <Presentation size={16} className="text-brand-red" />
              <span className="font-medium">PowerPoint (Report Cell Down)</span>
            </Radio>
            {reportPpt && (
              <div className="ml-6 mt-3 space-y-2 border-t border-slate-100 pt-3">
                <label className="block text-xs font-medium text-slate-600">
                  Minggu
                  <select
                    value={reportKey || ''}
                    onChange={(event) => setReportKeyState(event.target.value)}
                    disabled={exporting || !reportReady}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {periodOptions.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                {!reportReady && (
                  <p className="text-[11px] text-red-500">Belum ada data trend untuk filter ini, jadi report belum bisa dibuat.</p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-3">
            <Radio checked={choice === 'huddle'} onChange={() => setChoice('huddle')} disabled={exporting}>
              <Presentation size={16} className="text-navy-700" />
              <span className="font-medium">Huddle (.pptx)</span>
            </Radio>
            <p className="ml-6 mt-1 text-xs text-slate-400">6 slide: Profiling KPI, Availability, Cell Down, EAS Validation, VSWR, Time Plan VSWR.</p>
            {choice === 'huddle' && (
              <div className="ml-6 mt-3 border-t border-slate-100 pt-3">
                <p className="mb-1 text-xs font-medium text-slate-600">Jenis Huddle</p>
                <div className="grid grid-cols-3 gap-2">
                  {[['weekly', 'Weekly'], ['biweekly', 'Biweekly'], ['monthly', 'Monthly']].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setHuddleMode(key)}
                      disabled={exporting}
                      className={`rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-40 ${huddleMode === key ? 'border-brand-red bg-brand-red/10 text-brand-red' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {huddleMode === 'biweekly' && <p className="mt-1 text-[11px] text-slate-400">Membahas 2 minggu ke belakang: minggu terpilih dibanding 2 minggu sebelumnya.</p>}
              </div>
            )}
            {(weeklyHuddle || biweeklyHuddle) && (
              <div className="ml-6 mt-3 space-y-3 border-t border-slate-100 pt-3">
                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 1 - Profiling KPI</p>
                  <label className="block text-xs font-medium text-slate-600 sm:max-w-[50%]">
                    Sampai bulan
                  <select
                    value={kpiMonthTo || ''}
                    onChange={(event) => setKpiMonthToState(event.target.value)}
                    disabled={exporting || kpiMonthsLoading || !kpiMonths.length}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {kpiMonths.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                  </label>
                  <KpiRegionalFilter selected={weeklyKpiRegionals} onChange={setWeeklyKpiRegionals} disabled={exporting} />
                  {kpiMonthsLoading && <p className="mt-1 text-[11px] text-slate-500">Memuat data KPI...</p>}
                  {!kpiMonthsLoading && kpiMonthsError && <p className="mt-1 text-[11px] text-red-500">{kpiMonthsError}</p>}
                  {!kpiMonthsLoading && !kpiMonthsError && !kpiMonths.length && <p className="mt-1 text-[11px] text-red-500">Belum ada data KPI di database (Upload &gt; KPI).</p>}
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 2 - Trend Weekly Availability</p>
                  <div className={`grid grid-cols-1 gap-3 ${biweeklyHuddle ? '' : 'sm:grid-cols-2'}`}>
                    {!biweeklyHuddle && (
                    <label className="text-xs font-medium text-slate-600">
                      Minggu awal
                  <select
                    value={availabilityFrom || ''}
                    onChange={(event) => setAvailabilityFromState(event.target.value)}
                    disabled={exporting || availabilityWeeksLoading || !availabilityWeeks.length}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {availabilityWeeks.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                    </label>
                    )}
                    <label className="text-xs font-medium text-slate-600">
                      Minggu akhir
                  <select
                    value={availabilityTo || ''}
                    onChange={(event) => setAvailabilityToState(event.target.value)}
                    disabled={exporting || availabilityWeeksLoading || !availabilityWeeks.length}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {availabilityWeeks.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                    </label>
                  </div>
                  {availabilityWeeksLoading && <p className="mt-1 text-[11px] text-slate-500">Memuat minggu Availability...</p>}
                  {!availabilityWeeksLoading && availabilityWeeksError && <p className="mt-1 text-[11px] text-red-500">{availabilityWeeksError}</p>}
                  {!availabilityWeeksLoading && !availabilityWeeksError && !availabilityWeeks.length && <p className="mt-1 text-[11px] text-red-500">Belum ada data Availability lengkap untuk ketiga regional (Upload &gt; Availability).</p>}
                  {availabilityWeeks.length > 0 && !availabilityReady && !biweeklyHuddle && <p className="mt-1 text-[11px] text-red-500">Minggu awal tidak boleh melewati minggu akhir.</p>}
                  <p className="mt-1 text-[11px] text-slate-400">Tidak mengikuti filter Dashboard.</p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 3 - Trend Weekly Cell Down</p>
                  <div className={`grid grid-cols-1 gap-3 ${biweeklyHuddle ? '' : 'sm:grid-cols-2'}`}>
                    {!biweeklyHuddle && (
                    <label className="text-xs font-medium text-slate-600">
                      Minggu awal
                  <select
                    value={weekFrom || ''}
                    onChange={(event) => setWeekFromState(event.target.value)}
                    disabled={exporting || !weeklyOptions.length}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {weeklyOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                    </label>
                    )}
                    <label className="text-xs font-medium text-slate-600">
                      Minggu akhir
                  <select
                    value={weekTo || ''}
                    onChange={(event) => setWeekToState(event.target.value)}
                    disabled={exporting || !weeklyOptions.length}
                    className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm font-normal text-slate-700 disabled:bg-slate-50"
                  >
                    {weeklyOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                    </label>
                  </div>
                  {!weeklyOptions.length && (
                    <p className="mt-1 text-[11px] text-red-500">Belum ada data Cell Down untuk dibuatkan trend weekly.</p>
                  )}
                  {weeklyOptions.length > 0 && !weeklyReady && !biweeklyHuddle && (
                    <p className="mt-1 text-[11px] text-red-500">Minggu awal harus sama dengan atau lebih lama dari minggu akhir.</p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">Mengikuti filter Dashboard yang aktif.</p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 4 - EAS Validation</p>
                  <SelectField label={biweeklyHuddle ? 'Minggu akhir' : 'Minggu'} value={easWeek} onChange={setEasWeekState} options={easWeeks} disabled={exporting || easWeeksLoading} className="sm:max-w-[70%]" />
                  {easWeeksLoading && <p className="mt-1 text-[11px] text-slate-500">Memuat minggu EAS &amp; VSWR...</p>}
                  {!easWeeksLoading && easWeeksError && <p className="mt-1 text-[11px] text-red-500">{easWeeksError}</p>}
                  {!easWeeksLoading && !easWeeksError && !easWeeks.length && (
                    <p className="mt-1 text-[11px] text-red-500">Belum ada minggu yang punya data EAS (upload di menu EAS &amp; VSWR).</p>
                  )}
                  {biweeklyHuddle && <p className="mt-1 text-[11px] text-slate-400">Progress EAS mencakup minggu terpilih dan 1 minggu sebelumnya.</p>}
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 5 &amp; 6 - VSWR</p>
                  <SelectField label={biweeklyHuddle ? 'Minggu akhir' : 'Minggu'} value={vswrWeek} onChange={setVswrWeekState} options={vswrWeeks} disabled={exporting || easWeeksLoading} className="sm:max-w-[70%]" />
                  {!easWeeksLoading && !easWeeksError && !vswrWeeks.length && (
                    <p className="mt-1 text-[11px] text-red-500">Belum ada minggu yang punya data VSWR (upload di menu EAS &amp; VSWR).</p>
                  )}
                  {biweeklyHuddle && <p className="mt-1 text-[11px] text-slate-400">Background dan kolom perbandingan memakai data 2 minggu sebelum minggu terpilih.</p>}
                </div>
              </div>
            )}
            {monthlyReport && (
              <div className="ml-6 mt-3 space-y-3 border-t border-slate-100 pt-3">
                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 1 - Profiling KPI</p>
                  <SelectField label="Sampai bulan" value={monthlyKpiTo} onChange={setMonthlyKpiToState} options={kpiMonths} disabled={exporting || kpiMonthsLoading} className="sm:max-w-[50%]" />
                  <KpiRegionalFilter selected={monthlyKpiRegionals} onChange={setMonthlyKpiRegionals} disabled={exporting} />
                  {!kpiMonthsLoading && !kpiMonths.length && <p className="mt-1 text-[11px] text-red-500">Belum ada data KPI di database (Upload &gt; KPI).</p>}
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 2 - Trend Weekly Availability</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SelectField label="Minggu awal" value={monthlyAvFrom} onChange={setMonthlyAvFromState} options={availabilityWeeks} disabled={exporting || availabilityWeeksLoading} />
                    <SelectField label="Minggu akhir" value={monthlyAvTo} onChange={setMonthlyAvToState} options={availabilityWeeks} disabled={exporting || availabilityWeeksLoading} />
                  </div>
                  {!availabilityWeeksLoading && !availabilityWeeks.length && <p className="mt-1 text-[11px] text-red-500">Belum ada data Availability lengkap untuk ketiga regional (Upload &gt; Availability).</p>}
                  {availabilityWeeks.length > 0 && !monthlyAvOk && <p className="mt-1 text-[11px] text-red-500">Minggu awal tidak boleh melewati minggu akhir.</p>}
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 3 - Trend Monthly Cell Down</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SelectField label="Bulan awal" value={monthFrom} onChange={setMonthFromState} options={monthOptions} disabled={exporting} />
                    <SelectField label="Bulan akhir" value={monthTo} onChange={setMonthToState} options={monthOptions} disabled={exporting} />
                  </div>
                  {!monthOptions.length && <p className="mt-1 text-[11px] text-red-500">Belum ada data Cell Down untuk dibuatkan trend monthly.</p>}
                  {monthOptions.length > 0 && !monthRangeOk && <p className="mt-1 text-[11px] text-red-500">Bulan awal harus sama dengan atau lebih lama dari bulan akhir.</p>}
                  <p className="mt-1 text-[11px] text-slate-400">Mengikuti filter Dashboard yang aktif. Grafik kanan = rata-rata per minggu di bulan akhir.</p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 4 - EAS Validation</p>
                  <SelectField label="Bulan" value={easMonth} onChange={setEasMonthState} options={easMonths} disabled={exporting || easWeeksLoading} className="sm:max-w-[70%]" />
                  {easWeeksLoading && <p className="mt-1 text-[11px] text-slate-500">Memuat bulan EAS &amp; VSWR...</p>}
                  {!easWeeksLoading && !easMonths.length && <p className="mt-1 text-[11px] text-red-500">Belum ada bulan yang punya data EAS (upload di menu EAS &amp; VSWR).</p>}
                  <p className="mt-1 text-[11px] text-slate-400">EAS: progress awal sampai akhir bulan. Tidak mengikuti filter Dashboard.</p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Slide 5 &amp; 6 - VSWR</p>
                  <SelectField label="Bulan" value={vswrMonth} onChange={setVswrMonthState} options={vswrMonths} disabled={exporting || easWeeksLoading} className="sm:max-w-[70%]" />
                  {!easWeeksLoading && !vswrMonths.length && <p className="mt-1 text-[11px] text-red-500">Belum ada bulan yang punya data VSWR (upload di menu EAS &amp; VSWR).</p>}
                  <p className="mt-1 text-[11px] text-slate-400">VSWR: data terakhir di bulan itu, dibanding bulan sebelumnya. Tidak mengikuti filter Dashboard.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => onConfirm({ excel, reportPpt, weeklyHuddle, biweeklyHuddle, vswrWeek, vswrMonth, reportKey, weekFrom, weekTo, availabilityFrom, availabilityTo, kpiMonthTo, weeklyKpiRegionals, easWeek, monthlyReport, monthlyKpiMonthTo: monthlyKpiTo, monthlyKpiRegionals, monthlyAvailabilityFrom: monthlyAvFrom, monthlyAvailabilityTo: monthlyAvTo, monthFrom, monthTo, easMonth, uploadDateFrom, uploadDateTo })}
            className="rounded-md bg-brand-red px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {exporting ? 'Mengekspor...' : 'Export'}
          </button>
        </div>
        {!excel && reportPpt && !reportReady && (
          <p className="mt-2 text-right text-xs text-slate-400">Belum ada minggu yang punya data untuk filter ini.</p>
        )}
        {!excel && !reportPpt && !weeklyHuddle && !biweeklyHuddle && !monthlyReport && <p className="mt-2 text-right text-xs text-slate-400">{choice === 'huddle' ? 'Pilih jenis Huddle: Weekly, Biweekly, atau Monthly.' : 'Pilih satu format export.'}</p>}
      </div>
    </div>
  );
}
