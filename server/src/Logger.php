<?php

declare(strict_types=1);

namespace App;

use Throwable;

/**
 * Pencatat aktivitas ke tabel log_api.
 * Tidak pernah menyimpan body request, header, password, token, atau query string.
 * Kegagalan menulis log tidak boleh menggagalkan request.
 */
final class Logger
{
    public static function request(
        string $method,
        string $path,
        int $status,
        int $durationMs,
        ?string $username
    ): void {
        self::insert('request', $method, $path, $status, $durationMs, $username, null);
    }

    public static function thirdParty(
        string $url,
        int $status,
        int $durationMs,
        ?string $username,
        string $note
    ): void {
        $path = parse_url($url, PHP_URL_PATH) ?: $url;
        self::insert('pihak_ketiga', 'GET', $path, $status, $durationMs, $username, $note);
    }

    private static function insert(
        string $type,
        string $method,
        string $path,
        int $status,
        int $durationMs,
        ?string $username,
        ?string $note
    ): void {
        try {
            Database::execute(
                'INSERT INTO log_api (tipe, method, path, status, ip, username, durasi_ms, keterangan)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    $type,
                    substr($method, 0, 10),
                    substr($path, 0, 255),
                    $status,
                    \App\Support\Request::ip(),
                    $username === null ? null : substr($username, 0, 30),
                    $durationMs,
                    $note === null ? null : substr($note, 0, 255),
                ]
            );
        } catch (Throwable $error) {
            error_log('Gagal menulis log_api: ' . $error->getMessage());
        }
    }
}
