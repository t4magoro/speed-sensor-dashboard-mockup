<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\DeviceController;
use App\Http\Controllers\WorkspaceController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// The deploy waits for this to report the new commit; the query also proves the database login works.
Route::get('/health', function () {
    DB::scalar('select 1');
    $version = base_path('VERSION');

    return ['version' => is_file($version) ? trim(file_get_contents($version)) : 'dev'];
});

// The devices (README "API perangkat"): a bearer token per point, no session, no CSRF.
Route::post('/device/heartbeat', [DeviceController::class, 'heartbeat']);
Route::post('/device/passes', [DeviceController::class, 'passes']);

// The dashboard: session cookie + CSRF ('web' middleware), same domain as the page.
Route::middleware('web')->group(function () {
    // Hands out a fresh XSRF-TOKEN cookie (error responses don't carry one); the login form calls it first.
    Route::get('/csrf-cookie', fn () => response()->noContent());
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::middleware('auth')->group(function () {
        Route::get('/me', [WorkspaceController::class, 'me']);
        Route::get('/snapshot', [WorkspaceController::class, 'snapshot']);
        Route::post('/commands', [WorkspaceController::class, 'command']);
    });
});
