<?php

declare(strict_types=1);

namespace App;

use App\Support\ApiException;

/**
 * Router deklaratif.
 * Setiap route: [method, pattern, handler, role]
 * - role null  → publik
 * - role 'auth' → semua user terautentikasi
 * - role array → daftar role yang diizinkan
 */
final class Router
{
    public static function dispatch(string $method, string $path, array $routes): array
    {
        $method = strtoupper($method);
        $allowedMethods = [];

        foreach ($routes as $route) {
            [$routeMethod, $pattern, $handler, $roles] = $route;

            $params = self::match($pattern, $path);
            if ($params === null) {
                continue;
            }

            $allowedMethods[] = $routeMethod;

            if ($routeMethod !== $method) {
                continue;
            }

            if ($roles === null) {
                Auth::optional();
            } elseif ($roles === 'auth') {
                Auth::attempt();
            } else {
                Auth::requireRole($roles);
            }

            return call_user_func($handler, $params);
        }

        if ($allowedMethods !== []) {
            throw new ApiException(
                405,
                'Method tidak diizinkan untuk endpoint ini.',
                [],
                ['Allow' => implode(', ', array_unique($allowedMethods))]
            );
        }

        throw new ApiException(404, 'Endpoint tidak ditemukan.');
    }

    /**
     * Mencocokkan pattern seperti /kereta/{id} dengan path aktual.
     * Mengembalikan parameter (mis. ['id' => '2']) atau null.
     */
    private static function match(string $pattern, string $path): ?array
    {
        $patternSegments = self::segments($pattern);
        $pathSegments = self::segments($path);

        if (count($patternSegments) !== count($pathSegments)) {
            return null;
        }

        $params = [];
        foreach ($patternSegments as $index => $segment) {
            $actual = $pathSegments[$index];

            if (preg_match('/^\{([a-zA-Z_]+)\}$/', $segment, $matches) === 1) {
                // ID harus bilangan bulat positif.
                if (preg_match('/^[1-9]\d*$/', $actual) !== 1) {
                    return null;
                }
                $params[$matches[1]] = $actual;
                continue;
            }

            if ($segment !== $actual) {
                return null;
            }
        }

        return $params;
    }

    private static function segments(string $path): array
    {
        $trimmed = trim($path, '/');

        return $trimmed === '' ? [] : explode('/', $trimmed);
    }
}
