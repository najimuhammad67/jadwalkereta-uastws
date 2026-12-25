/**
 * Hash router sederhana dengan dukungan query string.
 * Route: { pattern: '/kereta/:id', page: fn, auth?: bool, roles?: string[], title?: string }
 */

import { el, alertBox, consumeFlash, setFlash } from './ui.js';
import { getUser, setUser, logout } from './state.js';

let routes = [];
let rootElement = null;
let sequence = 0;
let started = false;
let onRouteChange = null;

function rawHash() {
  return window.location.hash.replace(/^#/, '') || '/';
}

function splitLocation(raw) {
  const [beforeQuery, queryPart = ''] = String(raw).split('?');
  let path = beforeQuery || '/';
  if (!path.startsWith('/')) path = '/' + path;
  return { path, query: new URLSearchParams(queryPart) };
}

export function currentPath() {
  return splitLocation(rawHash()).path;
}

export function currentQuery() {
  return splitLocation(rawHash()).query;
}

export function navigate(path) {
  const normalized = path.startsWith('/') ? path : '/' + path;
  const target = '#' + normalized;

  if (window.location.hash === target) {
    if (started) {
      render();
    }
    return;
  }
  window.location.hash = target;
}

function matchRoute(path, list) {
  const pathSegments = path.split('/').filter(Boolean);

  for (const route of list) {
    const routeSegments = route.pattern.split('/').filter(Boolean);
    if (routeSegments.length !== pathSegments.length) continue;

    const params = {};
    let matched = true;

    for (let index = 0; index < routeSegments.length; index += 1) {
      const expected = routeSegments[index];
      if (expected.startsWith(':')) {
        try {
          params[expected.slice(1)] = decodeURIComponent(pathSegments[index]);
        } catch {
          matched = false;
          break;
        }
      } else if (expected !== pathSegments[index]) {
        matched = false;
        break;
      }
    }

    if (matched) {
      return { route, params };
    }
  }

  return null;
}

function notFoundView() {
  return el('section', { class: 'empty-state' }, [
    el('span', { class: 'code', text: '404' }),
    el('h1', { text: 'Halaman tidak ditemukan' }),
    el('p', { class: 'muted', text: 'Alamat yang Anda buka tidak tersedia di aplikasi ini.' }),
    el('a', { class: 'btn btn-primary', href: '#/', text: 'Kembali ke beranda' }),
  ]);
}

function forbiddenView() {
  return el('section', { class: 'empty-state' }, [
    el('span', { class: 'code', text: '403' }),
    el('h1', { text: 'Akses ditolak' }),
    el('p', {
      class: 'muted',
      text: 'Anda tidak memiliki izin untuk membuka halaman ini. Halaman tersebut hanya tersedia untuk role tertentu.',
    }),
    el('a', { class: 'btn btn-primary', href: '#/beranda', text: 'Ke beranda saya' }),
  ]);
}

async function render() {
  const ticket = sequence + 1;
  sequence = ticket;

  const { path, query } = splitLocation(rawHash());
  const matched = matchRoute(path, routes);
  const user = getUser();

  rootElement.replaceChildren();
  if (typeof onRouteChange === 'function') {
    onRouteChange(path, query);
  }

  if (typeof window.scrollTo === 'function') {
    window.scrollTo(0, 0);
  }

  const flash = consumeFlash();
  if (flash) {
    rootElement.appendChild(alertBox(flash.message, flash.type));
  }

  if (!matched) {
    document.title = 'Halaman tidak ditemukan — Jadwal Kereta';
    rootElement.appendChild(notFoundView());
    return;
  }

  const { route, params } = matched;
  document.title = route.title
    ? `${route.title} — Jadwal Kereta`
    : 'Jadwal Kereta - Muhammad Najiyullah (22670124)';

  if (route.auth && !user) {
    setFlash('Silakan masuk terlebih dahulu untuk membuka halaman tersebut.', 'info');
    navigate('/login');
    return;
  }

  if (route.roles && (!user || !route.roles.includes(user.role))) {
    rootElement.appendChild(forbiddenView());
    return;
  }

  const host = el('div', { class: 'page' });
  rootElement.appendChild(host);

  const ctx = {
    params,
    path,
    query,
    user,
    navigate,
    isCurrent: () => ticket === sequence,
    setUser: (nextUser) => setUser(nextUser),
    reload: () => {
      if (ticket === sequence) render();
    },
    logout: () => {
      logout();
      setFlash('Anda telah keluar dari aplikasi.', 'info');
      navigate('/');
    },
  };

  if (typeof rootElement.focus === 'function') {
    rootElement.focus({ preventScroll: true });
  }

  try {
    await route.page(host, ctx);
  } catch (error) {
    if (ticket !== sequence) return;
    console.error(error);
    host.replaceChildren(
      el('section', { class: 'empty-state' }, [
        el('span', { class: 'code', text: '500' }),
        el('h1', { text: 'Terjadi kesalahan' }),
        el('p', {
          class: 'muted',
          text: 'Halaman gagal ditampilkan. Muat ulang halaman lalu coba lagi.',
        }),
      ])
    );
  }
}

export function startRouter(config) {
  routes = Array.isArray(config.routes) ? config.routes : [];
  rootElement = config.root;
  onRouteChange = typeof config.onRouteChange === 'function' ? config.onRouteChange : null;

  if (!rootElement) {
    throw new Error('Router membutuhkan elemen root.');
  }

  started = true;
  window.addEventListener('hashchange', () => {
    render();
  });
  render();
}
