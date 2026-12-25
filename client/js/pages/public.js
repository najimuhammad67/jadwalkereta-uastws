import { apiRequest, setToken } from '../api.js';
import {
  el,
  pageHeader,
  formField,
  alertBox,
  setBusy,
  setFlash,
  showFormError,
  clearFieldErrors,
  formatRupiah,
  kelasBadge,
  icon,
} from '../ui.js';
import { getUser, setUser, getSelectedKereta } from '../state.js';
import { pesanKereta } from '../actions.js';
import { featureStrip } from '../components.js';

/* ============================================================== Beranda */

const HOME_KELAS_OPTIONS = [
  { value: '', label: 'Semua kelas' },
  { value: 'Ekonomi', label: 'Ekonomi' },
  { value: 'Bisnis', label: 'Bisnis' },
  { value: 'Eksekutif', label: 'Eksekutif' },
];

const HOME_SORT_OPTIONS = [
  { value: 'nama_kereta:asc', label: 'Nama kereta (A–Z)' },
  { value: 'harga:asc', label: 'Harga termurah' },
  { value: 'harga:desc', label: 'Harga termahal' },
  { value: 'jam_berangkat:asc', label: 'Jam berangkat paling awal' },
  { value: 'kapasitas:desc', label: 'Kapasitas terbesar' },
];

const HOME_CHIPS = [
  { label: 'Eksekutif', q: '', kelas: 'Eksekutif', sort: 'nama_kereta:asc' },
  { label: 'Ekonomi', q: '', kelas: 'Ekonomi', sort: 'nama_kereta:asc' },
  { label: 'Termurah', q: '', kelas: '', sort: 'harga:asc' },
  { label: 'Yogyakarta', q: 'Yogyakarta', kelas: '', sort: 'nama_kereta:asc' },
];

function trustItem(iconName, title, subtitle) {
  return el('div', { class: 'trust-item' }, [
    el('span', { class: 'trust-icon', attrs: { 'aria-hidden': 'true' } }, [icon(iconName)]),
    el('div', {}, [el('strong', { text: title }), el('span', { text: subtitle })]),
  ]);
}

function homeTrainCard(item, ctx) {
  const user = getUser();
  const actions = [
    el('a', { class: 'btn btn-secondary btn-sm', href: `#/kereta/${item.id}`, text: 'Detail' }),
  ];

  if (!user || user.role === 'penumpang') {
    actions.push(
      el('button', {
        class: 'btn btn-accent btn-sm',
        type: 'button',
        text: 'Pesan',
        on: { click: () => pesanKereta(item, ctx) },
      })
    );
  }

  return el('article', { class: 'home-train' }, [
    el('div', { class: 'home-train-top' }, [
      el('div', { class: 'train-meta' }, [
        el('span', { class: 'train-code', text: item.kode_kereta }),
        kelasBadge(item.kelas),
      ]),
    ]),
    el('div', { class: 'home-train-time' }, [
      el('div', {}, [
        el('strong', { text: item.jam_berangkat }),
        el('span', { text: item.stasiun_asal }),
      ]),
      el('span', { class: 'home-train-arrow', attrs: { 'aria-hidden': 'true' } }, [icon('arrowRight')]),
      el('div', {}, [
        el('strong', { text: item.jam_tiba }),
        el('span', { text: item.stasiun_tujuan }),
      ]),
    ]),
    el('h3', { class: 'train-name', text: item.nama_kereta }),
    el('p', {
      class: 'train-sub',
      text: `Kota tujuan ${item.kota_tujuan} · Kapasitas ${item.kapasitas} kursi`,
    }),
    el('div', { class: 'home-train-foot' }, [
      el('div', { class: 'train-price' }, [
        el('span', { class: 'price', text: formatRupiah(item.harga) }),
        el('span', { class: 'price-note', text: 'per penumpang' }),
      ]),
      el('div', { class: 'train-actions' }, actions),
    ]),
  ]);
}

function promoCard({ src, tag, title, text, cta }) {
  return el('a', { class: 'promo-card', href: '#/kereta' }, [
    el('img', { src, alt: '', attrs: { loading: 'lazy', decoding: 'async' } }),
    el('div', { class: 'promo-body' }, [
      el('span', { class: 'promo-tag', text: tag }),
      el('h3', { text: title }),
      el('p', { text }),
      el('span', { class: 'promo-link' }, [cta, icon('arrowRight')]),
    ]),
  ]);
}

export async function homePage(root, ctx) {
  const user = getUser();

  const qControl = el('input', {
    class: 'hs-input',
    type: 'search',
    attrs: {
      placeholder: 'Nama kereta, stasiun, atau kota tujuan…',
      maxlength: 100,
      'aria-label': 'Kata kunci pencarian kereta',
    },
  });

  const kelasControl = el(
    'select',
    { class: 'hs-select', attrs: { 'aria-label': 'Filter kelas kereta' } },
    HOME_KELAS_OPTIONS.map((option) => el('option', { value: option.value, text: option.label }))
  );
  kelasControl.value = '';

  const sortControl = el(
    'select',
    { class: 'hs-select', attrs: { 'aria-label': 'Urutkan jadwal kereta' } },
    HOME_SORT_OPTIONS.map((option) => el('option', { value: option.value, text: option.label }))
  );
  sortControl.value = 'nama_kereta:asc';

  function runSearch() {
    const params = new URLSearchParams();
    const q = qControl.value.trim();
    if (q) params.set('q', q);
    if (kelasControl.value) params.set('kelas', kelasControl.value);
    if (sortControl.value && sortControl.value !== 'nama_kereta:asc') {
      params.set('sort', sortControl.value);
    }
    const query = params.toString();
    ctx.navigate(query ? `/kereta?${query}` : '/kereta');
  }

  const searchForm = el(
    'form',
    {
      class: 'home-search card',
      attrs: { role: 'search', 'aria-label': 'Cari jadwal kereta' },
    },
    [
      el('label', { class: 'hs-row' }, [
        el('span', { class: 'hs-icon', attrs: { 'aria-hidden': 'true' } }, [icon('search')]),
        el('span', { class: 'hs-field' }, [
          el('span', { class: 'hs-label', text: 'Kata kunci' }),
          qControl,
        ]),
      ]),
      el('label', { class: 'hs-row' }, [
        el('span', { class: 'hs-icon', attrs: { 'aria-hidden': 'true' } }, [icon('ticket')]),
        el('span', { class: 'hs-field' }, [el('span', { class: 'hs-label', text: 'Kelas' }), kelasControl]),
      ]),
      el('label', { class: 'hs-row' }, [
        el('span', { class: 'hs-icon', attrs: { 'aria-hidden': 'true' } }, [icon('filter')]),
        el('span', { class: 'hs-field' }, [
          el('span', { class: 'hs-label', text: 'Urutkan' }),
          sortControl,
        ]),
      ]),
      el('button', { class: 'btn btn-accent btn-block home-search-submit', type: 'submit' }, [
        'Cari Kereta',
        icon('arrowRight'),
      ]),
      el('div', { class: 'home-chips' }, [
        el('span', { class: 'home-chips-label', text: 'Populer:' }),
        ...HOME_CHIPS.map((chip) => {
          const button = el('button', { class: 'chip', type: 'button', text: chip.label });
          button.addEventListener('click', () => {
            qControl.value = chip.q;
            kelasControl.value = chip.kelas;
            sortControl.value = chip.sort;
            runSearch();
          });
          return button;
        }),
      ]),
    ]
  );

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch();
  });

  root.appendChild(
    el('section', { class: 'home-hero' }, [
      el('img', {
        class: 'hero-decor',
        src: './assets/img/hero-decor.svg',
        alt: '',
        attrs: { 'aria-hidden': 'true' },
      }),
      el('div', { class: 'home-hero-inner' }, [
        el('div', { class: 'home-hero-grid' }, [
          el('div', { class: 'hero-copy' }, [
            el('p', { class: 'eyebrow', text: 'Jadwal & pemesanan tiket kereta' }),
            el('h1', {}, [
              el('span', { text: 'Pesan ' }),
              el('span', { class: 'hero-accent', text: 'Tiket Kereta' }),
            ]),
            el('p', {
              class: 'hero-text',
              text: 'Jadwal lengkap untuk destinasi ke mana aja. Cari kereta, pesan tiket, lalu cek cuaca kota tujuan sebelum berangkat.',
            }),
          ]),
          el('div', { class: 'home-search-wrap' }, [
            el('div', { class: 'home-highlight' }, [
              el('span', { class: 'home-highlight-icon', attrs: { 'aria-hidden': 'true' } }, [
                icon('ticket'),
              ]),
              el('div', { class: 'home-highlight-text' }, [
                el('strong', { text: 'Jadwal, pesanan, cuaca & hari libur' }),
                el('span', { text: 'Semua yang perlu dicek sebelum berangkat ada di sini.' }),
              ]),
            ]),
            searchForm,
          ]),
        ]),
      ]),
    ])
  );

  root.appendChild(
    el(
      'section',
      { class: 'home-section home-trust', attrs: { 'aria-label': 'Sumber data aplikasi' } },
      [
        el('div', { class: 'trust-strip' }, [
          trustItem('train', 'Jadwal & harga terbaru', 'Data langsung dari API aplikasi'),
          trustItem('cloud', 'Cuaca kota tujuan', 'Open-Meteo · data terkini'),
          trustItem('calendar', 'Hari libur nasional', 'Nager.Date · tahun berjalan'),
        ]),
      ]
    )
  );

  const selected = getSelectedKereta();
  if (selected) {
    const action = !user
      ? el('a', { class: 'btn btn-accent btn-sm', href: '#/login', text: 'Masuk untuk memesan' })
      : user.role === 'penumpang'
        ? el('a', { class: 'btn btn-accent btn-sm', href: '#/pemesanan', text: 'Lanjutkan pemesanan' })
        : null;

    root.appendChild(
      el('div', { class: 'home-section home-selected' }, [
        el('div', { class: 'alert alert-info alert-with-action' }, [
          el('div', {}, [
            el('strong', { text: 'Kereta pilihan Anda' }),
            el('span', {
              text: `${selected.kode_kereta} - ${selected.nama_kereta} · ${selected.stasiun_asal} → ${selected.stasiun_tujuan} · ${formatRupiah(selected.harga)}`,
            }),
          ]),
          action,
        ]),
      ])
    );
  }

  const boardRegion = el('div', { class: 'home-trains-region' }, [
    el('p', { class: 'board-message', text: 'Memuat jadwal kereta…' }),
  ]);

  root.appendChild(
    el('section', { class: 'home-section home-trains-section' }, [
      el('div', { class: 'section-head home-section-head' }, [
        el('div', {}, [
          el('p', { class: 'eyebrow', text: 'Jadwal pilihan' }),
          el('h2', { class: 'section-title', text: 'Pilih kereta untuk perjalananmu' }),
        ]),
        el('a', { class: 'home-section-link', href: '#/kereta' }, [
          'Lihat semua',
          icon('chevronRight'),
        ]),
      ]),
      boardRegion,
    ])
  );

  root.appendChild(
    el('section', { class: 'home-section home-features' }, [
      el('div', { class: 'section-head home-section-head' }, [
        el('div', {}, [
          el('p', { class: 'eyebrow', text: 'Sebelum berangkat' }),
          el('h2', { class: 'section-title', text: 'Cek ini dulu sebelum bepergian' }),
        ]),
      ]),
      featureStrip(),
    ])
  );

  root.appendChild(
    el(
      'section',
      { class: 'home-section home-promos-section', attrs: { 'aria-label': 'Jelajahi perjalanan' } },
      [
        el('div', { class: 'home-promos' }, [
          promoCard({
            src: './assets/img/train-countryside.webp',
            tag: 'Jelajahi rute',
            title: 'Temukan jadwal yang cocok dengan tujuanmu',
            text: 'Filter berdasarkan kelas dan urutan harga untuk menemukan kereta yang paling pas.',
            cta: 'Lihat jadwal',
          }),
          promoCard({
            src: './assets/img/station-platform.webp',
            tag: 'Sebelum berangkat',
            title: 'Cek cuaca dan hari libur kota tujuan',
            text: 'Buka detail kereta untuk melihat cuaca terkini dan daftar hari libur nasional.',
            cta: 'Pilih kereta',
          }),
        ]),
      ]
    )
  );

  async function loadBoard() {
    boardRegion.replaceChildren(
      el('p', { class: 'board-message', text: 'Memuat jadwal kereta…' })
    );

    try {
      const response = await apiRequest('/kereta?limit=6&sort=nama_kereta:asc');
      if (!ctx.isCurrent()) return;

      if (!response.data.length) {
        boardRegion.replaceChildren(
          el('p', { class: 'board-message', text: 'Belum ada jadwal kereta yang tersedia.' })
        );
        return;
      }

      boardRegion.replaceChildren(
        el(
          'div',
          { class: 'home-trains' },
          response.data.map((item) => homeTrainCard(item, ctx))
        )
      );
    } catch (error) {
      if (!ctx.isCurrent()) return;
      const retryButton = el('button', {
        class: 'btn btn-secondary btn-sm',
        type: 'button',
        text: 'Coba lagi',
      });
      retryButton.addEventListener('click', loadBoard);
      boardRegion.replaceChildren(
        el('div', { class: 'board-message' }, [alertBox(error.message, 'error'), retryButton])
      );
    }
  }

  await loadBoard();
}

/* ============================================================== Auth shell */

function authAside(eyebrow, title, text, points) {
  return el('aside', { class: 'auth-aside' }, [
    el('div', {}, [
      el('p', { class: 'eyebrow', text: eyebrow }),
      el('h2', { text: title }),
      el('p', { text }),
      el(
        'ul',
        { class: 'auth-points' },
        points.map((point) => el('li', {}, [icon('check'), point]))
      ),
    ]),
    el('p', { class: 'auth-credit', text: 'Jadwal Kereta - Muhammad Najiyullah (22670124)' }),
  ]);
}

/* =============================================================== Daftar */

export async function registerPage(root, ctx) {
  const user = getUser();

  if (user) {
    root.appendChild(
      el('section', { class: 'card narrow stack' }, [
        el('h1', { text: 'Daftar Akun' }),
        el('p', { text: `Anda sudah masuk sebagai ${user.nama}. Akun baru tidak diperlukan.` }),
        el('a', { class: 'btn btn-primary', href: '#/beranda', text: 'Ke beranda' }),
      ])
    );
    return;
  }

  const fields = {
    nama: formField({
      id: 'reg-nama',
      label: 'Nama lengkap',
      value: '',
      attrs: { required: true, minlength: 2, maxlength: 100, autocomplete: 'name', placeholder: 'Contoh: Budi Santoso' },
    }),
    username: formField({
      id: 'reg-username',
      label: 'Username',
      value: '',
      hint: '4–30 karakter, hanya huruf dan angka tanpa spasi.',
      attrs: { required: true, minlength: 4, maxlength: 30, autocomplete: 'username', placeholder: 'Contoh: budi01' },
    }),
    email: formField({
      id: 'reg-email',
      label: 'Email',
      type: 'email',
      value: '',
      attrs: { required: true, maxlength: 150, autocomplete: 'email', placeholder: 'nama@example.com' },
    }),
    password: formField({
      id: 'reg-password',
      label: 'Password',
      type: 'password',
      value: '',
      hint: 'Minimal 8 karakter.',
      attrs: { required: true, minlength: 8, maxlength: 72, autocomplete: 'new-password' },
    }),
  };

  const alertHost = el('div', { hidden: true });
  const submitButton = el('button', { class: 'btn btn-primary', type: 'submit', text: 'Buat akun' });

  const form = el('form', { class: 'form', attrs: { novalidate: true } }, [
    alertHost,
    fields.nama.wrap,
    fields.username.wrap,
    fields.email.wrap,
    fields.password.wrap,
    el('div', { class: 'form-actions' }, [
      submitButton,
      el('a', { class: 'btn btn-secondary', href: '#/login', text: 'Sudah punya akun? Masuk' }),
    ]),
  ]);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(fields);
    alertHost.hidden = true;

    const body = {
      nama: fields.nama.control.value.trim(),
      username: fields.username.control.value.trim(),
      email: fields.email.control.value.trim(),
      password: fields.password.control.value,
    };

    setBusy(submitButton, true, 'Mendaftarkan…');
    try {
      await apiRequest('/auth/register', { method: 'POST', auth: false, body });
      setFlash('Pendaftaran berhasil. Silakan masuk dengan akun baru Anda.', 'success');
      ctx.navigate('/login');
    } catch (error) {
      if (!ctx.isCurrent()) return;
      showFormError(error, fields, alertHost);
      setBusy(submitButton, false);
    }
  });

  root.appendChild(
    el('section', { class: 'auth-layout' }, [
      authAside(
        'Akun penumpang',
        'Satu akun untuk seluruh perjalanan.',
        'Daftar sebagai penumpang untuk memesan tiket, memantau status, dan mengubah pemesanan yang masih menunggu.',
        [
          'Simpan riwayat pemesanan di satu tempat',
          'Pantau status konfirmasi secara langsung',
          'Ubah atau batalkan sebelum dikonfirmasi',
        ]
      ),
      el('div', { class: 'auth-panel' }, [
        pageHeader(
          'Daftar Akun',
          'Buat akun baru. Semua akun yang mendaftar otomatis memiliki role penumpang.'
        ),
        form,
      ]),
    ])
  );
}

/* =============================================================== Login */

export async function loginPage(root, ctx) {
  const user = getUser();

  if (user) {
    root.appendChild(
      el('section', { class: 'card narrow stack' }, [
        el('h1', { text: 'Masuk' }),
        el('p', { text: `Anda sudah masuk sebagai ${user.nama}.` }),
        el('a', { class: 'btn btn-primary', href: '#/beranda', text: 'Ke beranda' }),
      ])
    );
    return;
  }

  const fields = {
    username: formField({
      id: 'login-username',
      label: 'Username atau email',
      value: '',
      attrs: { required: true, maxlength: 150, autocomplete: 'username', placeholder: 'username atau nama@example.com' },
    }),
    password: formField({
      id: 'login-password',
      label: 'Password',
      type: 'password',
      value: '',
      attrs: { required: true, maxlength: 72, autocomplete: 'current-password' },
    }),
  };

  const alertHost = el('div', { hidden: true });
  const submitButton = el('button', { class: 'btn btn-primary', type: 'submit', text: 'Masuk' });

  const form = el('form', { class: 'form', attrs: { novalidate: true } }, [
    alertHost,
    fields.username.wrap,
    fields.password.wrap,
    el('div', { class: 'form-actions' }, [
      submitButton,
      el('a', { class: 'btn btn-secondary', href: '#/daftar', text: 'Belum punya akun? Daftar' }),
    ]),
  ]);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(fields);
    alertHost.hidden = true;

    const body = {
      username: fields.username.control.value.trim(),
      password: fields.password.control.value,
    };

    setBusy(submitButton, true, 'Memeriksa…');
    try {
      const response = await apiRequest('/auth/login', { method: 'POST', auth: false, body });
      setToken(response.data.token);
      setUser(response.data.user);
      setFlash(`Selamat datang, ${response.data.user.nama}.`, 'success');

      const selected = getSelectedKereta();
      if (response.data.user.role === 'penumpang' && selected) {
        ctx.navigate('/pemesanan');
      } else {
        ctx.navigate('/beranda');
      }
    } catch (error) {
      if (!ctx.isCurrent()) return;
      showFormError(error, fields, alertHost);
      setBusy(submitButton, false);
    }
  });

  const demoAccounts = [
    { username: 'admin', password: 'admin123', role: 'Admin' },
    { username: 'petugas', password: 'petugas123', role: 'Petugas' },
    { username: 'penumpang', password: 'penumpang123', role: 'Penumpang' },
  ];

  const demoGrid = el(
    'div',
    { class: 'demo-grid' },
    demoAccounts.map((account) => {
      const button = el('button', { class: 'demo-account', type: 'button' }, [
        el('strong', { text: `${account.username} / ${account.password}` }),
        el('span', { text: account.role }),
      ]);
      button.addEventListener('click', () => {
        fields.username.control.value = account.username;
        fields.password.control.value = account.password;
        fields.username.clearError();
        fields.password.clearError();
        fields.username.control.focus();
      });
      return button;
    })
  );

  const selected = getSelectedKereta();
  const selectionInfo = selected
    ? el('div', { class: 'alert alert-info' }, [
        el('strong', { text: 'Kereta pilihan Anda' }),
        el('span', {
          text: `${selected.kode_kereta} - ${selected.nama_kereta}. Masuk sebagai penumpang untuk melanjutkan pemesanan.`,
        }),
      ])
    : null;

  root.appendChild(
    el('section', { class: 'auth-layout' }, [
      authAside(
        'Selamat datang kembali',
        'Lanjutkan perjalanan dari titik terakhir.',
        'Masuk untuk memesan tiket, memantau pemesanan, atau mengelola data sesuai role akun Anda.',
        [
          'Cari jadwal dan pesan tiket kereta',
          'Cek cuaca kota tujuan dan hari libur nasional',
          'Kelola pemesanan sesuai role akun',
        ]
      ),
      el('div', { class: 'auth-panel' }, [
        pageHeader(
          'Masuk',
          'Gunakan akun yang sudah terdaftar untuk mengakses fitur pemesanan dan pengelolaan.'
        ),
        selectionInfo,
        form,
        el('div', { class: 'demo-accounts' }, [
          el('h2', { text: 'Akun uji (klik untuk mengisi)' }),
          demoGrid,
        ]),
      ]),
    ])
  );
}
