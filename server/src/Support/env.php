<?php

declare(strict_types=1);

/**
 * Membaca file .env sekali, lalu menyediakan helper env().
 * Nilai dari file .env dipakai lebih dulu; jika tidak ada, fallback ke
 * environment variable proses (dipakai saat berjalan di Docker).
 */
function env(string $key, mixed $default = null): mixed
{
    static $values = null;

    if ($values === null) {
        $values = [];
        // env.php ada di server/src/Support → root proyek tiga level di atasnya.
        $file = dirname(__DIR__, 3) . '/.env';

        if (is_file($file)) {
            $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || str_starts_with($line, '#')) {
                    continue;
                }
                if (str_starts_with($line, 'export ')) {
                    $line = trim(substr($line, 7));
                }
                $pos = strpos($line, '=');
                if ($pos === false) {
                    continue;
                }
                $name = trim(substr($line, 0, $pos));
                $value = trim(substr($line, $pos + 1));
                if (strlen($value) >= 2) {
                    $first = $value[0];
                    $last = $value[strlen($value) - 1];
                    if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                        $value = substr($value, 1, -1);
                    }
                }
                $values[$name] = $value;
            }
        }
    }

    if (array_key_exists($key, $values)) {
        return $values[$key];
    }

    $fromProcess = getenv($key);
    if ($fromProcess !== false && $fromProcess !== '') {
        return $fromProcess;
    }

    return $default;
}
