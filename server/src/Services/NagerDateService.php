<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth;
use App\Logger;
use App\Support\ApiException;

/**
 * F6: hari libur nasional Indonesia dari Nager.Date.
 * Cache 24 jam; gagal → cache lama atau 503.
 */
final class NagerDateService
{
    public static function hariLibur(int $tahun): array
    {
        $cacheKey = 'hari_libur:' . $tahun;
        $ttl = 86400;

        $base = (string) env('NAGER_BASE_URL', 'https://date.nager.at/api/v3');
        $url = rtrim($base, '/') . '/PublicHolidays/' . $tahun . '/ID';

        $cached = CacheService::get($cacheKey);

        if ($cached !== null && $cached['segar']) {
            Logger::thirdParty($url, 200, 0, Auth::logUsername(), 'cache dipakai');

            $payload = $cached['nilai'];
            $payload['diambil_dari'] = 'cache';

            return $payload;
        }

        $result = HttpClient::get($url);

        if ($result['ok'] && is_array($result['data']) && array_is_list($result['data'])) {
            $list = [];
            foreach ($result['data'] as $item) {
                if (!is_array($item) || !isset($item['date'])) {
                    continue;
                }
                $list[] = [
                    'tanggal' => (string) $item['date'],
                    'nama' => (string) ($item['localName'] ?? ''),
                    'nama_inggris' => (string) ($item['name'] ?? ''),
                    'jenis' => array_values(array_map('strval', (array) ($item['types'] ?? []))),
                ];
            }

            // Respons dianggap sah bila daftar mentah kosong atau semua item terolah.
            if ($result['data'] === [] || $list !== []) {
                $payload = [
                    'tahun' => $tahun,
                    'jumlah' => count($list),
                    'hari_libur' => $list,
                    'sumber' => [
                        'nama' => 'Nager.Date',
                        'url' => 'https://date.nager.at',
                    ],
                ];

                CacheService::put($cacheKey, $payload, $ttl);
                $payload['diambil_dari'] = 'live';

                return $payload;
            }
        }

        if ($cached !== null) {
            $payload = $cached['nilai'];
            $payload['diambil_dari'] = 'cache';
            $payload['peringatan'] = 'Layanan hari libur tidak dapat dihubungi; menampilkan data terakhir.';

            return $payload;
        }

        throw new ApiException(
            503,
            'Layanan hari libur sedang tidak tersedia. Silakan coba beberapa saat lagi.'
        );
    }
}
