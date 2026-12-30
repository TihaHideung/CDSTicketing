import ExcelJS from 'exceljs';
import { geomean, CLASSES, CLASS_TARGET } from './kpi.js';

const NO_REGIONAL = 'Tanpa Wali Site';
const NO_WALI = '(belum dipetakan)';

const normClass = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '');
const clean = (v) => {
  if (v && typeof v === 'object') v = v.result ?? v.text ?? v.richText?.map((t) => t.text).join('');
  return String(v ?? '').replace(/\s+/g, ' ').trim();
};
const siteKey = (v) => clean(v).toUpperCase();
const tierLabel = (t) => (/^tier/i.test(t) ? t : `Tier ${t}`);
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

/** Baca file Wali Site: sheet pertama yang punya kolom "Site ID" dan "Wali Site TO". */
async function parseWali(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  for (const ws of wb.worksheets) {
    const idx = {};
    ws.getRow(1).eachCell((c, i) => { idx[clean(c.value).toLowerCase()] = i; });
    if (!idx['site id'] || !idx['wali site to']) continue;

    const sites = new Map();
    const spelling = new Map(); // huruf kecil -> { ejaan: jumlah }
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const get = (h) => (idx[h] ? clean(row.getCell(idx[h]).value) : '');
      const id = siteKey(get('site id'));
      if (!id) return;
      const wali = get('wali site to');
      if (wali) {
        const k = wali.toLowerCase();
        const v = spelling.get(k) || {};
        v[wali] = (v[wali] || 0) + 1;
        spelling.set(k, v);
      }
      sites.set(id, {
        name: get('site name'), regional: get('regional'), nop: get('nop'),
        city: get('city'), subdistrict: get('subdistrict'),
        cls: get('site class'), wali,
      });
    });

    // Samakan beda huruf besar/kecil & spasi, pakai ejaan yang paling sering
    for (const s of sites.values()) {
      if (!s.wali) continue;
      s.wali = Object.entries(spelling.get(s.wali.toLowerCase())).sort((a, b) => b[1] - a[1])[0][0];
    }
    return sites;
  }
  throw new Error('Tidak ada sheet dengan kolom "Site ID" dan "Wali Site TO"');
}

// Rumus sama dengan Ava Final: achievement per class (0 jadi 1%), geomean, dibagi target final
function avaFinal(sites, target) {
  const byTier = new Map();
  for (const s of sites) {
    if (!s.tier) continue;
    if (!byTier.has(s.tier)) byTier.set(s.tier, {});
    const classes = byTier.get(s.tier);
    const c = classes[s.cls] || (classes[s.cls] = { pass: 0, total: 0 });
    c.total++;
    if (s.achieved) c.pass++;
  }
  return [...byTier.keys()].sort(natural).map((tier) => {
    const classes = byTier.get(tier);
    const gm = geomean(CLASSES.map((c) => (classes[c] ? classes[c].pass / classes[c].total || 0.01 : null)));
    return { tier, target, classes, geomean: gm, ava_final: gm === null ? null : Math.min(gm / target, 1) };
  });
}

/**
 * Gabungkan pemetaan wali dengan hasil Avail satu run.
 * Hitungan per tier = site lolos target / site yang punya data.
 */
function buildTree(waliRows, siteRows, targetFinal) {
  const target = targetFinal / 100;
  const data = new Map();
  for (const r of siteRows) {
    const k = siteKey(r.site_id);
    if (!data.has(k)) data.set(k, []);
    data.get(k).push(r);
  }

  const regions = new Map();
  const tiers = new Set();
  const add = (regional, wali, nop, site) => {
    let g = regions.get(regional);
    if (!g) regions.set(regional, (g = new Map()));
    const nopName = nop || '(tanpa NOP)';
    let n = g.get(nopName);
    if (!n) g.set(nopName, (n = new Map()));
    let w = n.get(wali);
    if (!w) n.set(wali, (w = { wali, sites: [] }));
    w.sites.push(site);
  };
  const push = (regional, wali, nop, base, rows) => {
    if (!rows) return add(regional, wali, nop, { ...base, nop, target: CLASS_TARGET[base.cls] ?? null, tier: null, availability: null, achieved: null });
    for (const d of rows) {
      const tier = tierLabel(d.tier);
      tiers.add(tier);
      add(regional, wali, nop, {
        ...base, nop: nop || d.networksite, cls: d.site_class || base.cls, tier,
        target: CLASS_TARGET[d.site_class || base.cls] ?? null,
        availability: d.availability, achieved: !!d.achieved,
      });
    }
  };

  const mapped = new Set();
  for (const s of waliRows) {
    const k = siteKey(s.site_id);
    mapped.add(k);
    push(s.regional || NO_REGIONAL, s.wali || NO_WALI, s.nop,
      { site_id: s.site_id, name: s.site_name, cls: normClass(s.site_class), auto: s.auto || null }, data.get(k));
  }
  for (const [k, rows] of data) {
    if (!mapped.has(k)) {
      push(NO_REGIONAL, NO_WALI, rows[0].networksite, { site_id: k, name: '', cls: '' }, rows);
    }
  }

  const count = (sites) => {
    const c = { siteCount: new Set(sites.map((s) => s.site_id)).size, noData: 0, tiers: {} };
    for (const s of sites) {
      if (!s.tier) { c.noData++; continue; }
      const t = c.tiers[s.tier] || (c.tiers[s.tier] = { pass: 0, total: 0 });
      t.total++;
      if (s.achieved) t.pass++;
    }
    return c;
  };

  const regionals = [...regions.entries()]
    .sort((a, b) => (a[0] === NO_REGIONAL) - (b[0] === NO_REGIONAL) || natural(a[0], b[0]))
    .map(([regional, g]) => {
      const nops = [...g.entries()]
        .sort((a, b) => natural(a[0], b[0]))
        .map(([nop, n]) => {
          const walis = [...n.values()]
            .sort((a, b) => a.wali.localeCompare(b.wali))
            .map((w) => ({ wali: w.wali, sites: w.sites, ...count(w.sites) }));
          const all = walis.flatMap((w) => w.sites);
          return { nop, walis, final: avaFinal(all, target), ...count(all) };
        });
      return { regional, nops, ...count(nops.flatMap((n) => n.walis.flatMap((w) => w.sites))) };
    });

  return { tiers: [...tiers].sort(natural), classes: CLASSES, regionals };
}

export { parseWali, buildTree, avaFinal, natural, NO_REGIONAL, NO_WALI };
