/**
 * Lapisan akses API.
 * - Token disimpan di sessionStorage (key: jk_token), BUKAN localStorage.
 * - Setiap request mengirim header Authorization: Bearer <token> bila ada.
 * - Respons gagal dari server dinormalisasi menjadi ApiError berbahasa Indonesia.
 */

const TOKEN_KEY = 'jk_token';

let unauthorizedHandler = null;

export class ApiError extends Error {
  constructor(status, message, errors = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export function getToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, String(token));
}

export function clearToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // abaikan bila storage tidak tersedia
  }
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

/**
 * @param {string} path contoh: '/kereta?limit=6'
 * @param {{method?: string, body?: unknown, auth?: boolean}} options
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, auth = true } = options;
  const headers = { Accept: 'application/json' };

  const token = getToken();
  const attachToken = auth && token !== '';
  if (attachToken) {
    headers.Authorization = 'Bearer ' + token;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch('/' + String(path).replace(/^\/+/, ''), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.',
      null
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || payload.status !== 'sukses') {
    const error = new ApiError(
      response.status || 500,
      payload && typeof payload.pesan === 'string'
        ? payload.pesan
        : 'Terjadi kesalahan pada server.',
      payload && payload.errors && typeof payload.errors === 'object' ? payload.errors : null
    );

    if (response.status === 401 && attachToken && unauthorizedHandler) {
      unauthorizedHandler(error);
    }
    throw error;
  }

  return payload;
}
