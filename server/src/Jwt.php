<?php

declare(strict_types=1);

namespace App;

use App\Support\ApiException;

/**
 * JWT HS256 manual (tanpa library).
 * Payload: sub, username, role, iat, exp, iss.
 */
final class Jwt
{
    public static function encode(array $payload): string
    {
        $header = ['alg' => 'HS256', 'typ' => 'JWT'];

        $segments = [
            self::base64UrlEncode(json_encode($header, JSON_UNESCAPED_SLASHES)),
            self::base64UrlEncode(json_encode($payload, JSON_UNESCAPED_SLASHES)),
        ];

        $signature = hash_hmac('sha256', implode('.', $segments), self::secret(), true);
        $segments[] = self::base64UrlEncode($signature);

        return implode('.', $segments);
    }

    /**
     * @throws ApiException 401 bila token rusak, tanda tangan salah, atau kedaluwarsa.
     */
    public static function decode(string $token): array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            throw self::invalid();
        }

        [$headerPart, $payloadPart, $signaturePart] = $parts;

        $headerJson = self::base64UrlDecode($headerPart);
        $payloadJson = self::base64UrlDecode($payloadPart);
        $signature = self::base64UrlDecode($signaturePart);

        if ($headerJson === null || $payloadJson === null || $signature === null) {
            throw self::invalid();
        }

        $header = json_decode($headerJson, true);
        $payload = json_decode($payloadJson, true);

        if (!is_array($header) || !is_array($payload)) {
            throw self::invalid();
        }

        // Tolak alg selain HS256 (termasuk "none").
        if (($header['alg'] ?? '') !== 'HS256') {
            throw self::invalid();
        }

        $expected = hash_hmac('sha256', $headerPart . '.' . $payloadPart, self::secret(), true);
        if (!hash_equals($expected, $signature)) {
            throw self::invalid();
        }

        $now = time();
        $exp = $payload['exp'] ?? null;
        $iat = $payload['iat'] ?? null;

        if (!is_int($exp) || !is_int($iat) || $exp <= $now || $iat > $now + 60) {
            throw self::invalid();
        }

        if (($payload['iss'] ?? '') !== (string) env('JWT_ISSUER', 'jadwal-kereta-api')) {
            throw self::invalid();
        }

        if (!isset($payload['sub']) || !is_string($payload['sub']) || $payload['sub'] === '') {
            throw self::invalid();
        }

        return $payload;
    }

    private static function secret(): string
    {
        $secret = (string) env('JWT_SECRET', '');
        if ($secret === '' || $secret === 'ganti-dengan-hasil-openssl-rand-hex-32') {
            // Jangan pernah menandatangani token dengan placeholder publik.
            throw new \RuntimeException('JWT_SECRET belum diatur di .env');
        }

        return $secret;
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): ?string
    {
        $remainder = strlen($data) % 4;
        if ($remainder !== 0) {
            $data .= str_repeat('=', 4 - $remainder);
        }

        $decoded = base64_decode(strtr($data, '-_', '+/'), true);

        return $decoded === false ? null : $decoded;
    }

    private static function invalid(): ApiException
    {
        return new ApiException(401, 'Token tidak valid atau sudah kedaluwarsa.');
    }
}
