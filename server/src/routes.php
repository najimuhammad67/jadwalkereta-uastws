<?php

declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\EksternalController;
use App\Controllers\KeretaController;
use App\Controllers\LogController;
use App\Controllers\PemesananController;
use App\Controllers\UserController;

/**
 * Daftar route: [method, pattern, handler, role]
 * role: null = publik, 'auth' = semua role, array = role tertentu.
 */
return [
    ['POST', '/auth/register', [AuthController::class, 'register'], null],
    ['POST', '/auth/login', [AuthController::class, 'login'], null],
    ['GET', '/auth/me', [AuthController::class, 'me'], 'auth'],

    ['GET', '/users', [UserController::class, 'index'], ['admin']],
    ['PATCH', '/users/{id}/role', [UserController::class, 'updateRole'], ['admin']],

    ['GET', '/kereta', [KeretaController::class, 'index'], null],
    ['GET', '/kereta/{id}', [KeretaController::class, 'show'], null],
    ['POST', '/kereta', [KeretaController::class, 'store'], ['admin', 'petugas']],
    ['PUT', '/kereta/{id}', [KeretaController::class, 'update'], ['admin', 'petugas']],
    ['DELETE', '/kereta/{id}', [KeretaController::class, 'destroy'], ['admin']],
    ['GET', '/kereta/{id}/cuaca', [EksternalController::class, 'cuaca'], null],

    ['GET', '/hari-libur', [EksternalController::class, 'hariLibur'], null],

    ['GET', '/pemesanan', [PemesananController::class, 'index'], 'auth'],
    ['GET', '/pemesanan/{id}', [PemesananController::class, 'show'], 'auth'],
    ['POST', '/pemesanan', [PemesananController::class, 'store'], ['penumpang']],
    ['PATCH', '/pemesanan/{id}', [PemesananController::class, 'update'], 'auth'],
    ['DELETE', '/pemesanan/{id}', [PemesananController::class, 'destroy'], 'auth'],

    ['GET', '/logs', [LogController::class, 'index'], ['admin']],
];
