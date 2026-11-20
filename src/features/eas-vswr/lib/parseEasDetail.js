import * as XLSX from 'xlsx'
import {
  BASELINE_SKIP_REVISED,
  BUCKETS,
  DONE_RANK,
  bucketOfRank,
  nopKey,
  normalizeCategory,
  normalizeRegional,
  priorityRank,
} from './easReport.js'

// Opsi hemat memori/waktu: hanya nilai sel yang dibutuhkan (tanpa rumus, style, teks format).
const LEAN_READ = { dense: true, cellFormula: false, cellHTML: false, cellStyles: false, cellNF: false, cellText: false }

const up = (v) => (v ?? '').toString().trim().toUpperCase()

// Serial Excel / Date / teks (dd-mm-yyyy, dd/mm/yyyy, yyyy-mm-dd) -> "YYYY-MM-DD"
export function toISODate(v) {
  if (v == null || v === '') return null
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const p = (n) => String(n).padStart(2, '0')
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  }
  const s = v.toString().trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) {
    const yy = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${yy}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

// Action Needed dianggap selesai hanya kalau isinya "Done" (bukan "Not Done" / "Undone").
function isActionDone(v) {
  const t = up(v)
  if (!t || /NOT\s*DONE|UNDONE/.test(t)) return false
  return /(^|[^A-Z])DONE([^A-Z]|$)/.test(t)
}

function findHeader(rows) {
  const limit = Math.min(rows.length, 15)
  for (let r = 0; r < limit; r++) {
    const cells = (rows[r] || []).map(up)
    const idx = {
      site: cells.indexOf('SITE ID'),
      kat: cells.indexOf('KATEGORI SITE'),
      area: cells.indexOf('AREA'),
      regional: cells.indexOf('REGIONAL'),
      nop: cells.findIndex((c) => c === 'NOP' || c === 'NOP_NAME'),
      final: cells.findIndex((c) => c.startsWith('FINAL PRIORITY')),
      drev: cells.indexOf('DATE REVISI'),
      action: cells.findIndex((c) => c.startsWith('ACTION NEEDED') || (c.includes('ACTION') && c.includes('NEED'))),
    }
    if (idx.site >= 0 && idx.kat >= 0 && idx.nop >= 0 && idx.final >= 0) {
      return { headerRow: r, idx, finalHeader: (rows[r][idx.final] ?? '').toString() }
    }
  }
  return null
}

/**
 * "Upload Data Streamlit" = file EAS_Detail_Site_All (sheet "Detail Site"). Satu file ini dipakai untuk dua hal:
 *
 * 1) BASELINE (site belum validasi): semua site yang belum Done (Final Priority P1..P7), termasuk yang sudah
 *    ber-Date Revisi (lihat BASELINE_SKIP_REVISED di easReport.js). Dihitung per NOP, kategori (Extended/Quickwin), dan
 *    P1 / P2-P5 / P6 / P7. Kalau site yang sama punya beberapa baris (mis. P2 lalu P7) atau isi sel gabungan
 *    ("P2+P7"), yang DEPAN yang dipakai (P2).
 *    Total site per NOP & kategori = semua site Area 1 di file (Done + terbuka).
 *
 * 2) ACH VALIDASI: site yang Date Revisi-nya = `revisiDateISO` (SAMA dengan tanggal upload terpilih, bukan H-1)
 *    DAN kolom Action Needed-nya = "Done" dikembalikan di `revisedDone`. Final Priority di file ini tidak
 *    dipakai karena sudah berubah jadi Done; prioritas awalnya dicari di data upload sebelumnya
 *    (computeAch di easReport.js).
 *
 * Daftar Site ID yang masih terbuka (belum Done, termasuk yang sudah ber-Date Revisi) ikut dikembalikan
 * (`sites`) dan disimpan, karena upload berikutnya memakainya untuk tahu prioritas awal site yang berubah
 * ke Done. Daftar ini sengaja lebih lengkap dari baseline supaya prioritas site yang ber-Date Revisi pun
 * tetap bisa dicari.
 *
 * Site ID DUPLIKAT dihapus: satu site (Site ID + kategori) dihitung sekali (`stats.sites` = jumlah site unik,
 * `stats.duplicates` = baris ganda yang dibuang). Prioritas diambil dari baris pertama (paling depan), dan
 * Date Revisi dari baris mana pun yang terisi.
 *
 * @param buffer ArrayBuffer isi file .xlsx
 * @param revisiDateISO tanggal Date Revisi yang dihitung sebagai Ach (= tanggal upload), format YYYY-MM-DD
 * @param priorityIndex peta prioritas terakhir sebelum Done dari upload sebelumnya (buildPriorityIndex), dipakai untuk
 *    site yang di file sudah Done tapi Date Revisi-nya lebih baru dari tanggal upload (tetap baseline, prioritas lama)
 */
export function parseEasDetail(buffer, { areaLabel = 'Area 1', revisiDateISO = null, priorityIndex = null } = {}) {
  const names = XLSX.read(buffer, { type: 'array', bookSheets: true }).SheetNames
  const sheetName =
    names.find((n) => up(n) === 'DETAIL SITE') || names.find((n) => up(n).includes('DETAIL')) || names[0]
  const wb = XLSX.read(buffer, { type: 'array', sheets: [sheetName], ...LEAN_READ })
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: null })

  const found = findHeader(rows)
  if (!found) {
    throw new Error(
      'File Upload Data Streamlit tidak dikenali: kolom Site ID, Kategori Site, NOP, dan Final Priority tidak ditemukan di sheet "Detail Site".'
    )
  }
  const { headerRow, idx, finalHeader } = found
  if (idx.drev < 0) {
    throw new Error('Kolom "Date Revisi" tidak ditemukan di sheet "Detail Site" (dibutuhkan untuk Ach Validasi dan Baseline).')
  }
  if (idx.action < 0) {
    throw new Error('Kolom "Action Needed" tidak ditemukan di sheet "Detail Site" (dibutuhkan untuk Ach Validasi).')
  }
  const wantedArea = up(areaLabel)

  const sites = new Map() // `${siteId}|${cat}` -> { rank, nop, regional, cat, date }
  const revisions = new Map() // `${siteId}|${cat}` -> Date Revisi (YYYY-MM-DD), dari baris mana pun yang terisi
  const doneDates = new Map() // `${siteId}|${cat}` -> [tanggal Date Revisi dari baris ber-Action Needed Done]
  const revisedPendingKeys = new Set() // Date Revisi = tanggal upload tetapi Action Needed belum Done
  let unknown = 0
  let duplicates = 0 // baris ganda (Site ID + kategori sama) yang dibuang
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r]
    if (!row) continue
    const siteId = up(row[idx.site])
    if (!siteId) continue
    if (idx.area >= 0 && up(row[idx.area]) !== wantedArea) continue
    const cat = normalizeCategory(row[idx.kat])
    const nop = nopKey(row[idx.nop])
    if (!cat || !nop) continue
    const key = `${siteId}|${cat}`
    const date = toISODate(row[idx.drev])
    if (date && !revisions.has(key)) revisions.set(key, date)
    if (date) {
      if (isActionDone(row[idx.action])) {
        const list = doneDates.get(key)
        if (list) list.push(date)
        else doneDates.set(key, [date])
      } else if (revisiDateISO && date === revisiDateISO) {
        revisedPendingKeys.add(key)
      }
    }
    const rank = priorityRank(row[idx.final])
    if (rank == null) {
      unknown += 1 // Final Priority kosong / tidak dikenal: tidak dihitung sebagai site
      continue
    }
    // Site yang sama bisa muncul di beberapa baris (mis. baris "P2" lalu baris "P7"): baris yang DEPAN yang dipakai.
    if (!sites.has(key)) {
      sites.set(key, { siteId, rank, nop, cat, regional: idx.regional >= 0 ? normalizeRegional(row[idx.regional]) : '' })
    } else {
      duplicates += 1 // Site ID duplikat dibuang, hanya baris pertama yang dihitung
    }
  }
  if (!sites.size) throw new Error('Tidak ada site Area 1 yang valid di file Upload Data Streamlit.')

  const byNop = new Map()
  const openSites = {} // disimpan: { [nopKey]: { nop, regional, extended: { "1": [ids] }, quickwin } }
  let open = 0
  let revisedOpen = 0 // belum Done tapi sudah ber-Date Revisi: tidak masuk baseline (hanya kalau BASELINE_SKIP_REVISED)
  let futureDone = 0 // sudah Done di file tapi Date Revisi > tanggal upload: tetap baseline dengan prioritas lama
  let futureDoneUnresolved = 0 // ... tapi prioritas lamanya tidak ditemukan di upload sebelumnya (tidak bisa dihitung)
  for (const s of sites.values()) {
    s.date = revisions.get(`${s.siteId}|${s.cat}`) || null
    if (!byNop.has(s.nop)) {
      byNop.set(s.nop, {
        nop: s.nop,
        regional: s.regional,
        extended: { total: 0, notDone: Object.fromEntries(BUCKETS.map((b) => [b, 0])) },
        quickwin: { total: 0, notDone: Object.fromEntries(BUCKETS.map((b) => [b, 0])) },
      })
    }
    const n = byNop.get(s.nop)
    if (!n.regional && s.regional) n.regional = s.regional
    n[s.cat].total += 1
    // Done di file, tetapi Date Revisi-nya setelah tanggal upload terpilih: pada tanggal itu site ini belum Done.
    // Prioritas tidak diperbarui, pakai yang terakhir sebelum site ini jadi Done.
    if (s.rank === DONE_RANK && revisiDateISO && s.date && s.date > revisiDateISO) {
      const hit = priorityIndex?.get(`${s.siteId}|${s.cat}`)
      const bucket = hit && bucketOfRank(hit.rank)
      if (!bucket) {
        futureDoneUnresolved += 1
        continue
      }
      futureDone += 1
      n[s.cat].notDone[bucket] += 1
      open += 1
      const o = (openSites[s.nop] ||= { nop: s.nop, regional: n.regional, extended: {}, quickwin: {} })
      ;(o[s.cat][hit.rank] ||= []).push(s.siteId)
      continue
    }
    if (s.rank !== DONE_RANK) {
      const bucket = bucketOfRank(s.rank)
      if (!bucket) continue
      // Semua site terbuka disimpan untuk pencarian prioritas awal di upload berikutnya
      // (termasuk yang sudah ber-Date Revisi), tapi hanya yang belum ber-Date Revisi masuk hitungan baseline.
      const o = (openSites[s.nop] ||= { nop: s.nop, regional: n.regional, extended: {}, quickwin: {} })
      ;(o[s.cat][s.rank] ||= []).push(s.siteId)
      if (BASELINE_SKIP_REVISED && s.date) {
        revisedOpen += 1
        continue
      }
      n[s.cat].notDone[bucket] += 1
      open += 1
    }
  }

  // Ach Validasi: site ber-Date Revisi = tanggal upload DAN Action Needed = Done.
  const revisedDone = []
  const dateCounts = {}
  for (const [key, dates] of doneDates) {
    const s = sites.get(key)
    if (!s) continue
    for (const d of new Set(dates)) dateCounts[d] = (dateCounts[d] || 0) + 1
    if (revisiDateISO && dates.includes(revisiDateISO)) revisedDone.push({ site: s.siteId, cat: s.cat })
  }
  let revisedPending = 0
  for (const key of revisedPendingKeys) {
    if (sites.has(key) && !(revisiDateISO && doneDates.get(key)?.includes(revisiDateISO))) revisedPending += 1
  }

  const label = finalHeader.match(/per\s+(.+?)\)?\s*$/i)?.[1]?.replace(/\)$/, '') || ''
  return {
    nops: [...byNop.values()],
    sites: openSites,
    revisedDone, // [{ site, cat }] -> masuk computeAch()
    revisedTotal: revisedDone.length,
    futureDone,
    futureDoneUnresolved,
    revisedPending, // Date Revisi = tanggal upload tapi Action Needed belum Done (tidak dihitung Ach)
    // beberapa tanggal Date Revisi (Action Needed Done) terakhir di file, untuk petunjuk kalau tanggal upload kosong
    availableDates: Object.keys(dateCounts)
      .sort()
      .slice(-4)
      .map((dateISO) => ({ dateISO, count: dateCounts[dateISO] })),
    snapshotLabel: label, // mis. "20-11-2026 09:50"
    stats: { sites: sites.size, open, done: sites.size - open, unknown, revisedOpen, duplicates, futureDone, futureDoneUnresolved },
  }
}
