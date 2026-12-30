const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const monthName = (p) =>
  (/^\d{6}$/.test(p) && MONTHS[p.slice(4) - 1] ? `${MONTHS[p.slice(4) - 1]} ${p.slice(0, 4)}` : p || '-');
export const num = (v) => Number(v).toLocaleString('id-ID');
export const pct = (v) => (v === null || v === undefined ? '' : `${(v * 100).toFixed(2)}%`);
export const frac = (c) => (c ? `${c.pass}/${c.total}` : '-');
// Nilai satu class di baris Ava Final: achievement 0 dihitung 1%
export const classPct = (c) => (c ? pct(c.pass / c.total || 0.01) : '');
