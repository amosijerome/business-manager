<?php

namespace Tests\Feature;

use Tests\TestCase;

class RetailApiHealthTest extends TestCase
{
    public function test_retail_api_health_endpoint_is_public(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('success', true);
    }
}
