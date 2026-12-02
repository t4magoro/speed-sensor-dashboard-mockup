<?php

namespace Tests;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;

/** Every test starts from the demo seed, at its own "now" (14:32:30 WIB), so P01–P03 are online and P04 is not. */
abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        Carbon::setTestNow('2026-12-02 07:32:30');
        parent::setUp();
    }

    /** Signs in as a demo account: 1 Admin, 2 HSE, 3 Viewer. */
    protected function as(User|int $user): static
    {
        return $this->actingAs($user instanceof User ? $user : User::findOrFail($user));
    }

    protected function command(array $command): TestResponse
    {
        return $this->postJson('/api/commands', $command);
    }

    protected function snapshot(string $cursor = ''): array
    {
        return $this->getJson('/api/snapshot?cursor='.urlencode($cursor))->assertOk()->json();
    }

    protected function refused(TestResponse $response, string $pattern): void
    {
        $response->assertUnprocessable();
        $this->assertMatchesRegularExpression($pattern, $response->json('message'));
    }
}
