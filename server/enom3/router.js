// ENOM 3.0: KPI Availability & Productivity Ranking. Dipasang di /api/enom3 oleh server/index.js.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import express from 'express';

import { pool } from '../db.js';
import { setMeta, getMeta } from './schema.js';
import { parseMaster } from './parsers.js';
import { calculate } from './kpi.js';
import { parseWali, buildTree } from './wali.js';
import { assignBySubdistrict } from './assign.js';
import { buildRanking } from './ranking.js';
import { buildWorkbook } from './exporter.js';

const router = express.Router();
const TARGET_FINAL = Number(process.env.TARGET_FINAL || 80.47);
const MAX_UPLOAD = 300 * 1024 * 1024;

// File dikirim apa adanya sebagai body request (nama file di ?name=), lalu dialirkan ke
// folder temp supaya file ratusan MB tidak ditahan di memori.
async function receiveFile(req, res, next) {
  const name = String(req.query.name || '');
  if (!name) return res.status(400).json({ error: 'File belum dipilih' });
  if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD) {
    return res.status(413).json({ error: 'File lebih besar dari 300 MB' });
  }
  const file = path.join(os.tmpdir(), `enom3-${randomUUID()}`);
  let size = 0;
  const limit = new Transform({
    transform(chunk, _enc, done) {
      size += chunk.length;
      done(size > MAX_UPLOAD ? new Error('File lebih besar dari 300 MB') : null, chunk);
    },
  });
  try {
    await pipeline(req, limit, fs.createWriteStream(file));
  } catch (err) {
    fs.unlink(file, () => {});
    return res.status(400).json({ error: err.message });
  }
  req.file = { path: file, originalname: name };
  next();
}

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: err.message || 'Terjadi kesalahan' });
  });

const cleanup = (file) => file && fs.unlink(file.path, () => {});

// ---------- Master ----------
router.get('/master/status', wrap(async (req, res) => {
  const meta = await getMeta();
  res.json({
    loaded: Number(meta.master_count || 0) > 0,
    count: Number(meta.master_count || 0),
    filename: meta.master_file || null,
    uploadedAt: meta.master_uploaded_at || null,
    targetFinal: TARGET_FINAL,
  });
}));

router.post('/master', receiveFile, wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File belum dipilih' });
  try {
    const map = await parseMaster(req.file.path);
    if (!map.size) return res.status(400).json({ error: 'Tidak ada data site di file master' });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM enom3_master_site');
      const rows = [...map.entries()].map(([id, v]) => [id, v.nop, v.cls, v.tier, v.name, v.city, v.subdistrict]);
      for (let i = 0; i < rows.length; i += 2000) {
        await conn.query('INSERT INTO enom3_master_site (site_id, nop, site_class, tier, site_name, city, subdistrict) VALUES ?', [rows.slice(i, i + 2000)]);
      }
      await setMeta(conn, 'master_count', map.size);
      await setMeta(conn, 'master_file', req.file.originalname);
      await setMeta(conn, 'master_uploaded_at', new Date().toISOString());
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
    res.json({ ok: true, count: map.size, subdistricts: [...map.values()].filter((v) => v.subdistrict).length,
      cities: [...map.values()].filter((v) => v.city).length });
  } finally {
    cleanup(req.file);
  }
}));

// ---------- Wali Site ----------
router.get('/wali/status', wrap(async (req, res) => {
  const meta = await getMeta();
  res.json({
    loaded: Number(meta.wali_count || 0) > 0,
    count: Number(meta.wali_count || 0),
    filename: meta.wali_file || null,
    uploadedAt: meta.wali_uploaded_at || null,
  });
}));

router.post('/wali', receiveFile, wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File belum dipilih' });
  try {
    const map = await parseWali(req.file.path);
    if (!map.size) return res.status(400).json({ error: 'Tidak ada data site di file Wali Site' });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM enom3_wali_site');
      const rows = [...map.entries()].map(([id, v]) => [id, v.name, v.regional, v.nop, v.cls, v.wali, v.city, v.subdistrict]);
      for (let i = 0; i < rows.length; i += 2000) {
        await conn.query('INSERT INTO enom3_wali_site (site_id, site_name, regional, nop, site_class, wali, city, subdistrict) VALUES ?', [rows.slice(i, i + 2000)]);
      }
      await setMeta(conn, 'wali_count', map.size);
      await setMeta(conn, 'wali_file', req.file.originalname);
      await setMeta(conn, 'wali_uploaded_at', new Date().toISOString());
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
    res.json({ ok: true, count: map.size });
  } finally {
    cleanup(req.file);
  }
}));

// Data yang sama untuk semua bulan: wali, master, dan hasil pembagian site tanpa wali
async function loadBase() {
  const [wali] = await pool.query('SELECT * FROM enom3_wali_site');
  const [master] = await pool.query(
    `SELECT m.site_id, m.nop, m.site_class, m.site_name,
       COALESCE(NULLIF(m.city, ''), a.city) AS city,
       COALESCE(NULLIF(m.subdistrict, ''), a.subdistrict) AS subdistrict
     FROM enom3_master_site m LEFT JOIN enom3_site_area a ON a.site_id = m.site_id`);
  return { wali, master, assigned: assignBySubdistrict(wali, master) };
}

async function loadTree(runId, base) {
  const { wali, master, assigned } = base || await loadBase();
  const [sites] = await pool.query('SELECT * FROM enom3_site WHERE run_id = ?', [runId]);
  const [[run]] = await pool.query('SELECT target_final FROM enom3_run WHERE id = ?', [runId]);
  // Hanya site yang ada di master (atau sudah ikut dihitung di run ini)
  const known = new Set([...master, ...sites].map((r) => r.site_id.toUpperCase()));
  const listed = assigned.filter((w) => known.has(w.site_id.toUpperCase()));
  const targetFinal = Number(run?.target_final || TARGET_FINAL);
  return { ...buildTree(listed, sites, targetFinal), targetFinal, hasWali: wali.length > 0, hasSites: sites.length > 0 };
}

// Ringkasan regional -> NOP -> wali (tanpa daftar site)
router.get('/runs/:id/wali', wrap(async (req, res) => {
  const tree = await loadTree(req.params.id);
  tree.regionals.forEach((r) => r.nops.forEach((n) => n.walis.forEach((w) => delete w.sites)));
  res.json(tree);
}));

// Daftar site milik satu wali
router.get('/runs/:id/wali/sites', wrap(async (req, res) => {
  const tree = await loadTree(req.params.id);
  const w = tree.regionals.find((r) => r.regional === req.query.regional)
    ?.nops.find((n) => n.nop === req.query.nop)
    ?.walis.find((x) => x.wali === req.query.wali);
  if (!w) return res.status(404).json({ error: 'Wali Site tidak ditemukan' });
  res.json(w.sites);
}));

// ---------- Productivity Ranking ----------
// Satu run per bulan: upload terakhir yang punya data per site
async function monthlyRuns() {
  const [rows] = await pool.query(
    `SELECT r.period, MAX(r.id) AS id FROM enom3_run r
     WHERE EXISTS (SELECT 1 FROM enom3_site s WHERE s.run_id = r.id)
     GROUP BY r.period ORDER BY r.period`);
  return rows.filter((r) => r.period);
}

router.get('/periods', wrap(async (req, res) => {
  res.json((await monthlyRuns()).map((r) => String(r.period)));
}));

router.get('/ranking', wrap(async (req, res) => {
  const level = ['regional', 'nop'].includes(req.query.level) ? req.query.level : 'wali';
  const from = String(req.query.from || '');
  const to = String(req.query.to || from);
  const regional = String(req.query.regional || '');
  const nop = String(req.query.nop || '');
  const runs = (await monthlyRuns()).filter((r) => String(r.period) >= from && String(r.period) <= to);
  const months = [];
  const base = await loadBase();
  for (const r of runs) {
    const tree = await loadTree(r.id, base);
    if (!tree.hasWali) return res.status(400).json({ error: 'Upload file Wali Site dulu' });
    months.push({ period: String(r.period), tree, target: tree.targetFinal / 100 });
  }
  res.json(buildRanking(months, level, { regional, nop }));
}));

// ---------- Hitung KPI ----------
async function saveMonth(conn, month, fileName) {
  const { stats } = month;
  const [r] = await conn.query(
    `INSERT INTO enom3_run (period, source_file, total_rows, matched_rows, skipped_no_master, skipped_no_value, target_final)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [stats.period || null, fileName, stats.totalRows, stats.matchedRows,
     stats.skippedNoMaster, stats.skippedNoValue, TARGET_FINAL]
  );
  const runId = r.insertId;
  const insert = async (sql, rows) => {
    for (let i = 0; i < rows.length; i += 2000) await conn.query(sql, [rows.slice(i, i + 2000)]);
  };
  await insert(
    'INSERT INTO enom3_pivot (run_id, regional, networksite, tier, site_class, total_site, achieved_site, achievement, achievement_adj) VALUES ?',
    month.pivot.map((p) => [runId, p.regional, p.networksite, p.tier, p.site_class,
      p.total_site, p.achieved_site, p.achievement, p.achievement_adj]));
  await insert(
    'INSERT INTO enom3_final (run_id, regional, networksite, tier, target, diamond, platinum, gold, silver, bronze, geomean, ava_final) VALUES ?',
    month.final.map((f) => [runId, f.regional, f.networksite, f.tier, f.target,
      f.diamond, f.platinum, f.gold, f.silver, f.bronze, f.geomean, f.ava_final]));
  await insert(
    'INSERT INTO enom3_site (run_id, site_id, networksite, tier, site_class, availability, achieved) VALUES ?',
    month.sites.map((s) => [runId, s.site_id, s.networksite, s.tier, s.site_class,
      s.availability, s.achieved ? 1 : 0]));
  return runId;
}

router.post('/calculate', receiveFile, wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File belum dipilih' });
  try {
    const [m] = await pool.query('SELECT site_id, tier FROM enom3_master_site');
    if (!m.length) return res.status(400).json({ error: 'Master site belum diupload' });
    const masterMap = new Map(m.map((r) => [r.site_id, { tier: r.tier }]));

    const result = await calculate(req.file.path, req.file.originalname, masterMap, TARGET_FINAL);
    const months = result.months.filter((x) => x.stats.matchedRows);
    if (!months.length) {
      return res.status(400).json({ error: 'Tidak ada site yang cocok dengan master. Cek file Avail yang diupload.' });
    }

    const conn = await pool.getConnection();
    let runId;
    try {
      await conn.beginTransaction();
      // Urut dari bulan terlama, jadi runId terakhir = bulan terbaru
      for (const month of months) runId = await saveMonth(conn, month, req.file.originalname);
      const areas = [...result.areas].map(([id, a]) => [id, a.city, a.subdistrict]);
      for (let i = 0; i < areas.length; i += 2000) {
        await conn.query('REPLACE INTO enom3_site_area (site_id, city, subdistrict) VALUES ?', [areas.slice(i, i + 2000)]);
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    const total = (key) => months.reduce((s, x) => s + x.stats[key], 0);
    const stats = { matchedRows: total('matchedRows'), skippedNoValue: total('skippedNoValue') };
    res.json({ ok: true, runId, periods: months.map((x) => x.stats.period), stats, unknownClasses: result.unknownClasses });
  } finally {
    cleanup(req.file);
  }
}));

// ---------- Hasil ----------
router.get('/runs', wrap(async (req, res) => {
  const [rows] = await pool.query(
    // Satu pilihan per bulan: upload terakhir
    `SELECT id, period, source_file, matched_rows, created_at FROM enom3_run
     WHERE id IN (SELECT MAX(id) FROM enom3_run GROUP BY period)
     ORDER BY period DESC LIMIT 50`);
  res.json(rows);
}));

async function loadRun(id) {
  const [[run]] = await pool.query('SELECT * FROM enom3_run WHERE id = ?', [id]);
  if (!run) return null;
  const sortSql = `ORDER BY CAST(SUBSTRING(regional, 9) AS UNSIGNED), networksite, tier`;
  const [final] = await pool.query(`SELECT * FROM enom3_final WHERE run_id = ? ${sortSql}`, [id]);
  const [pivot] = await pool.query(
    `SELECT * FROM enom3_pivot WHERE run_id = ? ${sortSql},
     FIELD(site_class, 'Diamond','Platinum','Gold','Silver','Bronze')`, [id]);
  return { run, final, pivot };
}

router.get('/runs/:id', wrap(async (req, res) => {
  const data = await loadRun(req.params.id);
  if (!data) return res.status(404).json({ error: 'Data tidak ditemukan' });
  res.json(data);
}));

router.get('/runs/:id/export', wrap(async (req, res) => {
  const data = await loadRun(req.params.id);
  if (!data) return res.status(404).json({ error: 'Data tidak ditemukan' });
  const wb = await buildWorkbook(data.run, await loadTree(req.params.id));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="KPI_Wali_Site_${data.run.period || data.run.id}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}));

router.delete('/runs/:id', wrap(async (req, res) => {
  await pool.query('DELETE FROM enom3_run WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
