<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth;
use App\Database;
use App\Jwt;
use App\Support\ApiException;
use App\Support\Request;
use App\Support\Response;
use App\Support\Validator;
use DateTimeImmutable;

/**
 * F1 & F3: registrasi, login (rate limited), dan profil dari token.
 */
final class AuthController
{
    // Hash bcrypt dari string acak; dipakai agar waktu respons saat user
    // tidak ditemukan tetap mirip dengan saat password diverifikasi.
    private const DUMMY_HASH = '$2y$10$5wAtJBzYyMSviYmBoMU/2OjrUHaEOAN71D6N5FDvWbGcDz05oz8r.';

    public static function register(array $params): array
    {
        $validator = Validator::make(Request::json(), [
            'nama' => ['label' => 'Nama', 'rules' => ['required', 'trim', 'string', 'min_len:2', 'max_len:100']],
            'username' => ['label' => 'Username', 'rules' => ['required', 'trim', 'string', 'regex:/^[A-Za-z0-9]{4,30}$/']],
            'email' => ['label' => 'Email', 'rules' => ['required', 'trim', 'string', 'email', 'max_len:150']],
            'password' => ['label' => 'Password', 'rules' => ['required', 'string', 'min_len:8', 'max_len:72']],
        ]);
        $validator->validate();
        $data = $validator->values();

        $username = (string) $data['username'];
        $email = strtolower((string) $data['email']);

        // Field role/is_admin di body sengaja tidak dibaca sama sekali.
        if (Database::first('SELECT id FROM users WHERE username = ?', [$username]) !== null) {
            throw new ApiException(409, 'Username sudah digunakan.', [
                'username' => ['Username sudah digunakan.'],
            ]);
        }
        if (Database::first('SELECT id FROM users WHERE email = ?', [$email]) !== null) {
            throw new ApiException(409, 'Email sudah digunakan.', [
                'email' => ['Email sudah digunakan.'],
            ]);
        }

        Database::execute(
            'INSERT INTO users (nama, username, email, password, role) VALUES (?, ?, ?, ?, ?)',
            [
                (string) $data['nama'],
                $username,
                $email,
                password_hash((string) $data['password'], PASSWORD_BCRYPT),
                'penumpang',
            ]
        );

        $user = Database::first(
            'SELECT id, nama, username, email, role, created_at FROM users WHERE id = ?',
            [Database::lastInsertId()]
        );

        Auth::setLogUsername($user['username']);

        return Response::created(self::fullUser($user));
    }

    public static function login(array $params): array
    {
        $validator = Validator::make(Request::json(), [
            'username' => ['label' => 'Username/email', 'rules' => ['required', 'trim', 'string', 'max_len:150']],
            'password' => ['label' => 'Password', 'rules' => ['required', 'string', 'max_len:72']],
        ]);
        $validator->validate();
        $data = $validator->values();

        $identifier = (string) $data['username'];
        $password = (string) $data['password'];
        $ip = Request::ip();

        self::enforceRateLimit($ip, $identifier);

        $user = Database::first(
            'SELECT id, nama, username, email, password, role, created_at
             FROM users WHERE username = ? OR email = ? LIMIT 1',
            [$identifier, strtolower($identifier)]
        );

        if ($user === null) {
            // Tetap verifikasi hash dummy supaya waktu respons seragam.
            password_verify($password, self::DUMMY_HASH);
            self::recordAttempt($ip, $identifier, false);
            throw new ApiException(401, 'Username/email atau password salah.');
        }

        if (!password_verify($password, (string) $user['password'])) {
            self::recordAttempt($ip, $identifier, false);
            throw new ApiException(401, 'Username/email atau password salah.');
        }

        // Login berhasil: bersihkan riwayat gagal, lalu catat percobaan sukses.
        Database::execute(
            'DELETE FROM login_attempts WHERE ip = ? AND username = ? AND berhasil = 0',
            [$ip, $identifier]
        );
        self::recordAttempt($ip, $identifier, true);

        $ttl = (int) env('JWT_TTL', 3600);
        $ttl = max(60, min(3600, $ttl)); // jaga agar masa token tidak melebihi 1 jam
        $now = time();

        $token = Jwt::encode([
            'sub' => (string) $user['id'],
            'username' => $user['username'],
            'role' => $user['role'],
            'iat' => $now,
            'exp' => $now + $ttl,
            'iss' => (string) env('JWT_ISSUER', 'jadwal-kereta-api'),
        ]);

        Auth::setLogUsername($user['username']);

        return Response::ok([
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_in' => $ttl,
            'user' => self::publicUser($user),
        ]);
    }

    public static function me(array $params): array
    {
        return Response::ok(self::fullUser(Auth::user()));
    }

    private static function enforceRateLimit(string $ip, string $identifier): void
    {
        $maxAttempts = max(1, (int) env('LOGIN_MAX_ATTEMPTS', 5));
        $windowMinutes = max(1, (int) env('LOGIN_WINDOW_MINUTES', 15));

        // Ambang waktu dihitung di PHP (bukan interval SQL) sesuai ketentuan.
        $threshold = (new DateTimeImmutable('now'))
            ->modify('-' . $windowMinutes . ' minutes')
            ->format('Y-m-d H:i:s');

        $failures = (int) Database::scalar(
            'SELECT COUNT(*) FROM login_attempts
             WHERE ip = ? AND username = ? AND berhasil = 0 AND waktu >= ?',
            [$ip, $identifier, $threshold]
        );

        if ($failures < $maxAttempts) {
            return;
        }

        $oldest = Database::scalar(
            'SELECT MIN(waktu) FROM login_attempts
             WHERE ip = ? AND username = ? AND berhasil = 0 AND waktu >= ?',
            [$ip, $identifier, $threshold]
        );

        $retryAfter = max(1, strtotime((string) $oldest) + ($windowMinutes * 60) - time());
        $minutes = max(1, (int) ceil($retryAfter / 60));

        throw new ApiException(
            429,
            'Terlalu banyak percobaan login. Coba lagi dalam ' . $minutes . ' menit.',
            [],
            ['Retry-After' => (string) $retryAfter]
        );
    }

    private static function recordAttempt(string $ip, string $identifier, bool $success): void
    {
        Database::execute(
            'INSERT INTO login_attempts (ip, username, berhasil) VALUES (?, ?, ?)',
            [$ip, substr($identifier, 0, 150), $success ? 1 : 0]
        );
    }

    private static function publicUser(array $user): array
    {
        return [
            'id' => (int) $user['id'],
            'nama' => $user['nama'],
            'username' => $user['username'],
            'email' => $user['email'],
            'role' => $user['role'],
        ];
    }

    private static function fullUser(array $user): array
    {
        return self::publicUser($user) + ['created_at' => $user['created_at']];
    }
}
