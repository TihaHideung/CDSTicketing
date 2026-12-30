import React, { useEffect, useState } from 'react';
import { getRuns, getRun, getRunTree, getWaliSites, exportUrl } from './api.js';
import { monthName, num, pct, frac, classPct } from './format.js';
import './enom3.css';

// Gabungan semua tier: site Complete / site yang dihitung
function total(w) {
  const t = Object.values(w.tiers);
  return t.length ? { pass: t.reduce((s, x) => s + x.pass, 0), total: t.reduce((s, x) => s + x.total, 0) } : null;
}

const CLASS_ORDER = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];
const SITE_COLS = [
  { label: 'Site ID' },
  { label: 'Nama Site' },
  { label: 'Class', sort: (s) => (CLASS_ORDER.includes(s.cls) ? CLASS_ORDER.indexOf(s.cls) : null) },
  { label: 'Tier', sort: (s) => s.tier },
  { label: 'Target' },
  { label: 'Availability', sort: (s) => s.availability },
  { label: 'Status', sort: (s) => (s.tier ? Number(s.achieved) : null) },
];
const sitePct = (v) => (v === null || v === undefined ? '-' : `${Number(v).toFixed(2)}%`);

// Hanya satu kolom sort yang aktif; data kosong selalu di bawah
function sortSites(sites, col, dir) {
  const get = SITE_COLS[col].sort;
  return [...sites].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (x === null || y === null) return (x === null) - (y === null);
    return dir * (typeof x === 'string' ? x.localeCompare(y, undefined, { numeric: true }) : x - y)
      || a.site_id.localeCompare(b.site_id);
  });
}

function SiteTable({ runId, query }) {
  const [sites, setSites] = useState(null);
  const [error, setError] = useState('');
  const [sort, setSort] = useState({ col: null, dir: 1 });

  useEffect(() => {
    getWaliSites(runId, query)
      // Urutan awal: Under Target dulu, lalu Complete
      .then((rows) => setSites(sortSites(rows, 6, 1)))
      .catch((err) => setError(err.message));
  }, [runId, query.regional, query.nop, query.wali]);

  if (!sites) return error || 'Memuat...';
  const rows = sort.col === null ? sites : sortSites(sites, sort.col, sort.dir);

  return (
    <div className="sitebox">
      <table>
        <thead>
          <tr>
            {SITE_COLS.map((c, i) => (c.sort ? (
              <th key={c.label} aria-sort={sort.col === i ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="sort" onClick={() => setSort({ col: i, dir: sort.col === i ? -sort.dir : 1 })}>
                  {c.label} {sort.col === i ? (sort.dir > 0 ? '▲' : '▼') : '↕'}
                </button>
              </th>
            ) : <th key={c.label}>{c.label}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={`${s.site_id}-${i}`}>
              <td>{s.site_id}</td>
              <td>{s.name}</td>
              <td><span className={`cls ${s.cls}`}>{s.cls}</span></td>
              <td>{s.tier || '-'}</td>
              <td>{sitePct(s.target)}</td>
              <td>{sitePct(s.availability)}</td>
              <td>
                {s.tier
                  ? <span className={`badge ${s.achieved ? 'ok' : 'no'}`}>{s.achieved ? 'Complete' : 'Under Target'}</span>
                  : <span className="muted">Tidak dihitung</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WaliRow({ runId, regional, nop, wali }) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((v) => !v);
  return (
    <>
      <tr className="walirow" tabIndex={0} aria-expanded={open} onClick={toggle} onKeyDown={(e) => e.key === 'Enter' && toggle()}>
        <td>{wali.wali}</td>
        <td>{num(wali.siteCount)}</td>
        <td><b>{frac(total(wali))}</b></td>
        <td>{wali.noData || ''}</td>
      </tr>
      {open && (
        <tr className="sites">
          <td colSpan={4}><SiteTable runId={runId} query={{ regional, nop, wali: wali.wali }} /></td>
        </tr>
      )}
    </>
  );
}

// Satu tbody per NOP, satu baris per tier; klik untuk melihat Wali Site
function NopBody({ runId, regional, nop, classes }) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((v) => !v);
  const rows = nop.final.length ? nop.final : [null];
  return (
    <tbody>
      {rows.map((f, i) => (
        <tr key={f ? f.tier : 'none'} className="noprow" onClick={toggle}>
          {i === 0 && (
            <td rowSpan={rows.length} tabIndex={0} className="name" aria-expanded={open} onKeyDown={(e) => e.key === 'Enter' && toggle()}>
              {open ? '▾' : '▸'} <b>{nop.nop}</b>
            </td>
          )}
          {f ? (
            <>
              <td className="tier">{f.tier}</td>
              <td>{pct(f.target)}</td>
              {classes.map((c) => <td key={c}>{classPct(f.classes[c])}</td>)}
              <td>{pct(f.geomean)}</td>
              <td className="final">{pct(f.ava_final)}</td>
            </>
          ) : <td colSpan={classes.length + 4} className="muted">Tidak ada data</td>}
        </tr>
      ))}
      {open && (
        <tr className="sites">
          <td colSpan={classes.length + 5}>
            <div className="walibox">
              <table>
                <thead>
                  <tr><th>Wali Site TO</th><th>Jumlah site</th><th>Complete</th><th>Tanpa data</th></tr>
                </thead>
                <tbody>
                  {nop.walis.map((w) => <WaliRow key={w.wali} runId={runId} regional={regional} nop={nop.nop} wali={w} />)}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </tbody>
  );
}

function Regionals({ runId, tree }) {
  if (!tree.hasWali) return <div className="muted">Upload file Wali Site dulu.</div>;
  if (!tree.hasSites) return <div className="muted">Hasil lama belum menyimpan data per site. Upload ulang file Availability periode ini.</div>;
  return tree.regionals.map((r) => (
    <details className="reg" key={r.regional}>
      <summary>
        <b>{r.regional}</b>
        <span className="count">{num(r.siteCount)} site</span>
        {tree.tiers.map((t) => <span className="chip" key={t}>{t}: <strong>{frac(r.tiers[t])}</strong></span>)}
      </summary>
      <div className="scroll">
        <table className="nop">
          <thead>
            <tr>
              <th>NOP</th><th>Tier</th><th>Target</th>
              {tree.classes.map((c) => <th className={c} key={c}>{c}</th>)}
              <th>Geomean</th><th className="final">Ava Final</th>
            </tr>
          </thead>
          {r.nops.map((n) => <NopBody key={n.nop} runId={runId} regional={r.regional} nop={n} classes={tree.classes} />)}
        </table>
      </div>
    </details>
  ));
}

export default function AvailabilityPage({ onGoToUpload }) {
  const [runs, setRuns] = useState(null);
  const [runId, setRunId] = useState('');
  const [result, setResult] = useState(null); // { id, run, tree }
  const [error, setError] = useState('');

  useEffect(() => {
    getRuns()
      .then((list) => {
        setRuns(list);
        setRunId(list[0] ? String(list[0].id) : '');
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!runId) return undefined;
    let cancelled = false;
    setResult(null);
    setError('');
    Promise.all([getRun(runId), getRunTree(runId)])
      .then(([data, tree]) => !cancelled && setResult({ id: runId, run: data.run, tree }))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [runId]);

  return (
    <div className="enom3 space-y-4">
      {error && <div className="text-sm bg-red-50 text-red-700 border border-red-200 rounded-md px-4 py-3">{error}</div>}

      {runs && !runs.length && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
          <div className="mb-4">Belum ada data.</div>
          <button type="button" onClick={onGoToUpload} className="px-4 py-2 rounded-md bg-brand-red text-white text-sm font-medium">
            Upload Data
          </button>
        </div>
      )}

      {!!runs?.length && (
        <div className="flex flex-wrap justify-end gap-2">
          <select aria-label="Pilih periode" className="select" value={runId} onChange={(e) => setRunId(e.target.value)}>
            {runs.map((r) => <option key={r.id} value={r.id}>{monthName(String(r.period || ''))}</option>)}
          </select>
          <a className="px-4 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold" href={exportUrl(runId)}>
            Download Excel
          </a>
        </div>
      )}

      {runId && !result && !error && <div className="text-sm text-slate-500">Memuat...</div>}

      {result && (
        <section className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-800">Hasil periode {monthName(String(result.run.period || ''))}</h2>
          <div className="stats"><span>Site dihitung <b>{num(result.run.matched_rows)}</b></span></div>
          <Regionals key={result.id} runId={result.id} tree={result.tree} />
        </section>
      )}
    </div>
  );
}
