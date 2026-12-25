<?php

declare(strict_types=1);

namespace App\Services;

use App\Database;
use DateTimeImmutable;

/**
 * Cache hasil API pihak ketiga di tabel cache_pihak_ketiga.
 */
final class CacheService
{
    /**
     * @return array{nilai:array,diambil_pada:string,kedaluwarsa_pada:string,segar:bool}|null
     */
    public static function get(string $key): ?array
    {
        $row = Database::first(
            'SELECT nilai, diambil_pada, kedaluwarsa_pada FROM cache_pihak_ketiga WHERE cache_key = ?',
            [$key]
        );

        if ($row === null) {
            return null;
        }

        $value = json_decode((string) $row['nilai'], true);
        if (!is_array($value)) {
            return null;
        }

        return [
            'nilai' => $value,
            'diambil_pada' => $row['diambil_pada'],
            'kedaluwarsa_pada' => $row['kedaluwarsa_pada'],
            'segar' => strtotime((string) $row['kedaluwarsa_pada']) > time(),
        ];
    }

    public static function put(string $key, array $value, int $ttlSeconds): void
    {
        $now = new DateTimeImmutable('now');
        $expires = $now->modify('+' . $ttlSeconds . ' seconds');
        $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        Database::execute(
            'INSERT INTO cache_pihak_ketiga (cache_key, nilai, diambil_pada, kedaluwarsa_pada)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE nilai = ?, diambil_pada = ?, kedaluwarsa_pada = ?',
            [
                $key,
                $json,
                $now->format('Y-m-d H:i:s'),
                $expires->format('Y-m-d H:i:s'),
                $json,
                $now->format('Y-m-d H:i:s'),
                $expires->format('Y-m-d H:i:s'),
            ]
        );
    }
}
