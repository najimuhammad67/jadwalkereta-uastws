<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Support\Response;
use App\Support\Validator;

/**
 * F5: daftar log untuk admin (request API dan panggilan pihak ketiga).
 */
final class LogController
{
    public static function index(array $params): array
    {
        [$page, $limit] = Validator::pagination($_GET);
        $status = Validator::intQuery($_GET, 'status');
        $username = Validator::textQuery($_GET, 'username');
        $tipe = Validator::enumQuery($_GET, 'tipe', ['request', 'pihak_ketiga']);
        [$sort, $direction] = Validator::sort(
            $_GET,
            ['id', 'waktu', 'status', 'durasi_ms'],
            'waktu:desc'
        );

        $where = [];
        $bindings = [];

        if ($status !== null) {
            $where[] = 'status = ?';
            $bindings[] = $status;
        }
        if ($username !== '') {
            $where[] = 'username LIKE ?';
            $bindings[] = Validator::like($username);
        }
        if ($tipe !== null) {
            $where[] = 'tipe = ?';
            $bindings[] = $tipe;
        }

        $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
        $total = (int) Database::scalar('SELECT COUNT(*) FROM log_api' . $whereSql, $bindings);
        $offset = ($page - 1) * $limit;

        $rows = Database::select(
            'SELECT id, waktu, tipe, method, path, status, ip, username, durasi_ms, keterangan
             FROM log_api' . $whereSql
            . ' ORDER BY ' . $sort . ' ' . $direction
            . ' LIMIT ? OFFSET ?',
            [...$bindings, $limit, $offset]
        );

        $items = array_map(static function (array $row): array {
            return [
                'id' => (int) $row['id'],
                'waktu' => $row['waktu'],
                'tipe' => $row['tipe'],
                'method' => $row['method'],
                'path' => $row['path'],
                'status' => (int) $row['status'],
                'ip' => $row['ip'],
                'username' => $row['username'],
                'durasi_ms' => (int) $row['durasi_ms'],
                'keterangan' => $row['keterangan'],
            ];
        }, $rows);

        return Response::listing($items, Response::meta($page, $limit, $total));
    }
}
