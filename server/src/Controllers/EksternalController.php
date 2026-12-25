<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Services\NagerDateService;
use App\Services\OpenMeteoService;
use App\Support\ApiException;
use App\Support\Response;

/**
 * F6: endpoint yang memakai API pihak ketiga (dipanggil dari server).
 */
final class EksternalController
{
    public static function cuaca(array $params): array
    {
        $kereta = Database::first('SELECT * FROM kereta WHERE id = ?', [(int) $params['id']]);
        if ($kereta === null) {
            throw new ApiException(404, 'Kereta tidak ditemukan.');
        }

        return Response::ok(OpenMeteoService::cuaca($kereta));
    }

    public static function hariLibur(array $params): array
    {
        $raw = $_GET['tahun'] ?? null;

        if ($raw === null || $raw === '') {
            throw new ApiException(422, 'Validasi gagal', [
                'tahun' => ['Tahun wajib diisi.'],
            ]);
        }

        if (!is_string($raw) || preg_match('/^\d{4}$/', $raw) !== 1) {
            throw new ApiException(422, 'Validasi gagal', [
                'tahun' => ['Tahun harus berupa bilangan bulat 4 digit.'],
            ]);
        }

        $tahun = (int) $raw;
        if ($tahun < 2020 || $tahun > 2035) {
            throw new ApiException(422, 'Validasi gagal', [
                'tahun' => ['Tahun harus antara 2020 dan 2035.'],
            ]);
        }

        return Response::ok(NagerDateService::hariLibur($tahun));
    }
}
