<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ExpenseListApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
        });
        Schema::create('expenses', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('expense_number');
            $table->unsignedInteger('category_id');
            $table->string('description');
            $table->decimal('amount', 15, 2);
            $table->date('expense_date');
            $table->string('payment_method')->nullable();
            $table->string('receipt')->nullable();
            $table->string('approval_status');
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });

        DB::table('expense_categories')->insert([
            ['id' => 1, 'business_id' => 7, 'name' => 'Utilities'],
            ['id' => 2, 'business_id' => 8, 'name' => 'Utilities'],
        ]);
        DB::table('expenses')->insert([
            [
                'id' => 1,
                'business_id' => 7,
                'branch_id' => 3,
                'expense_number' => 'EXP-001',
                'category_id' => 1,
                'description' => 'Electricity bill',
                'amount' => 250,
                'expense_date' => now()->toDateString(),
                'approval_status' => 'approved',
                'created_by' => 5,
            ],
            [
                'id' => 2,
                'business_id' => 7,
                'branch_id' => 3,
                'expense_number' => 'EXP-002',
                'category_id' => 1,
                'description' => 'Water bill',
                'amount' => 50,
                'expense_date' => now()->toDateString(),
                'approval_status' => 'pending',
                'created_by' => 5,
            ],
            [
                'id' => 3,
                'business_id' => 8,
                'branch_id' => 4,
                'expense_number' => 'EXP-003',
                'category_id' => 2,
                'description' => 'Electricity bill',
                'amount' => 900,
                'expense_date' => now()->toDateString(),
                'approval_status' => 'approved',
                'created_by' => 6,
            ],
        ]);
    }

    public function test_expense_search_and_summary_are_paginated_and_tenant_scoped(): void
    {
        $request = Request::create('/api/expenses', 'GET', [
            'page' => 1,
            'limit' => 1,
            'search' => 'electricity',
        ]);
        $request->attributes->set('retail_user', (object) [
            'id' => 5,
            'business_id' => 7,
            'branch_id' => null,
        ]);

        $result = app(RetailApiController::class)->expenses($request)->getData(true);

        $this->assertSame(1, $result['pagination']['total']);
        $this->assertSame(1, count($result['data']));
        $this->assertSame('Electricity bill', $result['data'][0]['description']);
        $this->assertSame(1, $result['summary']['totalCount']);
        $this->assertEquals(250.0, $result['summary']['totalAmount']);
        $this->assertEquals(250.0, $result['summary']['approvedAmount']);
        $this->assertEquals(0.0, $result['summary']['pendingAmount']);
    }
}
