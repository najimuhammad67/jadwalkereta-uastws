<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth;
use App\Database;
use App\Services\NagerDateService;
use App\Support\ApiException;
use App\Support\Request;
use App\Support\Response;
use App\Support\Validator;
use DateTimeImmutable;
use DateTimeZone;

/**
 * F4: resource kedua /pemesanan (FK ke users dan kereta).
 * Aturan kepemilikan dan transisi status diterapkan di sini.
 */
final class PemesananController
{
    private const DETAIL_SELECT = 'SELECT p.*,
            u.username AS user_username, u.nama AS user_nama,
            k.kode_kereta, k.nama_kereta, k.kelas, k.stasiun_asal, k.stasiun_tujuan,
            k.jam_berangkat, k.jam_tiba, k.harga AS harga_kereta
        FROM pemesanan p
        JOIN users u ON u.id = p.user_id
        JOIN kereta k ON k.id = p.kereta_id';

    public static function index(array $params): array
    {
        [$page, $limit] = Validator::pagination($_GET);
        $q = Validator::textQuery($_GET, 'q');
        $status = Validator::enumQuery($_GET, 'status', ['menunggu', 'dikonfirmasi', 'dibatalkan']);
        $keretaId = Validator::intQuery($_GET, 'kereta_id');
        [$sort, $direction] = Validator::sort(
            $_GET,
            ['id', 'tanggal_keberangkatan', 'status', 'total_harga', 'created_at'],
            'created_at:desc'
        );

        $user = Auth::user();
        $where = [];
        $bindings = [];

        if ($user['role'] === 'penumpang') {
            $where[] = 'p.user_id = ?';
            $bindings[] = (int) $user['id'];
        }
        if ($q !== '') {
            $where[] = '(p.kode_booking LIKE ? OR k.nama_kereta LIKE ? OR u.username LIKE ?)';
            $like = Validator::like($q);
            array_push($bindings, $like, $like, $like);
        }
        if ($status !== null) {
            $where[] = 'p.status = ?';
            $bindings[] = $status;
        }
        if ($keretaId !== null) {
            $where[] = 'p.kereta_id = ?';
            $bindings[] = $keretaId;
        }

        $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
        $fromSql = ' FROM pemesanan p
            JOIN users u ON u.id = p.user_id
            JOIN kereta k ON k.id = p.kereta_id';

        $total = (int) Database::scalar('SELECT COUNT(*)' . $fromSql . $whereSql, $bindings);
        $offset = ($page - 1) * $limit;

        $rows = Database::select(
            self::DETAIL_SELECT . $whereSql
            . ' ORDER BY p.' . $sort . ' ' . $direction
            . ' LIMIT ? OFFSET ?',
            [...$bindings, $limit, $offset]
        );

        return Response::listing(
            array_map([self::class, 'formatDetail'], $rows),
            Response::meta($page, $limit, $total)
        );
    }

    public static function show(array $params): array
    {
        $detail = self::findDetail((int) $params['id']);
        if ($detail === null) {
            throw new ApiException(404, 'Pemesanan tidak ditemukan.');
        }

        $user = Auth::user();
        if ($user['role'] === 'penumpang' && $detail['user']['id'] !== (int) $user['id']) {
            throw new ApiException(403, 'Anda tidak berhak mengakses pemesanan milik pengguna lain.');
        }

        return Response::ok($detail);
    }

    public static function store(array $params): array
    {
        $validator = Validator::make(Request::json(), [
            'kereta_id' => ['label' => 'Kereta', 'rules' => ['required', 'integer']],
            'tanggal_keberangkatan' => ['label' => 'Tanggal keberangkatan', 'rules' => ['required', 'date']],
            'jumlah_penumpang' => ['label' => 'Jumlah penumpang', 'rules' => ['required', 'integer', 'min:1', 'max:4']],
            'catatan' => ['label' => 'Catatan', 'rules' => ['nullable', 'trim', 'string', 'max_len:255']],
        ]);
        $validator->validate();
        $data = $validator->values();

        $keretaId = (int) $data['kereta_id'];
        $tanggal = self::validateTanggal($data['tanggal_keberangkatan']);
        $jumlah = (int) $data['jumlah_penumpang'];
        $catatan = isset($data['catatan']) && $data['catatan'] !== '' ? (string) $data['catatan'] : null;
        $user = Auth::user();

        // user_id, total_harga, status, dan kode_booking tidak pernah dibaca dari body.
        $id = Database::transaction(function () use ($keretaId, $tanggal, $jumlah, $catatan, $user): int {
            $kereta = Database::first('SELECT * FROM kereta WHERE id = ? FOR UPDATE', [$keretaId]);
            if ($kereta === null) {
                throw new ApiException(422, 'Kereta tidak ditemukan.', [
                    'kereta_id' => ['Kereta tidak ditemukan.'],
                ]);
            }

            $terpakai = (int) Database::scalar(
                'SELECT COALESCE(SUM(jumlah_penumpang), 0) FROM pemesanan
                 WHERE kereta_id = ? AND tanggal_keberangkatan = ? AND status <> ?',
                [$keretaId, $tanggal, 'dibatalkan']
            );
            $sisa = (int) $kereta['kapasitas'] - $terpakai;

            if ($jumlah > $sisa) {
                throw new ApiException(
                    409,
                    'Kursi tidak tersedia untuk tanggal tersebut. Sisa kursi: ' . max(0, $sisa) . '.'
                );
            }

            $total = (int) $kereta['harga'] * $jumlah;

            Database::execute(
                'INSERT INTO pemesanan
                 (kode_booking, user_id, kereta_id, tanggal_keberangkatan, jumlah_penumpang, total_harga, status, catatan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [self::generateKodeBooking(), (int) $user['id'], $keretaId, $tanggal, $jumlah, $total, 'menunggu', $catatan]
            );

            return Database::lastInsertId();
        });

        $detail = self::findDetail($id);
        $detail['info_hari_libur'] = self::cariHariLibur($tanggal);

        return Response::created($detail);
    }

    public static function update(array $params): array
    {
        $id = (int) $params['id'];
        $row = Database::first('SELECT * FROM pemesanan WHERE id = ?', [$id]);

        if ($row === null) {
            throw new ApiException(404, 'Pemesanan tidak ditemukan.');
        }

        $user = Auth::user();
        $body = Request::json();

        if ($user['role'] === 'penumpang') {
            return self::updateAsPenumpang($row, $user, $body);
        }

        return self::updateStatus($row, $user['role'], $body);
    }

    public static function destroy(array $params): array
    {
        $id = (int) $params['id'];
        $row = Database::first('SELECT * FROM pemesanan WHERE id = ?', [$id]);

        if ($row === null) {
            throw new ApiException(404, 'Pemesanan tidak ditemukan.');
        }

        $user = Auth::user();

        if ($user['role'] === 'petugas') {
            throw new ApiException(403, 'Petugas tidak diizinkan menghapus pemesanan.');
        }

        if ($user['role'] === 'penumpang') {
            if ((int) $row['user_id'] !== (int) $user['id']) {
                throw new ApiException(403, 'Anda tidak berhak menghapus pemesanan milik pengguna lain.');
            }
            if ($row['status'] !== 'dibatalkan') {
                throw new ApiException(409, 'Pemesanan hanya dapat dihapus setelah berstatus dibatalkan.');
            }
        }

        Database::execute('DELETE FROM pemesanan WHERE id = ?', [$id]);

        return Response::ok(['id' => $id]);
    }

    private static function updateAsPenumpang(array $row, array $user, array $body): array
    {
        if ((int) $row['user_id'] !== (int) $user['id']) {
            throw new ApiException(403, 'Anda tidak berhak mengakses pemesanan milik pengguna lain.');
        }

        if ($row['status'] === 'dikonfirmasi') {
            throw new ApiException(409, 'Pemesanan yang sudah dikonfirmasi tidak dapat diubah.');
        }
        if ($row['status'] === 'dibatalkan') {
            throw new ApiException(409, 'Pemesanan yang sudah dibatalkan tidak dapat diubah.');
        }

        // Penumpang boleh membatalkan pesanannya sendiri.
        if (array_key_exists('status', $body)) {
            if ($body['status'] === 'dibatalkan') {
                Database::execute('UPDATE pemesanan SET status = ? WHERE id = ?', ['dibatalkan', (int) $row['id']]);

                return Response::ok(self::findDetail((int) $row['id']));
            }

            throw new ApiException(422, 'Perubahan status tidak diizinkan.');
        }

        $hasTanggal = array_key_exists('tanggal_keberangkatan', $body);
        $hasJumlah = array_key_exists('jumlah_penumpang', $body);
        $hasCatatan = array_key_exists('catatan', $body);

        if (!$hasTanggal && !$hasJumlah && !$hasCatatan) {
            throw new ApiException(422, 'Tidak ada data yang diubah.');
        }

        $rules = [];
        if ($hasTanggal) {
            $rules['tanggal_keberangkatan'] = ['label' => 'Tanggal keberangkatan', 'rules' => ['date']];
        }
        if ($hasJumlah) {
            $rules['jumlah_penumpang'] = ['label' => 'Jumlah penumpang', 'rules' => ['integer', 'min:1', 'max:4']];
        }
        if ($hasCatatan) {
            $rules['catatan'] = ['label' => 'Catatan', 'rules' => ['nullable', 'trim', 'string', 'max_len:255']];
        }

        $validator = Validator::make($body, $rules);
        $validator->validate();
        $data = $validator->values();

        $tanggal = $hasTanggal ? self::validateTanggal($data['tanggal_keberangkatan']) : $row['tanggal_keberangkatan'];
        $jumlah = $hasJumlah ? (int) $data['jumlah_penumpang'] : (int) $row['jumlah_penumpang'];
        $catatan = $hasCatatan
            ? (isset($data['catatan']) && $data['catatan'] !== '' ? (string) $data['catatan'] : null)
            : $row['catatan'];

        Database::transaction(function () use ($row, $tanggal, $jumlah, $catatan): void {
            $kereta = Database::first('SELECT * FROM kereta WHERE id = ? FOR UPDATE', [(int) $row['kereta_id']]);
            if ($kereta === null) {
                throw new ApiException(409, 'Kereta untuk pemesanan ini sudah tidak tersedia.');
            }

            // Kecualikan baris ini sendiri agar tidak terhitung dua kali.
            $terpakai = (int) Database::scalar(
                'SELECT COALESCE(SUM(jumlah_penumpang), 0) FROM pemesanan
                 WHERE kereta_id = ? AND tanggal_keberangkatan = ? AND status <> ? AND id <> ?',
                [(int) $row['kereta_id'], $tanggal, 'dibatalkan', (int) $row['id']]
            );
            $sisa = (int) $kereta['kapasitas'] - $terpakai;

            if ($jumlah > $sisa) {
                throw new ApiException(
                    409,
                    'Kursi tidak tersedia untuk tanggal tersebut. Sisa kursi: ' . max(0, $sisa) . '.'
                );
            }

            Database::execute(
                'UPDATE pemesanan SET tanggal_keberangkatan = ?, jumlah_penumpang = ?, total_harga = ?, catatan = ?
                 WHERE id = ?',
                [$tanggal, $jumlah, (int) $kereta['harga'] * $jumlah, $catatan, (int) $row['id']]
            );
        });

        return Response::ok(self::findDetail((int) $row['id']));
    }

    private static function updateStatus(array $row, string $role, array $body): array
    {
        $target = $body['status'] ?? null;
        $valid = ['menunggu', 'dikonfirmasi', 'dibatalkan'];

        if (!is_string($target) || !in_array($target, $valid, true)) {
            throw new ApiException(422, 'Perubahan status tidak diizinkan.');
        }

        if ($role === 'petugas') {
            $allowed = [
                'menunggu' => ['dikonfirmasi', 'dibatalkan'],
                'dikonfirmasi' => ['dibatalkan'],
                'dibatalkan' => [],
            ];
            if (!in_array($target, $allowed[$row['status']] ?? [], true)) {
                throw new ApiException(422, 'Perubahan status tidak diizinkan.');
            }
        }

        Database::execute('UPDATE pemesanan SET status = ? WHERE id = ?', [$target, (int) $row['id']]);

        return Response::ok(self::findDetail((int) $row['id']));
    }

    private static function validateTanggal(mixed $tanggal): string
    {
        $timezone = new DateTimeZone((string) env('APP_TIMEZONE', 'Asia/Jakarta'));
        $error = ['tanggal_keberangkatan' => ['Tanggal keberangkatan tidak valid.']];

        if (!is_string($tanggal)) {
            throw new ApiException(422, 'Validasi gagal', $error);
        }

        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $tanggal, $timezone);
        if ($date === false || $date->format('Y-m-d') !== $tanggal) {
            throw new ApiException(422, 'Validasi gagal', $error);
        }

        $today = new DateTimeImmutable('today', $timezone);

        if ($date < $today) {
            throw new ApiException(422, 'Validasi gagal', [
                'tanggal_keberangkatan' => ['Tanggal keberangkatan tidak boleh sebelum hari ini.'],
            ]);
        }
        if ($date > $today->modify('+90 days')) {
            throw new ApiException(422, 'Validasi gagal', [
                'tanggal_keberangkatan' => ['Tanggal keberangkatan maksimal 90 hari dari hari ini.'],
            ]);
        }

        return $tanggal;
    }

    private static function generateKodeBooking(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

        do {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $kode = 'JR-' . date('Ymd') . '-' . $suffix;
            $exists = Database::first('SELECT id FROM pemesanan WHERE kode_booking = ?', [$kode]);
        } while ($exists !== null);

        return $kode;
    }

    private static function cariHariLibur(string $tanggal): ?array
    {
        try {
            $data = NagerDateService::hariLibur((int) substr($tanggal, 0, 4));
        } catch (ApiException) {
            // Kegagalan API pihak ketiga tidak boleh menggagalkan pemesanan.
            return null;
        }

        foreach ($data['hari_libur'] as $item) {
            if ($item['tanggal'] === $tanggal) {
                return ['tanggal' => $item['tanggal'], 'nama' => $item['nama']];
            }
        }

        return null;
    }

    private static function findDetail(int $id): ?array
    {
        $row = Database::first(self::DETAIL_SELECT . ' WHERE p.id = ?', [$id]);

        return $row === null ? null : self::formatDetail($row);
    }

    private static function formatDetail(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'kode_booking' => $row['kode_booking'],
            'user' => [
                'id' => (int) $row['user_id'],
                'username' => $row['user_username'],
                'nama' => $row['user_nama'],
            ],
            'kereta' => [
                'id' => (int) $row['kereta_id'],
                'kode_kereta' => $row['kode_kereta'],
                'nama_kereta' => $row['nama_kereta'],
                'kelas' => $row['kelas'],
                'stasiun_asal' => $row['stasiun_asal'],
                'stasiun_tujuan' => $row['stasiun_tujuan'],
                'jam_berangkat' => substr((string) $row['jam_berangkat'], 0, 5),
                'jam_tiba' => substr((string) $row['jam_tiba'], 0, 5),
                'harga' => (int) $row['harga_kereta'],
            ],
            'tanggal_keberangkatan' => $row['tanggal_keberangkatan'],
            'jumlah_penumpang' => (int) $row['jumlah_penumpang'],
            'total_harga' => (int) $row['total_harga'],
            'status' => $row['status'],
            'catatan' => $row['catatan'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }
}
