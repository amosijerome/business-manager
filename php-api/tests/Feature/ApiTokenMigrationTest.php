<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ApiTokenMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_migration_adds_only_api_token_storage(): void
    {
        $this->assertTrue(Schema::hasTable('api_access_tokens'));
        $this->assertTrue(Schema::hasColumns('api_access_tokens', [
            'user_id',
            'token_hash',
            'token_type',
            'expires_at',
        ]));
        $this->assertFalse(Schema::hasTable('users'));
    }
}
