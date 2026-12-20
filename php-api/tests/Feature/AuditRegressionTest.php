<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\InventoryWorkflowController;
use App\Http\Controllers\Api\RetailApiController;
use App\Http\Controllers\Api\RetailReportController;
use App\Services\RetailBusinessAssistant;
use App\Services\RetailCreditAndSupplierAnalyzer;
use App\Services\RetailProductClassifier;
use App\Services\RetailProductPerformanceAnalyzer;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class AuditRegressionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'customer_payments',
            'stock_movements',
            'invoices',
            'expenses',
            'expense_categories',
            'purchase_order_items',
            'purchase_orders',
            'sale_items',
            'sales',
            'inventory',
            'products',
            'suppliers',
            'customers',
            'categories',
            'branches',
            'businesses',
        ] as $tableName) {
            Schema::dropIfExists($tableName);
        }

        Schema::create('businesses', function (Blueprint $table): void {
            $table->increments('id');
            $table->string('name')->default('Audit Shop');
            $table->string('currency')->default('TZS');
            $table->string('status')->default('active');
            $table->decimal('opening_capital', 15, 2)->default(0);
            $table->decimal('revenue_target', 15, 2)->default(0);
            $table->decimal('profit_target', 15, 2)->default(0);
        });
        Schema::create('branches', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name')->default('Main');
            $table->string('code')->default('MAIN');
            $table->string('status')->default('active');
        });
        Schema::create('categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
            $table->string('status')->default('active');
        });
        Schema::create('customers', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('customer_code')->nullable();
            $table->string('full_name')->default('Test Customer');
            $table->string('company_name')->nullable();
            $table->decimal('credit_limit', 15, 2)->default(100);
            $table->decimal('balance', 15, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('suppliers', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('supplier_code')->nullable();
            $table->string('name');
            $table->decimal('balance', 15, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('products', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('category_id')->nullable();
            $table->string('product_code')->nullable();
            $table->string('name');
            $table->string('sku')->nullable();
            $table->text('description')->nullable();
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->decimal('selling_price', 15, 2)->default(0);
            $table->decimal('wholesale_price', 15, 2)->nullable();
            $table->string('barcode')->nullable();
            $table->date('expiry_date')->nullable();
            $table->unsignedInteger('supplier_id')->nullable();
            $table->unsignedInteger('maximum_stock')->default(0);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->unsignedInteger('reorder_level')->default(5);
            $table->unsignedInteger('current_stock')->default(10);
            $table->string('unit')->default('PCS');
            $table->string('image')->nullable();
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('inventory', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->unsignedInteger('product_id');
            $table->integer('quantity')->default(0);
            $table->timestamp('last_updated')->nullable();
        });
        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('sale_number');
            $table->unsignedInteger('customer_id')->nullable();
            $table->dateTime('sale_date');
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount_percent', 5, 2)->default(0);
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->decimal('tax_amount', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->decimal('balance', 15, 2)->default(0);
            $table->string('payment_status')->default('paid');
            $table->string('payment_method')->nullable();
            $table->string('status')->default('completed');
            $table->timestamps();
        });
        Schema::create('sale_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('sale_id');
            $table->unsignedInteger('product_id');
            $table->decimal('quantity', 12, 3)->default(1);
            $table->decimal('unit_price', 15, 2)->default(0);
            $table->decimal('unit_cost', 15, 2)->nullable();
            $table->decimal('total_price', 15, 2)->default(0);
            $table->timestamps();
        });
        Schema::create('purchase_orders', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('po_number');
            $table->unsignedInteger('supplier_id');
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->decimal('transport_cost', 15, 2)->default(0);
            $table->string('status')->default('received');
            $table->timestamps();
        });
        Schema::create('purchase_order_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('purchase_order_id');
            $table->unsignedInteger('product_id');
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedInteger('received_qty')->default(1);
            $table->decimal('unit_price', 15, 2)->default(0);
            $table->decimal('total_price', 15, 2)->default(0);
        });
        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
        });
        Schema::create('expenses', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('expense_number')->nullable();
            $table->unsignedInteger('category_id')->nullable();
            $table->string('description')->nullable();
            $table->decimal('amount', 15, 2)->default(0);
            $table->date('expense_date');
            $table->string('payment_method')->nullable();
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });
        Schema::create('invoices', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id')->nullable();
            $table->decimal('balance', 15, 2)->default(0);
        });
        Schema::create('stock_movements', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->unsignedInteger('product_id');
            $table->string('movement_type');
            $table->integer('quantity');
            $table->integer('previous_stock');
            $table->integer('new_stock');
            $table->string('reference_type');
            $table->unsignedInteger('reference_id')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable();
        });
        Schema::create('customer_payments', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id')->nullable();
            $table->unsignedInteger('customer_id');
            $table->unsignedInteger('sale_id')->nullable();
            $table->decimal('amount', 15, 2);
            $table->string('payment_method');
            $table->string('reference')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });

        DB::table('businesses')->insert([
            ['id' => 1, 'name' => 'Shop A', 'currency' => 'TZS', 'status' => 'active'],
            ['id' => 2, 'name' => 'Shop B', 'currency' => 'TZS', 'status' => 'active'],
        ]);
        DB::table('branches')->insert([
            ['id' => 10, 'business_id' => 1, 'name' => 'Main A', 'code' => 'MA', 'status' => 'active'],
            ['id' => 11, 'business_id' => 1, 'name' => 'Branch A2', 'code' => 'BA', 'status' => 'active'],
            ['id' => 20, 'business_id' => 2, 'name' => 'Main B', 'code' => 'MB', 'status' => 'active'],
        ]);
    }

    public function test_credit_aging_and_supplier_delivery_days_are_positive_and_accurate(): void
    {
        DB::table('customers')->insert([
            'id' => 1,
            'business_id' => 1,
            'full_name' => 'Late Buyer',
            'credit_limit' => 100,
            'balance' => 100,
        ]);
        DB::table('sales')->insert([
            'business_id' => 1,
            'branch_id' => 10,
            'sale_number' => 'S-OLD',
            'customer_id' => 1,
            'sale_date' => now()->subDays(95),
            'subtotal' => 100,
            'total_amount' => 100,
            'paid_amount' => 0,
            'balance' => 100,
            'payment_status' => 'unpaid',
            'status' => 'completed',
        ]);
        DB::table('suppliers')->insert([
            'id' => 1,
            'business_id' => 1,
            'name' => 'Main Supplier',
            'balance' => 0,
        ]);
        DB::table('purchase_orders')->insert([
            [
                'business_id' => 1,
                'branch_id' => 10,
                'po_number' => 'PO-1',
                'supplier_id' => 1,
                'order_date' => now()->subDays(12)->toDateString(),
                'expected_date' => now()->subDays(5)->toDateString(),
                'total_amount' => 1000,
                'status' => 'received',
                'updated_at' => now()->subDays(2),
            ],
            [
                'business_id' => 1,
                'branch_id' => 10,
                'po_number' => 'PO-DRAFT',
                'supplier_id' => 1,
                'order_date' => now()->toDateString(),
                'expected_date' => null,
                'total_amount' => 5000,
                'status' => 'draft',
                'updated_at' => now(),
            ],
        ]);

        $user = (object) ['id' => 1, 'business_id' => 1, 'branch_id' => null];
        $result = app(RetailCreditAndSupplierAnalyzer::class)->analyze($user);

        $customer = $result['customerCredit']['customers'][0];
        $this->assertEquals(100.0, $customer['aging']['90+']);
        $this->assertEquals(0.0, $customer['aging']['0-30']);
        $this->assertGreaterThan(0, $customer['riskScore']);

        $supplier = $result['supplier']['suppliers'][0];
        $this->assertEquals(10.0, $supplier['averageDeliveryDays']);
        $this->assertEquals(100.0, $supplier['dependencyPercent']);
        $this->assertSame(1, $supplier['lateDeliveryCount']);
    }

    public function test_financial_summary_and_statements_exclude_tax_and_do_not_fabricate_cogs(): void
    {
        DB::table('sales')->insert([
            'id' => 1,
            'business_id' => 1,
            'branch_id' => 10,
            'sale_number' => 'S-TAX',
            'sale_date' => now(),
            'subtotal' => 100,
            'discount_amount' => 0,
            'tax_amount' => 18,
            'total_amount' => 118,
            'paid_amount' => 118,
            'balance' => 0,
            'status' => 'completed',
        ]);
        DB::table('sale_items')->insert([
            'business_id' => 1,
            'sale_id' => 1,
            'product_id' => 1,
            'quantity' => 1,
            'unit_price' => 100,
            'unit_cost' => 60,
            'total_price' => 100,
        ]);

        $request = Request::create('/api/reports/financial/summary', 'GET', [
            'startDate' => now()->subDays(1)->toDateString(),
            'endDate' => now()->toDateString(),
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => null]);

        $summary = app(RetailReportController::class)->financialSummary($request)->getData(true)['data'];
        $this->assertEquals(100.0, $summary['revenue']);
        $this->assertEquals(118.0, $summary['grossRevenueWithTax']);
        $this->assertEquals(40.0, $summary['profit']);
        $this->assertEquals(18.0, $summary['taxCollected']);

        // Missing unit_cost must yield null COGS & null grossProfit in financialStatements.
        DB::table('sale_items')->where('sale_id', 1)->update(['unit_cost' => null]);
        $stmt = app(RetailReportController::class)->financialStatements($request)->getData(true)['data'];
        $this->assertNull($stmt['incomeStatement']['costOfGoodsSold']);
        $this->assertNull($stmt['incomeStatement']['grossProfit']);
        $this->assertNull($stmt['incomeStatement']['netProfit']);
    }

    public function test_csv_export_neutralizes_formula_injection_and_scopes_branch(): void
    {
        DB::table('expense_categories')->insert(['id' => 1, 'business_id' => 1, 'name' => 'Ops']);
        DB::table('expenses')->insert([
            ['business_id' => 1, 'branch_id' => 10, 'expense_number' => 'E1', 'category_id' => 1, 'description' => '=CMD|calc!A0', 'amount' => 50, 'expense_date' => now()->toDateString(), 'approval_status' => 'approved'],
            ['business_id' => 1, 'branch_id' => 11, 'expense_number' => 'E2', 'category_id' => 1, 'description' => 'OtherBranchSecret', 'amount' => 99, 'expense_date' => now()->toDateString(), 'approval_status' => 'approved'],
        ]);

        $request = Request::create('/api/reports/expenses/export', 'GET', [
            'startDate' => now()->subDays(1)->toDateString(),
            'endDate' => now()->toDateString(),
            'format' => 'csv',
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $content = app(RetailReportController::class)->export($request, 'expenses')->getContent();
        $this->assertStringContainsString("'=CMD|calc!A0", $content);
        $this->assertStringNotContainsString('OtherBranchSecret', $content);
    }

    public function test_profit_loss_forecast_does_not_duplicate_multiline_sales(): void
    {
        DB::table('sales')->insert([
            'id' => 1,
            'business_id' => 1,
            'branch_id' => 10,
            'sale_number' => 'S-MULTI',
            'sale_date' => now(),
            'subtotal' => 200,
            'discount_amount' => 20,
            'tax_amount' => 0,
            'total_amount' => 180,
            'paid_amount' => 180,
            'balance' => 0,
            'status' => 'completed',
        ]);
        DB::table('sale_items')->insert([
            ['business_id' => 1, 'sale_id' => 1, 'product_id' => 1, 'quantity' => 1, 'unit_price' => 100, 'unit_cost' => 50, 'total_price' => 100],
            ['business_id' => 1, 'sale_id' => 1, 'product_id' => 2, 'quantity' => 1, 'unit_price' => 100, 'unit_cost' => 50, 'total_price' => 100],
        ]);

        $request = Request::create('/api/analytics/profit-loss-forecast', 'POST', [
            'horizonDays' => 30,
            'historyDays' => 90,
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $data = app(RetailApiController::class)->profitLossForecast($request)->getData(true)['data'];
        $this->assertEquals(180.0, $data['baseline']['sales']);
        $this->assertEquals(100.0, $data['baseline']['capturedCogs']);
        $this->assertEquals(80.0, $data['baseline']['grossProfit']);
    }

    public function test_data_quality_counts_all_duplicate_groups_and_zero_mad_outliers(): void
    {
        $rows = [];
        for ($i = 1; $i <= 8; $i++) {
            $rows[] = [
                'business_id' => 1,
                'branch_id' => 10,
                'sale_number' => $i <= 2 ? 'DUP-1' : ($i <= 4 ? 'DUP-2' : "UNIQ-{$i}"),
                'sale_date' => now()->subDays($i),
                'subtotal' => 100,
                'total_amount' => $i === 8 ? 5000 : 100,
                'status' => 'completed',
            ];
        }
        DB::table('sales')->insert($rows);

        $request = Request::create('/api/data-quality/summary', 'GET');
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $data = app(RetailApiController::class)->dataQualitySummary($request)->getData(true)['data'];
        $this->assertSame(2, $data['duplicateSaleNumbers']);
        $this->assertSame(1, $data['outlierSales90Days']);
    }

    public function test_dashboard_worst_products_includes_loss_items_beyond_top_10(): void
    {
        DB::table('categories')->insert(['id' => 1, 'business_id' => 1, 'name' => 'General']);
        for ($i = 1; $i <= 12; $i++) {
            DB::table('products')->insert([
                'id' => $i,
                'business_id' => 1,
                'category_id' => 1,
                'name' => "Product {$i}",
                'cost_price' => 50,
                'selling_price' => 100,
                'current_stock' => 10,
                'status' => 'active',
            ]);
            DB::table('sales')->insert([
                'id' => $i,
                'business_id' => 1,
                'branch_id' => 10,
                'sale_number' => "S-{$i}",
                'sale_date' => now(),
                'subtotal' => 100,
                'discount_amount' => 0,
                'total_amount' => 100,
                'status' => 'completed',
            ]);
            DB::table('sale_items')->insert([
                'business_id' => 1,
                'sale_id' => $i,
                'product_id' => $i,
                'quantity' => 1,
                'unit_price' => 100,
                'unit_cost' => $i === 12 ? 250 : (10 * $i), // Product 12 loses 150!
                'total_price' => 100,
            ]);
        }
        // Future-dated expense must NOT leak into current 30-day window.
        DB::table('expenses')->insert([
            'business_id' => 1,
            'branch_id' => 10,
            'expense_date' => now()->addDays(15)->toDateString(),
            'amount' => 999,
            'approval_status' => 'approved',
        ]);

        $request = Request::create('/api/dashboard/intelligence', 'GET', ['days' => 30]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $data = app(RetailApiController::class)->dashboardIntelligence($request, new RetailProductPerformanceAnalyzer())->getData(true)['data'];
        $this->assertEquals(0.0, $data['kpis']['operatingExpenses']);
        $this->assertSame('Product 12', $data['worstProducts'][0]['name']);
        $this->assertEquals(-150.0, $data['worstProducts'][0]['grossProfit']);
        $this->assertSame('Product 11', $data['worstProducts'][1]['name']);
        $this->assertEquals(-10.0, $data['worstProducts'][1]['grossProfit']);
        $this->assertSame(2, $data['movement']['lossProducts']);
        $this->assertGreaterThanOrEqual(2, $data['movement']['highRiskProducts']);
    }

    public function test_product_sku_uniqueness_is_tenant_scoped(): void
    {
        DB::table('products')->insert([
            'business_id' => 1,
            'product_code' => 'SAME-CODE',
            'sku' => 'SAME-SKU',
            'name' => 'Shop A Item',
            'cost_price' => 10,
            'selling_price' => 20,
            'reorder_level' => 2,
            'current_stock' => 0,
            'unit' => 'PCS',
            'status' => 'active',
        ]);

        $request = Request::create('/api/products', 'POST', [
            'productCode' => 'SAME-CODE',
            'sku' => 'SAME-SKU',
            'name' => 'Shop B Item',
            'costPrice' => 12,
            'sellingPrice' => 25,
            'reorderLevel' => 3,
            'unit' => 'PCS',
            'status' => 'active',
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 2, 'business_id' => 2, 'branch_id' => 20]);

        $response = app(RetailApiController::class)->createProduct($request);
        $this->assertSame(201, $response->getStatusCode());
    }

    public function test_customer_payment_rejects_amount_exceeding_selected_sale_balance(): void
    {
        DB::table('customers')->insert([
            'id' => 5,
            'business_id' => 1,
            'full_name' => 'Multi Sale Buyer',
            'balance' => 200,
        ]);
        DB::table('sales')->insert([
            'id' => 50,
            'business_id' => 1,
            'branch_id' => 10,
            'sale_number' => 'S-50',
            'customer_id' => 5,
            'sale_date' => now(),
            'subtotal' => 100,
            'total_amount' => 100,
            'paid_amount' => 0,
            'balance' => 100,
            'payment_status' => 'unpaid',
            'status' => 'completed',
        ]);

        $request = Request::create('/api/customers/5/payments', 'POST', [
            'amount' => 150,
            'paymentMethod' => 'cash',
            'saleId' => 50,
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $response = app(RetailApiController::class)->recordCustomerPayment($request, 5);
        $this->assertSame(422, $response->getStatusCode());
        $this->assertEquals(200.0, (float) DB::table('customers')->where('id', 5)->value('balance'));
    }

    public function test_branch_assigned_user_cannot_read_other_branch_batches(): void
    {
        $request = Request::create('/api/inventory/batches', 'GET', ['branchId' => 11]);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        $response = app(InventoryWorkflowController::class)->batches($request);
        $this->assertSame(403, $response->getStatusCode());
    }

    public function test_assistant_routes_inventory_value_and_prediction_questions_accurately(): void
    {
        $user = (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10];
        $assistant = app(RetailBusinessAssistant::class);

        $valRes = $assistant->answer('Thamani ya bidhaa zangu ni kiasi gani?', $user);
        $this->assertSame('inventory_value', $valRes['topic']);

        $predRes = $assistant->answer('What is the predicted profitability of my business?', $user);
        $this->assertSame('prediction_guidance', $predRes['topic']);
    }

    public function test_classifier_does_not_recommend_discontinuation_on_short_period(): void
    {
        $classified = app(RetailProductClassifier::class)->classify([[
            'productId' => 1,
            'periodDays' => 7,
            'grossProfit' => 0,
            'revenueGrowthPercent' => null,
            'grossMarginPercent' => null,
            'averageStockHoldingDays' => null,
            'fastMoving' => false,
            'slowMoving' => true,
            'capitalLocked' => true,
        ]]);

        $this->assertNotSame('review_for_discontinuation', $classified[0]['recommendationAction']);
        $this->assertSame('reduce_quantity', $classified[0]['recommendationAction']);
    }
}
