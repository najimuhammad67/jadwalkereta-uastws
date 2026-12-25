<?php

declare(strict_types=1);

namespace App;

use PDO;
use PDOStatement;
use Throwable;

/**
 * Koneksi PDO tunggal + pembantu query prepared statement.
 * Semua nilai input selalu dikirim lewat parameter, bukan disisipkan ke SQL.
 */
final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                (string) env('DB_HOST', 'db'),
                (string) env('DB_PORT', '3306'),
                (string) env('DB_NAME', 'jadwal_kereta')
            );

            self::$pdo = new PDO(
                $dsn,
                (string) env('DB_USER', 'kereta'),
                (string) env('DB_PASSWORD', ''),
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ]
            );

            // Sesi MySQL memakai WIB agar CURRENT_TIMESTAMP konsisten dengan PHP.
            self::$pdo->exec("SET time_zone = '+07:00'");
        }

        return self::$pdo;
    }

    public static function select(string $sql, array $params = []): array
    {
        return self::statement($sql, $params)->fetchAll();
    }

    public static function first(string $sql, array $params = []): ?array
    {
        $row = self::statement($sql, $params)->fetch();

        return $row === false ? null : $row;
    }

    public static function scalar(string $sql, array $params = []): mixed
    {
        $value = self::statement($sql, $params)->fetchColumn();

        return $value === false ? null : $value;
    }

    public static function execute(string $sql, array $params = []): int
    {
        return self::statement($sql, $params)->rowCount();
    }

    public static function lastInsertId(): int
    {
        return (int) self::pdo()->lastInsertId();
    }

    /**
     * Menjalankan callback dalam transaksi; rollback otomatis bila gagal.
     */
    public static function transaction(callable $callback): mixed
    {
        $pdo = self::pdo();
        $pdo->beginTransaction();

        try {
            $result = $callback($pdo);
            $pdo->commit();

            return $result;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    }

    private static function statement(string $sql, array $params): PDOStatement
    {
        $statement = self::pdo()->prepare($sql);

        $position = 1;
        foreach ($params as $value) {
            if (is_int($value)) {
                $type = PDO::PARAM_INT;
            } elseif ($value === null) {
                $type = PDO::PARAM_NULL;
            } else {
                $type = PDO::PARAM_STR;
            }
            $statement->bindValue($position, $value, $type);
            $position++;
        }

        $statement->execute();

        return $statement;
    }
}
