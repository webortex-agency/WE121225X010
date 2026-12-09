/**
 * Central API utility — all fetch calls go through here.
 * Reads the auth token from localStorage automatically.
 */

const RAW_BASE = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
export const API_BASE = RAW_BASE || '/api';
const BASE_URL = API_BASE;

const getToken = () => {
  try {
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
    return userInfo?.token || null;
  } catch {
    return null;
  }
};

const headers = (extra = {}) => ({
  'Content-Type': 'application/json',
  ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
  ...extra,
});

const request = async (method, path, body) => {
  const opts = { method, headers: headers() };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${path}`, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Request failed');
  }
  return res.json();
};

// ── Collections ──────────────────────────────────────────────────────────────

export const submitCollection = (data) => request('POST', '/collections', data);

export const getMyCollections = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/collections/my${qs ? `?${qs}` : ''}`);
};

export const getAllCollections = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/collections${qs ? `?${qs}` : ''}`);
};

export const getCollectionsByMovie = (movie_id, params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/collections/movie/${movie_id}${qs ? `?${qs}` : ''}`);
};

export const getMovieAnalytics = (movie_id) =>
  request('GET', `/collections/movie/${movie_id}/analytics`);

export const approveCollection = (id) => request('PUT', `/collections/${id}/approve`, {});

export const rejectCollection = (id, reason) => request('PUT', `/collections/${id}/reject`, { reason });

export const getAdminStats = () => request('GET', '/collections/admin/stats');

// ── Ledger ───────────────────────────────────────────────────────────────────

export const getMyLedger = () => request('GET', '/ledger/my');

export const getLedgerByExhibitor = (exhibitor_id) =>
  request('GET', `/ledger/${exhibitor_id}`);

// ── Closing Statements ───────────────────────────────────────────────────────

export const generateStatement = (data) => request('POST', '/statements/generate', data);

export const listStatements = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/statements${qs ? `?${qs}` : ''}`);
};

export const getStatementById = (id) => request('GET', `/statements/${id}`);

export const getStatementPDFUrl = (id) => `${BASE_URL}/statements/${id}/pdf`;

// For triggering PDF download with auth
export const downloadStatementPDF = async (id, filename = 'closing-statement.pdf') => {
  const token = getToken();
  const res = await fetch(`${BASE_URL}/statements/${id}/pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to download PDF');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// ── Analytics ────────────────────────────────────────────────────────────────

export const getDashboardAnalytics = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/analytics/dashboard${qs ? `?${qs}` : ''}`);
};

export const getExportUrl = (type, params = {}) => {
  const token = getToken();
  const qs = new URLSearchParams(params).toString();
  return `${BASE_URL}/analytics/export/${type}${qs ? `?${qs}&token=${token}` : `?token=${token}`}`;
};

export const downloadCSV = async (path, filename) => {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export const exportCollectionsCSV = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return downloadCSV(`/analytics/export/collections${qs ? `?${qs}` : ''}`, `collections_${Date.now()}.csv`);
};

export const exportLedgerCSV = (exhibitor_id) =>
  downloadCSV(`/analytics/export/ledger/${exhibitor_id}`, `ledger_${exhibitor_id}_${Date.now()}.csv`);

// ── Users ────────────────────────────────────────────────────────────────────

export const getUsers = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/users${qs ? `?${qs}` : ''}`);
};

export const createUser = (data) => request('POST', '/users', data);
export const updateUser = (id, data) => request('PUT', `/users/${id}`, data);
export const toggleUserStatus = (id) => request('PUT', `/users/${id}/toggle-status`, {});
export const resetUserPassword = (id) => request('PUT', `/users/${id}/reset-password`, {});
export const getMe = () => request('GET', '/users/me');

// ── Exhibitors ───────────────────────────────────────────────────────────────

export const getExhibitorById = (id) => request('GET', `/exhibitors/${id}`);
export const getExhibitors = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/exhibitors${qs ? `?${qs}` : ''}`);
};
export const createExhibitor = (data) => request('POST', '/exhibitors', data);
export const updateExhibitor = (id, data) => request('PUT', `/exhibitors/${id}`, data);
export const deleteExhibitor = (id) => request('DELETE', `/exhibitors/${id}`);

// ── Assignments ──────────────────────────────────────────────────────────────

export const getAssignmentsByExhibitor = (exhibitor_id) =>
  request('GET', `/assignments/exhibitor/${exhibitor_id}`);

export const removeAssignment = (assignment_id) =>
  request('DELETE', `/assignments/${assignment_id}`);

// ── Auth / Movies ────────────────────────────────────────────────────────────

export const getMovies = () => request('GET', '/movies');

export const createMovie = (data) => request('POST', '/movies', data);

export const uploadPoster = async (movie_id, file) => {
  const token = getToken();
  const formData = new FormData();
  formData.append('poster', file);
  const res = await fetch(`${BASE_URL}/upload/movie/${movie_id}/poster`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Upload failed');
  }
  return res.json();
};

export const deletePoster = (movie_id) => request('DELETE', `/upload/movie/${movie_id}/poster`);

export const updateMovie = (id, data) => request('PUT', `/movies/${id}`, data);

export const deleteMovie = (id) => request('DELETE', `/movies/${id}`);

export const updateMe = (data) => request('PUT', '/users/me', data);

export const getAssignmentsByMovie = (movie_id) =>
  request('GET', `/assignments/movie/${movie_id}`);

// ── Meta ─────────────────────────────────────────────────────────────────────

export const getMeta = () => request('GET', '/meta');

// ── Per-show entries ─────────────────────────────────────────────────────────

export const submitEntry = (data) => request('POST', '/entries', data);

export const getMyEntries = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/entries/my${qs ? `?${qs}` : ''}`);
};

export const getEntryPrefill = () => request('GET', '/entries/prefill');

export const updateEntry = (id, data) => request('PUT', `/entries/${id}`, data);

export const uploadEntrySlip = async (id, file) => {
  const token = getToken();
  const formData = new FormData();
  formData.append('slip', file);
  const res = await fetch(`${BASE_URL}/entries/${id}/slip`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Slip upload failed');
  }
  return res.json();
};

export const getReviewEntries = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/entries/review${qs ? `?${qs}` : ''}`);
};

export const approveEntry = (id) => request('PUT', `/entries/${id}/approve`, {});

export const rejectEntry = (id, reason) => request('PUT', `/entries/${id}/reject`, { reason });

export const correctEntry = (id, data) => request('POST', `/entries/${id}/correct`, data);

export const getVerifiedBooks = (movie_id) => request('GET', `/entries/verified-books/${movie_id}`);

// ── Founder desk (billing meter only) ────────────────────────────────────────

export const getFounderTenants = () => request('GET', '/founder/tenants');

export const onboardDistributor = (data) => request('POST', '/founder/tenants/onboard', data);

export const resetTenantAdminPassword = (id) =>
  request('POST', `/founder/tenants/${id}/reset-admin-password`, {});

export const getFounderTrends = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/founder/trends${qs ? `?${qs}` : ''}`);
};

export const getFounderTenantUsage = (id) => request('GET', `/founder/tenants/${id}/usage`);

export const getFounderProjection = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request('GET', `/founder/projection${qs ? `?${qs}` : ''}`);
};

// ── Account ──────────────────────────────────────────────────────────────────

export const changePassword = (data) => request('PUT', '/auth/password', data);

// ── Billing ──────────────────────────────────────────────────────────────────

export const getBillingMeter = () => request('GET', '/billing/meter');

export const getBillingRecords = () => request('GET', '/billing/records');

export const closeMovieBilling = (movie_id, data = {}) =>
  request('POST', `/billing/close/${movie_id}`, data);

export const createBillingInvoice = () => request('POST', '/billing/invoice', {});

export const billingInvoicePdfUrl = (id) => `${BASE_URL}/billing/invoice/${id}/pdf`;

// ── Exhibitor OTP login ──────────────────────────────────────────────────────

export const requestExhibitorOtp = (identifier) =>
  request('POST', '/auth/otp/request', { identifier });

export const verifyExhibitorOtp = (identifier, code) =>
  request('POST', '/auth/otp/verify', { identifier, code });
