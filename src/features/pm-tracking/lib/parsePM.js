import * as XLSX from 'xlsx'
import { UNMAPPED_REGIONAL, nopFromTo, regionalFromNop, toFromRole } from './orgMap.js'

// Format file PM yang didukung: export Tiara. Kolom khas: "Ticket : Ticket Number",
// "Status : Code", "Site ID". Tidak ada kolom Regional; Genset punya "NOP : Name",
// Site hanya punya "Role : Role Name" (FME-TINFRA:<TO>). Regional, NOP, dan Status
// baku diturunkan lalu ditambahkan sebagai tiga kolom di ujung kanan, supaya
// perhitungan summary, riwayat, dan rumus di file export tetap seperti sebelumnya.

const TIARA_REQUIRED = ['ticket : ticket number', 'status : code', 'site id']

const norm = (v) => (v ?? '').toString().trim().toLowerCase()
const kindName = (kind) => (kind === 'site' ? 'Site' : 'Genset')

// Status Tiara -> penulisan baku yang dipakai metrics dan rumus COUNTIFS di export.
// Status di luar daftar ini hanya dirapikan (huruf besar, "_" jadi spasi) dan, bila
// tidak dikenali metrics, muncul di peringatan "status tidak dikenali".
const STATUS_ALIAS = {
  'IN PROGRESS': 'IN PROGRESS',
  TAKEOUT: 'TAKE OUT',
  // Data sudah di-submit teknisi dari lapangan dan sedang menunggu sinkronisasi,
  // jadi dihitung sebagai Submit.
  'SYNC DATA': 'SUBMITTED',
  'WAITING APPROVAL AMNESTY': 'WAITING APPROVAL AMESTY',
  // Permintaan take out dihitung sebagai Take Out (keluar dari Scope).
  'REQUEST TAKEOUT': 'TAKE OUT',
}

export function normalizeStatus(raw) {
  const s = (raw ?? '').toString().trim().toUpperCase().replace(/[_\s]+/g, ' ')
  return STATUS_ALIAS[s] || s
}

function findSheet(workbook) {
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    if (!sheet) continue
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null })
    if (!rows.length) continue
    const header = rows[0].map(norm)
    if (TIARA_REQUIRED.every((c) => header.includes(c))) return { name, rows }
  }
  return null
}

// ---------- format Tiara ----------

// Jenis file dilihat dari awalan nomor tiket: PMS... = Site, PMG... = Genset.
function detectTiaraKind(rows, iTicket) {
  let site = 0
  let genset = 0
  for (const r of rows) {
    const t = (r[iTicket] ?? '').toString().trim().toUpperCase()
    if (t.startsWith('PMS')) site++
    else if (t.startsWith('PMG')) genset++
  }
  if (site === 0 && genset === 0) return null
  return genset > site ? 'genset' : 'site'
}

// Kolom Tiara yang tidak dipakai perhitungan dan tidak berguna di sheet MS / MG
// (isinya konstan atau sangat panjang). Dibuang supaya data yang disimpan ke database
// tidak membengkak: satu record bisa mendekati 1 MB dan melewati max_allowed_packet
// MySQL / MariaDB bawaan, yang membuat koneksi diputus (ECONNRESET).
const TIARA_DROP = new Set(
  [
    'No',
    'Company : Company Name',
    'Maintenance Type : Name',
    'Maintenance Interval : Name',
    'Forms : Code',
    'Ticket : Ref Number 2',
    'Schedule Created Time',
    'Schedule Creator : Name',
    'Assignee : Username',
    'Approver : Name',
    'Verification Start Time',
    'Verification End Time',
    'Verification Duration (seconds)',
  ].map(norm)
)

function parseTiara(found, kind) {
  const header = found.rows[0].map((c) => (c ?? '').toString().trim())
  const lower = header.map(norm)
  const iTicket = lower.indexOf('ticket : ticket number')
  const iStatus = lower.indexOf('status : code')
  const iNop = lower.indexOf('nop : name')
  const iRole = lower.indexOf('role : role name')
  const iTo = lower.indexOf('to : name')

  const body = found.rows.slice(1).filter((r) => r && (r[iTicket] ?? '').toString().trim() !== '')

  const detected = detectTiaraKind(body, iTicket)
  if (detected && detected !== kind) {
    throw new Error(
      `File yang diupload di slot PM ${kindName(kind)} tampaknya file PM ${kindName(detected)}. Silakan tukar slotnya.`
    )
  }
  if (kind === 'site' && iRole < 0) {
    throw new Error('File PM Site Tiara tidak punya kolom "Role : Role Name", jadi NOP tidak bisa ditentukan.')
  }
  if (kind === 'genset' && iNop < 0 && iRole < 0 && iTo < 0) {
    throw new Error('File PM Genset Tiara tidak punya kolom "NOP : Name" maupun "Role : Role Name".')
  }

  const keep = header.map((_, i) => i).filter((i) => !TIARA_DROP.has(lower[i]))
  const columns = [...keep.map((i) => header[i]), 'Regional', 'NOP', 'Status']
  const unmapped = new Map() // nama TO / NOP yang belum ada di orgMap -> jumlah tiket

  const rows = body.map((src) => {
    const row = keep.map((i) => (src[i] === undefined ? null : src[i]))

    // NOP: Genset sudah membawa NOP sendiri; Site diturunkan dari TO di kolom Role.
    let nop = iNop >= 0 ? (src[iNop] ?? '').toString().trim().replace(/\s+/g, ' ').toUpperCase() : ''
    if (nop === '-') nop = ''
    let toName = ''
    if (!nop) {
      toName = iTo >= 0 && src[iTo] && src[iTo] !== '-' ? toFromRole(src[iTo]) : toFromRole(src[iRole])
      nop = nopFromTo(toName) || ''
    }

    let regional = nop ? regionalFromNop(nop) : null
    if (!regional) {
      const label = nop || (toName ? `TO ${toName}` : '(TO / NOP kosong)')
      unmapped.set(label, (unmapped.get(label) || 0) + 1)
      regional = UNMAPPED_REGIONAL
      nop = label.toUpperCase()
    }

    row.push(regional, nop, normalizeStatus(src[iStatus]))
    return row
  })

  const warnings = []
  if (unmapped.size) {
    const list = [...unmapped].map(([n, c]) => `${n} (${c} tiket)`).join(', ')
    warnings.push(
      `PM ${kindName(kind)}: ${list} belum ada di peta TO / NOP / Regional, jadi dikelompokkan ke "${UNMAPPED_REGIONAL}". Tambahkan di src/features/pm-tracking/lib/orgMap.js.`
    )
  }
  return { sheetName: found.name, columns, rows, warnings }
}

/**
 * Membaca file PM Tiara (Site atau Genset). Mengembalikan data mentah
 * { columns: [...], rows: [[...]] } supaya ringkas saat disimpan ke database dan bisa
 * ditulis ulang apa adanya ke sheet MS / MG saat export. Hasilnya selalu punya kolom
 * Regional, NOP, dan Status yang dipakai perhitungan.
 *
 * Tanggal dibiarkan seperti di file (teks) supaya tidak ada pergeseran zona waktu.
 */
export function parsePM(workbook, kind) {
  const found = findSheet(workbook)
  if (!found) {
    throw new Error(
      `File PM ${kindName(kind)} tidak dikenali: tidak ada sheet dengan kolom Ticket : Ticket Number, Status : Code, dan Site ID (export Tiara).`
    )
  }

  const parsed = parseTiara(found, kind)
  if (!parsed.rows.length) throw new Error(`File PM ${kindName(kind)} tidak berisi baris data.`)

  return { ...parsed, rowCount: parsed.rows.length }
}
