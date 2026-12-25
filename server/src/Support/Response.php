<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Pembentuk dan pengirim respons JSON dengan bentuk yang seragam.
 */
final class Response
{
    public static function ok(mixed $data, int $status = 200): array
    {
        return [
            'status' => $status,
            'body' => ['status' => 'sukses', 'data' => $data],
            'headers' => [],
        ];
    }

    public static function created(mixed $data): array
    {
        return self::ok($data, 201);
    }

    public static function listing(array $items, array $meta): array
    {
        return [
            'status' => 200,
            'body' => ['status' => 'sukses', 'data' => $items, 'meta' => $meta],
            'headers' => [],
        ];
    }

    public static function meta(int $page, int $limit, int $total): array
    {
        return [
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
            'total_halaman' => (int) ceil($total / $limit),
        ];
    }

    public static function error(int $status, string $message, array $errors = [], array $headers = []): array
    {
        $body = [
            'status' => 'gagal',
            'kode' => $status,
            'pesan' => $message,
        ];
        if ($errors !== []) {
            $body['errors'] = $errors;
        }

        return [
            'status' => $status,
            'body' => $body,
            'headers' => $headers,
        ];
    }

    /**
     * Mengirim respons ke client. Status dikembalikan agar front controller
     * bisa mencatatnya ke log_api.
     */
    public static function send(array $response): int
    {
        http_response_code($response['status']);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        foreach ($response['headers'] as $name => $value) {
            header($name . ': ' . $value);
        }

        echo json_encode(
            $response['body'],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        );

        return $response['status'];
    }
}
