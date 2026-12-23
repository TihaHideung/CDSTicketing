import { SWFM_COLUMNS, isHandledStatus } from './constants.js';

// Tiara menulis sel kosong sebagai "-" (bukan kosong), jadi "-" dianggap tidak ada isinya.
const clean = (v) => {
  const s = String(v ?? '').trim();
  return s === '-' ? '' : s;
};

/**
 * Dari baris-baris file cek Tiara (satu tiket INAP bisa punya beberapa baris, mis. satu
 * per site), bangun:
 *  - handledMap: ticketId -> status. Sebuah tiket INAP dianggap selesai HANYA kalau SEMUA
 *    barisnya selesai (Closed / Cancelled). Kalau masih ada satu baris yang belum selesai
 *    (New, In Progress, Submitted, Site Already Up, dst), tiket tetap aktif.
 *  - infoMap: ticketId -> { rcCategory }, apa adanya dari kolom RC Category (baris pertama
 *    yang terisi), untuk enrichment RC Category ticket aktif.
 */
export function buildSwfmMaps(swfmRows) {
  const byTicket = new Map(); // ticketId -> { allHandled, status, rc }

  for (const row of swfmRows) {
    const ticketId = clean(row[SWFM_COLUMNS.TICKET_ID]);
    if (!ticketId) continue;
    const status = clean(row[SWFM_COLUMNS.TICKET_SWFM_STATUS]);
    const rc = clean(row[SWFM_COLUMNS.RC_CATEGORY]);

    let t = byTicket.get(ticketId);
    if (!t) {
      t = { allHandled: true, status: '', rc: '' };
      byTicket.set(ticketId, t);
    }
    if (isHandledStatus(status)) {
      if (!t.status) t.status = status.toUpperCase();
    } else {
      t.allHandled = false;
    }
    if (rc && !t.rc) t.rc = rc;
  }

  const handledMap = {};
  const infoMap = {};
  for (const [ticketId, t] of byTicket) {
    if (t.allHandled && t.status) handledMap[ticketId] = t.status;
    if (t.rc) infoMap[ticketId] = { rcCategory: t.rc };
  }

  return { handledMap, infoMap, totalRows: swfmRows.length };
}
