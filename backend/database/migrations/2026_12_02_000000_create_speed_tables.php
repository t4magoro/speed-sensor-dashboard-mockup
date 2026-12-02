<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('Viewer'); // Admin, HSE, Viewer or a custom role-<uuid>
            $table->boolean('active')->default(true);
        });

        // permissions, roles, retention, epoch (changes on every reset, so open pages reload everything)
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->json('value');
        });

        Schema::create('points', function (Blueprint $table) {
            $table->string('id', 8)->primary(); // P01…
            $table->string('name');
            $table->string('pack', 12); // Standar | Advanced
            $table->unsignedTinyInteger('lanes')->default(0); // virtual lanes, Advanced only
            $table->json('config'); // speed rules + LED sign settings, as PointConfig in src/domain/model.ts
            $table->json('pending')->nullable(); // saved while the device was offline, applied at its next heartbeat
            $table->timestamp('applied_at')->nullable();
            $table->boolean('online')->default(false); // and heard from within Point::OFFLINE_AFTER
            $table->string('radar', 12)->default('Normal'); // Normal | Siaga | Gangguan
            $table->timestamp('last_seen_at')->nullable();
            $table->string('token_hash', 64)->nullable()->unique(); // sha256 of the device's bearer token
            $table->timestamps();
        });

        Schema::create('detections', function (Blueprint $table) {
            $table->id();
            $table->string('point_id', 8);
            $table->string('uid', 64); // the device's own id for the pass: a retried upload is recognised
            $table->dateTime('time')->index();
            $table->decimal('speed', 5, 1);
            $table->decimal('speed_limit', 5, 1); // the rule at that moment (lane rule where there is one)
            $table->decimal('tolerance', 5, 1);
            $table->string('direction', 8); // Menuju | Menjauh
            $table->unsignedTinyInteger('lane')->nullable();
            $table->decimal('distance', 5, 1);
            $table->string('track', 32)->nullable();
            $table->json('flags'); // speed, wrong
            $table->unique(['point_id', 'uid']);
        });

        Schema::create('violations', function (Blueprint $table) {
            $table->string('id', 16)->primary(); // PLG-…
            $table->foreignId('detection_id')->constrained()->cascadeOnDelete();
            $table->string('point_id', 8);
            $table->dateTime('time')->index();
            $table->string('source', 4); // CCTV | LPR
            $table->string('status', 12)->default('Baru'); // Baru | Ditinjau | Ditandai | Diabaikan
            $table->string('original_plate', 16)->default(''); // the camera's own read, never overwritten (FR-C2)
            $table->string('verified_plate', 16)->default('');
            $table->boolean('plate_unreadable')->default(false);
            $table->string('evidence', 12); // available | missing | unreadable
            $table->string('photo')->nullable(); // an upload in storage/app/public, or a sample photo of the dashboard
            $table->string('photo_plate', 16)->nullable(); // the plate drawn onto a sample photo
            $table->json('history'); // review steps, oldest first
            $table->timestamps();
            $table->index('updated_at');
        });

        Schema::create('audit_entries', function (Blueprint $table) {
            $table->id();
            $table->dateTime('time');
            $table->string('actor');
            $table->string('action');
            $table->string('target');
            $table->text('note');
        });
    }
};
