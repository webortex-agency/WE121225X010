/**
 * Central API utility — all fetch calls go through here.
 * Access tokens are short-lived; refresh tokens rotate and are stored alongside
 * the session so a 401 can be recovered without dropping the user's work.
 */

const RAW_BASE = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
export const API_BASE = RAW_BASE || '/api';
const BASE_URL = API_BASE;

const readStoredAuth = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo') || 'null');
  } catch {
    return null;
  }
};

const getToken = () => readStoredAuth()?.token || null;
const getRefreshToken = () => readStoredAuth()?.refresh_token || null;

const storeAuth = (data) => {
  const next = {
    token: data.token,
    refresh_token: data.refresh_token,
    user: data.user,
  };
  if (!next.token || !next.user) return null;
  localStorage.setItem('userInfo', JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('medms:auth-updated', { detail: next }));
  return next;
};

export const clearStoredAuth = () => {
  localStorage.removeItem('userInfo');
  window.dispatchEvent(new Event('medms:auth-expired'));
};

let refreshPromise = null;

const refreshAccessToken = async () => {
  if (refreshPromise) return refreshPromise;
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearStoredAuth();
    return null;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token) {
        clearStoredAuth();
        return null;
      }
      return storeAuth(data);
    } catch {
      clearStoredAuth();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

const headers = (extra = {}, token = getToken()) => ({
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  ...extra,
});

const noRefreshPaths = ['/auth/login', '/auth/otp/', '/auth/mfa/verify', '/auth/refresh'];

const request = async (method, path, body, options = {}) => {
  const build = () => {
    const opts = { method, headers: headers({}, options.token || getToken()) };
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(`${BASE_URL}${path}`, opts);
  };

  let res = await build();
  const canRefresh = !options.token && !noRefreshPaths.some((prefix) => path.startsWith(prefix));
  if (res.status === 401 && canRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await build();
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Request failed');
  }
  return res.json();
};

export const authFetch = async (path, options = {}, retry = true) => {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401 && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return authFetch(path, options, false);
  }
  return res;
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
  const res = await authFetch(`/statements/${id}/pdf`);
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
  const res = await authFetch(path);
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

export const getMyAssignments = () => request('GET', '/assignments/mine');

export const getScheduleRange = (start_date, end_date) =>
  request('GET', `/schedules?start_date=${encodeURIComponent(start_date)}&end_date=${encodeURIComponent(end_date)}`);

export const saveScheduleWeek = (data) => request('PUT', '/schedules/week', data);

export const removeAssignment = (assignment_id) =>
  request('DELETE', `/assignments/${assignment_id}`);

// ── Auth / Movies ────────────────────────────────────────────────────────────

export const getMovies = () => request('GET', '/movies');

export const createMovie = (data) => request('POST', '/movies', data);

export const uploadPoster = async (movie_id, file) => {
  const formData = new FormData();
  formData.append('poster', file);
  const res = await authFetch(`/upload/movie/${movie_id}/poster`, {
    method: 'POST',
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

export const startMfaSetup = (setupToken) =>
  request('POST', '/auth/mfa/setup', {}, { token: setupToken });

export const enableMfa = (setupToken, code) =>
  request('POST', '/auth/mfa/enable', { code }, { token: setupToken });

export const verifyMfaChallenge = ({ challengeToken, code, recoveryCode }) =>
  request('POST', '/auth/mfa/verify', {
    challenge_token: challengeToken,
    ...(recoveryCode ? { recovery_code: recoveryCode } : { code }),
  });

export const logoutSession = async () => {
  const refreshToken = getRefreshToken();
  try {
    await request('POST', '/auth/logout', { refresh_token: refreshToken });
  } catch {
    // Logging out locally must always succeed.
  }
  clearStoredAuth();
};

export const logoutAllSessions = () => request('POST', '/auth/logout-all', {});

export const getSessions = () => request('GET', '/auth/sessions');

export const revokeSession = (id) => request('DELETE', `/auth/sessions/${id}`);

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
