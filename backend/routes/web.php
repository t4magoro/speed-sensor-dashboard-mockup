<?php

use Illuminate\Support\Facades\Route;

// Every non-API URL is the dashboard (built into public/app by `npm run build`); it does its own routing.
Route::get('/{any?}', fn () => response()->file(public_path('app/index.html')))
    ->where('any', '^(?!api(/|$)).*');
