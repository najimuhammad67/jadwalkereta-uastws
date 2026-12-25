import { apiRequest } from '../api.js';
import {
  el,
  pageHeader,
  formField,
  alertBox,
  loading,
  emptyState,
  noticeHost,
  formatRupiah,
  formatTanggal,
  kelasBadge,
  badge,
  clearFieldErrors,
  showFormError,
  icon,
  skeleton,
  confirmDialog,
  formatDuration,
} from '../ui.js';
import { getUser } from '../state.js';
import { pesanKereta, canManageKereta } from '../actions.js';
import { trainRow } from '../components.js';

const SORT_OPTIONS = [
  { value: 'nama_kereta:asc', label: 'Nama kereta (A–Z)' },
  { value: 'nama_kereta:desc', label: 'Nama kereta (Z–A)' },
  { value: 'harga:asc', label: 'Harga termurah' },
  { value: 'harga:desc', label: 'Harga termahal' },
  { value: 'jam_berangkat:asc', label: 'Jam berangkat paling awal' },
  { value: 'kapasitas:desc', label: 'Kapasitas terbesar' },
];

const KELAS_OPTIONS = [
  { value: 'Ekonomi', label: 'Ekonomi' },
  { value: 'Bisnis', label: 'Bisnis' },
  { value: 'Eksekutif', label: 'Eksekutif' },
];

function numberOrEmpty(raw) {
  const text = String(raw).trim();
  if (text === '') return '';
  const value = Number(text);
  return Number.isFinite(value) ? value : text;
}

function listUrl(filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.kelas) params.set('kelas', filters.kelas);
  if (filters.sort && filters.sort !== 'nama_kereta:asc') params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  const query = params.toString();
  return query ? `/kereta?${query}` : '/kereta';
}

/* ====================================================== Daftar kereta */

export async function keretaListPage(root, ctx) {
  const user = getUser();
  const manager = canManageKereta(user);
  const isAdmin = Boolean(user && user.role === 'admin');

  const initial = ctx.query || new URLSearchParams();
  const allowedKelas = ['', ...KELAS_OPTIONS.map((option) => option.value)];
  const allowedSort = SORT_OPTIONS.map((option) => option.value);
  const filters = {
    page: Math.max(1, Number(initial.get('page')) || 1),
    limit: 6,
    q: (initial.get('q') || '').slice(0, 100),
    kelas: allowedKelas.includes(initial.get('kelas') || '') ? initial.get('kelas') || '' : '',
    sort: allowedSort.includes(initial.get('sort') || '') ? initial.get('sort') : 'nama_kereta:asc',
  };

  const addButton = manager
    ? el('button', { class: 'btn btn-primary', type: 'button' }, [icon('plus'), 'Tambah kereta'])
    : null;

  root.appendChild(
    pageHeader(
      'Jadwal Kereta',
      'Cari kereta berdasarkan nama, kode, stasiun, atau kota tujuan. Gunakan filter kelas dan urutan untuk mempersempit hasil.',
      addButton ? el('div', { class: 'actions-row' }, [addButton]) : null
    )
  );

  const notice = noticeHost();
  root.appendChild(notice);

  function notify(message, type = 'info') {
    notice.replaceChildren(alertBox(message, type));
  }

  /* ---------------------------------------------------------- filter */
  const qField = formField({
    id: 'filter-q',
    label: 'Kata kunci',
    value: filters.q,
    attrs: { placeholder: 'Nama, kode, stasiun, kota…', maxlength: 100 },
  });
  const kelasField = formField({
    id: 'filter-kelas',
    label: 'Kelas',
    type: 'select',
    value: filters.kelas,
    options: [{ value: '', label: 'Semua kelas' }, ...KELAS_OPTIONS],
  });
  const sortField = formField({
    id: 'filter-sort',
    label: 'Urutkan',
    type: 'select',
    value: filters.sort,
    options: SORT_OPTIONS,
  });
  const resetFilterButton = el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    text: 'Reset filter',
  });

  const filterForm = el('form', { class: 'card filter-form', attrs: { novalidate: true, role: 'search' } }, [
    el('div', { class: 'filter-grid' }, [qField.wrap, kelasField.wrap, sortField.wrap]),
    el('div', { class: 'form-actions' }, [
      el('button', { class: 'btn btn-primary', type: 'submit' }, [icon('filter'), 'Terapkan filter']),
      resetFilterButton,
    ]),
  ]);

  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    ctx.navigate(
      listUrl({
        q: qField.control.value.trim(),
        kelas: kelasField.control.value,
        sort: sortField.control.value,
        page: 1,
      })
    );
  });

  resetFilterButton.addEventListener('click', () => {
    ctx.navigate('/kereta');
  });

  root.appendChild(filterForm);

  const resultInfo = el('p', { class: 'result-info' });
  const listHost = el('div', { class: 'stack' });
  const paginationHost = el('div', { class: 'pagination' });

  root.appendChild(el('section', { class: 'stack' }, [resultInfo, listHost, paginationHost]));

  let loadTicket = 0;

  function renderPagination(meta) {
    paginationHost.replaceChildren();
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
    prevButton.addEventListener('click', () => {
      if (filters.page > 1) {
        ctx.navigate(listUrl({ ...filters, page: filters.page - 1 }));
      }
    });

    const nextButton = el(
      'button',
      {
        class: 'btn btn-secondary btn-sm',
        type: 'button',
        disabled: meta.page >= meta.total_halaman,
      },
      ['Berikutnya', icon('arrowRight')]
    );
    nextButton.addEventListener('click', () => {
      if (filters.page < meta.total_halaman) {
        ctx.navigate(listUrl({ ...filters, page: filters.page + 1 }));
      }
    });

    paginationHost.appendChild(prevButton);
    paginationHost.appendChild(
      el('span', { class: 'page-info', text: `Halaman ${meta.page} dari ${meta.total_halaman}` })
    );
    paginationHost.appendChild(nextButton);
  }

  function renderList(items, meta) {
    resultInfo.textContent =
      meta.total > 0
        ? `Menampilkan ${items.length} dari ${meta.total} kereta.`
        : 'Tidak ada kereta yang cocok dengan filter.';

    if (!items.length) {
      listHost.replaceChildren(
        emptyState('Tidak ada kereta yang cocok. Coba ubah kata kunci atau reset filter.')
      );
      paginationHost.replaceChildren();
      return;
    }

    const rows = items.map((item) => {
      const actions = [
        el('a', { class: 'btn btn-secondary btn-sm', href: `#/kereta/${item.id}`, text: 'Detail' }),
      ];

      if (!user || user.role === 'penumpang') {
        actions.push(
          el('button', {
            class: 'btn btn-primary btn-sm',
            type: 'button',
            text: 'Pesan',
            on: { click: () => pesanKereta(item, ctx) },
          })
        );
      }

      if (manager) {
        const editButton = el(
          'button',
          { class: 'btn btn-secondary btn-sm', type: 'button' },
          [icon('edit'), 'Ubah']
        );
        editButton.addEventListener('click', () => startEdit(item));
        actions.push(editButton);
      }

      if (isAdmin) {
        const deleteButton = el(
          'button',
          { class: 'btn btn-danger btn-sm', type: 'button' },
          [icon('trash'), 'Hapus']
        );
        deleteButton.addEventListener('click', () => removeKereta(item));
        actions.push(deleteButton);
      }

      return trainRow(item, actions, manager ? 'train-row-manager' : '');
    });

    listHost.replaceChildren(el('div', { class: 'train-list' }, rows));
    renderPagination(meta);
  }

  async function loadList() {
    const ticket = ++loadTicket;
    const params = new URLSearchParams();
    params.set('page', String(filters.page));
    params.set('limit', String(filters.limit));
    params.set('sort', filters.sort);
    if (filters.q !== '') params.set('q', filters.q);
    if (filters.kelas !== '') params.set('kelas', filters.kelas);

    listHost.replaceChildren(skeleton(3));
    paginationHost.replaceChildren();

    try {
      const response = await apiRequest('/kereta?' + params.toString());
      if (!ctx.isCurrent() || ticket !== loadTicket) return;

      if (response.data.length === 0 && filters.page > 1 && response.meta.total > 0) {
        filters.page = response.meta.total_halaman;
        await loadList();
        return;
      }

      renderList(response.data, response.meta);
    } catch (error) {
      if (!ctx.isCurrent() || ticket !== loadTicket) return;
      resultInfo.textContent = '';
      listHost.replaceChildren(alertBox(error.message, 'error'));
    }
  }

  /* ------------------------------------------------- pengelolaan kereta */
  let editingId = null;
  let managementDialog = null;
  let dialogTitle;
  let dialogSubtitle;
  let formAlert;
  let submitKeretaButton;
  let cancelDialogButton;
  const formFields = {};

  function resetKeretaForm() {
    editingId = null;
    clearFieldErrors(formFields);
    Object.values(formFields).forEach((field) => {
      if (field.control.tagName !== 'SELECT') {
        field.control.value = '';
      }
    });
    formFields.kelas.control.value = 'Ekonomi';
    if (dialogTitle) dialogTitle.textContent = 'Tambah kereta';
    if (dialogSubtitle) dialogSubtitle.textContent = 'Lengkapi seluruh kolom. Validasi dan pengecekan kode unik dilakukan di server.';
    if (submitKeretaButton) {
      submitKeretaButton.textContent = 'Simpan kereta';
      submitKeretaButton.disabled = false;
    }
    if (formAlert) {
      formAlert.hidden = true;
      formAlert.replaceChildren();
    }
    if (cancelDialogButton) cancelDialogButton.hidden = true;
  }

  function startEdit(item) {
    if (!managementDialog) return;
    editingId = item.id;
    clearFieldErrors(formFields);
    formAlert.hidden = true;
    formAlert.replaceChildren();

    formFields.kode_kereta.control.value = item.kode_kereta;
    formFields.nama_kereta.control.value = item.nama_kereta;
    formFields.kelas.control.value = item.kelas;
    formFields.stasiun_asal.control.value = item.stasiun_asal;
    formFields.stasiun_tujuan.control.value = item.stasiun_tujuan;
    formFields.kota_tujuan.control.value = item.kota_tujuan;
    formFields.lat_tujuan.control.value = String(item.lat_tujuan);
    formFields.lon_tujuan.control.value = String(item.lon_tujuan);
    formFields.jam_berangkat.control.value = item.jam_berangkat;
    formFields.jam_tiba.control.value = item.jam_tiba;
    formFields.harga.control.value = String(item.harga);
    formFields.kapasitas.control.value = String(item.kapasitas);

    dialogTitle.textContent = 'Ubah kereta';
    dialogSubtitle.textContent = `${item.kode_kereta} · ${item.nama_kereta}`;
    submitKeretaButton.textContent = 'Perbarui kereta';
    submitKeretaButton.disabled = false;
    cancelDialogButton.hidden = false;

    managementDialog.showModal();
    formFields.nama_kereta.control.focus();
  }

  function openCreateDialog() {
    if (!managementDialog) return;
    resetKeretaForm();
    managementDialog.showModal();
    formFields.kode_kereta.control.focus();
  }

  async function removeKereta(item) {
    const confirmed = await confirmDialog({
      title: 'Hapus kereta?',
      message: `Hapus kereta ${item.nama_kereta} (${item.kode_kereta})? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus kereta',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await apiRequest(`/kereta/${item.id}`, { method: 'DELETE' });
      if (!ctx.isCurrent()) return;
      notify(`Kereta ${item.nama_kereta} (${item.kode_kereta}) berhasil dihapus.`, 'success');
      if (editingId === item.id) resetKeretaForm();
      await loadList();
    } catch (error) {
      if (!ctx.isCurrent()) return;
      notify(error.message, 'error');
    }
  }

  if (manager) {
    formFields.kode_kereta = formField({
      id: 'kereta-kode',
      label: 'Kode kereta',
      hint: '3–10 karakter: huruf kapital, angka, atau tanda hubung.',
      attrs: { required: true, maxlength: 10, placeholder: 'Contoh: TKS-02' },
    });
    formFields.nama_kereta = formField({
      id: 'kereta-nama',
      label: 'Nama kereta',
      attrs: { required: true, minlength: 3, maxlength: 100, placeholder: 'Contoh: Taksaka' },
    });
    formFields.kelas = formField({
      id: 'kereta-kelas',
      label: 'Kelas',
      type: 'select',
      value: 'Ekonomi',
      options: KELAS_OPTIONS,
    });
    formFields.stasiun_asal = formField({
      id: 'kereta-asal',
      label: 'Stasiun asal',
      attrs: { required: true, minlength: 3, maxlength: 100, placeholder: 'Contoh: Gambir' },
    });
    formFields.stasiun_tujuan = formField({
      id: 'kereta-tujuan',
      label: 'Stasiun tujuan',
      attrs: { required: true, minlength: 3, maxlength: 100, placeholder: 'Contoh: Yogyakarta' },
    });
    formFields.kota_tujuan = formField({
      id: 'kereta-kota',
      label: 'Kota tujuan',
      attrs: { required: true, minlength: 2, maxlength: 100, placeholder: 'Contoh: Yogyakarta' },
    });
    formFields.lat_tujuan = formField({
      id: 'kereta-lat',
      label: 'Latitude tujuan',
      type: 'number',
      attrs: { required: true, step: 'any', min: '-90', max: '90', placeholder: '-7.7956' },
    });
    formFields.lon_tujuan = formField({
      id: 'kereta-lon',
      label: 'Longitude tujuan',
      type: 'number',
      attrs: { required: true, step: 'any', min: '-180', max: '180', placeholder: '110.3695' },
    });
    formFields.jam_berangkat = formField({
      id: 'kereta-berangkat',
      label: 'Jam berangkat',
      type: 'time',
      attrs: { required: true },
    });
    formFields.jam_tiba = formField({
      id: 'kereta-tiba',
      label: 'Jam tiba',
      type: 'time',
      attrs: { required: true },
    });
    formFields.harga = formField({
      id: 'kereta-harga',
      label: 'Harga tiket (Rp)',
      type: 'number',
      attrs: { required: true, step: '1000', min: '1000', placeholder: '250000' },
    });
    formFields.kapasitas = formField({
      id: 'kereta-kapasitas',
      label: 'Kapasitas (kursi)',
      type: 'number',
      attrs: { required: true, step: '1', min: '1', max: '1000', placeholder: '300' },
    });

    dialogTitle = el('h2', { attrs: { id: 'dialog-kereta-title' }, text: 'Tambah kereta' });
    dialogSubtitle = el('p', {
      text: 'Lengkapi seluruh kolom. Validasi dan pengecekan kode unik dilakukan di server.',
    });
    formAlert = el('div', { hidden: true });
    submitKeretaButton = el('button', {
      class: 'btn btn-primary',
      type: 'submit',
      text: 'Simpan kereta',
    });
    cancelDialogButton = el('button', {
      class: 'btn btn-secondary',
      type: 'button',
      text: 'Batal',
    });

    const closeButton = el(
      'button',
      {
        class: 'btn btn-ghost btn-icon dialog-close',
        type: 'button',
        attrs: { 'aria-label': 'Tutup dialog' },
      },
      [icon('close')]
    );

    const form = el('form', { class: 'dialog-form', attrs: { novalidate: true } }, [
      el('div', { class: 'dialog-body stack' }, [
        formAlert,
        el('fieldset', { class: 'form-section' }, [
          el('legend', { text: 'Identitas kereta' }),
          el('div', { class: 'form-grid' }, [
            formFields.kode_kereta.wrap,
            formFields.nama_kereta.wrap,
            formFields.kelas.wrap,
          ]),
        ]),
        el('fieldset', { class: 'form-section' }, [
          el('legend', { text: 'Rute' }),
          el('div', { class: 'form-grid' }, [
            formFields.stasiun_asal.wrap,
            formFields.stasiun_tujuan.wrap,
            formFields.kota_tujuan.wrap,
            formFields.lat_tujuan.wrap,
            formFields.lon_tujuan.wrap,
          ]),
        ]),
        el('fieldset', { class: 'form-section' }, [
          el('legend', { text: 'Jadwal, harga & kapasitas' }),
          el('div', { class: 'form-grid' }, [
            formFields.jam_berangkat.wrap,
            formFields.jam_tiba.wrap,
            formFields.harga.wrap,
            formFields.kapasitas.wrap,
          ]),
        ]),
      ]),
      el('div', { class: 'dialog-actions' }, [cancelDialogButton, submitKeretaButton]),
    ]);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFieldErrors(formFields);
      formAlert.hidden = true;
      formAlert.replaceChildren();

      const body = {
        kode_kereta: formFields.kode_kereta.control.value.trim(),
        nama_kereta: formFields.nama_kereta.control.value.trim(),
        kelas: formFields.kelas.control.value,
        stasiun_asal: formFields.stasiun_asal.control.value.trim(),
        stasiun_tujuan: formFields.stasiun_tujuan.control.value.trim(),
        kota_tujuan: formFields.kota_tujuan.control.value.trim(),
        lat_tujuan: numberOrEmpty(formFields.lat_tujuan.control.value),
        lon_tujuan: numberOrEmpty(formFields.lon_tujuan.control.value),
        jam_berangkat: formFields.jam_berangkat.control.value,
        jam_tiba: formFields.jam_tiba.control.value,
        harga: numberOrEmpty(formFields.harga.control.value),
        kapasitas: numberOrEmpty(formFields.kapasitas.control.value),
      };

      const wasEditing = editingId !== null;
      const targetId = editingId;

      submitKeretaButton.disabled = true;
      submitKeretaButton.textContent = 'Menyimpan…';

      try {
        const response = await apiRequest(
          wasEditing ? `/kereta/${targetId}` : '/kereta',
          { method: wasEditing ? 'PUT' : 'POST', body }
        );
        if (!ctx.isCurrent()) return;

        const saved = response.data;
        resetKeretaForm();
        managementDialog.close();
        notify(
          `Kereta ${saved.nama_kereta} (${saved.kode_kereta}) berhasil ${
            wasEditing ? 'diperbarui' : 'ditambahkan'
          }.`,
          'success'
        );
        await loadList();
      } catch (error) {
        if (!ctx.isCurrent()) return;
        showFormError(error, formFields, formAlert);
        submitKeretaButton.disabled = false;
        submitKeretaButton.textContent = wasEditing ? 'Perbarui kereta' : 'Simpan kereta';
      }
    });

    closeButton.addEventListener('click', () => managementDialog.close());
    cancelDialogButton.addEventListener('click', () => managementDialog.close());

    managementDialog = el(
      'dialog',
      { class: 'dialog dialog-wide', attrs: { 'aria-labelledby': 'dialog-kereta-title' } },
      [
        el('div', { class: 'dialog-head' }, [
          el('div', {}, [dialogTitle, dialogSubtitle]),
          closeButton,
        ]),
        form,
      ]
    );
    managementDialog.addEventListener('close', resetKeretaForm);

    root.appendChild(managementDialog);
    addButton.addEventListener('click', openCreateDialog);
  }

  await loadList();
}

/* ====================================================== Detail kereta */

function weatherStat(label, value) {
  return el('div', { class: 'stat' }, [
    el('span', { class: 'stat-label', text: label }),
    el('strong', { class: 'stat-value', text: String(value) }),
  ]);
}

function routeStop(time, station, note, isEnd) {
  return el('div', { class: `route-stop${isEnd ? ' is-end' : ''}` }, [
    el('span', { class: 'route-time', text: time }),
    el('span', { class: 'route-marker', attrs: { 'aria-hidden': 'true' } }),
    el('span', { class: 'route-station' }, [
      el('strong', { text: station }),
      el('span', { text: note }),
    ]),
  ]);
}

function fact(label, value, mono = false) {
  return el('div', { class: 'fact' }, [
    el('span', { class: 'fact-label', text: label }),
    el('span', { class: `fact-value${mono ? ' mono' : ''}`, text: String(value) }),
  ]);
}

export async function keretaDetailPage(root, ctx) {
  root.replaceChildren(
    el('div', { class: 'stack' }, [loading('Memuat detail kereta…'), skeleton(3)])
  );

  let kereta;
  try {
    const response = await apiRequest(`/kereta/${encodeURIComponent(ctx.params.id)}`);
    kereta = response.data;
  } catch (error) {
    if (!ctx.isCurrent()) return;
    root.replaceChildren(
      el('section', { class: 'card stack' }, [
        el('h1', { text: 'Detail Kereta' }),
        alertBox(error.message, 'error'),
        el('a', { class: 'btn btn-primary', href: '#/kereta', text: 'Kembali ke daftar kereta' }),
      ])
    );
    return;
  }

  if (!ctx.isCurrent()) return;
  root.replaceChildren();

  const user = getUser();
  const canOrder = !user || user.role === 'penumpang';

  root.appendChild(
    el('nav', { class: 'breadcrumb', attrs: { 'aria-label': 'Breadcrumb' } }, [
      el('a', { href: '#/kereta', text: 'Jadwal Kereta' }),
      el('span', { text: '/' }),
      el('span', { text: kereta.nama_kereta }),
    ])
  );

  root.appendChild(
    el('header', { class: 'detail-header' }, [
      el('div', { class: 'train-meta' }, [
        el('span', { class: 'train-code', text: kereta.kode_kereta }),
        kelasBadge(kereta.kelas),
      ]),
      el('h1', { text: kereta.nama_kereta }),
      el('p', {
        class: 'page-subtitle',
        text: `${kereta.stasiun_asal} → ${kereta.stasiun_tujuan} · ${formatRupiah(kereta.harga)} per penumpang`,
      }),
    ])
  );

  const weatherHost = el('div', { class: 'stack' }, [loading('Memuat cuaca…')]);
  const holidayHost = el('div', { class: 'stack' }, [loading('Memuat hari libur…')]);
  const tahunIni = new Date().getFullYear();

  const routeCard = el('section', { class: 'card stack' }, [
    el('div', { class: 'section-head' }, [
      el('h2', { class: 'section-title', text: 'Rute perjalanan' }),
      el('span', { class: 'route-duration' }, [
        icon('clock'),
        formatDuration(kereta.jam_berangkat, kereta.jam_tiba),
      ]),
    ]),
    el('div', { class: 'route-timeline' }, [
      routeStop(kereta.jam_berangkat, kereta.stasiun_asal, 'Stasiun asal', false),
      routeStop(kereta.jam_tiba, kereta.stasiun_tujuan, `Kota tujuan: ${kereta.kota_tujuan}`, true),
    ]),
    el('div', { class: 'fact-grid' }, [
      fact('Kode kereta', kereta.kode_kereta, true),
      fact('Kelas', kereta.kelas),
      fact('Harga', formatRupiah(kereta.harga), true),
      fact('Kapasitas', `${kereta.kapasitas} kursi`, true),
    ]),
  ]);

  const weatherCard = el('section', { class: 'card stack' }, [
    el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { class: 'section-title', text: `Cuaca di ${kereta.kota_tujuan}` }),
        el('p', { class: 'muted small', text: 'Open-Meteo · data terkini, cache 30 menit' }),
      ]),
      icon('cloud'),
    ]),
    weatherHost,
  ]);

  const holidayCard = el('section', { class: 'card stack' }, [
    el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { class: 'section-title', text: `Hari libur nasional ${tahunIni}` }),
        el('p', { class: 'muted small', text: 'Nager.Date · cache 24 jam' }),
      ]),
      icon('calendar'),
    ]),
    holidayHost,
  ]);

  const priceAside = el('aside', { class: 'card booking-aside sticky-card' }, [
    el('p', { class: 'eyebrow', text: 'Harga tiket' }),
    el('div', { class: 'aside-price' }, [
      formatRupiah(kereta.harga),
      el('span', { text: 'per penumpang' }),
    ]),
    el('hr', { class: 'divider' }),
    el('dl', { class: 'summary-rows' }, [
      el('div', { class: 'summary-row' }, [el('dt', { text: 'Kelas' }), el('dd', { text: kereta.kelas })]),
      el('div', { class: 'summary-row' }, [el('dt', { text: 'Kapasitas' }), el('dd', { text: `${kereta.kapasitas} kursi` })]),
      el('div', { class: 'summary-row' }, [el('dt', { text: 'Kode' }), el('dd', { class: 'mono', text: kereta.kode_kereta })]),
    ]),
    canOrder
      ? el('button', {
          class: 'btn btn-primary btn-block',
          type: 'button',
          on: { click: () => pesanKereta(kereta, ctx) },
        }, [icon('ticket'), 'Pesan kereta ini'])
      : el('p', {
          class: 'muted small',
          text: 'Pemesanan hanya dapat dibuat oleh akun penumpang.',
        }),
    el('a', { class: 'btn btn-secondary btn-block', href: '#/kereta', text: 'Kembali ke daftar' }),
  ]);

  root.appendChild(
    el('div', { class: 'detail-layout' }, [
      el('div', { class: 'stack' }, [
        routeCard,
        el('div', { class: 'grid-2' }, [weatherCard, holidayCard]),
      ]),
      priceAside,
    ])
  );

  async function loadCuaca() {
    try {
      const response = await apiRequest(`/kereta/${kereta.id}/cuaca`);
      if (!ctx.isCurrent()) return;
      const data = response.data;
      const cuaca = data.cuaca;
      weatherHost.replaceChildren(
        el('div', { class: 'weather-now' }, [
          el('span', { class: 'condition', text: cuaca.kondisi }),
          el('strong', { class: 'temp', text: `${cuaca.suhu_c} °C` }),
        ]),
        el('div', { class: 'weather-grid' }, [
          weatherStat('Terasa', `${cuaca.terasa_c} °C`),
          weatherStat('Kelembapan', `${cuaca.kelembapan_persen}%`),
          weatherStat('Kecepatan angin', `${cuaca.kecepatan_angin_kmh} km/jam`),
          weatherStat('Curah hujan', `${cuaca.curah_hujan_mm} mm`),
        ]),
        el('div', { class: 'weather-note' }, [
          el('span', {
            text: `Waktu lokal: ${cuaca.waktu_lokal} · Sumber: ${data.sumber.nama} (${data.sumber.lisensi})`,
          }),
          badge(
            data.diambil_dari === 'cache' ? 'Dari cache' : 'Data live',
            data.diambil_dari === 'cache' ? 'neutral' : 'success'
          ),
        ]),
        ...(data.peringatan ? [alertBox(data.peringatan, 'warning')] : [])
      );
    } catch (error) {
      if (!ctx.isCurrent()) return;
      weatherHost.replaceChildren(alertBox(error.message, 'warning'));
    }
  }

  async function loadHolidays() {
    try {
      const response = await apiRequest(`/hari-libur?tahun=${tahunIni}`);
      if (!ctx.isCurrent()) return;
      const data = response.data;

      const list = el('ul', { class: 'holiday-list' });
      data.hari_libur.forEach((item) => {
        list.appendChild(
          el('li', { class: 'holiday-item' }, [
            el('span', { class: 'holiday-date', text: formatTanggal(item.tanggal) }),
            el('span', { class: 'holiday-name', text: item.nama }),
          ])
        );
      });

      holidayHost.replaceChildren(
        el('div', { class: 'weather-note' }, [
          el('span', {
            text: `${data.jumlah} hari libur · Sumber: ${data.sumber.nama}`,
          }),
          badge(
            data.diambil_dari === 'cache' ? 'Dari cache' : 'Data live',
            data.diambil_dari === 'cache' ? 'neutral' : 'success'
          ),
        ]),
        ...(data.peringatan ? [alertBox(data.peringatan, 'warning')] : []),
        data.hari_libur.length
          ? list
          : emptyState('Tidak ada data hari libur untuk tahun ini.')
      );
    } catch (error) {
      if (!ctx.isCurrent()) return;
      holidayHost.replaceChildren(alertBox(error.message, 'warning'));
    }
  }

  await Promise.all([loadCuaca(), loadHolidays()]);
}
