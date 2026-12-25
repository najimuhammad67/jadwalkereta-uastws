import { apiRequest } from '../api.js';
import {
  el,
  pageHeader,
  formField,
  alertBox,
  emptyState,
  noticeHost,
  roleLabel,
  httpStatusBadge,
  badge,
  confirmDialog,
  icon,
  skeleton,
} from '../ui.js';
import { getUser } from '../state.js';

/* ============================================================= Pengguna */

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'petugas', label: 'Petugas' },
  { value: 'penumpang', label: 'Penumpang' },
];

function tableWrap(table) {
  return el('div', { class: 'table-wrap' }, [table]);
}

function cell(content, className = '', label = '') {
  const td = el('td', className ? { class: className } : {});
  if (label) td.dataset.label = label;
  if (content instanceof Node) {
    td.appendChild(content);
  } else {
    td.textContent = content === null || content === undefined || content === '' ? '-' : String(content);
  }
  return td;
}

function headCell(label) {
  return el('th', { attrs: { scope: 'col' }, text: label });
}

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function renderPagination(host, meta, onChange) {
  host.replaceChildren();
  if (!meta || meta.total_halaman <= 1) return;

  const prevButton = el(
    'button',
    {
      class: 'btn btn-secondary btn-sm',
      type: 'button',
      disabled: meta.page <= 1,
    },
    [icon('arrowLeft'), 'Sebelumnya']
  );
  prevButton.addEventListener('click', () => onChange(meta.page - 1));

  const nextButton = el(
    'button',
    {
      class: 'btn btn-secondary btn-sm',
      type: 'button',
      disabled: meta.page >= meta.total_halaman,
    },
    ['Berikutnya', icon('arrowRight')]
  );
  nextButton.addEventListener('click', () => onChange(meta.page + 1));

  host.appendChild(prevButton);
  host.appendChild(
    el('span', { class: 'page-info', text: `Halaman ${meta.page} dari ${meta.total_halaman}` })
  );
  host.appendChild(nextButton);
}

export async function penggunaPage(root, ctx) {
  const currentUser = getUser();
  const filters = { page: 1, limit: 10, q: '', role: '' };

  root.appendChild(
    pageHeader(
      'Pengguna & Role',
      'Daftar seluruh akun terdaftar. Admin dapat mengubah role pengguna lain; perubahan langsung berlaku pada pengecekan otorisasi berikutnya.'
    )
  );

  const notice = noticeHost();
  root.appendChild(notice);

  function notify(message, type = 'info') {
    notice.replaceChildren(alertBox(message, type));
  }

  const qField = formField({
    id: 'user-q',
    label: 'Cari pengguna',
    attrs: { placeholder: 'Nama, username, atau email…', maxlength: 100 },
  });
  const roleField = formField({
    id: 'user-role-filter',
    label: 'Filter role',
    type: 'select',
    value: '',
    options: [{ value: '', label: 'Semua role' }, ...ROLE_OPTIONS],
  });
  const resetButton = el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    text: 'Reset filter',
  });

  const filterForm = el('form', { class: 'card filter-form', attrs: { novalidate: true, role: 'search' } }, [
    el('div', { class: 'filter-grid' }, [qField.wrap, roleField.wrap]),
    el('div', { class: 'form-actions' }, [
      el('button', { class: 'btn btn-primary', type: 'submit' }, [icon('filter'), 'Terapkan filter']),
      resetButton,
    ]),
  ]);

  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    filters.page = 1;
    filters.q = qField.control.value.trim();
    filters.role = roleField.control.value;
    loadList();
  });

  resetButton.addEventListener('click', () => {
    qField.control.value = '';
    roleField.control.value = '';
    filters.page = 1;
    filters.q = '';
    filters.role = '';
    loadList();
  });

  const resultInfo = el('p', { class: 'result-info' });
  const listHost = el('div', { class: 'stack' });
  const paginationHost = el('div', { class: 'pagination' });

  root.appendChild(filterForm);
  root.appendChild(el('section', { class: 'stack' }, [resultInfo, listHost, paginationHost]));

  let loadTicket = 0;

  function userRow(item) {
    const isSelf = Boolean(currentUser && currentUser.id === item.id);

    const roleSelect = el(
      'select',
      {
        class: 'input input-sm',
        attrs: { 'aria-label': `Role untuk ${item.username}` },
        disabled: isSelf,
      },
      ROLE_OPTIONS.map((option) => el('option', { value: option.value, text: option.label }))
    );
    roleSelect.value = item.role;

    const saveButton = el('button', {
      class: 'btn btn-primary btn-sm',
      type: 'button',
      text: 'Simpan',
      disabled: isSelf,
    });

    saveButton.addEventListener('click', async () => {
      const nextRole = roleSelect.value;
      if (nextRole === item.role) {
        notify(`Role ${item.username} tidak berubah.`, 'info');
        return;
      }
      const confirmed = await confirmDialog({
        title: 'Ubah role pengguna?',
        message: `Ubah role ${item.nama} (@${item.username}) dari ${roleLabel(item.role)} menjadi ${roleLabel(nextRole)}?`,
        confirmText: 'Ubah role',
      });
      if (!confirmed) {
        roleSelect.value = item.role;
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Menyimpan…';
      try {
        const response = await apiRequest(`/users/${item.id}/role`, {
          method: 'PATCH',
          body: { role: nextRole },
        });
        if (!ctx.isCurrent()) return;
        notify(
          `Role ${response.data.nama} (@${response.data.username}) berhasil diubah menjadi ${roleLabel(response.data.role)}.`,
          'success'
        );
        await loadList();
      } catch (error) {
        if (!ctx.isCurrent()) return;
        notify(error.message, 'error');
        saveButton.disabled = false;
        saveButton.textContent = 'Simpan';
      }
    });

    const actionCell = isSelf
      ? el('span', { class: 'muted small', text: 'Akun Anda - role tidak dapat diubah sendiri.' })
      : el('div', { class: 'actions-row' }, [roleSelect, saveButton]);

    const userCell = el('div', { class: 'user-cell' }, [
      el('span', { class: 'avatar', text: initials(item.nama) }),
      el('div', {}, [
        el('strong', { text: item.nama }),
        el('div', { class: 'muted small' }, [`@${item.username} · #${item.id}`]),
      ]),
    ]);

    const roleBadge = badge(
      roleLabel(item.role),
      item.role === 'admin' ? 'primary' : item.role === 'petugas' ? 'info' : 'neutral'
    );

    return el('tr', {}, [
      cell(userCell, '', 'Pengguna'),
      cell(item.email, 'small', 'Email'),
      cell(roleBadge, '', 'Role'),
      cell(item.created_at, 'nowrap small', 'Terdaftar'),
      cell(actionCell, 'cell-actions', 'Aksi'),
    ]);
  }

  function renderTable(items, meta) {
    resultInfo.textContent =
      meta.total > 0
        ? `Menampilkan ${items.length} dari ${meta.total} pengguna.`
        : 'Tidak ada pengguna yang cocok dengan filter.';

    if (!items.length) {
      listHost.replaceChildren(
        emptyState('Tidak ada pengguna yang cocok. Coba ubah kata kunci atau reset filter.')
      );
      paginationHost.replaceChildren();
      return;
    }

    const thead = el('thead', {}, [
      el('tr', {}, [
        headCell('Pengguna'),
        headCell('Email'),
        headCell('Role'),
        headCell('Terdaftar'),
        headCell('Aksi'),
      ]),
    ]);

    const tbody = el('tbody');
    items.forEach((item) => tbody.appendChild(userRow(item)));

    listHost.replaceChildren(tableWrap(el('table', { class: 'data-table' }, [thead, tbody])));
    renderPagination(paginationHost, meta, (page) => {
      if (page < 1 || page > meta.total_halaman || page === filters.page) return;
      filters.page = page;
      loadList();
    });
  }

  async function loadList() {
    const ticket = ++loadTicket;
    const params = new URLSearchParams();
    params.set('page', String(filters.page));
    params.set('limit', String(filters.limit));
    params.set('sort', 'id:asc');
    if (filters.q !== '') params.set('q', filters.q);
    if (filters.role !== '') params.set('role', filters.role);

    listHost.replaceChildren(skeleton(3));
    paginationHost.replaceChildren();

    try {
      const response = await apiRequest('/users?' + params.toString());
      if (!ctx.isCurrent() || ticket !== loadTicket) return;

      if (response.data.length === 0 && filters.page > 1 && response.meta.total > 0) {
        filters.page = response.meta.total_halaman;
        await loadList();
        return;
      }

      renderTable(response.data, response.meta);
    } catch (error) {
      if (!ctx.isCurrent() || ticket !== loadTicket) return;
      resultInfo.textContent = '';
      listHost.replaceChildren(alertBox(error.message, 'error'));
    }
  }

  await loadList();
}

/* ================================================================= Log */

const TIPE_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'request', label: 'Request API' },
  { value: 'pihak_ketiga', label: 'Pihak ketiga' },
];

const LOG_SORT_OPTIONS = [
  { value: 'waktu:desc', label: 'Terbaru' },
  { value: 'waktu:asc', label: 'Terlama' },
  { value: 'durasi_ms:desc', label: 'Durasi terbesar' },
  { value: 'status:desc', label: 'Status terbesar' },
];

export async function logPage(root, ctx) {
  const filters = { page: 1, limit: 20, status: '', username: '', tipe: '', sort: 'waktu:desc' };

  root.appendChild(
    pageHeader(
      'Log API',
      'Catatan setiap request API dan panggilan pihak ketiga. Log tidak pernah menyimpan password, token, body, header, atau query string.'
    )
  );

  root.appendChild(
    el('div', { class: 'alert alert-info' }, [
      el('strong', { text: 'Privasi log: ' }),
      el('span', {
        text: 'password, token, body request, header, dan query string tidak dicatat; kolom keterangan hanya berisi ringkasan aman.',
      }),
    ])
  );

  const statusField = formField({
    id: 'log-status',
    label: 'Status HTTP',
    attrs: { type: 'number', inputmode: 'numeric', placeholder: 'Contoh: 200', min: '100', max: '599' },
  });
  const usernameField = formField({
    id: 'log-username',
    label: 'Username',
    attrs: { placeholder: 'Contoh: admin', maxlength: 50 },
  });
  const tipeField = formField({
    id: 'log-tipe',
    label: 'Tipe',
    type: 'select',
    value: '',
    options: TIPE_OPTIONS,
  });
  const sortField = formField({
    id: 'log-sort',
    label: 'Urutkan',
    type: 'select',
    value: 'waktu:desc',
    options: LOG_SORT_OPTIONS,
  });
  const resetButton = el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    text: 'Reset filter',
  });

  const filterForm = el('form', { class: 'card filter-form', attrs: { novalidate: true, role: 'search' } }, [
    el('div', { class: 'filter-grid' }, [
      statusField.wrap,
      usernameField.wrap,
      tipeField.wrap,
      sortField.wrap,
    ]),
    el('div', { class: 'form-actions' }, [
      el('button', { class: 'btn btn-primary', type: 'submit' }, [icon('filter'), 'Terapkan filter']),
      resetButton,
    ]),
  ]);

  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    filters.page = 1;
    filters.status = statusField.control.value.trim();
    filters.username = usernameField.control.value.trim();
    filters.tipe = tipeField.control.value;
    filters.sort = sortField.control.value;
    loadList();
  });

  resetButton.addEventListener('click', () => {
    statusField.control.value = '';
    usernameField.control.value = '';
    tipeField.control.value = '';
    sortField.control.value = 'waktu:desc';
    filters.page = 1;
    filters.status = '';
    filters.username = '';
    filters.tipe = '';
    filters.sort = 'waktu:desc';
    loadList();
  });

  const resultInfo = el('p', { class: 'result-info' });
  const listHost = el('div', { class: 'stack' });
  const paginationHost = el('div', { class: 'pagination' });

  root.appendChild(filterForm);
  root.appendChild(el('section', { class: 'stack' }, [resultInfo, listHost, paginationHost]));

  let loadTicket = 0;

  function logRow(item) {
    const tipeBadge = badge(
      item.tipe === 'pihak_ketiga' ? 'Pihak ketiga' : 'Request API',
      item.tipe === 'pihak_ketiga' ? 'info' : 'neutral'
    );

    return el('tr', {}, [
      cell(item.waktu, 'nowrap mono small', 'Waktu'),
      cell(tipeBadge, '', 'Tipe'),
      cell(item.method, 'mono small', 'Method'),
      cell(item.path, 'mono small path-cell', 'Path'),
      cell(httpStatusBadge(item.status), '', 'Status'),
      cell(item.ip, 'mono small nowrap', 'IP'),
      cell(item.username || '-', 'small', 'Username'),
      cell(`${item.durasi_ms} ms`, 'nowrap small', 'Durasi'),
      cell(item.keterangan || '-', 'small', 'Keterangan'),
    ]);
  }

  function renderTable(items, meta) {
    resultInfo.textContent =
      meta.total > 0
        ? `Menampilkan ${items.length} dari ${meta.total} baris log.`
        : 'Tidak ada baris log yang cocok dengan filter.';

    if (!items.length) {
      listHost.replaceChildren(
        emptyState('Tidak ada log yang cocok. Coba longgarkan filter atau reset filter.')
      );
      paginationHost.replaceChildren();
      return;
    }

    const thead = el('thead', {}, [
      el('tr', {}, [
        headCell('Waktu'),
        headCell('Tipe'),
        headCell('Method'),
        headCell('Path'),
        headCell('Status'),
        headCell('IP'),
        headCell('Username'),
        headCell('Durasi'),
        headCell('Keterangan'),
      ]),
    ]);

    const tbody = el('tbody');
    items.forEach((item) => tbody.appendChild(logRow(item)));

    listHost.replaceChildren(
      tableWrap(el('table', { class: 'data-table data-table-log' }, [thead, tbody]))
    );
    renderPagination(paginationHost, meta, (page) => {
      if (page < 1 || page > meta.total_halaman || page === filters.page) return;
      filters.page = page;
      loadList();
    });
  }

  async function loadList() {
    const ticket = ++loadTicket;
    const params = new URLSearchParams();
    params.set('page', String(filters.page));
    params.set('limit', String(filters.limit));
    params.set('sort', filters.sort);

    if (filters.status !== '') {
      if (!/^\d{3}$/.test(filters.status)) {
        resultInfo.textContent = '';
        listHost.replaceChildren(
          alertBox('Status harus berupa angka tiga digit, contoh 200 atau 404.', 'error')
        );
        paginationHost.replaceChildren();
        return;
      }
      params.set('status', filters.status);
    }
    if (filters.username !== '') params.set('username', filters.username);
    if (filters.tipe !== '') params.set('tipe', filters.tipe);

    listHost.replaceChildren(skeleton(4));
    paginationHost.replaceChildren();

    try {
      const response = await apiRequest('/logs?' + params.toString());
      if (!ctx.isCurrent() || ticket !== loadTicket) return;

      if (response.data.length === 0 && filters.page > 1 && response.meta.total > 0) {
        filters.page = response.meta.total_halaman;
        await loadList();
        return;
      }

      renderTable(response.data, response.meta);
    } catch (error) {
      if (!ctx.isCurrent() || ticket !== loadTicket) return;
      resultInfo.textContent = '';
      listHost.replaceChildren(alertBox(error.message, 'error'));
    }
  }

  await loadList();
}
