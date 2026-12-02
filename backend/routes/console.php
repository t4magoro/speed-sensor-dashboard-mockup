<?php

use App\Models\Point;
use App\Simulator;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

// Docker: a compose service runs it for ever. cPanel: cron every minute with --for=55 (README "Deploy").
Artisan::command('sim:run {--for=0 : seconds to run, 0 = until stopped} {--rate=1 : traffic multiplier}', function () {
    $simulator = new Simulator((float) $this->option('rate'));
    $stop = (int) $this->option('for') ? time() + (int) $this->option('for') : PHP_INT_MAX;
    $this->info('Simulating the devices of '.Point::count().' points.');
    while (time() < $stop) {
        foreach (Point::orderBy('id')->get() as $point) {
            $simulator->tick($point, CarbonImmutable::now());
        }
        sleep(1);
    }
})->purpose('Feed simulated traffic from every point, as its device would');

Artisan::command('point:token {point}', function () {
    $point = Point::findOrFail($this->argument('point'));
    $token = Str::random(40);
    $point->update(['token_hash' => hash('sha256', $token)]);
    $this->line("Device token for {$point->label()} (shown once, the old one stops working):");
    $this->line($token);
})->purpose('Issue the bearer token a point\'s device uses for the device API');
