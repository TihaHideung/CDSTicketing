import React, { useCallback, useEffect, useState } from 'react';
import { FileSlot } from '../../components/UploadPanel.jsx';
import { getMasterStatus, getWaliStatus, getRuns, uploadMaster, uploadWali, uploadEnomAvail } from './api.js';
import { monthName, num } from './format.js';

const TONES = {
  err: 'bg-red-50 text-red-700 border-red-200',
  good: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warn: 'bg-amber-50 text-amber-700 border-amber-200',
};

function masterMessage(r) {
  const saved = `Master tersimpan: ${num(r.count)} site.`;
  if (r.subdistricts) return { tone: 'good', text: `${saved} Site tanpa wali dibagikan lewat Subdistrict${r.cities ? ', lalu City' : ''}.` };
  if (r.cities) return { tone: 'good', text: `${saved} Kolom Subdistrict tidak ada, site tanpa wali dibagikan lewat City.` };
  return { tone: 'warn', text: `${saved} Kolom Subdistrict dan City tidak ditemukan, site tanpa wali tidak bisa dibagikan.` };
}

function availMessage(r) {
  let text = r.periods.length > 1
    ? `Selesai. ${r.periods.length} bulan tersimpan (${monthName(r.periods[0])} sampai ${monthName(r.periods[r.periods.length - 1])}).`
    : `Selesai. ${num(r.stats.matchedRows)} site dihitung.`;
  if (r.stats.skippedNoValue) text += ` ${num(r.stats.skippedNoValue)} baris diabaikan (availability/target kosong).`;
  if (r.unknownClasses.length) text += ` Class tidak dikenal: ${r.unknownClasses.join(', ')}.`;
  return { tone: 'good', text };
}

function UploadCard({ title, accept, saved, ready, disabled, busyText, submitLabel, onUpload, toMessage }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const submit = async () => {
    setBusy(true);
    setMessage({ tone: 'warn', text: busyText });
    try {
      const result = await onUpload(file);
      setMessage(toMessage(result));
      setFile(null);
    } catch (err) {
      setMessage({ tone: 'err', text: err.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-semibold text-slate-800">{title}</h2>
        {ready !== undefined && (
          <span className={`text-xs font-semibold rounded-full px-2.5 py-0.5 ${ready ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
            {ready ? 'Sudah ada' : 'Belum ada'}
          </span>
        )}
      </div>
      <FileSlot label={saved && !file ? 'File terakhir' : 'File'} hint={!file ? saved || 'Belum ada file dipilih' : ''} accept={accept} file={file} onChange={setFile} />
      <button
        disabled={!file || busy || disabled}
        onClick={submit}
        className="mt-3 px-4 py-2 rounded-md bg-navy-900 text-white text-sm font-medium disabled:opacity-40"
      >
        {busy ? 'Menyimpan...' : submitLabel}
      </button>
      {message && <div className={`mt-3 text-sm border rounded-md px-3 py-2 ${TONES[message.tone]}`}>{message.text}</div>}
    </div>
  );
}

export default function Enom3Uploads() {
  const [master, setMaster] = useState({});
  const [wali, setWali] = useState({});
  const [availFile, setAvailFile] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [m, w, runs] = await Promise.all([getMasterStatus(), getWaliStatus(), getRuns()]);
      setMaster(m);
      setWali(w);
      setAvailFile(runs[0]?.source_file || '');
      setError('');
    } catch (err) {
      setError(err.message || String(err));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const then = (fn) => async (file) => {
    const result = await fn(file);
    await refresh();
    return result;
  };

  return (
    <section className="pt-4 border-t border-slate-300">
      <h2 className="text-sm font-bold tracking-widest text-slate-500 mb-3">ENOM 3.0</h2>
      {error && <div className={`mb-3 text-sm border rounded-md px-3 py-2 ${TONES.err}`}>{error}</div>}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <UploadCard
          title="Master Site Summary"
          accept=".xlsx"
          saved={master.filename}
          ready={!!master.loaded}
          busyText="Membaca & menyimpan master, tunggu sebentar..."
          submitLabel="Upload Master"
          onUpload={then(uploadMaster)}
          toMessage={masterMessage}
        />
        <UploadCard
          title="Wali Site TO"
          accept=".xlsx"
          saved={wali.filename}
          ready={!!wali.loaded}
          busyText="Membaca file Wali Site..."
          submitLabel="Upload Wali Site"
          onUpload={then(uploadWali)}
          toMessage={(r) => ({ tone: 'good', text: `Tersimpan: ${num(r.count)} site` })}
        />
        <UploadCard
          title="Availability per Site"
          accept=".csv,.xlsx"
          saved={availFile}
          disabled={!master.loaded}
          busyText="Menghitung..."
          submitLabel="Submit"
          onUpload={then(uploadEnomAvail)}
          toMessage={availMessage}
        />
      </div>
    </section>
  );
}
