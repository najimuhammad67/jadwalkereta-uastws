/**
 * Pembantu DOM dan tampilan.
 * Semua data dinamis dimasukkan lewat textContent / properti Node,
 * tidak pernah lewat innerHTML, agar aman dari XSS.
 */

const FLASH_KEY = 'jk_flash';
const SVG_NS = 'http://www.w3.org/2000/svg';

const PROPERTIES = new Set([
  'value',
  'disabled',
  'selected',
  'checked',
  'hidden',
  'required',
  'readOnly',
  'min',
  'max',
  'placeholder',
  'title',
  'htmlFor',
]);

/**
 * Membuat elemen DOM.
 * props: class, text, on (event listener), dataset, attrs (atribut HTML), properti DOM umum.
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;

    if (key === 'class') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = String(value);
    } else if (key === 'dataset') {
      Object.assign(node.dataset, value);
    } else if (key === 'attrs') {
      for (const [name, attrValue] of Object.entries(value)) {
        if (attrValue === null || attrValue === undefined || attrValue === false) continue;
        node.setAttribute(name, attrValue === true ? '' : String(attrValue));
      }
    } else if (key === 'on') {
      for (const [eventName, handler] of Object.entries(value)) {
        if (typeof handler === 'function') {
          node.addEventListener(eventName, handler);
        }
      }
    } else if (PROPERTIES.has(key)) {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }

  appendChildren(node, children);
  return node;
}

export function append(parent, ...children) {
  children.forEach((child) => appendChildren(parent, child));
  return parent;
}

function appendChildren(parent, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    child.forEach((item) => appendChildren(parent, item));
    return;
  }
  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }
  parent.appendChild(document.createTextNode(String(child)));
}

/* ---------------------------------------------------------------- ikon */

const ICON_PATHS = {
  train: [
    'M6 3h12a2 2 0 0 1 2 2v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V5a2 2 0 0 1 2-2Z',
    'M4 11h16',
    'M8 21l2-4',
    'M16 21l-2-4',
    'M8 7h.01',
    'M16 7h.01',
  ],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.3-4.3'],
  calendar: [
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    'M16 3v4',
    'M8 3v4',
    'M3 10h18',
  ],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 6v6l4 2'],
  ticket: [
    'M3 9V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6Z',
    'M13 5v2M13 11v2M13 17v2',
  ],
  users: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],
  log: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  plus: ['M12 5v14', 'M5 12h14'],
  edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
  trash: [
    'M3 6h18',
    'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    'M10 11v6',
    'M14 11v6',
  ],
  mapPin: [
    'M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z',
    'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ],
  cloud: ['M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'],
  copy: [
    'M8 8h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z',
    'M16 8V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h2',
  ],
  check: ['M20 6 9 17l-5-5'],
  alert: [
    'M12 9v4',
    'M12 17h.01',
    'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  ],
  chevronRight: ['m9 18 6-6-6-6'],
  arrowRight: ['M5 12h14', 'm13 6 6 6-6 6'],
  arrowLeft: ['M19 12H5', 'm11 18-6-6 6-6'],
  filter: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3Z'],
  info: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
    'M12 16v-4',
    'M12 8h.01',
  ],
  user: [
    'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2',
    'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  ],
  lock: [
    'M6 11h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
    'M8 11V7a4 4 0 0 1 8 0v4',
  ],
  eye: [
    'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z',
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ],
  eyeOff: [
    'M9.9 4.2A10.6 10.6 0 0 1 12 4c6.4 0 10 8 10 8a17.7 17.7 0 0 1-2.2 3.2',
    'M6.6 6.6A17.7 17.7 0 0 0 2 12s3.6 8 10 8a10.6 10.6 0 0 0 5.4-1.4',
    'M14.1 14.1a3 3 0 0 1-4.2-4.2',
    'M2 2l20 20',
  ],
  inbox: [
    'M22 12h-6l-2 3h-4l-2-3H2',
    'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z',
  ],
};

/** Membuat ikon SVG inline (tanpa aset eksternal). */
export function icon(name, className = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon${className ? ' ' + className : ''}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  (ICON_PATHS[name] || ICON_PATHS.info).forEach((d) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  });

  return svg;
}

/* ------------------------------------------------------------------ flash */

export function setFlash(message, type = 'info') {
  try {
    sessionStorage.setItem(FLASH_KEY, JSON.stringify({ message: String(message), type }));
  } catch {
    // abaikan
  }
}

export function consumeFlash() {
  try {
    const raw = sessionStorage.getItem(FLASH_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(FLASH_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.message !== 'string') return null;
    const allowed = ['info', 'success', 'warning', 'error'];
    return {
      message: parsed.message,
      type: allowed.includes(parsed.type) ? parsed.type : 'info',
    };
  } catch {
    return null;
  }
}

export function alertBox(message, type = 'error', title = '') {
  const box = el('div', {
    class: `alert alert-${type}`,
    attrs: { role: type === 'error' ? 'alert' : 'status' },
  });
  if (title) {
    box.appendChild(el('strong', { text: title }));
  }
  box.appendChild(el('span', { text: message }));
  return box;
}

/* --------------------------------------------------------------- komponen */

export function pageHeader(title, subtitle = '', actions = null) {
  const header = el('header', { class: 'page-header' }, [
    el('h1', { text: title }),
    subtitle ? el('p', { class: 'page-subtitle', text: subtitle }) : null,
  ]);

  if (!actions) return header;

  return el('div', { class: 'page-header-row' }, [header, actions]);
}

export function loading(text = 'Memuat data…') {
  return el('p', { class: 'loading', attrs: { role: 'status' }, text });
}

export function skeleton(rows = 3) {
  const list = el('div', { class: 'skeleton-list', attrs: { 'aria-hidden': 'true' } });
  for (let index = 0; index < rows; index += 1) {
    list.appendChild(
      el('div', { class: 'skeleton-row' }, [
        el('span', { class: 'skeleton-bar is-medium' }),
        el('span', { class: 'skeleton-bar' }),
        el('span', { class: 'skeleton-bar is-short' }),
      ])
    );
  }
  return list;
}

export function emptyState(text, action = null) {
  return el('div', { class: 'empty' }, [
    icon('inbox'),
    el('p', { text }),
    action,
  ]);
}

export function noticeHost() {
  return el('div', { class: 'notice-host', attrs: { 'aria-live': 'polite' } });
}

/* --------------------------------------------------------------- toast */

let toastRegion = null;

export function toast(message, type = 'success') {
  if (typeof document === 'undefined' || !document.body) return;
  if (!toastRegion || !toastRegion.isConnected) {
    toastRegion = el('div', {
      class: 'toast-region',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    document.body.appendChild(toastRegion);
  }

  const item = el('div', { class: `toast toast-${type}` }, [icon('check'), el('span', { text: message })]);
  toastRegion.appendChild(item);

  window.setTimeout(() => {
    item.remove();
  }, 3400);
}

/* ---------------------------------------------------------- dialog konfirmasi */

export function confirmDialog({
  title = 'Konfirmasi',
  message = '',
  confirmText = 'Ya, lanjutkan',
  cancelText = 'Batal',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    const dialog = el('dialog', { class: 'dialog confirm-dialog' });
    let settled = false;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove();
    };

    const closeButton = el('button', {
      class: 'btn btn-ghost btn-icon dialog-close',
      type: 'button',
      attrs: { 'aria-label': 'Tutup dialog' },
    }, [icon('close')]);
    closeButton.addEventListener('click', () => finish(false));

    const cancelButton = el('button', {
      class: 'btn btn-secondary',
      type: 'button',
      text: cancelText,
    });
    cancelButton.addEventListener('click', () => finish(false));

    const confirmButton = el('button', {
      class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`,
      type: 'button',
      text: confirmText,
    });
    confirmButton.addEventListener('click', () => finish(true));

    dialog.appendChild(
      el('div', { class: 'dialog-head' }, [el('h2', { text: title }), closeButton])
    );
    dialog.appendChild(el('div', { class: 'dialog-body' }, [el('p', { text: message })]));
    dialog.appendChild(el('div', { class: 'dialog-actions' }, [cancelButton, confirmButton]));

    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish(false);
    });

    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    confirmButton.focus();
  });
}

/* ----------------------------------------------------------------- form */

function addPasswordToggle(control) {
  const wrapper = el('div', { class: 'input-affix' });
  const toggle = el('button', {
    class: 'affix-btn',
    type: 'button',
    attrs: { 'aria-label': 'Tampilkan password' },
  }, [icon('eye')]);

  toggle.addEventListener('click', () => {
    const show = control.type === 'password';
    control.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
    toggle.replaceChildren(icon(show ? 'eyeOff' : 'eye'));
  });

  control.parentNode.insertBefore(wrapper, control);
  wrapper.appendChild(control);
  wrapper.appendChild(toggle);
}

export function formField({
  id,
  label,
  type = 'text',
  name = id,
  value = '',
  options = null,
  attrs = {},
  hint = '',
}) {
  const base = { id, name, class: 'input', ...attrs };
  let control;

  if (type === 'select') {
    control = el('select', base);
    (options || []).forEach((option) => {
      control.appendChild(
        el('option', {
          value: option.value,
          text: option.label,
          disabled: Boolean(option.disabled),
        })
      );
    });
    control.value = value;
  } else if (type === 'textarea') {
    control = el('textarea', base);
    control.value = value;
  } else {
    control = el('input', { ...base, type, value });
  }

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  control.setAttribute('aria-describedby', hint ? `${errorId} ${hintId}` : errorId);

  const errorEl = el('p', {
    class: 'field-error',
    id: errorId,
    hidden: true,
    attrs: { role: 'alert' },
  });

  const wrap = el('div', { class: 'field' }, [
    el('label', { for: id, text: label }),
    control,
    hint ? el('p', { class: 'field-hint', id: hintId, text: hint }) : null,
    errorEl,
  ]);

  if (type === 'password') {
    addPasswordToggle(control);
  }

  return {
    wrap,
    control,
    errorEl,
    setError(message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
      control.setAttribute('aria-invalid', 'true');
      control.classList.add('is-invalid');
    },
    clearError() {
      errorEl.textContent = '';
      errorEl.hidden = true;
      control.removeAttribute('aria-invalid');
      control.classList.remove('is-invalid');
    },
  };
}

export function clearFieldErrors(fields) {
  Object.values(fields || {}).forEach((field) => field.clearError());
}

/**
 * Menampilkan ApiError: errors 422 dipetakan ke field, pesan utama ke alertHost.
 * Mengembalikan true bila ada minimal satu error field yang cocok.
 */
export function showFormError(error, fields, alertHost, fallbackMessage = '') {
  clearFieldErrors(fields);
  let matched = false;
  let firstInvalid = null;

  const errors = error && error.errors && typeof error.errors === 'object' ? error.errors : null;
  if (errors) {
    for (const [name, messages] of Object.entries(errors)) {
      const field = fields[name];
      if (!field) continue;
      const text = Array.isArray(messages) ? messages[0] : String(messages);
      field.setError(text || 'Nilai tidak valid.');
      if (!firstInvalid) firstInvalid = field.control;
      matched = true;
    }
  }

  if (alertHost) {
    const message = error && error.message ? error.message : 'Terjadi kesalahan.';
    if (matched && error && error.status === 422) {
      alertHost.replaceChildren(alertBox(message, 'error'));
    } else {
      alertHost.replaceChildren(alertBox(fallbackMessage || message, 'error'));
    }
    alertHost.hidden = false;
  }

  if (firstInvalid && typeof firstInvalid.focus === 'function') {
    firstInvalid.focus();
  }

  return matched;
}

export function setBusy(button, busy, busyText = 'Memproses…') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = busyText;
  } else {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
    }
  }
}

/* -------------------------------------------------------------- format data */

export function formatRupiah(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '-';
  return 'Rp ' + number.toLocaleString('id-ID');
}

export function formatTanggal(value) {
  if (!value || typeof value !== 'string') return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return value;
  }
}

export function formatWaktu(value) {
  if (!value || typeof value !== 'string') return '-';
  return value;
}

export function localDateString(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function roleLabel(role) {
  const labels = { admin: 'Admin', petugas: 'Petugas', penumpang: 'Penumpang' };
  return labels[role] || String(role || '-');
}

const STATUS_LABELS = {
  menunggu: 'Menunggu',
  dikonfirmasi: 'Dikonfirmasi',
  dibatalkan: 'Dibatalkan',
};

const STATUS_CLASSES = {
  menunggu: 'badge-warning',
  dikonfirmasi: 'badge-success',
  dibatalkan: 'badge-danger',
};

export function statusBadge(status) {
  return el('span', {
    class: `badge ${STATUS_CLASSES[status] || 'badge-neutral'}`,
  }, [el('span', { class: 'status-dot' }), STATUS_LABELS[status] || String(status || '-')]);
}

export function kelasBadge(kelas) {
  const classes = {
    Eksekutif: 'badge-primary',
    Bisnis: 'badge-info',
    Ekonomi: 'badge-neutral',
  };
  return el('span', {
    class: `badge ${classes[kelas] || 'badge-neutral'}`,
    text: kelas || '-',
  });
}

export function roleBadge(role) {
  const classes = {
    admin: 'badge-primary',
    petugas: 'badge-info',
    penumpang: 'badge-neutral',
  };
  return el('span', {
    class: `badge ${classes[role] || 'badge-neutral'}`,
    text: roleLabel(role),
  });
}

export function httpStatusBadge(code) {
  const number = Number(code);
  let variant = 'badge-neutral';
  if (number >= 500) variant = 'badge-danger';
  else if (number >= 400) variant = 'badge-warning';
  else if (number >= 200 && number < 300) variant = 'badge-success';
  return el('span', { class: `badge ${variant}`, text: String(code) });
}

export function badge(text, variant = 'neutral') {
  return el('span', { class: `badge badge-${variant}`, text: String(text) });
}

export function formatDuration(start, end) {
  if (typeof start !== 'string' || typeof end !== 'string') return '-';
  const startMatch = /^(\d{1,2}):(\d{2})/.exec(start);
  const endMatch = /^(\d{1,2}):(\d{2})/.exec(end);
  if (!startMatch || !endMatch) return '-';

  const startMinutes = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  let endMinutes = Number(endMatch[1]) * 60 + Number(endMatch[2]);
  if (endMinutes < startMinutes) endMinutes += 24 * 60;

  const total = endMinutes - startMinutes;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} menit`;
  if (minutes === 0) return `${hours} jam`;
  return `${hours} jam ${minutes} menit`;
}

/* ------------------------------------------------------------------- JWT */

function decodeJwtPart(part) {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** Membaca header & payload JWT hanya untuk ditampilkan (bukan verifikasi). */
export function decodeJwt(token) {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    return {
      header: decodeJwtPart(parts[0]),
      payload: decodeJwtPart(parts[1]),
    };
  } catch {
    return null;
  }
}

export function formatEpoch(seconds) {
  const date = new Date(Number(seconds) * 1000);
  if (Number.isNaN(date.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}
