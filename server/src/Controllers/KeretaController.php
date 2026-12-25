<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Support\ApiException;
use App\Support\Request;
use App\Support\Response;
use App\Support\Validator;
use PDOException;

/**
 * F4: CRUD /kereta (objek UTS yang dipertahankan).
 */
final class KeretaController
{
    public static function index(array $params): array
    {
        [$page, $limit] = Validator::pagination($_GET);
        $q = Validator::textQuery($_GET, 'q');
        $kelas = Validator::enumQuery($_GET, 'kelas', ['Ekonomi', 'Bisnis', 'Eksekutif']);
        [$sort, $direction] = Validator::sort(
            $_GET,
            ['id', 'kode_kereta', 'nama_kereta', 'kelas', 'harga', 'jam_berangkat', 'kapasitas'],
            'nama_kereta:asc'
        );

        $where = [];
        $bindings = [];

        if ($q !== '') {
            $where[] = '(kode_kereta LIKE ? OR nama_kereta LIKE ? OR stasiun_asal LIKE ? OR stasiun_tujuan LIKE ? OR kota_tujuan LIKE ?)';
            $like = Validator::like($q);
            array_push($bindings, $like, $like, $like, $like, $like);
        }
        if ($kelas !== null) {
            $where[] = 'kelas = ?';
            $bindings[] = $kelas;
        }

        $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
        $total = (int) Database::scalar('SELECT COUNT(*) FROM kereta' . $whereSql, $bindings);
        $offset = ($page - 1) * $limit;

        $rows = Database::select(
            'SELECT * FROM kereta' . $whereSql
            . ' ORDER BY ' . $sort . ' ' . $direction
            . ' LIMIT ? OFFSET ?',
            [...$bindings, $limit, $offset]
        );

        return Response::listing(
            array_map([self::class, 'format'], $rows),
            Response::meta($page, $limit, $total)
        );
    }

    public static function show(array $params): array
    {
        return Response::ok(self::findOrFail((int) $params['id']));
    }

    public static function store(array $params): array
    {
        $data = self::validatedBody();
        self::ensureKodeUnik((string) $data['kode_kereta']);

        Database::execute(
            'INSERT INTO kereta
             (kode_kereta, nama_kereta, kelas, stasiun_asal, stasiun_tujuan, kota_tujuan,
              lat_tujuan, lon_tujuan, jam_berangkat, jam_tiba, harga, kapasitas)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                $data['kode_kereta'],
                $data['nama_kereta'],
                $data['kelas'],
                $data['stasiun_asal'],
                $data['stasiun_tujuan'],
                $data['kota_tujuan'],
                (float) $data['lat_tujuan'],
                (float) $data['lon_tujuan'],
                $data['jam_berangkat'],
                $data['jam_tiba'],
                (int) $data['harga'],
                (int) $data['kapasitas'],
            ]
        );

        return Response::created(self::findOrFail(Database::lastInsertId()));
    }

    public static function update(array $params): array
    {
        $id = (int) $params['id'];
        self::findOrFail($id);

        $data = self::validatedBody();
        self::ensureKodeUnik((string) $data['kode_kereta'], $id);

        Database::execute(
            'UPDATE kereta SET
                kode_kereta = ?, nama_kereta = ?, kelas = ?, stasiun_asal = ?, stasiun_tujuan = ?,
                kota_tujuan = ?, lat_tujuan = ?, lon_tujuan = ?, jam_berangkat = ?, jam_tiba = ?,
                harga = ?, kapasitas = ?
             WHERE id = ?',
            [
                $data['kode_kereta'],
                $data['nama_kereta'],
                $data['kelas'],
                $data['stasiun_asal'],
                $data['stasiun_tujuan'],
                $data['kota_tujuan'],
                (float) $data['lat_tujuan'],
                (float) $data['lon_tujuan'],
                $data['jam_berangkat'],
                $data['jam_tiba'],
                (int) $data['harga'],
                (int) $data['kapasitas'],
                $id,
            ]
        );

        return Response::ok(self::findOrFail($id));
    }

    public static function destroy(array $params): array
    {
        $id = (int) $params['id'];
        self::findOrFail($id);

        $dipakai = (int) Database::scalar(
            'SELECT COUNT(*) FROM pemesanan WHERE kereta_id = ?',
            [$id]
        );

        if ($dipakai > 0) {
            throw new ApiException(409, 'Kereta tidak dapat dihapus karena masih memiliki pemesanan.');
        }

        try {
            Database::execute('DELETE FROM kereta WHERE id = ?', [$id]);
        } catch (PDOException $error) {
            // Jaga-jaga bila ada pemesanan baru di antara pengecekan dan delete.
            if ($error->getCode() === '23000') {
                throw new ApiException(409, 'Kereta tidak dapat dihapus karena masih memiliki pemesanan.');
            }
            throw $error;
        }

        return Response::ok(['id' => $id]);
    }

    private static function validatedBody(): array
    {
        $validator = Validator::make(Request::json(), [
            'kode_kereta' => ['label' => 'Kode kereta', 'rules' => ['required', 'trim', 'string', 'regex:/^[A-Z0-9-]{3,10}$/']],
            'nama_kereta' => ['label' => 'Nama kereta', 'rules' => ['required', 'trim', 'string', 'min_len:3', 'max_len:100']],
            'kelas' => ['label' => 'Kelas', 'rules' => ['required', 'string', 'in:Ekonomi,Bisnis,Eksekutif']],
            'stasiun_asal' => ['label' => 'Stasiun asal', 'rules' => ['required', 'trim', 'string', 'min_len:3', 'max_len:100']],
            'stasiun_tujuan' => ['label' => 'Stasiun tujuan', 'rules' => ['required', 'trim', 'string', 'min_len:3', 'max_len:100']],
            'kota_tujuan' => ['label' => 'Kota tujuan', 'rules' => ['required', 'trim', 'string', 'min_len:2', 'max_len:100']],
            'lat_tujuan' => ['label' => 'Latitude tujuan', 'rules' => ['required', 'numeric', 'min:-90', 'max:90']],
            'lon_tujuan' => ['label' => 'Longitude tujuan', 'rules' => ['required', 'numeric', 'min:-180', 'max:180']],
            'jam_berangkat' => ['label' => 'Jam berangkat', 'rules' => ['required', 'time']],
            'jam_tiba' => ['label' => 'Jam tiba', 'rules' => ['required', 'time']],
            'harga' => ['label' => 'Harga', 'rules' => ['required', 'integer', 'min:1000']],
            'kapasitas' => ['label' => 'Kapasitas', 'rules' => ['required', 'integer', 'min:1', 'max:1000']],
        ]);
        $validator->validate();
        $data = $validator->values();

        if (strcasecmp((string) $data['stasiun_asal'], (string) $data['stasiun_tujuan']) === 0) {
            $validator->addError('stasiun_tujuan', 'Stasiun tujuan tidak boleh sama dengan stasiun asal.');
            $validator->throwIfErrors();
        }

        return $data;
    }

    private static function ensureKodeUnik(string $kode, ?int $ignoreId = null): void
    {
        if ($ignoreId === null) {
            $exists = Database::first('SELECT id FROM kereta WHERE kode_kereta = ?', [$kode]);
        } else {
            $exists = Database::first(
                'SELECT id FROM kereta WHERE kode_kereta = ? AND id <> ?',
                [$kode, $ignoreId]
            );
        }

        if ($exists !== null) {
            throw new ApiException(409, 'Kode kereta sudah digunakan.', [
                'kode_kereta' => ['Kode kereta sudah digunakan.'],
            ]);
        }
    }

    private static function findOrFail(int $id): array
    {
        $row = Database::first('SELECT * FROM kereta WHERE id = ?', [$id]);
        if ($row === null) {
            throw new ApiException(404, 'Kereta tidak ditemukan.');
        }

        return self::format($row);
    }

    public static function format(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'kode_kereta' => $row['kode_kereta'],
            'nama_kereta' => $row['nama_kereta'],
            'kelas' => $row['kelas'],
            'stasiun_asal' => $row['stasiun_asal'],
            'stasiun_tujuan' => $row['stasiun_tujuan'],
            'kota_tujuan' => $row['kota_tujuan'],
            'lat_tujuan' => (float) $row['lat_tujuan'],
            'lon_tujuan' => (float) $row['lon_tujuan'],
            'jam_berangkat' => substr((string) $row['jam_berangkat'], 0, 5),
            'jam_tiba' => substr((string) $row['jam_tiba'], 0, 5),
            'harga' => (int) $row['harga'],
            'kapasitas' => (int) $row['kapasitas'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }
}
