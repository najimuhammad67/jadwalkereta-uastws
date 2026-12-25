<?php

declare(strict_types=1);

/**
 * Front controller: semua request API masuk ke sini.
 */

require __DIR__ . '/../src/Support/env.php';

// Autoload sederhana: App\Foo\Bar → server/src/Foo/Bar.php
spl_autoload_register(static function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }

    $relative = str_replace('\\', '/', substr($class, strlen($prefix)));
    $file = __DIR__ . '/../src/' . $relative . '.php';

    if (is_file($file)) {
        require $file;
    }
});

date_default_timezone_set((string) env('APP_TIMEZONE', 'Asia/Jakarta'));

// Jangan pernah menampilkan detail error ke client.
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

$start = microtime(true);
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';

try {
    $routes = require __DIR__ . '/../src/routes.php';
    $response = App\Router::dispatch($method, $path, $routes);
} catch (App\Support\ApiException $error) {
    $response = App\Support\Response::error(
        $error->status,
        $error->getMessage(),
        $error->errors,
        $error->headers
    );
} catch (Throwable $error) {
    error_log(sprintf(
        'Unhandled error: %s: %s in %s:%d',
        get_class($error),
        $error->getMessage(),
        $error->getFile(),
        $error->getLine()
    ));
    $response = App\Support\Response::error(500, 'Terjadi kesalahan pada server.');
}

$status = App\Support\Response::send($response);

// Kirim respons lebih dulu, lalu catat log agar tidak menambah waktu tunggu client.
if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
} else {
    if (ob_get_level() > 0) {
        ob_end_flush();
    }
    flush();
}

$duration = (int) round((microtime(true) - $start) * 1000);
App\Logger::request($method, $path, $status, $duration, App\Auth::logUsername());
