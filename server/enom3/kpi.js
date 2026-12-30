import { readAvail, parseNum } from './parsers.js';

const CLASSES = ['Diamond', 'Platinum', 'Gold', 'Silver', 'Bronze']; // urutan geomean
const CLASS_TARGET = { Diamond: 99.4, Platinum: 99, Gold: 98.2, Silver: 97, Bronze: 95 };
const normClass = (s) => {
  const t = String(s ?? '').trim();
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : '';
};

const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

function geomean(values) {
  const v = values.filter((x) => x !== null && x !== undefined);
  if (!v.length) return null;
  return Math.exp(v.reduce((s, x) => s + Math.log(x), 0) / v.length);
}

/**
 * Hitung KPI Availability.
 *  1. Lookup tier dari master (site tidak ada di master diabaikan)
 *  2. Achieve = availability >= target per site class (Diamond 99.4, Platinum 99, Gold 98.2, Silver 97, Bronze 95)
 *  3. Pivot per regional / networksite / tier / site_class -> achievement = achieve / total
 *  4. Achievement 0 diganti 0.01 (kosong dibiarkan)
 *  5. Geomean Diamond..Bronze per NOP per Tier
 *  6. Ava Final = MIN(Geomean / TargetFinal, 1)
 */
async function calculate(filePath, originalName, masterMap, targetFinal) {
  const target = targetFinal / 100;
  const unknownClasses = new Set();
  const months = new Map(); // period -> { stats, groups, sites }; satu file boleh berisi banyak bulan
  const areas = new Map(); // site_id -> { city, subdistrict } dari kolom kabupaten & kecamatan

  for await (const r of readAvail(filePath, originalName)) {
    const siteId = String(r['site_id'] ?? '').trim();
    if (!siteId) continue;
    const period = String(r['period'] ?? '').trim();
    let month = months.get(period);
    if (!month) {
      months.set(period, (month = {
        stats: { period, totalRows: 0, matchedRows: 0, skippedNoMaster: 0, skippedNoValue: 0 },
        groups: new Map(), sites: [],
      }));
    }
    const { stats, groups, sites } = month;
    stats.totalRows++;

    const city = String(r['kabupaten'] ?? '').trim();
    const subdistrict = String(r['kecamatan'] ?? '').trim();
    if (city || subdistrict) areas.set(siteId, { city, subdistrict });

    const m = masterMap.get(siteId);
    if (!m) { stats.skippedNoMaster++; continue; }

    const ava = parseNum(r['availability (%)']);
    if (Number.isNaN(ava)) { stats.skippedNoValue++; continue; }

    const regional = String(r['regional'] ?? '').trim();
    const networksite = String(r['networksite'] ?? '').trim();
    const cls = normClass(r['site_class']);
    if (!CLASSES.includes(cls)) unknownClasses.add(cls || '(kosong)');

    stats.matchedRows++;
    const key = [regional, networksite, m.tier, cls].join('|');
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { regional, networksite, tier: m.tier, cls, total: 0, ach: 0 }));
    g.total++;
    const classTgt = CLASS_TARGET[cls];
    const achieved = classTgt !== undefined && ava >= classTgt;
    if (achieved) g.ach++;
    sites.push({ site_id: siteId, networksite, tier: m.tier, site_class: cls, availability: ava, achieved });
  }

  const list = [...months.values()]
    .sort((a, b) => natural(a.stats.period, b.stats.period))
    .map((m) => ({ stats: m.stats, sites: m.sites, ...summarize(m.groups, target) }));
  return { months: list, areas, unknownClasses: [...unknownClasses] };
}

/** Pivot dan Ava Final untuk satu bulan. */
function summarize(groups, target) {
  const pivot = [...groups.values()]
    .map((g) => {
      const achievement = g.ach / g.total;
      return {
        regional: g.regional, networksite: g.networksite, tier: g.tier, site_class: g.cls,
        total_site: g.total, achieved_site: g.ach,
        achievement,
        achievement_adj: achievement === 0 ? 0.01 : achievement,
      };
    })
    .sort((a, b) =>
      natural(a.regional, b.regional) || natural(a.networksite, b.networksite) ||
      natural(a.tier, b.tier) || natural(a.site_class, b.site_class));

  const finals = new Map();
  for (const p of pivot) {
    const key = [p.regional, p.networksite, p.tier].join('|');
    let f = finals.get(key);
    if (!f) finals.set(key, (f = { regional: p.regional, networksite: p.networksite, tier: p.tier, byClass: {} }));
    f.byClass[p.site_class] = p.achievement_adj;
  }
  const final = [...finals.values()]
    .map((f) => {
      const vals = CLASSES.map((c) => (c in f.byClass ? f.byClass[c] : null));
      const gm = geomean(vals);
      return {
        regional: f.regional, networksite: f.networksite, tier: f.tier, target,
        diamond: vals[0], platinum: vals[1], gold: vals[2], silver: vals[3], bronze: vals[4],
        geomean: gm,
        ava_final: gm === null ? null : Math.min(gm / target, 1),
      };
    })
    .sort((a, b) =>
      natural(a.regional, b.regional) || natural(a.networksite, b.networksite) || natural(a.tier, b.tier));

  return { pivot, final };
}

export { calculate, geomean, CLASSES, CLASS_TARGET };
