// Client API ENOM 3.0 (backend: server/enom3/router.js). Memakai apiFetch yang sama dengan ENOM 2.0.
import { apiFetch } from '../../lib/dbApi.js';

const get = (path) => apiFetch(`/api/enom3${path}`);

// File dikirim apa adanya (tanpa diparse di browser) karena file Availability bisa ratusan ribu baris.
const upload = (path, file) =>
  apiFetch(`/api/enom3${path}?name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });

export const getMasterStatus = () => get('/master/status');
export const getWaliStatus = () => get('/wali/status');
export const uploadMaster = (file) => upload('/master', file);
export const uploadWali = (file) => upload('/wali', file);
export const uploadEnomAvail = (file) => upload('/calculate', file);
export const getRuns = () => get('/runs');
export const getRun = (id) => get(`/runs/${id}`);
export const getRunTree = (id) => get(`/runs/${id}/wali`);
export const getWaliSites = (id, query) => get(`/runs/${id}/wali/sites?${new URLSearchParams(query)}`);
export const getPeriods = () => get('/periods');
export const getRanking = (query) => get(`/ranking?${new URLSearchParams(query)}`);
export const exportUrl = (id) => `${import.meta.env.VITE_API_URL?.replace(/\/$/, '') || ''}/api/enom3/runs/${id}/export`;
