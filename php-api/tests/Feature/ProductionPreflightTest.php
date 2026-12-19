<?php

namespace Tests\Feature;

use Tests\TestCase;

class ProductionPreflightTest extends TestCase
{
    public function test_it_rejects_local_development_configuration(): void
    {
        config([
            'app.env' => 'local',
            'app.debug' => true,
            'database.default' => 'sqlite',
            'mail.default' => 'log',
            'session.secure' => false,
            'cors.allowed_origins' => ['http://localhost:5173'],
        ]);

        $this->artisan('app:production-preflight')
            ->assertExitCode(1)
            ->expectsOutputToContain('APP_ENV is production')
            ->expectsOutputToContain('Database is configured for MySQL');
    }

    public function test_it_accepts_production_configuration_without_printing_secrets(): void
    {
        config([
            'app.env' => 'production',
            'app.debug' => false,
            'app.key' => 'base64:' . base64_encode(str_repeat('x', 32)),
            'app.url' => 'https://api.example.com',
            'database.default' => 'mysql',
            'database.connections.mysql.host' => 'db.internal',
            'database.connections.mysql.database' => 'retail',
            'database.connections.mysql.username' => 'retail_app',
            'database.connections.mysql.password' => 'a-secret-that-must-not-be-printed',
            'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'smtp.example.com',
            'mail.from.address' => 'support@example.com',
            'session.secure' => true,
            'cors.allowed_origins' => ['https://app.example.com'],
        ]);

        $this->artisan('app:production-preflight')
            ->assertExitCode(0)
            ->expectsOutputToContain('Production configuration checks passed.')
            ->doesntExpectOutputToContain('a-secret-that-must-not-be-printed');
    }
}
