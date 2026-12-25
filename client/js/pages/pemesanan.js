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
  formatWaktu,
  statusBadge,
  clearFieldErrors,
  showFormError,
  localDateString,
  confirmDialog,
  icon,
  skeleton,
} from '../ui.js';
import { getUser, getSelectedKereta, clearSelectedKereta } from '../state.js';

const STATUS_OPTIONS = [
  { value: 'menunggu', label: 'Menunggu' },
  { value: 'dikonfirmasi', label: 'Dikonfirmasi' },
  { value: 'dibatalkan', label: 'Dibatalkan' },
];

const STATUS_TABS = [
  { value: '', label: 'Semua' },
  ...STATUS_OPTIONS,
];

function detailRow(label, value) {
  return el('div', { class: 'detail-row' }, [
    el('dt', { text: label }),
    el('dd', {}, value instanceof Node ? value : String(value)),
  ]);
}

/* ============================================================ halaman */

export async function pemesananPage(root, ctx) {
  const user = getUser();

  root.appendChild(
    pageHeader(
      'Pemesanan',
      user.role === 'penumpang'
        ? 'Pilih kereta, tentukan tanggal keberangkatan, lalu pantau pemesanan Anda di satu halaman.'
        : 'Pantau dan kelola seluruh pemesanan. Gunakan filter untuk mencari kode booking, kereta, atau username.'
    )
  );

  const notice = noticeHost();
  root.appendChild(notice);

  function notify(message, type = 'info') {
    notice.replaceChildren(alertBox(message, type));
  }

  if (user.role === 'penumpang') {
    await renderPenumpangView(root, ctx, notify);
  } else {
    await renderPengelolaView(root, ctx, user, notify);
  }
}

/* ======================================================== penumpang */

async function renderPenumpangView(root, ctx, notify) {
  let selected = getSelectedKereta();
  let refreshSummary = () => {};

  const resultHost = el('div', { hidden: true });
  const selectionHost = el('div');
  const formHost = el('div', { class: 'stack' }, [loading('Memuat daftar kereta…')]);
  const summaryBody = el('div', { class: 'stack' }, [
    el('p', { class: 'summary-empty', text: 'Pilih kereta untuk melihat ringkasan.' }),
  ]);
  const summaryCard = el('aside', { class: 'card order-summary sticky-card' }, [
    el('p', { class: 'eyebrow', text: 'Ringkasan' }),
    summaryBody,
    el('p', { class: 'muted small', text: 'Total final dihitung oleh server saat pemesanan dibuat.' }),
  ]);

  const formCard = el('section', { class: 'card stack' }, [
    el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { class: 'section-title', text: 'Buat pemesanan baru' }),
        el('p', {
          class: 'muted small',
          text: 'Pilih kereta, tanggal keberangkatan (hari ini sampai 90 hari ke depan), dan jumlah penumpang.',
        }),
      ]),
    ]),
    selectionHost,
    formHost,
  ]);

  root.appendChild(el('div', { class: 'booking-layout' }, [formCard, summaryCard]));
  root.appendChild(resultHost);

  const listHost = el('div', { class: 'stack' });
  const listState = { status: '', ticket: 0 };

  const tabs = el('div', {
    class: 'tabs',
    attrs: { role: 'tablist', 'aria-label': 'Filter status pemesanan' },
  });
  const tabButtons = STATUS_TABS.map((option) => {
    const button = el('button', {
      class: `tab${option.value === '' ? ' is-active' : ''}`,
      type: 'button',
      text: option.label,
      attrs: { role: 'tab', 'aria-selected': option.value === '' ? 'true' : 'false' },
    });
    button.addEventListener('click', () => {
      listState.status = option.value;
      tabButtons.forEach((tab) => {
        const active = tab === button;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      loadList();
    });
    tabs.appendChild(button);
    return button;
  });

  const refreshButton = el(
    'button',
    { class: 'btn btn-secondary btn-sm', type: 'button' },
    [icon('clock'), 'Muat ulang']
  );
  refreshButton.addEventListener('click', () => loadList());

  root.appendChild(
    el('section', { class: 'card stack' }, [
      el('div', { class: 'booking-list-head' }, [
        el('div', {}, [
          el('h2', { class: 'section-title', text: 'Pemesanan saya' }),
          el('p', { class: 'muted small', text: 'Pantau status pemesanan Anda.' }),
        ]),
        el('div', { class: 'actions-row' }, [tabs, refreshButton]),
      ]),
      listHost,
    ])
  );

  function renderSelectionAlert() {
    selectionHost.replaceChildren();
    if (!selected) return;

    const cancelButton = el('button', {
      class: 'btn btn-secondary btn-sm',
      type: 'button',
      text: 'Batalkan pilihan',
    });
    cancelButton.addEventListener('click', () => {
      clearSelectedKereta();
      selected = getSelectedKereta();
      renderSelectionAlert();
      const selectControl = formHost.querySelector('select');
      if (selectControl) selectControl.value = '';
      refreshSummary();
    });

    selectionHost.appendChild(
      el('div', { class: 'alert alert-info alert-with-action' }, [
        el('div', {}, [
          el('strong', { text: 'Kereta pilihan Anda' }),
          el('span', {
            text: `${selected.kode_kereta} - ${selected.nama_kereta} · ${selected.stasiun_asal} → ${selected.stasiun_tujuan} · ${formatRupiah(selected.harga)}`,
          }),
        ]),
        cancelButton,
      ])
    );
  }

  renderSelectionAlert();

  async function initBookingForm() {
    formHost.replaceChildren(loading('Memuat daftar kereta…'), skeleton(2));
    let keretaList;
    try {
      const response = await apiRequest('/kereta?limit=100&sort=nama_kereta:asc');
      if (!ctx.isCurrent()) return;
      keretaList = response.data;
    } catch (error) {
      if (!ctx.isCurrent()) return;
      const retryButton = el('button', {
        class: 'btn btn-secondary btn-sm',
        type: 'button',
        text: 'Coba lagi',
      });
      retryButton.addEventListener('click', () => initBookingForm());
      formHost.replaceChildren(alertBox(error.message, 'error'), retryButton);
      return;
    }

    const fields = {
      kereta_id: formField({
        id: 'pesan-kereta',
        label: 'Kereta',
        type: 'select',
        value: '',
        options: [
          { value: '', label: '- Pilih kereta -' },
          ...keretaList.map((item) => ({
            value: String(item.id),
            label: `${item.kode_kereta} - ${item.nama_kereta} (${item.kelas}) · ${formatRupiah(item.harga)}`,
          })),
        ],
      }),
      tanggal_keberangkatan: formField({
        id: 'pesan-tanggal',
        label: 'Tanggal keberangkatan',
        type: 'date',
        value: localDateString(10),
        hint: 'Maksimal 90 hari dari hari ini.',
        attrs: { required: true, min: localDateString(0), max: localDateString(90) },
      }),
      jumlah_penumpang: formField({
        id: 'pesan-jumlah',
        label: 'Jumlah penumpang',
        type: 'select',
        value: '1',
        options: [1, 2, 3, 4].map((number) => ({
          value: String(number),
          label: `${number} penumpang`,
        })),
      }),
      catatan: formField({
        id: 'pesan-catatan',
        label: 'Catatan (opsional)',
        type: 'textarea',
        value: '',
        attrs: { maxlength: 255, rows: 2, placeholder: 'Contoh: dekat jendela' },
      }),
    };

    if (selected && keretaList.some((item) => item.id === selected.id)) {
      fields.kereta_id.control.value = String(selected.id);
    }

    refreshSummary = () => {
      const keretaValue = fields.kereta_id.control.value;
      const item = keretaList.find((entry) => String(entry.id) === keretaValue);
      if (!item) {
        summaryBody.replaceChildren(
          el('p', { class: 'summary-empty', text: 'Pilih kereta untuk melihat ringkasan.' })
        );
        return;
      }

      const jumlah = Number(fields.jumlah_penumpang.control.value) || 1;
      const tanggal = fields.tanggal_keberangkatan.control.value;
      const total = Number(item.harga) * jumlah;

      summaryBody.replaceChildren(
        el('dl', { class: 'summary-rows' }, [
          el('div', { class: 'summary-row' }, [
            el('dt', { text: 'Kereta' }),
            el('dd', { text: `${item.nama_kereta} · ${item.kode_kereta}` }),
          ]),
          el('div', { class: 'summary-row' }, [
            el('dt', { text: 'Rute' }),
            el('dd', { text: `${item.stasiun_asal} → ${item.stasiun_tujuan}` }),
          ]),
          el('div', { class: 'summary-row' }, [
            el('dt', { text: 'Tanggal' }),
            el('dd', { text: tanggal ? formatTanggal(tanggal) : '-' }),
          ]),
          el('div', { class: 'summary-row' }, [
            el('dt', { text: 'Jumlah' }),
            el('dd', { text: `${jumlah} penumpang` }),
          ]),
          el('div', { class: 'summary-row' }, [
            el('dt', { text: 'Harga satuan' }),
            el('dd', { text: formatRupiah(item.harga) }),
          ]),
        ]),
        el('div', { class: 'summary-total' }, [
          el('span', { text: 'Perkiraan total' }),
          el('strong', { text: formatRupiah(total) }),
        ])
      );
    };

    fields.kereta_id.control.addEventListener('change', () => {
      if (selected && fields.kereta_id.control.value !== String(selected.id)) {
        clearSelectedKereta();
        selected = getSelectedKereta();
        renderSelectionAlert();
      }
      refreshSummary();
    });
    fields.tanggal_keberangkatan.control.addEventListener('change', () => refreshSummary());
    fields.jumlah_penumpang.control.addEventListener('change', () => refreshSummary());

    const formAlert = el('div', { hidden: true });
    const submitButton = el('button', {
      class: 'btn btn-primary',
      type: 'submit',
      text: 'Pesan sekarang',
    });

    const form = el('form', { class: 'form', attrs: { novalidate: true } }, [
      formAlert,
      el('div', { class: 'form-grid' }, [
        fields.kereta_id.wrap,
        fields.tanggal_keberangkatan.wrap,
        fields.jumlah_penumpang.wrap,
        fields.catatan.wrap,
      ]),
      el('div', { class: 'form-actions' }, [submitButton]),
    ]);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFieldErrors(fields);
      formAlert.hidden = true;
      formAlert.replaceChildren();

      const keretaValue = fields.kereta_id.control.value;
      const body = {
        kereta_id: keretaValue === '' ? '' : Number(keretaValue),
        tanggal_keberangkatan: fields.tanggal_keberangkatan.control.value,
        jumlah_penumpang: Number(fields.jumlah_penumpang.control.value),
        catatan: fields.catatan.control.value.trim(),
      };

      submitButton.disabled = true;
      submitButton.textContent = 'Memesan…';

      try {
        const response = await apiRequest('/pemesanan', { method: 'POST', body });
        if (!ctx.isCurrent()) return;

        const data = response.data;

        clearSelectedKereta();
        selected = getSelectedKereta();
        renderSelectionAlert();
        fields.kereta_id.control.value = '';
        fields.tanggal_keberangkatan.control.value = localDateString(10);
        fields.jumlah_penumpang.control.value = '1';
        fields.catatan.control.value = '';
        refreshSummary();

        resultHost.replaceChildren(
          el('section', { class: 'card success-card stack' }, [
            el('div', { class: 'receipt-head' }, [
              el('div', {}, [
                el('p', { class: 'eyebrow', text: 'Pemesanan berhasil dibuat' }),
                el('h2', { text: 'Tiket Anda sudah tercatat' }),
              ]),
              statusBadge(data.status),
            ]),
            el('p', {}, [
              'Kode booking: ',
              el('strong', { class: 'receipt-code', text: data.kode_booking }),
            ]),
            el('dl', { class: 'detail-list' }, [
              detailRow('Kereta', `${data.kereta.nama_kereta} (${data.kereta.kode_kereta}) · ${data.kereta.kelas}`),
              detailRow('Rute', `${data.kereta.stasiun_asal} → ${data.kereta.stasiun_tujuan}`),
              detailRow('Tanggal keberangkatan', formatTanggal(data.tanggal_keberangkatan)),
              detailRow('Jumlah penumpang', `${data.jumlah_penumpang} penumpang`),
              detailRow('Total harga', formatRupiah(data.total_harga)),
            ]),
            data.info_hari_libur
              ? alertBox(
                  `Tanggal yang dipilih adalah hari libur nasional: ${data.info_hari_libur.nama}.`,
                  'info'
                )
              : null,
          ])
        );
        resultHost.hidden = false;
        if (typeof resultHost.scrollIntoView === 'function') {
          resultHost.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        submitButton.disabled = false;
        submitButton.textContent = 'Pesan sekarang';
        await loadList();
      } catch (error) {
        if (!ctx.isCurrent()) return;
        showFormError(error, fields, formAlert);
        submitButton.disabled = false;
        submitButton.textContent = 'Pesan sekarang';
      }
    });

    formHost.replaceChildren(form);
    refreshSummary();
  }

  function buildEditForm(item, onClose) {
    const fields = {
      tanggal_keberangkatan: formField({
        id: `edit-tgl-${item.id}`,
        label: 'Tanggal keberangkatan',
        type: 'date',
        value: item.tanggal_keberangkatan,
        attrs: { required: true, min: localDateString(0), max: localDateString(90) },
      }),
      jumlah_penumpang: formField({
        id: `edit-jml-${item.id}`,
        label: 'Jumlah penumpang',
        type: 'select',
        value: String(item.jumlah_penumpang),
        options: [1, 2, 3, 4].map((number) => ({
          value: String(number),
          label: `${number} penumpang`,
        })),
      }),
      catatan: formField({
        id: `edit-cat-${item.id}`,
        label: 'Catatan',
        type: 'textarea',
        value: item.catatan || '',
        attrs: { maxlength: 255, rows: 2 },
      }),
    };

    const editAlert = el('div', { hidden: true });
    const saveButton = el('button', {
      class: 'btn btn-primary btn-sm',
      type: 'submit',
      text: 'Simpan perubahan',
    });
    const cancelButton = el('button', {
      class: 'btn btn-secondary btn-sm',
      type: 'button',
      text: 'Batal',
    });
    cancelButton.addEventListener('click', () => onClose());

    const form = el('form', { class: 'form edit-form', attrs: { novalidate: true } }, [
      editAlert,
      el('div', { class: 'form-grid' }, [
        fields.tanggal_keberangkatan.wrap,
        fields.jumlah_penumpang.wrap,
        fields.catatan.wrap,
      ]),
      el('div', { class: 'form-actions' }, [saveButton, cancelButton]),
    ]);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFieldErrors(fields);
      editAlert.hidden = true;
      editAlert.replaceChildren();

      const body = {
        tanggal_keberangkatan: fields.tanggal_keberangkatan.control.value,
        jumlah_penumpang: Number(fields.jumlah_penumpang.control.value),
        catatan: fields.catatan.control.value.trim(),
      };

      saveButton.disabled = true;
      saveButton.textContent = 'Menyimpan…';

      try {
        const response = await apiRequest(`/pemesanan/${item.id}`, { method: 'PATCH', body });
        if (!ctx.isCurrent()) return;
        notify(`Pemesanan ${response.data.kode_booking} berhasil diperbarui.`, 'success');
        await loadList();
      } catch (error) {
        if (!ctx.isCurrent()) return;
        showFormError(error, fields, editAlert);
        saveButton.disabled = false;
        saveButton.textContent = 'Simpan perubahan';
      }
    });

    return form;
  }

  async function cancelBooking(item) {
    const confirmed = await confirmDialog({
      title: 'Batalkan pemesanan?',
      message: `Batalkan pemesanan ${item.kode_booking}? Status akan berubah menjadi dibatalkan.`,
      confirmText: 'Batalkan pemesanan',
      danger: true,
    });
    if (!confirmed) return;

    try {
      const response = await apiRequest(`/pemesanan/${item.id}`, {
        method: 'PATCH',
        body: { status: 'dibatalkan' },
      });
      if (!ctx.isCurrent()) return;
      notify(`Pemesanan ${response.data.kode_booking} berhasil dibatalkan.`, 'success');
      await loadList();
    } catch (error) {
      if (!ctx.isCurrent()) return;
      notify(error.message, 'error');
    }
  }

  async function deleteBooking(item) {
    const confirmed = await confirmDialog({
      title: 'Hapus pemesanan?',
      message: `Hapus pemesanan ${item.kode_booking}? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus pemesanan',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await apiRequest(`/pemesanan/${item.id}`, { method: 'DELETE' });
      if (!ctx.isCurrent()) return;
      notify(`Pemesanan ${item.kode_booking} berhasil dihapus.`, 'success');
      await loadList();
    } catch (error) {
      if (!ctx.isCurrent()) return;
      notify(error.message, 'error');
    }
  }

  function penumpangBookingCard(item) {
    const editHost = el('div');
    const actions = [];

    if (item.status === 'menunggu') {
      const editButton = el('button', {
        class: 'btn btn-secondary btn-sm',
        type: 'button',
        text: 'Ubah',
      });
      editButton.addEventListener('click', () => {
        if (editHost.childElementCount > 0) {
          editHost.replaceChildren();
          editButton.textContent = 'Ubah';
          return;
        }
        editHost.replaceChildren(
          buildEditForm(item, () => {
            editHost.replaceChildren();
            editButton.textContent = 'Ubah';
          })
        );
        editButton.textContent = 'Tutup formulir';
      });
      actions.push(editButton);
      actions.push(
        el('button', {
          class: 'btn btn-danger btn-sm',
          type: 'button',
          text: 'Batalkan',
          on: { click: () => cancelBooking(item) },
        })
      );
    } else if (item.status === 'dibatalkan') {
      actions.push(
        el('button', {
          class: 'btn btn-danger btn-sm',
          type: 'button',
          text: 'Hapus',
          on: { click: () => deleteBooking(item) },
        })
      );
    } else {
      actions.push(
        el('span', {
          class: 'muted small',
          text: 'Pemesanan sudah dikonfirmasi dan tidak dapat diubah.',
        })
      );
    }

    return el('article', { class: 'card booking-card' }, [
      el('div', { class: 'booking-head' }, [
        el('div', { class: 'booking-id' }, [
          el('strong', { class: 'mono', text: item.kode_booking }),
          statusBadge(item.status),
        ]),
        el('span', { class: 'muted small', text: `Dibuat ${formatWaktu(item.created_at)}` }),
      ]),
      el('dl', { class: 'booking-grid' }, [
        bookingPair('Kereta', `${item.kereta.nama_kereta} (${item.kereta.kode_kereta}) · ${item.kereta.kelas}`),
        bookingPair('Rute', `${item.kereta.stasiun_asal} → ${item.kereta.stasiun_tujuan}`),
        bookingPair('Jadwal', `${item.kereta.jam_berangkat} – ${item.kereta.jam_tiba}`),
        bookingPair('Tanggal', formatTanggal(item.tanggal_keberangkatan)),
        bookingPair('Jumlah', `${item.jumlah_penumpang} penumpang`),
        bookingPair('Total', formatRupiah(item.total_harga)),
        bookingPair('Catatan', item.catatan || '-'),
      ]),
      el('div', { class: 'actions-row' }, actions),
      editHost,
    ]);
  }

  async function loadList() {
    const ticket = ++listState.ticket;
    listHost.replaceChildren(skeleton(2));

    const params = new URLSearchParams();
    params.set('limit', '100');
    params.set('sort', 'created_at:desc');
    if (listState.status !== '') params.set('status', listState.status);

    try {
      const response = await apiRequest('/pemesanan?' + params.toString());
      if (!ctx.isCurrent() || ticket !== listState.ticket) return;

      if (!response.data.length) {
        listHost.replaceChildren(
          emptyState(
            listState.status !== ''
              ? 'Tidak ada pemesanan dengan status tersebut.'
              : 'Belum ada pemesanan. Buat pemesanan pertama Anda melalui formulir di atas.'
          )
        );
        return;
      }

      listHost.replaceChildren(...response.data.map((item) => penumpangBookingCard(item)));
    } catch (error) {
      if (!ctx.isCurrent() || ticket !== listState.ticket) return;
      listHost.replaceChildren(alertBox(error.message, 'error'));
    }
  }

  await Promise.all([initBookingForm(), loadList()]);
}

/* ================================================ admin & petugas */

function bookingPair(label, value) {
  return el('div', { class: 'booking-pair' }, [
    el('dt', { text: label }),
    el('dd', { text: String(value) }),
  ]);
}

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

async function renderPengelolaView(root, ctx, user, notify) {
  const filters = { page: 1, limit: 10, q: '', status: '' };

  const qField = formField({
    id: 'kelola-q',
    label: 'Cari',
    attrs: { placeholder: 'Kode booking, nama kereta, username…', maxlength: 100 },
  });
  const statusField = formField({
    id: 'kelola-status',
    label: 'Status',
    type: 'select',
    value: '',
    options: [{ value: '', label: 'Semua status' }, ...STATUS_OPTIONS],
  });

  const resetButton = el('button', {
    class: 'btn btn-ghost',
    type: 'button',
    text: 'Reset filter',
  });

  const filterForm = el('form', { class: 'card filter-form', attrs: { novalidate: true, role: 'search' } }, [
    el('div', { class: 'filter-grid' }, [qField.wrap, statusField.wrap]),
    el('div', { class: 'form-actions' }, [
      el('button', { class: 'btn btn-primary', type: 'submit' }, [icon('filter'), 'Terapkan filter']),
      resetButton,
    ]),
  ]);

  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    filters.page = 1;
    filters.q = qField.control.value.trim();
    filters.status = statusField.control.value;
    loadList();
  });

  resetButton.addEventListener('click', () => {
    qField.control.value = '';
    statusField.control.value = '';
    filters.page = 1;
    filters.q = '';
    filters.status = '';
    loadList();
  });

  const resultInfo = el('p', { class: 'result-info' });
  const listHost = el('div', { class: 'stack' });
  const paginationHost = el('div', { class: 'pagination' });

  root.appendChild(filterForm);
  root.appendChild(el('section', { class: 'stack' }, [resultInfo, listHost, paginationHost]));

  let loadTicket = 0;

  async function changeStatus(item, status, confirmMessage = '') {
    if (confirmMessage) {
      const confirmed = await confirmDialog({
        title: 'Ubah status pemesanan?',
        message: confirmMessage,
        confirmText: 'Ya, lanjutkan',
      });
      if (!confirmed) return;
    }

    try {
      const response = await apiRequest(`/pemesanan/${item.id}`, {
        method: 'PATCH',
        body: { status },
      });
      if (!ctx.isCurrent()) return;
      notify(
        `Status pemesanan ${response.data.kode_booking} berhasil diubah menjadi ${response.data.status}.`,
        'success'
      );
      await loadList();
    } catch (error) {
      if (!ctx.isCurrent()) return;
      notify(error.message, 'error');
    }
  }

  async function deleteBooking(item) {
    const confirmed = await confirmDialog({
      title: 'Hapus pemesanan?',
      message: `Hapus pemesanan ${item.kode_booking} milik ${item.user.username}? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus pemesanan',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await apiRequest(`/pemesanan/${item.id}`, { method: 'DELETE' });
      if (!ctx.isCurrent()) return;
      notify(`Pemesanan ${item.kode_booking} berhasil dihapus.`, 'success');
      await loadList();
    } catch (error) {
      if (!ctx.isCurrent()) return;
      notify(error.message, 'error');
    }
  }

  function actionCell(item) {
    const actions = [];

    if (user.role === 'petugas') {
      if (item.status === 'menunggu') {
        actions.push(
          el('button', {
            class: 'btn btn-primary btn-sm',
            type: 'button',
            text: 'Konfirmasi',
            on: {
              click: () =>
                changeStatus(item, 'dikonfirmasi', `Konfirmasi pemesanan ${item.kode_booking}?`),
            },
          })
        );
      }
      if (item.status === 'menunggu' || item.status === 'dikonfirmasi') {
        actions.push(
          el('button', {
            class: 'btn btn-danger btn-sm',
            type: 'button',
            text: 'Batalkan',
            on: {
              click: () =>
                changeStatus(item, 'dibatalkan', `Batalkan pemesanan ${item.kode_booking}?`),
            },
          })
        );
      }
      if (!actions.length) {
        actions.push(
          el('span', { class: 'muted small', text: 'Tidak ada aksi untuk status ini.' })
        );
      }
    } else {
      const statusSelect = el(
        'select',
        { class: 'input input-sm', attrs: { 'aria-label': `Status pemesanan ${item.kode_booking}` } },
        STATUS_OPTIONS.map((option) => el('option', { value: option.value, text: option.label }))
      );
      statusSelect.value = item.status;

      actions.push(statusSelect);
      actions.push(
        el('button', {
          class: 'btn btn-primary btn-sm',
          type: 'button',
          text: 'Ubah status',
          on: {
            click: () => {
              if (statusSelect.value === item.status) {
                notify('Status pemesanan tidak berubah.', 'info');
                return;
              }
              changeStatus(item, statusSelect.value);
            },
          },
        })
      );
      actions.push(
        el('button', {
          class: 'btn btn-danger btn-sm',
          type: 'button',
          text: 'Hapus',
          on: { click: () => deleteBooking(item) },
        })
      );
    }

    return el('div', { class: 'actions-row' }, actions);
  }

  function pengelolaRow(item) {
    const pemesan = el('div', { class: 'user-cell' }, [
      el('span', { class: 'avatar', text: initials(item.user.nama) }),
      el('div', {}, [
        el('strong', { text: item.user.nama }),
        el('div', { class: 'muted small', text: `@${item.user.username}` }),
      ]),
    ]);

    return el('tr', {}, [
      cell(
        el('div', { class: 'booking-id-col' }, [
          el('strong', { class: 'mono', text: item.kode_booking }),
          statusBadge(item.status),
        ]),
        '',
        'Kode / Status'
      ),
      cell(pemesan, '', 'Pemesan'),
      cell(
        el('div', {}, [
          el('strong', { text: item.kereta.nama_kereta }),
          el('div', { class: 'muted small', text: `${item.kereta.kode_kereta} · ${item.kereta.kelas}` }),
          el('div', { class: 'muted small', text: `${item.kereta.stasiun_asal} → ${item.kereta.stasiun_tujuan}` }),
        ]),
        '',
        'Kereta / Rute'
      ),
      cell(
        el('div', {}, [
          el('div', { text: formatTanggal(item.tanggal_keberangkatan) }),
          el('div', { class: 'muted small', text: `${item.jumlah_penumpang} penumpang` }),
        ]),
        'nowrap',
        'Tanggal'
      ),
      cell(el('span', { class: 'mono small nowrap', text: formatRupiah(item.total_harga) }), '', 'Total'),
      cell(actionCell(item), 'cell-actions', 'Aksi'),
    ]);
  }

  function renderTable(items, meta) {
    resultInfo.textContent =
      meta.total > 0
        ? `Menampilkan ${items.length} dari ${meta.total} pemesanan.`
        : 'Tidak ada pemesanan yang cocok dengan filter.';

    if (!items.length) {
      listHost.replaceChildren(
        emptyState(
          filters.q !== '' || filters.status !== ''
            ? 'Tidak ada pemesanan yang cocok dengan filter.'
            : 'Belum ada pemesanan.'
        )
      );
      paginationHost.replaceChildren();
      return;
    }

    const thead = el('thead', {}, [
      el('tr', {}, [
        headCell('Kode / Status'),
        headCell('Pemesan'),
        headCell('Kereta / Rute'),
        headCell('Tanggal'),
        headCell('Total'),
        headCell('Aksi'),
      ]),
    ]);
    const tbody = el('tbody');
    items.forEach((item) => tbody.appendChild(pengelolaRow(item)));

    listHost.replaceChildren(tableWrap(el('table', { class: 'data-table' }, [thead, tbody])));
    renderPagination(meta);
  }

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
        filters.page -= 1;
        loadList();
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
        filters.page += 1;
        loadList();
      }
    });

    paginationHost.appendChild(prevButton);
    paginationHost.appendChild(
      el('span', { class: 'page-info', text: `Halaman ${meta.page} dari ${meta.total_halaman}` })
    );
    paginationHost.appendChild(nextButton);
  }

  async function loadList() {
    const ticket = ++loadTicket;
    const params = new URLSearchParams();
    params.set('page', String(filters.page));
    params.set('limit', String(filters.limit));
    params.set('sort', 'created_at:desc');
    if (filters.q !== '') params.set('q', filters.q);
    if (filters.status !== '') params.set('status', filters.status);

    listHost.replaceChildren(skeleton(3));
    paginationHost.replaceChildren();

    try {
      const response = await apiRequest('/pemesanan?' + params.toString());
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
