<?php

declare(strict_types=1);

/**
 * Router khusus mode manual tanpa Docker:
 *   php -S 127.0.0.1:8080 dev-router.php
 *
 * Meniru perilaku docker/apache.conf:
 * - /app  → client/
 * - /docs → docs/
 * - sisanya → server/public/index.php
 *
 * File ini tidak dipakai di Docker karena DocumentRoot langsung diarahkan
 * ke server/public, sehingga .env dan source tidak pernah terekspos.
 */

$path = rawurldecode((string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/'));

if ($path === '/') {
    header('Location: /app/');
    return true;
}

$mounts = [
    '/app' => __DIR__ . '/client',
    '/docs' => __DIR__ . '/docs',
];

foreach ($mounts as $prefix => $directory) {
    if ($path !== $prefix && !str_starts_with($path, $prefix . '/')) {
        continue;
    }

    if ($path === $prefix) {
        header('Location: ' . $prefix . '/');
        return true;
    }

    $relative = substr($path, strlen($prefix));
    if ($relative === '' || str_ends_with($relative, '/')) {
        $relative .= 'index.html';
    }

    $root = realpath($directory);
    $file = realpath($directory . $relative);

    if ($root === false || $file === false || !str_starts_with($file, $root) || !is_file($file)) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Berkas tidak ditemukan.';
        return true;
    }

    $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $types = [
        'html' => 'text/html; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'yaml' => 'application/yaml; charset=utf-8',
        'yml' => 'application/yaml; charset=utf-8',
        'svg' => 'image/svg+xml',
        'png' => 'image/png',
        'ico' => 'image/x-icon',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
        'ttf' => 'font/ttf',
        'map' => 'application/json; charset=utf-8',
        'txt' => 'text/plain; charset=utf-8',
    ];

    header('Content-Type: ' . ($types[$extension] ?? 'application/octet-stream'));
    header('Content-Length: ' . filesize($file));
    // Aset SPA selalu divalidasi ulang agar tab lama tidak memakai JS/CSS basi.
    header('Cache-Control: no-cache, must-revalidate');
    header('Pragma: no-cache');
    header('Expires: 0');
    readfile($file);
    return true;
}

require __DIR__ . '/server/public/index.php';

return true;
