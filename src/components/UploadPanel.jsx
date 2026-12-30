import React, { useEffect, useRef } from 'react';
import { fileSizeLabel } from '../lib/excelIO.js';
import Enom3Uploads from '../features/enom3/Enom3Uploads.jsx';

export function FileSlot({ label, hint, file, onChange, accept = '.xlsx,.xls,.csv,text/csv,application/vnd.ms-excel' }) {
  const inputRef = useRef(null);

  // Kalau `file` di-reset jadi null dari parent (mis. setelah proses berhasil), kosongkan
  // juga nilai input asli-nya — supaya user bisa pilih file yang SAMA lagi tanpa
  // "onChange" gagal terpicu karena browser menganggap tidak ada perubahan.
  useEffect(() => {
    if (!file && inputRef.current) inputRef.current.value = '';
  }, [file]);

  return (
    <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-white hover:border-navy-700 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium text-slate-800">{label}</div>
          {hint && <div className="text-xs text-slate-400 break-all">{hint}</div>}
        </div>
        <button
          onClick={() => inputRef.current?.click()}
          className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-md bg-navy-900 text-white hover:bg-navy-800"
        >
          Pilih File
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      {file && (
        <div className="mt-3 flex items-center justify-between text-xs bg-emerald-50 text-emerald-700 rounded px-3 py-2">
          <span className="truncate">{file.name}</span>
          <span>{fileSizeLabel(file.size)}</span>
        </div>
      )}
    </div>
  );
}

export default function UploadPanel({
  mergeFile,
  swfmFile,
  onMergeFileChange,
  onSwfmFileChange,
  onProcess,
  uploadDateMode = 'device',
  onUploadDateModeChange,
  uploadDate,
  onUploadDateChange,
  uploadTime = '23:59',
  onUploadTimeChange,
  todayDate,
  maxCustomDate,
  uploadedDates = [],
  processMessage,
  processing,
  progressMessage,
  error,
  masterFile,
  onMasterFileChange,
  onImportMaster,
  masterImporting,
  masterCount,
  noimFile,
  onNoimFileChange,
  onUploadNoim,
  noimUploading,
  noimCount,
  noimDate,
  onNoimDateChange,
  noimDates = [],
  noimBcTime,
  noimMessage,
  noimError,
  availFile,
  onAvailFileChange,
  onUploadAvail,
  availUploading,
  availSummary,
  availMessage,
  availError,
  kpiFile,
  onKpiFileChange,
  onUploadKpi,
  kpiUploading,
  kpiSummary,
  kpiMessage,
  kpiError,
}) {
  const readyCount = [mergeFile].filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-1">Upload Data Harian</h2>
        <p className="text-sm text-slate-500 mb-4">
          Upload file data harian untuk regional yang dipilih.
        </p>

        <fieldset className="mb-4">
          <legend className="text-sm font-medium text-slate-800 mb-2">Tanggal upload</legend>
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="upload-date-mode"
                checked={uploadDateMode === 'device'}
                onChange={() => onUploadDateModeChange('device')}
              />
              Waktu perangkat <span className="text-slate-400">(hari ini{todayDate ? `: ${todayDate}` : ''})</span>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer flex-wrap">
              <input
                type="radio"
                name="upload-date-mode"
                checked={uploadDateMode === 'custom'}
                onChange={() => onUploadDateModeChange('custom')}
              />
              Pilih tanggal dan jam snapshot
              <input
                type="date"
                aria-label="Tanggal upload"
                value={uploadDate || ''}
                max={maxCustomDate}
                disabled={uploadDateMode !== 'custom'}
                onChange={(e) => onUploadDateChange(e.target.value)}
                className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40 disabled:bg-slate-50"
              />
              <input
                type="time"
                aria-label="Jam snapshot upload"
                value={uploadTime}
                step="60"
                disabled={uploadDateMode !== 'custom'}
                onChange={(e) => onUploadTimeChange(e.target.value)}
                className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40 disabled:bg-slate-50"
              />
            </label>
          </div>
          {uploadDateMode === 'custom' && (
            <p className="mt-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              Untuk mengisi hari yang terlewat. Data disimpan ke <span className="font-medium">riwayat &amp; trend</span> tanggal
              yang dipilih; <span className="font-medium">data aktif dan Dashboard tidak diubah</span> (hanya berubah lewat
              &ldquo;Waktu perangkat&rdquo;). Duration dihitung sampai akhir menit snapshot yang dipilih (WIB).{' '}
              <span className="font-medium">Tiara yang dipakai hanya file yang kamu upload di sini</span>, bukan Tiara yang
              tersimpan di database (isinya kondisi terkini), jadi hasilnya seperti kondisi pada tanggal tersebut. File Tiara
              ini tidak disimpan.
            </p>
          )}
          {uploadDateMode === 'custom' && !swfmFile && (
            <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Belum ada file Tiara: semua ticket di file Merge akan dihitung belum selesai. Upload file Tiara tanggal tersebut
              di kotak Tiara di bawah agar ticket yang sudah selesai pada tanggal itu ikut keluar.
            </p>
          )}
          {uploadDateMode === 'custom' && uploadDate && uploadedDates.includes(uploadDate) && (
            <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Tanggal ini sudah punya data. Regional yang ada di file akan menggantikan riwayat regional itu di tanggal ini.
            </p>
          )}
        </fieldset>


        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FileSlot
            label="Cell & Site Down"
            hint="File gabungan"
            file={mergeFile}
            onChange={onMergeFileChange}
          />
          <FileSlot
            label="Tiara - Check"
            hint="Tiara_Ticketing_*.csv (opsional)"
            file={swfmFile}
            onChange={onSwfmFileChange}
          />
        </div>

        {error && (
          <div className="mt-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">
            {error}
          </div>
        )}
        {processMessage && (
          <div className="mt-4 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-4 py-3">
            {processMessage}
          </div>
        )}

        <div className="mt-6 flex items-center gap-4">
          <button
            disabled={!mergeFile || (uploadDateMode === 'custom' && !uploadDate) || processing}
            onClick={onProcess}
            className="px-5 py-2.5 rounded-md bg-brand-red text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-red-700"
          >
            {processing ? 'Memproses...' : 'Proses & Bersihkan Data'}
          </button>
          <span className="text-sm text-slate-500">{readyCount}/1 file utama siap</span>
          {processing && progressMessage && (
            <span className="text-sm text-navy-700 animate-pulse">{progressMessage}</span>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-1">Data NOIM</h2>
        <div className="mb-4 flex items-center gap-3 flex-wrap">
          <label htmlFor="noim-date" className="text-sm font-medium text-slate-800">
            Tanggal data NOIM
          </label>
          <input
            id="noim-date"
            type="date"
            value={noimDate || ''}
            onChange={(e) => onNoimDateChange(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          />
          {noimDate && noimDates.some((d) => d.date === noimDate) && (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              Tanggal ini sudah ada datanya ({noimDates.find((d) => d.date === noimDate).count.toLocaleString('id-ID')} site) dan akan diganti.
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <FileSlot
            label="Data NOIM (Excel/CSV)"
            file={noimFile}
            onChange={onNoimFileChange}
          />
          <button
            disabled={!noimFile || !noimDate || noimUploading}
            onClick={onUploadNoim}
            className="px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-medium disabled:opacity-40"
          >
            {noimUploading ? 'Menyimpan...' : 'Simpan ke Database'}
          </button>
          {noimCount != null && noimCount > 0 && (
            <span className="text-xs text-slate-500">
              {noimCount.toLocaleString('id-ID')} site NOIM pada tanggal terpilih di dashboard
              {noimBcTime ? ` (BC Time ${new Date(noimBcTime).toLocaleString('id-ID')})` : ''}
            </span>
          )}
        </div>
        {noimError && (
          <div className="mt-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">{noimError}</div>
        )}
        {noimMessage && (
          <div className="mt-4 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-4 py-3">
            {noimMessage}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-1">Availability</h2>
        <div className="flex items-center gap-4 flex-wrap">
          <FileSlot
            label="Availability (CSV/Excel)"
            file={availFile}
            onChange={onAvailFileChange}
          />
          <button
            disabled={!availFile || availUploading}
            onClick={onUploadAvail}
            className="px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-medium disabled:opacity-40"
          >
            {availUploading ? 'Menyimpan...' : 'Simpan ke Database'}
          </button>
          {availSummary && (
            <span className="text-xs text-slate-500">
              Tersimpan di database: {availSummary.weeks.toLocaleString('id-ID')} minggu ({availSummary.first} - {availSummary.last})
            </span>
          )}
        </div>
        {availError && (
          <div className="mt-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">{availError}</div>
        )}
        {availMessage && (
          <div className="mt-4 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-4 py-3">{availMessage}</div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-1">KPI (Profiling KPI)</h2>
        <p className="text-sm text-slate-500 mb-4">
          Upload satu file KPI List Export (semua regional). NOP dicocokkan dengan Master Site dan hanya R01, R02, R10 yang dipakai.
          Kategori diambil dari kolom SON L1 Score Kategori dan SOMSA L0 Score Kategori, bulan dari kolom Period.
          Upload ulang akan memperbarui bulan yang sama.
        </p>
        <div className="mb-4 max-w-md">
          <FileSlot label="KPI List Export (Excel)" hint="KPI_List_Export_Data_...xlsx" file={kpiFile} onChange={onKpiFileChange} />
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <button
            disabled={!kpiFile || kpiUploading}
            onClick={onUploadKpi}
            className="px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-medium disabled:opacity-40"
          >
            {kpiUploading ? 'Menyimpan...' : 'Simpan ke Database'}
          </button>
          {kpiSummary && (
            <span className="text-xs text-slate-500">
              Tersimpan di database: {kpiSummary}
            </span>
          )}
        </div>
        {kpiError && (
          <div className="mt-4 text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">{kpiError}</div>
        )}
        {kpiMessage && (
          <div className="mt-4 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-4 py-3">{kpiMessage}</div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-1">Master Site Detail</h2>
        <p className="text-sm text-slate-500 mb-4">
          Data master site.
        </p>
        <div className="flex items-center gap-4 flex-wrap">
          <FileSlot
            label="ExportMasterSiteDetail (Excel/CSV)"
            file={masterFile}
            onChange={onMasterFileChange}
          />
          <button
            disabled={!masterFile || masterImporting}
            onClick={onImportMaster}
            className="px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-medium disabled:opacity-40"
          >
            {masterImporting ? 'Mengimpor...' : 'Import ke Database'}
          </button>
          {masterCount != null && (
            <span className="text-xs text-slate-500">{masterCount.toLocaleString('id-ID')} site tersimpan di database</span>
          )}
        </div>
      </div>

      <Enom3Uploads />
    </div>
  );
}
