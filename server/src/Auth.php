<?php

declare(strict_types=1);

namespace App;

use App\Support\ApiException;
use App\Support\Request;

/**
 * Autentikasi berbasis JWT.
 * Setelah token valid, user selalu dimuat ulang dari DB agar perubahan role
 * langsung berlaku (role di token tidak dipercaya untuk otorisasi).
 */
final class Auth
{
    private static ?array $user = null;
    private static ?string $logUsername = null;

    /**
     * @throws ApiException 401
     */
    public static function attempt(): array
    {
        if (self::$user !== null) {
            return self::$user;
        }

        $token = Request::bearerToken();
        if ($token === null) {
            throw new ApiException(
                401,
                'Token tidak ditemukan. Sertakan header Authorization: Bearer <token>.'
            );
        }

        $payload = Jwt::decode($token);

        $user = Database::first(
            'SELECT id, nama, username, email, role, created_at FROM users WHERE id = ?',
            [(int) $payload['sub']]
        );

        if ($user === null) {
            throw new ApiException(401, 'Token tidak valid atau sudah kedaluwarsa.');
        }

        self::$user = $user;
        self::$logUsername = $user['username'];

        return $user;
    }

    /**
     * Untuk endpoint publik: bila token dikirim dan valid, catat usernamenya.
     * Token rusak diabaikan karena endpoint tetap publik.
     */
    public static function optional(): void
    {
        if (Request::bearerToken() === null) {
            return;
        }

        try {
            self::attempt();
        } catch (ApiException) {
            // Endpoint publik tidak boleh gagal hanya karena token lama.
        }
    }

    public static function user(): ?array
    {
        return self::$user;
    }

    public static function requireRole(array $roles): void
    {
        $user = self::attempt();

        if (!in_array($user['role'], $roles, true)) {
            throw new ApiException(403, 'Anda tidak memiliki akses ke resource ini.');
        }
    }

    /** Username untuk kolom log_api; null bila belum terautentikasi. */
    public static function logUsername(): ?string
    {
        return self::$logUsername;
    }

    public static function setLogUsername(string $username): void
    {
        self::$logUsername = $username;
    }
}
