import { setFlash } from './ui.js';
import { getUser, setSelectedKereta } from './state.js';

/**
 * Aksi tombol "Pesan" pada kartu/detail kereta.
 * Pilihan kereta disimpan di sessionStorage, lalu:
 * - penumpang  → langsung ke halaman pemesanan
 * - tamu       → ke halaman login (setelah masuk akan lanjut ke pemesanan)
 * - role lain  → tidak diizinkan memesan
 */
export function pesanKereta(kereta, ctx) {
  const user = getUser();

  if (user && user.role === 'penumpang') {
    setSelectedKereta(kereta);
    ctx.navigate('/pemesanan');
    return;
  }

  if (!user) {
    setSelectedKereta(kereta);
    setFlash(
      'Kereta dipilih. Silakan masuk sebagai penumpang untuk melanjutkan pemesanan.',
      'info'
    );
    ctx.navigate('/login');
    return;
  }

  setFlash('Pemesanan hanya dapat dilakukan oleh akun penumpang.', 'warning');
}

export function canManageKereta(user) {
  return Boolean(user && (user.role === 'admin' || user.role === 'petugas'));
}
