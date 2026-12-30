import { geomean, CLASSES } from './kpi.js';
import { avaFinal, natural, NO_REGIONAL, NO_WALI } from './wali.js';

/** Kumpulkan site satu bulan per Regional, NOP, atau Wali Site (tanpa yang belum punya wali). */
function groupSites(tree, level, filters = {}) {
  const groups = new Map();
  for (const r of tree.regionals) {
    if (r.regional === NO_REGIONAL) continue;
    if (filters.regional && r.regional !== filters.regional) continue;
    for (const n of r.nops) {
      if (filters.nop && n.nop !== filters.nop) continue;
      for (const w of n.walis) {
        if (w.wali === NO_WALI) continue;
        const key = level === 'regional' ? r.regional
          : level === 'nop' ? n.nop : `${r.regional}|${n.nop}|${w.wali}`;
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            name: level === 'regional' ? r.regional : level === 'nop' ? n.nop : w.wali,
            regional: r.regional,
            nop: n.nop,
            sites: [],
          });
        }
        groups.get(key).sites.push(...w.sites);
      }
    }
  }
  return groups;
}

/**
 * months: [{ period, tree, target }]
 * Nilai bulan = geomean Ava Final semua tier.
 * Skor = geomean nilai bulan yang punya data.
 */
function buildRanking(months, level, filters = {}) {
  const regionals = new Set();
  const nops = new Set();
  for (const m of months) {
    for (const r of m.tree.regionals) {
      if (r.regional === NO_REGIONAL) continue;
      regionals.add(r.regional);
      if (filters.regional && r.regional !== filters.regional) continue;
      for (const n of r.nops) nops.add(n.nop);
    }
  }

  const rows = new Map();
  months.forEach((m, i) => {
    for (const group of groupSites(m.tree, level, filters).values()) {
      const final = avaFinal(group.sites, m.target);
      const value = geomean(final.map((f) => f.ava_final));
      if (value === null) continue;
      let row = rows.get(group.key);
      if (!row) {
        rows.set(group.key, (row = {
          name: group.name,
          regional: group.regional,
          nop: group.nop,
          values: months.map(() => null),
          final: [],
        }));
      }
      row.values[i] = value;
      if (months.length === 1) row.final = final;
    }
  });

  const list = [...rows.values()]
    .map((r) => ({ ...r, score: geomean(r.values) }))
    .sort((a, b) => b.score - a.score || natural(a.name, b.name))
    .map((r, i) => ({ rank: i + 1, ...r }));

  return {
    periods: months.map((m) => m.period),
    classes: CLASSES,
    level,
    filters: { regionals: [...regionals].sort(natural), nops: [...nops].sort(natural) },
    rows: list,
  };
}

export { buildRanking };
