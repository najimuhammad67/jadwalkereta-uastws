<?php

declare(strict_types=1);

namespace App\Support;

use DateTimeImmutable;

/**
 * Validator sederhana berbasis daftar aturan.
 *
 * Contoh:
 *   Validator::make($body, [
 *       'nama' => ['label' => 'Nama', 'rules' => ['required', 'trim', 'string', 'min_len:2']],
 *   ])->validate();
 *
 * Setiap field hanya menyimpan pesan kesalahan pertama agar respons ringkas.
 */
final class Validator
{
    private array $data;
    private array $rules;
    private array $errors = [];

    private function __construct(array $data, array $rules)
    {
        $this->data = $data;
        $this->rules = $rules;
    }

    public static function make(array $data, array $rules): self
    {
        return new self($data, $rules);
    }

    public function validate(): void
    {
        foreach ($this->rules as $field => $config) {
            $label = $config['label'] ?? $field;
            $rules = $config['rules'] ?? [];

            if (in_array('trim', $rules, true) && isset($this->data[$field]) && is_string($this->data[$field])) {
                $this->data[$field] = trim($this->data[$field]);
            }

            $value = $this->data[$field] ?? null;
            $isEmpty = $value === null || (is_string($value) && $value === '');

            if (in_array('required', $rules, true) && $isEmpty) {
                $this->errors[$field] = $label . ' wajib diisi.';
                continue;
            }

            if (in_array('nullable', $rules, true) && $isEmpty) {
                continue;
            }

            if ($isEmpty) {
                continue;
            }

            foreach ($rules as $rule) {
                if (in_array($rule, ['required', 'trim', 'nullable'], true)) {
                    continue;
                }
                $message = $this->checkRule($rule, $value, $label);
                if ($message !== null) {
                    $this->errors[$field] = $message;
                    break;
                }
            }
        }

        if ($this->errors !== []) {
            throw new ApiException(422, 'Validasi gagal', $this->errors);
        }
    }

    /** Nilai setelah trim, dipakai controller untuk membaca input yang sudah bersih. */
    public function values(): array
    {
        return $this->data;
    }

    public function addError(string $field, string $message): void
    {
        $this->errors[$field] = $message;
    }

    public function throwIfErrors(): void
    {
        if ($this->errors !== []) {
            throw new ApiException(422, 'Validasi gagal', $this->errors);
        }
    }

    private function checkRule(string $rule, mixed $value, string $label): ?string
    {
        [$name, $argument] = array_pad(explode(':', $rule, 2), 2, null);

        switch ($name) {
            case 'string':
                return is_string($value) ? null : $label . ' harus berupa teks.';

            case 'integer':
                if (is_int($value)) {
                    return null;
                }
                return (is_string($value) && preg_match('/^-?\d+$/', $value) === 1)
                    ? null
                    : $label . ' harus berupa bilangan bulat.';

            case 'numeric':
                return (is_int($value) || is_float($value) || (is_string($value) && is_numeric($value)))
                    ? null
                    : $label . ' harus berupa angka.';

            case 'email':
                return (is_string($value) && filter_var($value, FILTER_VALIDATE_EMAIL) !== false)
                    ? null
                    : 'Format email tidak valid.';

            case 'date':
                if (!is_string($value)) {
                    return $label . ' harus berformat YYYY-MM-DD.';
                }
                $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
                return ($date !== false && $date->format('Y-m-d') === $value)
                    ? null
                    : $label . ' harus berformat YYYY-MM-DD.';

            case 'time':
                return (is_string($value) && preg_match('/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/', $value) === 1)
                    ? null
                    : $label . ' harus berformat HH:MM atau HH:MM:SS.';

            case 'regex':
                return (is_string($value) && $argument !== null && preg_match($argument, $value) === 1)
                    ? null
                    : 'Format ' . strtolower($label) . ' tidak valid.';

            case 'in':
                $allowed = $argument === null ? [] : array_map('trim', explode(',', $argument));
                return in_array((string) $value, $allowed, true)
                    ? null
                    : $label . ' harus salah satu dari: ' . implode(', ', $allowed) . '.';

            case 'min_len':
                return (is_string($value) && mb_strlen($value) >= (int) $argument)
                    ? null
                    : $label . ' minimal ' . (int) $argument . ' karakter.';

            case 'max_len':
                return (is_string($value) && mb_strlen($value) <= (int) $argument)
                    ? null
                    : $label . ' maksimal ' . (int) $argument . ' karakter.';

            case 'min':
                return (is_numeric($value) && (float) $value >= (float) $argument)
                    ? null
                    : $label . ' minimal ' . $argument . '.';

            case 'max':
                return (is_numeric($value) && (float) $value <= (float) $argument)
                    ? null
                    : $label . ' maksimal ' . $argument . '.';

            default:
                return null;
        }
    }

    /**
     * Membaca page & limit dari query string. Nilai tidak valid → 400.
     *
     * @return array{0:int,1:int}
     */
    public static function pagination(array $query): array
    {
        $page = self::queryInt($query, 'page', 1, 1, 1000000);
        $limit = self::queryInt($query, 'limit', 10, 1, 100);

        return [$page, $limit];
    }

    private static function queryInt(array $query, string $key, int $default, int $min, int $max): int
    {
        if (!array_key_exists($key, $query) || $query[$key] === '') {
            return $default;
        }

        $raw = $query[$key];
        if (!is_string($raw) || preg_match('/^\d+$/', $raw) !== 1) {
            throw new ApiException(400, 'Parameter ' . $key . ' tidak valid.');
        }

        $value = (int) $raw;
        if ($value < $min || $value > $max) {
            throw new ApiException(400, 'Parameter ' . $key . ' tidak valid.');
        }

        return $value;
    }

    /** Membaca parameter teks opsional (mis. q). Array → 400. */
    public static function textQuery(array $query, string $key): string
    {
        if (!array_key_exists($key, $query) || $query[$key] === '') {
            return '';
        }
        if (!is_string($query[$key])) {
            throw new ApiException(400, 'Parameter ' . $key . ' tidak valid.');
        }

        return trim($query[$key]);
    }

    /** Membaca parameter enum opsional (mis. status, kelas, role). */
    public static function enumQuery(array $query, string $key, array $allowed): ?string
    {
        if (!array_key_exists($key, $query) || $query[$key] === '') {
            return null;
        }
        if (!is_string($query[$key]) || !in_array($query[$key], $allowed, true)) {
            throw new ApiException(400, 'Parameter ' . $key . ' tidak valid.');
        }

        return $query[$key];
    }

    /** Membaca parameter integer opsional (mis. kereta_id, status log). */
    public static function intQuery(array $query, string $key): ?int
    {
        if (!array_key_exists($key, $query) || $query[$key] === '') {
            return null;
        }
        if (!is_string($query[$key]) || preg_match('/^\d+$/', $query[$key]) !== 1) {
            throw new ApiException(400, 'Parameter ' . $key . ' tidak valid.');
        }

        return (int) $query[$key];
    }

    /**
     * Membaca sort=field atau sort=field:asc|desc dan memvalidasi whitelist.
     *
     * @return array{0:string,1:string}
     */
    public static function sort(array $query, array $allowed, string $default): array
    {
        $raw = $query['sort'] ?? $default;
        if (!is_string($raw) || $raw === '') {
            throw new ApiException(400, 'Parameter sort tidak valid.');
        }

        $parts = explode(':', $raw);
        if (count($parts) > 2) {
            throw new ApiException(400, 'Parameter sort tidak valid.');
        }

        $field = $parts[0];
        $direction = strtolower($parts[1] ?? 'asc');

        if (!in_array($field, $allowed, true) || !in_array($direction, ['asc', 'desc'], true)) {
            throw new ApiException(400, 'Parameter sort tidak valid.');
        }

        return [$field, $direction];
    }

    /** Escape karakter wildcard LIKE agar pencarian q tidak melebar. */
    public static function like(string $text): string
    {
        $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $text);

        return '%' . $escaped . '%';
    }
}
