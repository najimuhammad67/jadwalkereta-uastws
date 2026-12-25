<?php

declare(strict_types=1);

namespace App\Support;

use RuntimeException;

/**
 * Kesalahan yang aman ditampilkan ke pengguna.
 * Front controller mengubah objek ini menjadi respons JSON.
 */
final class ApiException extends RuntimeException
{
    public int $status;
    public array $errors;
    public array $headers;

    public function __construct(int $status, string $message, array $errors = [], array $headers = [])
    {
        parent::__construct($message);
        $this->status = $status;
        $this->errors = $errors;
        $this->headers = $headers;
    }
}
