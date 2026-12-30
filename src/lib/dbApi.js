// Client API ke backend CDS Monitoring (Express + MySQL). Menggantikan penyimpanan
// IndexedDB versi sebelumnya supaya data benar-benar tersimpan kumulatif di database
// (bisa diakses lintas browser/komputer, bukan cuma di browser tempat upload).
//
// Untuk production, frontend dan backend dipakai di domain yang sama; request API
// menggunakan path relative /api agar tidak hardcode localhost atau domain API lain.

const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || '';

export async function apiFetch(path, options) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Gagal memanggil ${path} (status ${res.status}). Pastikan backend berjalan dan route /api tersedia.`);
  }
  return res.json();
}

export async function getActiveTickets() {
  return apiFetch('/api/active-tickets');
}

/**
 * Kirim baris ticket hasil cleaning+matching untuk diupsert. Server yang menentukan
 * apakah field rc/rcSub/detail/actionPlan perlu dipertahankan (kalau ticket-nya sudah
 * pernah ada & sudah diisi petugas sebelumnya).
 */
export async function upsertActiveTickets(rows, uploadDate = null, historicalOnly = false, deviceUploadedAt = null) {
  return apiFetch('/api/active-tickets/upsert', {
    method: 'POST',
    // historicalOnly: upload tanggal pilihan -> hanya riwayat & trend, data aktif tidak disentuh.
    body: JSON.stringify({ rows, uploadDate, historicalOnly, deviceUploadedAt }),
  });
}

export async function updateTicketFields(ticketKey, fields) {
  return apiFetch(`/api/active-tickets/${encodeURIComponent(ticketKey)}`, {
    method: 'PATCH',
    body: JSON.stringify(fields),
  });
}

/**
 * Gabungkan hasil parsing SWFM Check ke database kumulatif. Server otomatis mem-purge
 * ticket aktif (di regional manapun) yang ticket_id-nya match dengan status yang sudah
 * ditangani.
 */
export async function mergeSwfm(handledMap, infoMap) {
  return apiFetch('/api/swfm/merge', { method: 'POST', body: JSON.stringify({ handledMap, infoMap }) });
}

export async function getSwfmHandledMap() {
  return apiFetch('/api/swfm/handled');
}

export async function getSwfmInfoMap() {
  return apiFetch('/api/swfm/info');
}

export async function getDailyTrendLog() {
  return apiFetch('/api/daily-trend');
}

export async function getArchiveHistory(from, to) {
  const query = new URLSearchParams({ from, to });
  return apiFetch(`/api/archive-history?${query.toString()}`);
}

export async function getLatestInapUpload() {
  return apiFetch('/api/archive-history/latest-upload');
}

export async function upsertDailyTrendEntry(entry) {
  return apiFetch('/api/daily-trend', { method: 'POST', body: JSON.stringify(entry) });
}

export async function importSiteMaster(rows) {
  return apiFetch('/api/site-master/import', { method: 'POST', body: JSON.stringify({ rows }) });
}

export async function lookupSiteMaster(siteIds) {
  return apiFetch('/api/site-master/lookup', { method: 'POST', body: JSON.stringify({ siteIds }) });
}

export async function getSiteMasterCount() {
  return apiFetch('/api/site-master/count');
}

export async function getEasVswrHistory() {
  return apiFetch('/api/eas-vswr/history');
}

export async function saveEasVswrRecord(record) {
  return apiFetch(`/api/eas-vswr/history/${encodeURIComponent(record.dateISO)}`, {
    method: 'PUT',
    body: JSON.stringify(record),
  });
}

export async function getPmTrackingHistory() {
  return apiFetch('/api/pm-tracking/history');
}

export async function savePmTrackingRecord(record) {
  return apiFetch(`/api/pm-tracking/history/${encodeURIComponent(record.dateISO)}`, {
    method: 'PUT',
    body: JSON.stringify(record),
  });
}

// Simpan data NOIM untuk satu tanggal. Data di tanggal yang sama diganti, tanggal lain aman.
export async function replaceNoim(rows, snapshotDate) {
  return apiFetch('/api/noim/replace', { method: 'POST', body: JSON.stringify({ rows, snapshotDate }) });
}

// Data NOIM satu tanggal; tanpa `date` = tanggal terbaru yang tersimpan.
export async function getNoim(date = null) {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiFetch(`/api/noim${query}`);
}

// Daftar tanggal NOIM yang tersimpan: [{ date, count, uploadedAt }], terbaru dulu.
export async function getNoimDates() {
  return apiFetch('/api/noim/dates');
}

// Bahan trend Site Down per tanggal: [{ date, noim: [...], inap: [...] }] (hanya tanggal yang punya data NOIM).
export async function getSiteDownDailySets() {
  return apiFetch('/api/site-down/daily-sets');
}

// Availability RAN mingguan: [{ period: 202641, regional: 'Sumbagut', availability, outageSec, denumSec }].
export async function saveAvailability(rows) {
  return apiFetch('/api/availability/replace', { method: 'POST', body: JSON.stringify({ rows }) });
}

export async function getAvailability() {
  return apiFetch('/api/availability');
}

// Kategori KPI bulanan per NOP: [{ kpiType: 'SON_L1' | 'SOMSA_L0', period: 202601, regional: 'R01', nop, category }].
// saveKpi menimpa (kpiType, period, nop) yang sama karena nilai bulan lalu bisa direvisi.
export async function saveKpi(rows) {
  return apiFetch('/api/kpi/replace', { method: 'POST', body: JSON.stringify({ rows }) });
}

export async function getKpi() {
  return apiFetch('/api/kpi');
}

// Pasangan NOP -> Regional yang unik dari Master Site (dipakai untuk menentukan regional baris KPI).
export async function getSiteMasterNops() {
  return apiFetch('/api/site-master/nops');
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
