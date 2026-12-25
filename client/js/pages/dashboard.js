import { apiRequest, getToken } from '../api.js';
import {
  el,
  alertBox,
  loading,
  emptyState,
  formatRupiah,
  formatTanggal,
  statusBadge,
  roleBadge,
  decodeJwt,
  formatEpoch,
  icon,
  toast,
} from '../ui.js';
import { getUser, getSelectedKereta } from '../state.js';
import { featureStrip } from '../components.js';

const QUICK_ACTIONS = {
  penumpang: [
    { href: '#/kereta', label: 'Cari & pilih kereta', icon: 'search' },
    { href: '#/pemesanan', label: 'Pesan tiket / pemesanan saya', icon: 'ticket' },
  ],
  petugas: [
    { href: '#/kereta', label: 'Kelola kereta', icon: 'train' },
    { href: '#/pemesanan', label: 'Kelola pemesanan', icon: 'ticket' },
  ],
  admin: [
    { href: '#/kereta', label: 'Kelola kereta', icon: 'train' },
    { href: '#/pemesanan', label: 'Kelola pemesanan', icon: 'ticket' },
    { href: '#/pengguna', label: 'Pengguna & role', icon: 'users' },
    { href: '#/log', label: 'Log API', icon: 'log' },
  ],
};

function quickActions(user) {
  const links = QUICK_ACTIONS[user.role] || [];

  return el('section', { class: 'stack' }, [
    el('h2', { class: 'section-title', text: 'Akses cepat' }),
    el(
      'div',
      { class: 'quick-grid' },
      links.map((link) =>
        el('a', { class: 'quick-link', href: link.href }, [
          icon(link.icon),
          el('span', { text: link.label }),
          icon('chevronRight', 'q-arrow'),
        ])
      )
    ),
  ]);
}

function buildTokenPanel() {
  const token = getToken();
  const decoded = decodeJwt(token);
  const panel = el('details', { class: 'card token-panel' });

  panel.appendChild(
    el('summary', {}, [
      el('div', { class: 'token-summary-text' }, [
        el('strong', { text: 'Token saya (demo)' }),
        el('span', {
          class: 'token-summary-hint',
          text: 'JWT di sessionStorage · klik untuk membuka',
        }),
      ]),
      icon('chevronRight'),
    ])
  );

  const body = el('div', { class: 'token-body' });
  panel.appendChild(body);

  body.appendChild(
    el('p', {
      class: 'muted small',
      text: 'Token JWT disimpan di sessionStorage (key: jk_token) dan dikirim ke API lewat header Authorization: Bearer. Isi token hanya ditampilkan untuk keperluan demo; verifikasi tanda tangan tetap dilakukan di server.',
    })
  );

  if (!decoded) {
    body.appendChild(alertBox('Token tidak dapat dibaca.', 'warning'));
    return panel;
  }

  const payload = decoded.payload || {};

  const copyButton = el('button', { class: 'btn btn-secondary btn-sm', type: 'button' }, [
    icon('copy'),
    'Salin token',
  ]);
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(token);
      toast('Token berhasil disalin.', 'success');
    } catch {
      toast('Gagal menyalin otomatis. Salin manual dari kotak token.', 'error');
    }
  });

  body.appendChild(
    el('div', { class: 'token-head' }, [el('h3', { text: 'Token mentah' }), copyButton])
  );
  body.appendChild(el('code', { class: 'token-raw', text: token }));

  body.appendChild(el('h3', { text: 'Payload (hasil decode)' }));

  const claimRows = [
    ['sub (ID pengguna)', payload.sub],
    ['username', payload.username],
    ['role', payload.role],
    ['iss (penerbit)', payload.iss],
    ['iat (diterbitkan)', payload.iat !== undefined ? `${formatEpoch(payload.iat)} (${payload.iat})` : '-'],
    ['exp (kedaluwarsa)', payload.exp !== undefined ? `${formatEpoch(payload.exp)} (${payload.exp})` : '-'],
  ];

  const claims = el('dl', { class: 'claims' });
  claimRows.forEach(([label, value]) => {
    claims.appendChild(el('dt', { text: label }));
    claims.appendChild(el('dd', { class: 'mono', text: value === undefined || value === null ? '-' : String(value) }));
  });
  body.appendChild(claims);

  if (payload.exp !== undefined) {
    const remainingSeconds = Number(payload.exp) - Math.floor(Date.now() / 1000);
    if (remainingSeconds > 0) {
      const minutes = Math.ceil(remainingSeconds / 60);
      body.appendChild(
        el('p', { class: 'muted small', text: `Sisa masa berlaku token: kurang lebih ${minutes} menit.` })
      );
    } else {
      body.appendChild(alertBox('Token sudah kedaluwarsa. Silakan keluar lalu masuk kembali.', 'warning'));
    }
  }

  body.appendChild(
    el('details', {}, [
      el('summary', { text: 'Header JWT' }),
      el('pre', { class: 'code-block', text: JSON.stringify(decoded.header, null, 2) }),
    ])
  );

  return panel;
}

function bookingRow(item) {
  return el('li', { class: 'booking-mini' }, [
    el('div', { class: 'booking-mini-main' }, [
      el('strong', { class: 'mono', text: item.kode_booking }),
      el('span', { class: 'muted small', text: `${item.kereta.nama_kereta} (${item.kereta.kode_kereta}) · ${formatTanggal(item.tanggal_keberangkatan)}` }),
      el('span', { class: 'muted small', text: `${item.jumlah_penumpang} penumpang · ${formatRupiah(item.total_harga)}` }),
    ]),
    statusBadge(item.status),
  ]);
}

export async function berandaPage(root, ctx) {
  const user = getUser();

  root.appendChild(
    el('header', { class: 'page-header' }, [
      el('h1', { text: `Halo, ${user.nama}` }),
      el('div', { class: 'actions-row' }, [
        roleBadge(user.role),
        el('span', { class: 'muted small', text: `@${user.username} · ${user.email}` }),
      ]),
    ])
  );

  const selected = getSelectedKereta();
  if (selected && user.role === 'penumpang') {
    root.appendChild(
      el('div', { class: 'alert alert-info alert-with-action' }, [
        el('div', {}, [
          el('strong', { text: 'Kereta pilihan Anda' }),
          el('span', {
            text: `${selected.kode_kereta} - ${selected.nama_kereta} · ${selected.stasiun_asal} → ${selected.stasiun_tujuan} · ${formatRupiah(selected.harga)}`,
          }),
        ]),
        el('a', { class: 'btn btn-accent btn-sm', href: '#/pemesanan', text: 'Lanjutkan pemesanan' }),
      ])
    );
  }

  root.appendChild(quickActions(user));

  const recentHost = el('div', { class: 'recent-host' }, [loading('Memuat pemesanan…')]);
  const recentCard = el('section', { class: 'card stack' }, [
    el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { class: 'section-title', text: user.role === 'penumpang' ? 'Pemesanan terbaru saya' : 'Pemesanan terbaru' }),
        el('p', { class: 'muted small', text: 'Lima pemesanan terakhir yang tercatat.' }),
      ]),
      el('a', { class: 'btn btn-secondary btn-sm', href: '#/pemesanan', text: 'Lihat semua' }),
    ]),
    recentHost,
  ]);

  root.appendChild(
    el('div', { class: 'dashboard-grid' }, [recentCard, buildTokenPanel()])
  );
  root.appendChild(featureStrip('wide'));

  try {
    const response = await apiRequest('/pemesanan?limit=5&sort=created_at:desc');
    if (!ctx.isCurrent()) return;

    if (!response.data.length) {
      recentHost.replaceChildren(emptyState('Belum ada pemesanan.'));
      return;
    }

    const list = el('ul', { class: 'booking-mini-list' });
    response.data.forEach((item) => list.appendChild(bookingRow(item)));
    recentHost.replaceChildren(list);
  } catch (error) {
    if (!ctx.isCurrent()) return;
    recentHost.replaceChildren(alertBox(error.message, 'error'));
  }
}
