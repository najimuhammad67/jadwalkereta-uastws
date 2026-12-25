import { el, formatRupiah, kelasBadge } from './ui.js';

/**
 * Baris jadwal kereta untuk daftar jadwal dan pengelolaan.
 * Dipakai di halaman Jadwal Kereta.
 */
export function trainRow(item, actions = [], extraClass = '') {
  return el('article', { class: `train-row${extraClass ? ' ' + extraClass : ''}` }, [
    el('div', { class: 'train-time' }, [
      el('strong', { text: item.jam_berangkat }),
      el('span', { text: `→ ${item.jam_tiba}` }),
    ]),
    el('div', { class: 'train-info' }, [
      el('div', { class: 'train-meta' }, [
        el('span', { class: 'train-code', text: item.kode_kereta }),
        kelasBadge(item.kelas),
      ]),
      el('h3', { class: 'train-name', text: item.nama_kereta }),
      el('p', { class: 'route-line', text: `${item.stasiun_asal} → ${item.stasiun_tujuan}` }),
      el('p', {
        class: 'train-sub',
        text: `Kota tujuan ${item.kota_tujuan} · Kapasitas ${item.kapasitas} kursi`,
      }),
    ]),
    el('div', { class: 'train-price' }, [
      el('span', { class: 'price', text: formatRupiah(item.harga) }),
      el('span', { class: 'price-note', text: 'per penumpang' }),
    ]),
    el('div', { class: 'train-actions' }, actions),
  ]);
}

const FEATURES = [
  {
    number: '01',
    title: 'Jadwal & pemesanan',
    text: 'Pilih kereta, tentukan tanggal, lalu pesan tiket. Kapasitas kursi dicek otomatis per tanggal keberangkatan.',
  },
  {
    number: '02',
    title: 'Cuaca kota tujuan',
    text: 'Halaman detail kereta menampilkan cuaca terkini kota tujuan dari Open-Meteo beserta suhu dan kondisinya.',
  },
  {
    number: '03',
    title: 'Hari libur nasional',
    text: 'Cek daftar hari libur nasional tahun berjalan dari Nager.Date sebelum menentukan tanggal keberangkatan.',
  },
];

function featureItem(feature) {
  return el('article', { class: 'feature-item' }, [
    el('span', { class: 'feature-num', text: feature.number }),
    el('div', {}, [el('h3', { text: feature.title }), el('p', { text: feature.text })]),
  ]);
}

/**
 * Strip tiga fitur utama (01–03).
 * Varian `wide` dipakai di beranda pengguna (tiga kolom di layar lebar).
 */
export function featureStrip(variant = '') {
  const className = `feature-strip${variant ? ` feature-strip--${variant}` : ''}`;
  return el(
    'section',
    { class: className, attrs: { 'aria-label': 'Fitur aplikasi' } },
    FEATURES.map(featureItem)
  );
}
