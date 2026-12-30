import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { getPeriods, getRanking } from './api.js';
import { monthName, pct, classPct } from './format.js';
import './enom3.css';

const LABELS = { wali: 'Wali Site', nop: 'NOP', regional: 'Regional' };

// Satu bulan: baris per tier seperti tabel NOP. Beberapa bulan: satu kolom per bulan.
function RankTable({ data, single }) {
  const { level } = data;
  return (
    <table className="rank">
      <thead>
        <tr>
          <th>Rank</th>
          <th>{LABELS[level]}</th>
          {level === 'wali' && <><th>Regional</th><th>NOP</th></>}
          {single ? (
            <>
              <th>Tier</th><th>Target</th>
              {data.classes.map((c) => <th className={c} key={c}>{c}</th>)}
              <th>Geomean</th><th className="final">Ava Final</th>
            </>
          ) : data.periods.map((p) => <th key={p}>{monthName(p)}</th>)}
          <th className="final">Skor</th>
        </tr>
      </thead>
      {data.rows.map((row) => {
        const tiers = single ? row.final : [null];
        const span = tiers.length;
        return (
          <tbody key={`${row.rank}-${row.name}`}>
            {tiers.map((f, i) => (
              <tr key={f ? f.tier : 'range'}>
                {i === 0 && (
                  <>
                    <td className="no" rowSpan={span}>{row.rank}</td>
                    <td className="name" rowSpan={span}>{row.name}</td>
                    {level === 'wali' && <><td rowSpan={span}>{row.regional}</td><td rowSpan={span}>{row.nop}</td></>}
                  </>
                )}
                {f ? (
                  <>
                    <td>{f.tier}</td>
                    <td>{pct(f.target)}</td>
                    {data.classes.map((c) => <td key={c}>{classPct(f.classes[c])}</td>)}
                    <td>{pct(f.geomean)}</td>
                    <td className="final">{pct(f.ava_final)}</td>
                  </>
                ) : row.values.map((v, m) => <td key={data.periods[m]}>{v === null ? '-' : pct(v)}</td>)}
                {i === 0 && <td className="final" rowSpan={span}>{pct(row.score)}</td>}
              </tr>
            ))}
          </tbody>
        );
      })}
    </table>
  );
}

export default function RankingPage({ onGoToUpload }) {
  const [periods, setPeriods] = useState(null);
  const [mode, setMode] = useState('current');
  const [level, setLevel] = useState('wali');
  const [regional, setRegional] = useState('');
  const [nop, setNop] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [result, setResult] = useState(null);
  const [filters, setFilters] = useState({ regionals: [], nops: [] });
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const captureRef = useRef(null);

  useEffect(() => {
    getPeriods()
      .then((list) => {
        setPeriods(list);
        setRange({ from: list[0] || '', to: list[list.length - 1] || '' });
      })
      .catch((err) => setError(err.message));
  }, []);

  const single = mode === 'current';
  const latest = periods?.[periods.length - 1] || '';
  const from = single ? latest : range.from;
  const to = single ? latest : range.to;
  const queryRegional = level === 'regional' ? '' : regional;
  const queryNop = level === 'wali' ? nop : '';

  useEffect(() => {
    if (!from) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    setResult(null);
    getRanking({ level, from, to, regional: queryRegional, nop: queryNop })
      .then((data) => {
        if (cancelled) return;
        setFilters(data.filters);
        setResult({
          data,
          single,
          title: `Productivity Ranking per ${LABELS[level]}`,
          subtitle: [from === to ? monthName(from) : `${monthName(from)} sampai ${monthName(to)}`, queryRegional, queryNop]
            .filter(Boolean).join('  |  '),
          file: `Ranking_${level}_${from}${from === to ? '' : `-${to}`}.png`,
        });
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [level, from, to, queryRegional, queryNop, single]);

  const download = async () => {
    const node = captureRef.current;
    setDownloading(true);
    setError('');
    try {
      // Biarkan tulisan "Menyiapkan..." tampil dulu sebelum proses gambar yang berat
      await new Promise((resolve) => setTimeout(resolve, 50));
      const dataUrl = await toPng(node, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        width: node.scrollWidth,
        height: node.scrollHeight,
        skipFonts: true,
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = result.file;
      a.click();
    } catch (err) {
      console.error(err);
      setError('Gambar gagal dibuat. Coba filter Regional atau NOP supaya tabel lebih pendek.');
    } finally {
      setDownloading(false);
    }
  };

  // Jaga supaya "Dari" tidak lebih baru dari "Sampai"
  const setFrom = (v) => setRange((r) => ({ from: v, to: r.to < v ? v : r.to }));
  const setTo = (v) => setRange((r) => ({ from: r.from > v ? v : r.from, to: v }));
  const monthOptions = (periods || []).map((p) => <option key={p} value={p}>{monthName(p)}</option>);

  if (periods && !periods.length) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
        <div className="mb-4">Belum ada data.</div>
        <button type="button" onClick={onGoToUpload} className="px-4 py-2 rounded-md bg-brand-red text-white text-sm font-medium">
          Upload Data
        </button>
      </div>
    );
  }

  return (
    <div className="enom3 space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!result?.data.rows.length || downloading}
          onClick={download}
          className="px-4 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-40"
        >
          {downloading ? 'Menyiapkan...' : 'Download Gambar'}
        </button>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="tabs" role="group" aria-label="Jenis leaderboard">
          <button type="button" aria-pressed={single} onClick={() => setMode('current')}>Bulan Ini</button>
          <button type="button" aria-pressed={!single} onClick={() => setMode('range')}>Per Periode</button>
        </div>
        <div className="filters">
          <label>Leaderboard
            <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="wali">Per Wali Site</option>
              <option value="nop">Per NOP</option>
              <option value="regional">Per Regional</option>
            </select>
          </label>
          {level !== 'regional' && (
            <label>Regional
              <select className="select" value={regional} onChange={(e) => { setRegional(e.target.value); setNop(''); }}>
                <option value="">Semua Regional</option>
                {filters.regionals.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          )}
          {level === 'wali' && (
            <label>NOP
              <select className="select" value={nop} onChange={(e) => setNop(e.target.value)}>
                <option value="">Semua NOP</option>
                {filters.nops.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          )}
          {!single && (
            <>
              <label>Dari bulan
                <select className="select" value={range.from} onChange={(e) => setFrom(e.target.value)}>{monthOptions}</select>
              </label>
              <label>Sampai bulan
                <select className="select" value={range.to} onChange={(e) => setTo(e.target.value)}>{monthOptions}</select>
              </label>
            </>
          )}
        </div>

        {error && <div className="mb-3 text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">{error}</div>}
        {(loading || (!periods && !error)) && <div className="text-sm text-slate-500">Memuat...</div>}

        {result && (
          <div className="scroll">
            <div ref={captureRef} className="capture">
              <h2 className="font-bold text-slate-800 text-lg">{result.title}</h2>
              <div className="text-sm text-slate-600 mb-3">{result.subtitle}</div>
              <RankTable data={result.data} single={result.single} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
