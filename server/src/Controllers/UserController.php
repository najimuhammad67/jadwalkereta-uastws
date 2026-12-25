<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth;
use App\Database;
use App\Support\ApiException;
use App\Support\Request;
use App\Support\Response;
use App\Support\Validator;

/**
 * F2: daftar pengguna dan perubahan role (khusus admin).
 */
final class UserController
{
    public static function index(array $params): array
    {
        [$page, $limit] = Validator::pagination($_GET);
        $q = Validator::textQuery($_GET, 'q');
        $role = Validator::enumQuery($_GET, 'role', ['admin', 'petugas', 'penumpang']);
        [$sort, $direction] = Validator::sort(
            $_GET,
            ['id', 'nama', 'username', 'role', 'created_at'],
            'id:asc'
        );

        $where = [];
        $bindings = [];

        if ($q !== '') {
            $where[] = '(nama LIKE ? OR username LIKE ? OR email LIKE ?)';
            $like = Validator::like($q);
            array_push($bindings, $like, $like, $like);
        }
        if ($role !== null) {
            $where[] = 'role = ?';
            $bindings[] = $role;
        }

        $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);

        $total = (int) Database::scalar('SELECT COUNT(*) FROM users' . $whereSql, $bindings);
        $offset = ($page - 1) * $limit;

        $rows = Database::select(
            'SELECT id, nama, username, email, role, created_at FROM users'
            . $whereSql
            . ' ORDER BY ' . $sort . ' ' . $direction
            . ' LIMIT ? OFFSET ?',
            [...$bindings, $limit, $offset]
        );

        return Response::listing(
            array_map([self::class, 'format'], $rows),
            Response::meta($page, $limit, $total)
        );
    }

    public static function updateRole(array $params): array
    {
        $id = (int) $params['id'];

        $validator = Validator::make(Request::json(), [
            'role' => ['label' => 'Role', 'rules' => ['required', 'string', 'in:admin,petugas,penumpang']],
        ]);
        $validator->validate();
        $data = $validator->values();

        $user = Database::first(
            'SELECT id, nama, username, email, role, created_at FROM users WHERE id = ?',
            [$id]
        );

        if ($user === null) {
            throw new ApiException(404, 'Pengguna tidak ditemukan.');
        }

        $currentAdmin = Auth::user();
        if ((int) $currentAdmin['id'] === $id) {
            throw new ApiException(422, 'Admin tidak dapat mengubah role akunnya sendiri.');
        }

        Database::execute('UPDATE users SET role = ? WHERE id = ?', [$data['role'], $id]);

        $user = Database::first(
            'SELECT id, nama, username, email, role, created_at FROM users WHERE id = ?',
            [$id]
        );

        return Response::ok(self::format($user));
    }

    private static function format(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'nama' => $row['nama'],
            'username' => $row['username'],
            'email' => $row['email'],
            'role' => $row['role'],
            'created_at' => $row['created_at'],
        ];
    }
}
