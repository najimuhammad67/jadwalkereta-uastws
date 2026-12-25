import { clearToken } from './api.js';

const SELECT_KEY = 'jk_pilih_kereta';

let currentUser = null;

export function getUser() {
  return currentUser;
}

export function setUser(user) {
  currentUser = user && typeof user === 'object' ? user : null;
}

export function clearUser() {
  currentUser = null;
}

export function logout() {
  clearToken();
  currentUser = null;
  try {
    sessionStorage.removeItem(SELECT_KEY);
  } catch {
    // abaikan
  }
}

export function getSelectedKereta() {
  try {
    const raw = sessionStorage.getItem(SELECT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.id !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSelectedKereta(kereta) {
  try {
    sessionStorage.setItem(
      SELECT_KEY,
      JSON.stringify({
        id: kereta.id,
        kode_kereta: kereta.kode_kereta,
        nama_kereta: kereta.nama_kereta,
        kelas: kereta.kelas,
        stasiun_asal: kereta.stasiun_asal,
        stasiun_tujuan: kereta.stasiun_tujuan,
        harga: kereta.harga,
      })
    );
  } catch {
    // abaikan
  }
}

export function clearSelectedKereta() {
  try {
    sessionStorage.removeItem(SELECT_KEY);
  } catch {
    // abaikan
  }
}
