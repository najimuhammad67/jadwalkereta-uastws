<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Pembantu untuk membaca input HTTP.
 */
final class Request
{
    /**
     * Membaca body JSON. Body kosong dianggap array kosong agar validator
     * yang melaporkan field wajib (422).
     */
    public static function json(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }

        $data = json_decode($raw, true);
        if (!is_array($data)) {
            throw new ApiException(400, 'Body JSON tidak valid.');
        }

        return $data;
    }

    public static function ip(): string
    {
        return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
    }

    /**
     * Mengambil token Bearer dari header Authorization.
     * Apache meneruskannya lewat HTTP_AUTHORIZATION (lihat .htaccess).
     */
    public static function bearerToken(): ?string
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? null;

        if ($header === null && function_exists('getallheaders')) {
            foreach (getallheaders() as $name => $value) {
                if (strcasecmp((string) $name, 'Authorization') === 0) {
                    $header = $value;
                    break;
                }
            }
        }

        if (!is_string($header) || trim($header) === '') {
            return null;
        }

        if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $matches) !== 1) {
            return null;
        }

        $token = trim($matches[1]);

        return $token === '' ? null : $token;
    }
}
