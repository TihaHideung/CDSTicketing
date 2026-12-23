// Peta organisasi Area 1: TO (Team Operation) -> NOP -> Regional.
//
// File PM dari Tiara tidak punya kolom Regional, dan file PM Site-nya juga tidak punya
// kolom NOP; yang ada hanya nama TO di kolom "Role : Role Name" (FME-TINFRA:<TO>).
// Peta ini diturunkan dari file SWFM lama (kolom Cluster, NOP, Regional) dan sudah
// dicek konsisten: setiap TO hanya masuk ke satu NOP, setiap NOP hanya ke satu Regional.
//
// Kalau ada TO atau NOP baru, cukup tambahkan barisnya di sini.
// Penulisan Regional dan NOP sengaja sama persis dengan file SWFM lama supaya riwayat
// dan perbandingan antar tanggal tetap nyambung.

export const TO_TO_NOP = {
  'BANDA ACEH': 'NOP BANDA ACEH',
  'BANDAR LAMPUNG': 'NOP LAMPUNG',
  'BATAM KARIMUN': 'NOP BATAM',
  BINJAI: 'NOP BINJAI',
  BIREUN: 'NOP BANDA ACEH',
  BUKITTINGGI: 'NOP BUKITTINGGI',
  'BUMI RAFLESIA': 'NOP BENGKULU',
  DUMAI: 'NOP DUMAI',
  'JAMBI BARAT': 'NOP JAMBI',
  'JAMBI INNER': 'NOP JAMBI',
  KABANJAHE: 'NOP PEMATANG SIANTAR',
  KISARAN: 'NOP RANTAU PRAPAT',
  'LAMPUNG OUTER': 'NOP LAMPUNG',
  LANGSA: 'NOP BINJAI',
  LHOKSEUMAWE: 'NOP BINJAI',
  'LUBUK PAKAM': 'NOP MEDAN',
  'MEDAN INNER - OUTER': 'NOP MEDAN',
  'MEULABOH - SINGKIL': 'NOP BANDA ACEH',
  'MUARA ENIM': 'NOP PALEMBANG',
  'MUSI BANYUASIN': 'NOP PALEMBANG',
  'MUSI RAWAS': 'NOP BENGKULU',
  'OGAN KOMERING': 'NOP PALEMBANG',
  PADANG: 'NOP PADANG',
  'PADANG SIDEMPUAN': 'NOP PADANG SIDEMPUAN',
  PALEMBANG: 'NOP PALEMBANG',
  'PANGKAL PINANG INNER': 'NOP PANGKAL PINANG',
  'PANGKAL PINANG OUTER': 'NOP PANGKAL PINANG',
  PEKANBARU: 'NOP PEKANBARU',
  'PEMATANG SIANTAR': 'NOP PEMATANG SIANTAR',
  'RANTAU PRAPAT': 'NOP RANTAU PRAPAT',
  ROHUL: 'NOP DUMAI',
  'SIBOLGA - NIAS': 'NOP PADANG SIDEMPUAN',
  SOLOK: 'NOP PADANG',
  TAKENGON: 'NOP BANDA ACEH',
  'TANJUNG PINANG': 'NOP BATAM',
  TEMBILAHAN: 'NOP PEKANBARU',
}

export const NOP_TO_REGIONAL = {
  'NOP BANDA ACEH': 'R01_Sumbagut',
  'NOP BINJAI': 'R01_Sumbagut',
  'NOP MEDAN': 'R01_Sumbagut',
  'NOP PADANG SIDEMPUAN': 'R01_Sumbagut',
  'NOP PEMATANG SIANTAR': 'R01_Sumbagut',
  'NOP RANTAU PRAPAT': 'R01_Sumbagut',
  'NOP BENGKULU': 'R02_Sumbagsel',
  'NOP JAMBI': 'R02_Sumbagsel',
  'NOP LAMPUNG': 'R02_Sumbagsel',
  'NOP PALEMBANG': 'R02_Sumbagsel',
  'NOP PANGKAL PINANG': 'R02_Sumbagsel',
  'NOP BATAM': 'R10_Sumbagteng',
  'NOP BUKITTINGGI': 'R10_Sumbagteng',
  'NOP DUMAI': 'R10_Sumbagteng',
  'NOP PADANG': 'R10_Sumbagteng',
  'NOP PEKANBARU': 'R10_Sumbagteng',
}

// Regional cadangan untuk baris yang NOP / TO-nya belum ada di peta di atas.
export const UNMAPPED_REGIONAL = 'R99_Belum Terpetakan'

const key = (v) => (v ?? '').toString().trim().replace(/\s+/g, ' ').toUpperCase()

/** "FME-TINFRA:ROHUL" -> "ROHUL" */
export function toFromRole(role) {
  const s = (role ?? '').toString()
  const i = s.indexOf(':')
  return key(i >= 0 ? s.slice(i + 1) : s)
}

/** Nama NOP baku dari nama TO, atau null kalau TO belum dikenal. */
export const nopFromTo = (to) => TO_TO_NOP[key(to)] || null

/** Nama Regional baku dari nama NOP, atau null kalau NOP belum dikenal. */
export const regionalFromNop = (nop) => NOP_TO_REGIONAL[key(nop)] || null
