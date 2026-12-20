<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InventoryAlertsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('branches', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('status');
            $table->string('code');
        });
        Schema::create('businesses', function (Blueprint $table): void {
            $table->increments('id');
            $table->string('name');
            $table->string('currency')->nullable();
        });
        Schema::create('products', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('status')->nullable();
            $table->string('name');
            $table->string('sku')->nullable();
            $table->unsignedInteger('category_id')->nullable();
            $table->string('unit')->default('piece');
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->decimal('selling_price', 15, 2)->default(0);
            $table->unsignedInteger('reorder_level')->default(0);
            $table->unsignedInteger('current_stock')->default(0);
        });

        DB::table('branches')->insert([
            'id' => 1,
            'business_id' => 1,
            'status' => 'active',
            'code' => 'MAIN',
        ]);
        DB::table('businesses')->insert([
            'id' => 1,
            'name' => 'Alert Test Retailer',
            'currency' => 'TZS',
        ]);
        DB::table('products')->insert([
            'id' => 1,
            'business_id' => 1,
            'status' => 'active',
            'name' => 'Rice 5kg',
            'sku' => 'P001',
            'cost_price' => 22000,
            'selling_price' => 28500,
            'reorder_level' => 12,
            'current_stock' => 5,
        ]);
    }

    private function user(): object
    {
        return (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 1];
    }

    public function test_inventory_alert_can_be_created_listed_and_resolved(): void
    {
        $controller = app(RetailApiController::class);

        $create = Request::create('/api/inventory/alerts', 'POST', [
            'productId' => 1,
            'branchId' => 1,
            'alertType' => 'low_stock',
            'severity' => 'high',
            'title' => 'Rice stock low',
            'message' => 'Rice 5kg is below reorder level',
        ]);
        $create->attributes->set('retail_user', $this->user());
        $created = $controller->createInventoryAlert($create);

        $this->assertSame(201, $created->getStatusCode());
        $this->assertSame(1, $created->getData(true)['data']['id']);
        $this->assertFalse($created->getData(true)['data']['isResolved']);

        $list = Request::create('/api/inventory/alerts', 'GET');
        $list->attributes->set('retail_user', $this->user());
        $listed = $controller->inventoryAlerts($list)->getData(true)['data'];

        $this->assertSame(1, $listed['pagination']['total']);
        $this->assertSame('Rice stock low', $listed['data'][0]['title']);
        $this->assertFalse($listed['data'][0]['isResolved']);

        $resolve = Request::create('/api/inventory/alerts/1/resolve', 'PUT');
        $resolve->attributes->set('retail_user', $this->user());
        $resolved = $controller->resolveInventoryAlert($resolve, 1);
        $this->assertSame(200, $resolved->getStatusCode());

        $after = Request::create('/api/inventory/alerts', 'GET');
        $after->attributes->set('retail_user', $this->user());
        $listedAfter = $controller->inventoryAlerts($after)->getData(true)['data'];

        $this->assertTrue($listedAfter['data'][0]['isResolved']);
        $this->assertNotNull($listedAfter['data'][0]['resolvedAt']);
    }

    public function test_inventory_alert_rejects_invalid_severity_and_foreign_product(): void
    {
        $controller = app(RetailApiController::class);

        $invalid = Request::create('/api/inventory/alerts', 'POST', [
            'alertType' => 'low_stock',
            'severity' => 'urgent',
            'title' => 'Bad severity',
            'message' => 'This should fail validation',
        ]);
        $invalid->attributes->set('retail_user', $this->user());
        try {
            $controller->createInventoryAlert($invalid);
            $this->fail('Expected validation failure for invalid severity.');
        } catch (\Illuminate\Validation\ValidationException) {
            $this->addToAssertionCount(1);
        }

        $foreign = Request::create('/api/inventory/alerts', 'POST', [
            'productId' => 999,
            'alertType' => 'low_stock',
            'severity' => 'low',
            'title' => 'Foreign product',
            'message' => 'This product belongs to another business',
        ]);
        $foreign->attributes->set('retail_user', $this->user());
        $foreignResponse = $controller->createInventoryAlert($foreign);
        $this->assertSame(422, $foreignResponse->getStatusCode());
        $this->assertSame('Product does not belong to this business', $foreignResponse->getData(true)['message']);
    }
}