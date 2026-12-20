<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use App\Http\Controllers\Api\RetailReportController;
use App\Services\RetailRiskAnalyzer;
use App\Services\RetailSalesForecaster;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleCustomerBalanceTest extends TestCase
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
        Schema::create('categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
        });
        Schema::create('customers', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->decimal('balance', 15, 2)->default(0);
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('suppliers', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('supplier_code');
            $table->string('name');
            $table->string('status');
            $table->decimal('balance', 15, 2)->default(0);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('products', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('status');
            $table->string('name');
            $table->string('sku')->nullable();
            $table->unsignedInteger('category_id')->nullable();
            $table->string('unit')->default('piece');
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->decimal('selling_price', 15, 2);
            $table->unsignedInteger('reorder_level')->default(1);
            $table->unsignedInteger('current_stock');
            $table->timestamp('updated_at')->nullable();
        });
        Schema::create('inventory', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->unsignedInteger('product_id');
            $table->unsignedInteger('quantity');
            $table->timestamp('last_updated')->nullable();
        });
        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('sale_number');
            $table->unsignedInteger('customer_id')->nullable();
            $table->dateTime('sale_date');
            $table->decimal('subtotal', 15, 2);
            $table->decimal('discount_percent', 5, 2);
            $table->decimal('discount_amount', 15, 2);
            $table->decimal('tax_amount', 15, 2);
            $table->decimal('total_amount', 15, 2);
            $table->decimal('paid_amount', 15, 2);
            $table->decimal('balance', 15, 2);
            $table->string('payment_status');
            $table->string('payment_method')->nullable();
            $table->text('notes')->nullable();
            $table->string('status');
            $table->unsignedInteger('created_by');
            $table->dateTime('created_at');
            $table->dateTime('updated_at');
        });
        Schema::create('purchase_orders', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('po_number');
            $table->unsignedInteger('supplier_id');
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->decimal('total_amount', 15, 2);
            $table->decimal('transport_cost', 15, 2)->default(0);
            $table->string('status');
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by');
            $table->dateTime('created_at');
            $table->dateTime('updated_at');
        });
        Schema::create('purchase_order_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('purchase_order_id');
            $table->unsignedInteger('product_id');
            $table->unsignedInteger('quantity');
            $table->decimal('unit_price', 15, 2);
            $table->decimal('total_price', 15, 2);
            $table->unsignedInteger('received_qty')->default(0);
            $table->dateTime('created_at');
        });
        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('status');
            $table->timestamp('created_at')->nullable();
        });
        Schema::create('expenses', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('expense_number');
            $table->unsignedInteger('category_id');
            $table->text('description');
            $table->decimal('amount', 15, 2);
            $table->date('expense_date');
            $table->string('payment_method')->nullable();
            $table->string('receipt')->nullable();
            $table->string('approval_status');
            $table->unsignedInteger('approved_by')->nullable();
            $table->dateTime('approved_at')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by');
            $table->dateTime('created_at');
            $table->dateTime('updated_at');
        });
        Schema::create('sale_items', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('sale_id');
            $table->unsignedInteger('product_id');
            $table->unsignedInteger('quantity');
            $table->decimal('unit_price', 15, 2);
            $table->decimal('unit_cost', 15, 2)->nullable();
            $table->decimal('total_price', 15, 2);
            $table->dateTime('created_at');
        });
        Schema::create('stock_movements', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->unsignedInteger('product_id');
            $table->string('movement_type');
            $table->unsignedInteger('quantity');
            $table->unsignedInteger('previous_stock');
            $table->unsignedInteger('new_stock');
            $table->string('reference_type');
            $table->unsignedInteger('reference_id')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedInteger('created_by');
            $table->dateTime('created_at');
        });
        if (!Schema::hasTable('business_risk_events')) {
            Schema::create('business_risk_events', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('risk_code');
                $table->string('subject_type');
                $table->unsignedInteger('subject_id')->nullable();
                $table->string('severity');
                $table->text('description');
                $table->longText('evidence');
                $table->decimal('financial_impact', 15, 2)->nullable();
                $table->text('recommended_action');
                $table->string('status');
                $table->dateTime('detected_at');
                $table->dateTime('last_seen_at');
                $table->dateTime('resolved_at')->nullable();
                $table->unsignedInteger('created_by')->nullable();
                $table->dateTime('created_at');
                $table->dateTime('updated_at')->nullable();
            });
        }
        if (!Schema::hasTable('business_risk_event_history')) {
            Schema::create('business_risk_event_history', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedBigInteger('risk_event_id');
                $table->string('status');
                $table->text('note')->nullable();
                $table->unsignedInteger('changed_by')->nullable();
                $table->dateTime('created_at');
            });
        }

        DB::table('branches')->insert([
            'id' => 3,
            'business_id' => 11,
            'status' => 'active',
            'code' => 'MAIN',
        ]);
        DB::table('businesses')->insert([
            'id' => 11,
            'name' => 'Test Retailer',
            'currency' => 'TZS',
        ]);
        DB::table('categories')->insert([
            'id' => 20,
            'business_id' => 11,
            'name' => 'Grocery',
        ]);
        DB::table('customers')->insert([
            'id' => 5,
            'business_id' => 11,
            'balance' => 25,
        ]);
        DB::table('products')->insert([
            'id' => 22,
            'business_id' => 11,
            'status' => 'active',
            'name' => 'Sugar',
            'sku' => 'SUGAR-1',
            'category_id' => 20,
            'unit' => 'piece',
            'cost_price' => 8,
            'selling_price' => 10,
            'reorder_level' => 1,
            'current_stock' => 10,
        ]);
        DB::table('inventory')->insert([
            'business_id' => 11,
            'branch_id' => 3,
            'product_id' => 22,
            'quantity' => 10,
        ]);
    }

    public function test_credit_sale_increases_customer_balance_within_the_sale_transaction(): void
    {
        $request = Request::create('/api/sales', 'POST', [
            'branchId' => 3,
            'customerId' => 5,
            'items' => [['productId' => 22, 'quantity' => 2]],
            'paymentMethod' => 'cash',
            'paidAmount' => 5,
        ]);
        $request->attributes->set('retail_user', (object) [
            'id' => 7,
            'business_id' => 11,
            'branch_id' => 3,
        ]);

        $response = app(RetailApiController::class)->createSale($request);

        $this->assertSame(201, $response->getStatusCode());
        $this->assertEqualsWithDelta(40, (float) DB::table('customers')->where('id', 5)->value('balance'), 0.001);
        $this->assertEqualsWithDelta(15, (float) DB::table('sales')->value('balance'), 0.001);
        $this->assertSame(8, DB::table('inventory')->value('quantity'));
        $this->assertEqualsWithDelta(8, (float) DB::table('sale_items')->value('unit_cost'), 0.001);
    }

    public function test_receiving_purchase_updates_stock_and_weighted_average_cost_with_freight(): void
    {
        DB::table('suppliers')->insert([
            'id' => 9,
            'business_id' => 11,
            'supplier_code' => 'SUP-9',
            'name' => 'Local Wholesaler',
            'status' => 'active',
        ]);
        $user = (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3];
        $createRequest = Request::create('/api/purchases', 'POST', [
            'supplierId' => 9,
            'transportCost' => 20,
            'items' => [['productId' => 22, 'quantity' => 10, 'unitPrice' => 12]],
        ]);
        $createRequest->attributes->set('retail_user', $user);
        $controller = app(RetailApiController::class);
        $created = $controller->createPurchaseOrder($createRequest);
        $purchaseOrder = $created->getData(true)['data'];

        $sendRequest = Request::create('/api/purchases/' . $purchaseOrder['id'] . '/send', 'POST');
        $sendRequest->attributes->set('retail_user', $user);
        $controller->sendPurchaseOrder($sendRequest, $purchaseOrder['id']);

        $receiveRequest = Request::create('/api/purchases/' . $purchaseOrder['id'] . '/receive', 'POST', [
            'items' => [['itemId' => $purchaseOrder['items'][0]['id'], 'receivedQty' => 10]],
        ]);
        $receiveRequest->attributes->set('retail_user', $user);
        $received = $controller->receivePurchaseOrder($receiveRequest, $purchaseOrder['id']);

        $this->assertSame(200, $received->getStatusCode());
        $this->assertSame('received', $received->getData(true)['data']['status']);
        $this->assertSame(20, (int) DB::table('products')->where('id', 22)->value('current_stock'));
        $this->assertEqualsWithDelta(11, (float) DB::table('products')->where('id', 22)->value('cost_price'), 0.001);
        $this->assertSame(20, (int) DB::table('inventory')->where('branch_id', 3)->value('quantity'));
        $this->assertSame(1, DB::table('stock_movements')->where('reference_type', 'purchase_order')->count());
    }

    public function test_business_assistant_answers_in_kiswahili_from_scoped_sales_records(): void
    {
        DB::table('sales')->insert([
            'business_id' => 11,
            'branch_id' => 3,
            'sale_number' => 'SAL-1',
            'sale_date' => now(),
            'subtotal' => 20,
            'discount_percent' => 0,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'total_amount' => 20,
            'paid_amount' => 20,
            'balance' => 0,
            'payment_status' => 'paid',
            'status' => 'completed',
            'created_by' => 7,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $request = Request::create('/api/reports/assistant/ask', 'POST', ['question' => 'Mauzo yangu yakoje?']);
        $request->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);

        $response = app(RetailApiController::class)->assistantAsk($request, app(\App\Services\RetailBusinessAssistant::class));

        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame('sales', $response->getData(true)['data']['topic']);
        $this->assertStringContainsString('1 yaliyokamilika', $response->getData(true)['data']['answer']);
        $this->assertStringContainsString('TZS 20.00', $response->getData(true)['data']['answer']);
    }

    public function test_risk_assessment_persists_open_risk_and_resolution_history(): void
    {
        $request = Request::create('/api/reports/risk-assessment', 'GET', ['days' => 7]);
        $request->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);
        $controller = app(RetailApiController::class);
        $analyzer = app(RetailRiskAnalyzer::class);
        $forecaster = app(RetailSalesForecaster::class);
        $recorder = app(\App\Services\RetailRiskEventRecorder::class);

        $controller->riskAssessment($request, $analyzer, $forecaster, $recorder);
        $event = DB::table('business_risk_events')->first();
        $this->assertNotNull($event);
        $this->assertSame('open', $event->status);

        DB::table('products')->where('id', 22)->update(['current_stock' => 100]);
        DB::table('inventory')->where('product_id', 22)->update(['quantity' => 100]);
        DB::table('sales')->insert([
            'id' => 23,
            'business_id' => 11,
            'branch_id' => 3,
            'sale_number' => 'RESOLVE-1',
            'sale_date' => now(),
            'subtotal' => 100,
            'discount_percent' => 0,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'total_amount' => 100,
            'paid_amount' => 100,
            'balance' => 0,
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'status' => 'completed',
            'created_by' => 7,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('sale_items')->insert([
            'business_id' => 11,
            'sale_id' => 23,
            'product_id' => 22,
            'quantity' => 10,
            'unit_price' => 10,
            'unit_cost' => 8,
            'total_price' => 100,
            'created_at' => now(),
        ]);
        $controller->riskAssessment($request, $analyzer, $forecaster, $recorder);
        $this->assertSame('resolved', DB::table('business_risk_events')->where('id', $event->id)->value('status'));
        $this->assertSame(2, DB::table('business_risk_event_history')->where('risk_event_id', $event->id)->count());
    }

    public function test_return_records_cash_refund_and_blocks_a_second_return(): void
    {
        $now = now();
        DB::table('sales')->insert([
            'id' => 30,
            'business_id' => 11,
            'branch_id' => 3,
            'sale_number' => 'SAL-RETURN-1',
            'customer_id' => null,
            'sale_date' => $now,
            'subtotal' => 40,
            'discount_percent' => 0,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'total_amount' => 40,
            'paid_amount' => 40,
            'balance' => 0,
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'status' => 'completed',
            'created_by' => 7,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('sale_items')->insert([
            'business_id' => 11,
            'sale_id' => 30,
            'product_id' => 22,
            'quantity' => 2,
            'unit_price' => 20,
            'unit_cost' => 8,
            'total_price' => 40,
            'created_at' => $now,
        ]);
        $beforeStock = (int) DB::table('inventory')->where('product_id', 22)->value('quantity');

        $request = Request::create('/api/sales/30/return', 'POST', [
            'reason' => 'Customer changed mind',
            'refundMethod' => 'cash',
            'refundReference' => 'REF-1',
        ]);
        $request->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);

        $response = app(RetailApiController::class)->returnSale($request, 30);
        $data = $response->getData(true)['data'];

        $this->assertSame(201, $response->getStatusCode());
        $this->assertEqualsWithDelta(40, (float) $data['refundAmount'], 0.001);
        $this->assertSame(1, DB::table('sale_refunds')->where('sale_id', 30)->count());
        $this->assertEqualsWithDelta(40, (float) DB::table('sale_refunds')->where('sale_id', 30)->value('amount'), 0.001);
        $this->assertSame('returned', DB::table('sales')->where('id', 30)->value('status'));
        $this->assertSame(0, (int) DB::table('sales')->where('id', 30)->value('paid_amount'));
        $this->assertSame($beforeStock + 2, (int) DB::table('inventory')->where('product_id', 22)->value('quantity'));

        $second = Request::create('/api/sales/30/return', 'POST', ['reason' => 'Again please']);
        $second->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);
        $secondResponse = app(RetailApiController::class)->returnSale($second, 30);

        $this->assertSame(422, $secondResponse->getStatusCode());
        $this->assertSame(1, DB::table('sale_refunds')->where('sale_id', 30)->count());
    }

    public function test_payment_reconciliation_matches_customer_balance(): void
    {
        Schema::table('customers', fn (Blueprint $table) => $table->string('full_name')->nullable());
        DB::table('customers')->where('id', 5)->update(['full_name' => 'Amina Hassan']);

        $now = now();
        DB::table('sales')->insert([
            'id' => 31,
            'business_id' => 11,
            'branch_id' => 3,
            'sale_number' => 'SAL-CRED-1',
            'customer_id' => 5,
            'sale_date' => $now,
            'subtotal' => 40,
            'discount_percent' => 0,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'total_amount' => 40,
            'paid_amount' => 0,
            'balance' => 40,
            'payment_status' => 'unpaid',
            'status' => 'completed',
            'created_by' => 7,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('customer_payments')->insert([
            'business_id' => 11,
            'branch_id' => 3,
            'customer_id' => 5,
            'sale_id' => null,
            'amount' => 25,
            'payment_method' => 'cash',
            'created_by' => 7,
            'paid_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('customers')->where('id', 5)->update(['balance' => 15]);

        $request = Request::create('/api/reports/payment-reconciliation', 'GET');
        $request->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);

        $data = app(RetailReportController::class)->paymentReconciliation($request)->getData(true)['data'];
        $customer = collect($data['customers'])->firstWhere('customerId', 5);

        $this->assertNotNull($customer);
        $this->assertEqualsWithDelta(40, $customer['outstandingSales'], 0.001);
        $this->assertEqualsWithDelta(25, $customer['paymentsReceived'], 0.001);
        $this->assertEqualsWithDelta(0.0, $customer['discrepancy'], 0.001);
        $this->assertTrue($customer['reconciled']);
        $this->assertSame(0, $data['customerDiscrepancies']);
    }

    public function test_operating_expense_requires_approval_before_reporting(): void
    {
        DB::table('expense_categories')->insert([
            'id' => 12,
            'business_id' => 11,
            'name' => 'Utilities',
            'status' => 'active',
        ]);
        $user = (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3];
        $request = Request::create('/api/expenses', 'POST', [
            'branchId' => 3,
            'categoryId' => 12,
            'description' => 'Electricity bill',
            'amount' => 18000,
            'expenseDate' => '2026-12-10',
            'paymentMethod' => 'mobile_money',
            'notes' => 'Original receipt note',
        ]);
        $request->attributes->set('retail_user', $user);
        $controller = app(RetailApiController::class);
        $created = $controller->createExpense($request);
        $expense = $created->getData(true)['data'];

        $this->assertSame(201, $created->getStatusCode());
        $this->assertSame('pending', $expense['approvalStatus']);

        $approvalRequest = Request::create('/api/expenses/' . $expense['id'] . '/approve', 'POST');
        $approvalRequest->attributes->set('retail_user', $user);
        $approved = $controller->approveExpense($approvalRequest, $expense['id']);

        $this->assertSame('approved', $approved->getData(true)['data']['approvalStatus']);
        $this->assertEqualsWithDelta(18000, (float) DB::table('expenses')->value('amount'), 0.001);
        $this->assertSame('Original receipt note', DB::table('expenses')->value('notes'));
    }

    public function test_risk_summary_uses_sale_cost_snapshots_and_subtracts_approved_expenses(): void
    {
        $now = now();
        DB::table('sales')->insert([
            'id' => 31,
            'business_id' => 11,
            'branch_id' => 3,
            'sale_number' => 'SAL-MAIN-1',
            'customer_id' => null,
            'sale_date' => $now->copy()->subDay(),
            'subtotal' => 100,
            'discount_percent' => 10,
            'discount_amount' => 10,
            'tax_amount' => 0,
            'total_amount' => 90,
            'paid_amount' => 90,
            'balance' => 0,
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'status' => 'completed',
            'created_by' => 7,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('sale_items')->insert([
            'business_id' => 11,
            'sale_id' => 31,
            'product_id' => 22,
            'quantity' => 4,
            'unit_price' => 25,
            'unit_cost' => 15,
            'total_price' => 100,
            'created_at' => $now,
        ]);
        DB::table('expense_categories')->insert([
            'id' => 12,
            'business_id' => 11,
            'name' => 'Utilities',
            'status' => 'active',
        ]);
        DB::table('expenses')->insert([
            'business_id' => 11,
            'branch_id' => 3,
            'expense_number' => 'EXP-1',
            'category_id' => 12,
            'description' => 'Electricity',
            'amount' => 12,
            'expense_date' => $now->toDateString(),
            'approval_status' => 'approved',
            'created_by' => 7,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $request = Request::create('/api/reports/risk-assessment', 'GET', ['days' => 7]);
        $request->attributes->set('retail_user', (object) ['id' => 7, 'business_id' => 11, 'branch_id' => 3]);
        $response = app(RetailApiController::class)->riskAssessment(
            $request,
            new RetailRiskAnalyzer(),
            new RetailSalesForecaster(),
            app(\App\Services\RetailRiskEventRecorder::class)
        );
        $summary = $response->getData(true)['data']['summary'];

        $this->assertEqualsWithDelta(90, $summary['salesRevenue'], 0.001);
        $this->assertEqualsWithDelta(30, $summary['estimatedGrossProfit'], 0.001);
        $this->assertEqualsWithDelta(12, $summary['operatingExpenses'], 0.001);
        $this->assertEqualsWithDelta(18, $summary['estimatedNetProfit'], 0.001);
        $this->assertSame('TZS', $response->getData(true)['data']['business']['currency']);
        $this->assertFalse($response->getData(true)['data']['salesForecast']['available']);
    }
}
