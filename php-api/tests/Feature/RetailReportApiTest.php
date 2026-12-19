<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailReportController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class RetailReportApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('businesses', function (Blueprint $table): void {
            $table->increments('id');
            $table->string('currency')->nullable();
        });
        DB::table('businesses')->insert(['id' => 7, 'currency' => 'TZS']);

        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
        });
        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('status');
            $table->dateTime('sale_date');
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->decimal('tax_amount', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2);
            $table->decimal('paid_amount', 15, 2);
        });
        Schema::create('sale_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('sale_id');
            $table->unsignedInteger('product_id');
            $table->decimal('quantity', 12, 3);
            $table->decimal('unit_cost', 15, 2)->nullable();
            $table->decimal('total_price', 15, 2);
        });
        Schema::create('expenses', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('expense_number')->nullable();
            $table->unsignedInteger('category_id')->nullable();
            $table->string('description')->nullable();
            $table->string('approval_status');
            $table->date('expense_date');
            $table->decimal('amount', 15, 2);
            $table->string('payment_method')->nullable();
        });
    }

    public function test_financial_summary_does_not_duplicate_sales_when_they_have_multiple_lines(): void
    {
        $this->insertSale(1, 120, 60);
        $this->insertSale(2, 120, 120);
        DB::table('sale_items')->insert([
            ['business_id' => 7, 'sale_id' => 1, 'product_id' => 1, 'quantity' => 1, 'unit_cost' => 20, 'total_price' => 60],
            ['business_id' => 7, 'sale_id' => 1, 'product_id' => 2, 'quantity' => 1, 'unit_cost' => 20, 'total_price' => 60],
            ['business_id' => 7, 'sale_id' => 2, 'product_id' => 1, 'quantity' => 1, 'unit_cost' => 40, 'total_price' => 120],
        ]);
        DB::table('expenses')->insert([
            'business_id' => 7,
            'branch_id' => 3,
            'approval_status' => 'approved',
            'expense_date' => now()->toDateString(),
            'amount' => 10,
        ]);

        $response = app(RetailReportController::class)->financialSummary($this->request());
        $data = $response->getData(true)['data'];

        $this->assertEquals(240.0, $data['revenue']);
        $this->assertEquals(180.0, $data['paymentsReceived']);
        $this->assertEquals(10.0, $data['expenses']);
        $this->assertEquals(150.0, $data['profit']);
        $this->assertEquals(240.0, $data['taxableSales']);
        $this->assertEquals(0.0, $data['taxCollected']);
        $this->assertSame('TZS', $data['currency']);
    }

    public function test_financial_summary_reports_recorded_sales_tax_without_recalculating_a_rate(): void
    {
        $this->insertSale(1, 120, 120);
        DB::table('sales')->where('id', 1)->update([
            'subtotal' => 110,
            'discount_amount' => 10,
            'tax_amount' => 20,
        ]);

        $data = app(RetailReportController::class)->financialSummary($this->request())->getData(true)['data'];

        $this->assertEquals(100.0, $data['taxableSales']);
        $this->assertEquals(20.0, $data['taxCollected']);
    }

    public function test_profit_is_unavailable_when_a_sale_line_has_no_recorded_unit_cost(): void
    {
        $this->insertSale(1, 100, 100);
        DB::table('sale_items')->insert([
            'business_id' => 7,
            'sale_id' => 1,
            'product_id' => 1,
            'quantity' => 2,
            'unit_cost' => null,
            'total_price' => 100,
        ]);

        $data = app(RetailReportController::class)->financialSummary($this->request())->getData(true)['data'];

        $this->assertNull($data['profit']);
        $this->assertFalse($data['costDataComplete']);
        $this->assertSame(2, $data['missingCostUnits']);
    }

    public function test_expense_export_reads_the_category_name_from_its_category_record(): void
    {
        DB::table('expense_categories')->insert([
            'id' => 4,
            'business_id' => 7,
            'name' => 'Utilities',
        ]);
        DB::table('expenses')->insert([
            'business_id' => 7,
            'branch_id' => 3,
            'expense_number' => 'EXP-000001',
            'category_id' => 4,
            'description' => 'Electricity bill',
            'approval_status' => 'approved',
            'expense_date' => now()->toDateString(),
            'amount' => 25,
            'payment_method' => 'cash',
        ]);

        $response = app(RetailReportController::class)->export($this->request(), 'expenses');

        $this->assertStringContainsString('Utilities', $response->getContent());
        $this->assertStringContainsString('EXP-000001', $response->getContent());
    }

    private function insertSale(int $id, float $total, float $paid): void
    {
        DB::table('sales')->insert([
            'id' => $id,
            'business_id' => 7,
            'branch_id' => 3,
            'status' => 'completed',
            'sale_date' => now(),
            'subtotal' => $total,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'total_amount' => $total,
            'paid_amount' => $paid,
        ]);
    }

    private function request(): Request
    {
        $request = Request::create('/api/reports/financial/summary', 'GET', [
            'startDate' => now()->startOfMonth()->toDateString(),
            'endDate' => now()->toDateString(),
        ]);
        $request->attributes->set('retail_user', (object) [
            'id' => 5,
            'business_id' => 7,
            'branch_id' => null,
        ]);
        return $request;
    }
}
