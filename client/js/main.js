import { apiRequest, getToken, clearToken, setUnauthorizedHandler } from './api.js';
import { getUser, setUser, clearUser, logout } from './state.js';
import { el, setFlash, roleLabel, roleBadge, icon } from './ui.js';
import { startRouter, navigate, currentPath } from './router.js';

import { homePage, registerPage, loginPage } from './pages/public.js';
import { berandaPage } from './pages/dashboard.js';
import { keretaListPage, keretaDetailPage } from './pages/kereta.js';
import { pemesananPage } from './pages/pemesanan.js';
import { penggunaPage, logPage } from './pages/admin.js';

const routes = [
  { pattern: '/', page: homePage, title: 'Beranda' },
  { pattern: '/daftar', page: registerPage, title: 'Daftar Akun' },
  { pattern: '/login', page: loginPage, title: 'Masuk' },
  { pattern: '/beranda', page: berandaPage, auth: true, title: 'Beranda Saya' },
  { pattern: '/kereta', page: keretaListPage, title: 'Jadwal Kereta' },
  { pattern: '/kereta/:id', page: keretaDetailPage, title: 'Detail Kereta' },
  { pattern: '/pemesanan', page: pemesananPage, auth: true, title: 'Pemesanan' },
  { pattern: '/pengguna', page: penggunaPage, auth: true, roles: ['admin'], title: 'Pengguna & Role' },
  { pattern: '/log', page: logPage, auth: true, roles: ['admin'], title: 'Log API' },
];

/* ------------------------------------------------------------- util kecil */

function userInitials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';
}

function routeKey(path) {
  if (path.startsWith('/kereta/')) return 'kereta-detail';
  const table = {
    '/': 'home',
    '/daftar': 'daftar',
    '/login': 'login',
    '/beranda': 'beranda',
    '/kereta': 'kereta',
    '/pemesanan': 'pemesanan',
    '/pengguna': 'pengguna',
    '/log': 'log',
  };
  return table[path] || 'lainnya';
}

/* ------------------------------------------------------------- navigasi */

function navLink(href, label, activePath, matchPrefix = null) {
  const isActive = matchPrefix
    ? activePath === href || activePath.startsWith(matchPrefix)
    : activePath === href;

  return el('a', {
    class: `nav-link${isActive ? ' is-active' : ''}`,
    href,
    text: label,
    attrs: isActive ? { 'aria-current': 'page' } : {},
  });
}

function setNavActive(item, active) {
  if (!item) return;
  item.classList.toggle('is-active', active);
  if (active && item.tagName === 'A') {
    item.setAttribute('aria-current', 'page');
  } else {
    item.removeAttribute('aria-current');
  }
}

function renderNav(activePath = currentPath()) {
  const nav = document.getElementById('main-nav');
  if (!nav) return;

  const user = getUser();
  const links = [];

  if (user) {
    links.push(navLink('#/beranda', 'Beranda', activePath));
    links.push(navLink('#/kereta', 'Jadwal Kereta', activePath, '#/kereta'));
    links.push(navLink('#/pemesanan', 'Pemesanan', activePath));
    if (user.role === 'admin') {
      links.push(navLink('#/pengguna', 'Pengguna', activePath));
      links.push(navLink('#/log', 'Log API', activePath));
    }
  } else {
    links.push(navLink('#/', 'Beranda', activePath));
    links.push(navLink('#/kereta', 'Jadwal Kereta', activePath, '#/kereta'));
  }

  const children = [el('div', { class: 'nav-links' }, links)];

  if (user) {
    const accountButton = el(
      'button',
      {
        class: 'nav-account-btn',
        type: 'button',
        dataset: { accountOpen: '' },
        attrs: {
          'aria-haspopup': 'dialog',
          'aria-controls': 'account-sheet',
          'aria-label': `Buka menu akun ${user.nama}`,
        },
      },
      [
        el('span', { class: 'nav-avatar', text: userInitials(user.nama) }),
        el('span', { class: 'nav-user-text' }, [
          el('span', { class: 'nav-user-name', text: user.nama }),
          el('span', { class: 'nav-user-role', text: roleLabel(user.role) }),
        ]),
      ]
    );

    children.push(el('div', { class: 'nav-account' }, [accountButton]));
  } else {
    children.push(
      el('div', { class: 'nav-account nav-guest' }, [
        el('a', { class: 'btn btn-ghost btn-sm nav-button', href: '#/login', text: 'Masuk' }),
        el('a', { class: 'btn btn-accent btn-sm nav-button', href: '#/daftar', text: 'Daftar' }),
      ])
    );
  }

  nav.replaceChildren(...children);
}

function renderBottomNav(activePath, user) {
  const home = document.querySelector('.bottom-nav-item[data-nav="home"]');
  const kereta = document.querySelector('.bottom-nav-item[data-nav="kereta"]');
  const pesanan = document.querySelector('.bottom-nav-item[data-nav="pesanan"]');
  const akun = document.querySelector('.bottom-nav-item[data-nav="akun"]');

  if (home) {
    home.setAttribute('href', user ? '#/beranda' : '#/');
    setNavActive(home, activePath === '/' || activePath === '/beranda');
  }

  if (kereta) {
    setNavActive(kereta, activePath === '/kereta' || activePath.startsWith('/kereta/'));
  }

  if (pesanan) {
    pesanan.setAttribute('href', user ? '#/pemesanan' : '#/login');
    setNavActive(pesanan, activePath === '/pemesanan');
  }

  if (akun) {
    const accountPaths = ['/login', '/daftar', '/pengguna', '/log'];
    akun.classList.toggle('is-active', accountPaths.includes(activePath));
    akun.setAttribute('aria-label', user ? `Buka menu akun ${user.nama}` : 'Buka menu akun');
  }
}

function renderHeaderAccount(user) {
  const button = document.getElementById('header-account');
  if (!button) return;
  const initialsEl = button.querySelector('.header-account-initials');

  if (user) {
    button.classList.add('has-user');
    button.setAttribute('aria-label', `Buka menu akun ${user.nama}`);
    if (initialsEl) {
      initialsEl.textContent = userInitials(user.nama);
      initialsEl.hidden = false;
    }
  } else {
    button.classList.remove('has-user');
    button.setAttribute('aria-label', 'Buka menu akun');
    if (initialsEl) {
      initialsEl.textContent = '';
      initialsEl.hidden = true;
    }
  }
}

/* ------------------------------------------------------- sheet akun */

let accountSheet = null;

function ensureAccountSheet() {
  if (accountSheet && accountSheet.isConnected) return accountSheet;

  accountSheet = el('dialog', {
    class: 'dialog account-sheet',
    attrs: { id: 'account-sheet', 'aria-labelledby': 'account-sheet-title' },
  });

  accountSheet.addEventListener('click', (event) => {
    if (event.target === accountSheet) accountSheet.close();
  });
  accountSheet.addEventListener('close', () => {
    renderBottomNav(currentPath(), getUser());
  });

  document.body.appendChild(accountSheet);
  return accountSheet;
}

function closeAccountSheet() {
  if (accountSheet && accountSheet.open) accountSheet.close();
}

function accountMenuItem({ href, iconName, label, sub = '', danger = false }) {
  return el(
    'a',
    {
      class: `account-menu-item${danger ? ' is-danger' : ''}`,
      href,
    },
    [
      icon(iconName),
      el('span', { class: 'account-menu-text' }, [
        el('span', { text: label }),
        sub ? el('small', { text: sub }) : null,
      ]),
      icon('chevronRight', 'account-chevron'),
    ]
  );
}

function openAccountSheet() {
  const dialog = ensureAccountSheet();
  const user = getUser();

  const closeButton = el(
    'button',
    {
      class: 'btn btn-ghost btn-icon btn-sm dialog-close',
      type: 'button',
      attrs: { 'aria-label': 'Tutup menu akun' },
    },
    [icon('close')]
  );
  closeButton.addEventListener('click', () => dialog.close());

  const head = el('div', { class: 'account-sheet-head' }, [
    el('div', {}, [
      el('h2', { attrs: { id: 'account-sheet-title' }, text: user ? 'Akun saya' : 'Akun' }),
      el('p', {
        text: user
          ? 'Navigasi cepat sesuai role akun Anda.'
          : 'Masuk atau daftar untuk memesan tiket dan memantau perjalanan.',
      }),
    ]),
    closeButton,
  ]);

  const body = el('div', { class: 'account-sheet-body' });

  if (user) {
    body.appendChild(
      el('div', { class: 'account-profile' }, [
        el('span', { class: 'avatar', text: userInitials(user.nama) }),
        el('div', {}, [
          el('strong', { text: user.nama }),
          el('span', { class: 'muted small', text: `@${user.username} · ${user.email}` }),
          roleBadge(user.role),
        ]),
      ])
    );

    const menu = el('nav', { class: 'account-menu', attrs: { 'aria-label': 'Menu akun' } });
    menu.appendChild(
      accountMenuItem({
        href: '#/beranda',
        iconName: 'user',
        label: 'Beranda Saya',
        sub: 'Akses cepat dan pemesanan terbaru',
      })
    );
    menu.appendChild(
      accountMenuItem({
        href: '#/pemesanan',
        iconName: 'ticket',
        label: user.role === 'penumpang' ? 'Pemesanan Saya' : 'Kelola Pemesanan',
        sub: user.role === 'penumpang' ? 'Buat, ubah, dan pantau pemesanan' : 'Pantau dan ubah status pemesanan',
      })
    );
    if (user.role === 'petugas' || user.role === 'admin') {
      menu.appendChild(
        accountMenuItem({
          href: '#/kereta',
          iconName: 'train',
          label: 'Kelola Kereta',
          sub: 'Tambah, ubah, atau hapus jadwal',
        })
      );
    }
    if (user.role === 'admin') {
      menu.appendChild(
        accountMenuItem({
          href: '#/pengguna',
          iconName: 'users',
          label: 'Pengguna & Role',
          sub: 'Kelola akun dan hak akses',
        })
      );
      menu.appendChild(
        accountMenuItem({
          href: '#/log',
          iconName: 'log',
          label: 'Log API',
          sub: 'Riwayat request dan pihak ketiga',
        })
      );
    }

    body.appendChild(menu);
    body.appendChild(el('div', { class: 'account-menu-divider', attrs: { 'aria-hidden': 'true' } }));

    const logoutButton = el('button', { class: 'account-menu-item is-danger', type: 'button' }, [
      icon('logout'),
      el('span', { class: 'account-menu-text' }, [el('span', { text: 'Keluar' })]),
    ]);
    logoutButton.addEventListener('click', () => {
      closeAccountSheet();
      logout();
      setFlash('Anda telah keluar dari aplikasi.', 'info');
      navigate('/');
    });
    body.appendChild(logoutButton);
  } else {
    body.appendChild(
      el('p', {
        class: 'account-sheet-guest-text',
        text: 'Buat akun penumpang untuk memesan tiket, memantau status pemesanan, dan menyimpan pilihan kereta.',
      })
    );
    body.appendChild(
      el('div', { class: 'account-sheet-guest-actions' }, [
        el('a', { class: 'btn btn-primary btn-block', href: '#/login' }, [icon('user'), 'Masuk']),
        el('a', { class: 'btn btn-secondary btn-block', href: '#/daftar' }, [icon('plus'), 'Daftar akun']),
      ])
    );
  }

  const foot = el('div', { class: 'account-sheet-foot' }, [
    el('a', { href: '/docs/', target: '_blank', rel: 'noopener' }, [
      'Dokumentasi API',
      icon('chevronRight'),
    ]),
  ]);

  dialog.replaceChildren(head, body, foot);

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

/* ----------------------------------------------------------------- boot */

async function boot() {
  const root = document.getElementById('konten');
  if (!root) return;

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-account-open]') : null;
    if (!target) return;
    event.preventDefault();
    openAccountSheet();
  });

  if (getToken()) {
    try {
      const response = await apiRequest('/auth/me', { auth: true });
      setUser(response.data);
    } catch (error) {
      if (error && error.status === 401) {
        clearToken();
        setUser(null);
        setFlash(
          'Sesi Anda telah berakhir atau token tidak valid. Silakan masuk kembali.',
          'error'
        );
        if (currentPath() !== '/login') {
          window.location.hash = '#/login';
        }
      } else {
        clearUser();
        setFlash(
          (error && error.message) || 'Gagal memeriksa sesi Anda. Silakan coba lagi.',
          'error'
        );
      }
    }
  }

  setUnauthorizedHandler(() => {
    clearToken();
    clearUser();
    setFlash('Sesi Anda telah berakhir atau token tidak valid. Silakan masuk kembali.', 'error');
    handleRouteChange('/login');
    navigate('/login');
  });

  function handleRouteChange(path) {
    document.body.dataset.route = routeKey(path);
    closeAccountSheet();
    const user = getUser();
    renderNav(path);
    renderBottomNav(path, user);
    renderHeaderAccount(user);
  }

  startRouter({
    routes,
    root,
    onRouteChange: (path) => {
      handleRouteChange(path);
    },
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    boot();
  });
} else {
  boot();
}
