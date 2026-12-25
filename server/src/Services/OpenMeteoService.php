<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth;
use App\Logger;
use App\Support\ApiException;

/**
 * F6: cuaca kota tujuan dari Open-Meteo.
 * Cache segar → langsung dipakai; gagal → cache lama atau 503.
 */
final class OpenMeteoService
{
    public static function cuaca(array $kereta): array
    {
        $keretaId = (int) $kereta['id'];
        $cacheKey = 'cuaca:' . $keretaId;
        $ttl = (int) env('EXTERNAL_CACHE_TTL', 1800);
        $url = self::buildUrl($kereta);

        $cached = CacheService::get($cacheKey);

        if ($cached !== null && $cached['segar']) {
            Logger::thirdParty($url, 200, 0, Auth::logUsername(), 'cache dipakai');

            $payload = $cached['nilai'];
            $payload['diambil_dari'] = 'cache';

            return $payload;
        }

        $result = HttpClient::get($url);

        if ($result['ok'] && self::valid($result['data'])) {
            $payload = self::buildPayload($kereta, $result['data']);
            CacheService::put($cacheKey, $payload, $ttl);
            $payload['diambil_dari'] = 'live';

            return $payload;
        }

        if ($cached !== null) {
            $payload = $cached['nilai'];
            $payload['diambil_dari'] = 'cache';
            $payload['peringatan'] = 'Layanan cuaca tidak dapat dihubungi; menampilkan data terakhir.';

            return $payload;
        }

        throw new ApiException(
            503,
            'Layanan cuaca sedang tidak tersedia. Silakan coba beberapa saat lagi.'
        );
    }

    private static function buildUrl(array $kereta): string
    {
        $base = (string) env('OPEN_METEO_BASE_URL', 'https://api.open-meteo.com/v1/forecast');

        $params = [
            'latitude' => (float) $kereta['lat_tujuan'],
            'longitude' => (float) $kereta['lon_tujuan'],
            'current' => 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
            'timezone' => 'Asia/Jakarta',
        ];

        // Opsional: Open-Meteo tetap berfungsi tanpa API key. Bila OPEN_METEO_API_KEY
        // diisi, parameter apikey ditambahkan (kuota/rate limit mengikuti akun).
        // Logger::thirdParty hanya mencatat path URL, jadi query string (termasuk
        // apikey) tidak pernah tersimpan di log.
        $apiKey = trim((string) env('OPEN_METEO_API_KEY', ''));
        if ($apiKey !== '') {
            $params['apikey'] = $apiKey;
        }

        return $base . '?' . http_build_query($params);
    }

    private static function valid(?array $json): bool
    {
        if ($json === null || !isset($json['current']) || !is_array($json['current'])) {
            return false;
        }

        $current = $json['current'];
        foreach (['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'wind_speed_10m', 'precipitation', 'weather_code'] as $key) {
            if (!array_key_exists($key, $current) || !is_numeric($current[$key])) {
                return false;
            }
        }

        return array_key_exists('time', $current) && is_string($current['time']);
    }

    private static function buildPayload(array $kereta, array $json): array
    {
        $current = $json['current'];

        return [
            'kereta' => [
                'id' => (int) $kereta['id'],
                'kode_kereta' => $kereta['kode_kereta'],
                'nama_kereta' => $kereta['nama_kereta'],
                'kota_tujuan' => $kereta['kota_tujuan'],
            ],
            'lokasi' => [
                'kota' => $kereta['kota_tujuan'],
                'latitude' => (float) $kereta['lat_tujuan'],
                'longitude' => (float) $kereta['lon_tujuan'],
            ],
            'cuaca' => [
                'suhu_c' => (float) $current['temperature_2m'],
                'terasa_c' => (float) $current['apparent_temperature'],
                'kelembapan_persen' => (int) $current['relative_humidity_2m'],
                'kecepatan_angin_kmh' => (float) $current['wind_speed_10m'],
                'curah_hujan_mm' => (float) $current['precipitation'],
                'kode_cuaca' => (int) $current['weather_code'],
                'kondisi' => self::kondisi((int) $current['weather_code']),
                'waktu_lokal' => $current['time'],
            ],
            'sumber' => [
                'nama' => 'Open-Meteo',
                'url' => 'https://open-meteo.com',
                'lisensi' => 'CC BY 4.0',
            ],
        ];
    }

    /** Terjemahan weather_code WMO ke kondisi berbahasa Indonesia. */
    private static function kondisi(int $code): string
    {
        if ($code === 0) {
            return 'Cerah';
        }
        if (in_array($code, [1, 2], true)) {
            return 'Cerah berawan';
        }
        if ($code === 3) {
            return 'Berawan';
        }
        if (in_array($code, [45, 48], true)) {
            return 'Berkabut';
        }
        if (in_array($code, [51, 53, 55], true)) {
            return 'Gerimis';
        }
        if (in_array($code, [56, 57], true)) {
            return 'Gerimis beku';
        }
        if (in_array($code, [61, 63, 65], true)) {
            return 'Hujan';
        }
        if (in_array($code, [66, 67], true)) {
            return 'Hujan beku';
        }
        if (in_array($code, [71, 73, 75], true)) {
            return 'Salju';
        }
        if ($code === 77) {
            return 'Butiran salju';
        }
        if (in_array($code, [80, 81, 82], true)) {
            return 'Hujan lokal';
        }
        if (in_array($code, [85, 86], true)) {
            return 'Hujan salju lokal';
        }
        if ($code === 95) {
            return 'Badai petir';
        }
        if (in_array($code, [96, 99], true)) {
            return 'Badai petir disertai hujan es';
        }

        return 'Tidak diketahui';
    }
}
