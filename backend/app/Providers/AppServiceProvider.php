<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Per account and address, not per address alone: everyone at the factory shares one public IP.
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(10)
            ->by(strtolower(trim((string) $request->input('email'))).'|'.$request->ip()));
    }
}
