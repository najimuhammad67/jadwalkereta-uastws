<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth;
use App\Logger;

/**
 * Pembungkus cURL untuk API pihak ketiga.
 * Semua kegagalan (timeout, koneksi, HTTP non-200, JSON rusak) dikembalikan
 * sebagai hasil terstruktur, bukan exception, agar bisa ditangani service.
 */
final class HttpClient
{
    /**
     * @return array{ok:bool,status:int,data:?array,note:string,error:string}
     */
    public static function get(string $url): array
    {
        $started = microtime(true);

        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => (int) env('EXTERNAL_TIMEOUT', 5),
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_USERAGENT => (string) env('HTTP_USER_AGENT', 'JadwalKereta-TWS/1.0 (NIM 22670124)'),
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);

        $body = curl_exec($curl);
        $errno = curl_errno($curl);
        $error = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);

        $duration = (int) round((microtime(true) - $started) * 1000);
        $ok = false;
        $data = null;

        if ($errno !== 0) {
            $note = $errno === CURLE_OPERATION_TIMEDOUT ? 'timeout' : 'gagal koneksi';
            $status = 0;
        } elseif ($status !== 200) {
            $note = 'HTTP ' . $status;
        } else {
            $decoded = json_decode((string) $body, true);
            if (!is_array($decoded)) {
                $note = 'JSON rusak';
            } else {
                $note = 'sukses';
                $ok = true;
                $data = $decoded;
            }
        }

        Logger::thirdParty($url, $status, $duration, Auth::logUsername(), $note);

        return [
            'ok' => $ok,
            'status' => $status,
            'data' => $data,
            'note' => $note,
            'error' => $error,
        ];
    }
}
