/**
 * Site master yang belum punya Wali Site dibagikan berdasarkan Subdistrict, lalu Kota.
 * Urutan pencocokan:
 *   1. City + Subdistrict (kalau master punya kolom City)
 *   2. NOP + Subdistrict
 *   3. Subdistrict saja, hanya kalau subdistrict itu cuma ada di satu NOP
 *   4. City yang sama (wali dari NOP yang sama didahulukan)
 * Kalau satu area dipegang beberapa wali, dipilih wali dengan site terbanyak di situ.
 */
const bare = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Nilai yang paling sering muncul; kalau seri, urut abjad
function most(list, key) {
  const n = new Map();
  for (const x of list) n.set(key(x), (n.get(key(x)) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
}

function assignBySubdistrict(waliRows, masterRows) {
  const byCity = new Map();
  const byNop = new Map();
  const bySub = new Map();
  const cities = new Map();
  const put = (map, key, row) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  };
  for (const w of waliRows) {
    const s = bare(w.subdistrict);
    if (!w.wali) continue;
    if (bare(w.city)) put(cities, bare(w.city), w);
    if (!s) continue;
    if (bare(w.city)) put(byCity, `${bare(w.city)}|${s}`, w);
    put(byNop, `${bare(w.nop)}|${s}`, w);
    put(bySub, s, w);
  }

  const listed = new Map(waliRows.map((w) => [w.site_id.toUpperCase(), w]));
  const added = new Map();
  for (const m of masterRows) {
    const id = m.site_id.toUpperCase();
    const own = listed.get(id);
    if (own && own.wali) continue;
    const s = bare(m.subdistrict || own?.subdistrict);
    const city = bare(m.city || own?.city);
    const nop = bare(m.nop || own?.nop);
    let found;
    let via = 'Subdistrict';
    if (s) {
      found = byCity.get(`${city}|${s}`) || byNop.get(`${nop}|${s}`);
      const all = bySub.get(s);
      if (!found && all && new Set(all.map((w) => bare(w.nop))).size === 1) found = all;
    }
    if (!found && cities.has(city)) {
      const all = cities.get(city);
      const sameNop = all.filter((w) => bare(w.nop) === nop);
      found = sameNop.length ? sameNop : all;
      via = 'Kota';
    }
    if (!found) continue;
    const wali = most(found, (w) => w.wali);
    const mine = found.filter((w) => w.wali === wali);
    added.set(id, {
      site_id: own?.site_id || m.site_id,
      site_name: own?.site_name || m.site_name || '',
      regional: most(mine, (w) => w.regional),
      nop: most(mine, (w) => w.nop),
      site_class: own?.site_class || m.site_class,
      wali,
      auto: via,
    });
  }
  return [...waliRows.filter((w) => !added.has(w.site_id.toUpperCase())), ...added.values()];
}

export { assignBySubdistrict };
