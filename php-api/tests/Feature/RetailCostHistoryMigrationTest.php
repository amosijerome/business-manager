<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class RetailCostHistoryMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_adds_cost_fields_and_backfills_tenant_ids_on_existing_lines(): void
    {
        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
        });
        Schema::create('sale_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('sale_id');
        });
        Schema::create('purchase_orders', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
        });
        Schema::create('purchase_order_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('purchase_order_id');
        });
        DB::table('sales')->insert(['id' => 1, 'business_id' => 41]);
        DB::table('sale_items')->insert(['id' => 1, 'sale_id' => 1]);
        DB::table('purchase_orders')->insert(['id' => 2, 'business_id' => 52]);
        DB::table('purchase_order_items')->insert(['id' => 3, 'purchase_order_id' => 2]);

        $costMigration = require base_path('database/migrations/2026_12_14_000001_add_retail_cost_history.php');
        $costMigration->up();
        $tenantMigration = require base_path('database/migrations/2026_12_14_000002_backfill_business_ids_on_retail_lines.php');
        $tenantMigration->up();
        $riskMigration = require base_path('database/migrations/2026_12_14_000003_create_business_risk_event_tables.php');
        $riskMigration->up();

        $this->assertTrue(Schema::hasColumn('sale_items', 'unit_cost'));
        $this->assertTrue(Schema::hasColumn('purchase_orders', 'transport_cost'));
        $this->assertSame(41, (int) DB::table('sale_items')->where('id', 1)->value('business_id'));
        $this->assertSame(52, (int) DB::table('purchase_order_items')->where('id', 3)->value('business_id'));
        $this->assertTrue(Schema::hasTable('business_risk_events'));
        $this->assertTrue(Schema::hasTable('business_risk_event_history'));
    }

    public function test_it_fails_when_a_sale_line_has_no_owning_business(): void
    {
        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
        });
        Schema::create('sale_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('sale_id');
        });
        DB::table('sale_items')->insert(['id' => 1, 'sale_id' => 99]);

        $migration = require base_path('database/migrations/2026_12_14_000002_backfill_business_ids_on_retail_lines.php');

        $this->expectException(\RuntimeException::class);
        $migration->up();
    }
}
