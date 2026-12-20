<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class MlRiskAssessmentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('businesses', function (Blueprint $table): void {
            $table->increments('id');
            $table->string('currency')->nullable();
        });
        DB::table('businesses')->insert(['id' => 1, 'currency' => 'TZS']);

        Schema::create('categories', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->string('name');
        });

        Schema::create('products', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('category_id')->nullable();
            $table->string('name');
            $table->string('sku')->nullable();
            $table->string('unit')->nullable();
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->decimal('selling_price', 15, 2)->default(0);
            $table->integer('reorder_level')->default(0);
            $table->integer('current_stock')->default(0);
            $table->string('status')->default('active');
        });

        Schema::create('inventory', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->unsignedInteger('product_id');
            $table->decimal('quantity', 12, 3)->default(0);
        });

        Schema::create('sales', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('branch_id');
            $table->string('status');
            $table->dateTime('sale_date');
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount_amount', 15, 2)->default(0);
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

        // business_risk_events and risk_predictions are created by their migrations.
    }

    private function seedBusinessData(int $businessId = 1): void
    {
        DB::table('categories')->insert(['id' => 1, 'business_id' => $businessId, 'name' => 'Goods']);

        $rows = [
            [1, 120, 300000, 180000, 40, 20, 12, 5.0, 1],
            [2, 80, 200000, 150000, 15, 20, 8, 2.0, 3],
            [3, 30, 60000, 55000, 8, 20, 150, -10.0, 0],
            [4, 150, 450000, 250000, 60, 20, 5, 15.0, 0],
            [5, 10, 20000, 18000, 5, 20, 300, -40.0, 7],
            [6, 60, 150000, 120000, 25, 20, 30, 8.0, 2],
        ];

        foreach ($rows as $index => [$productId, $unitsSold, $revenue, $cogs, $stock, $reorder, $holdingDays, $growth, $exceptions]) {
            DB::table('products')->insert([
                'id' => $productId,
                'business_id' => $businessId,
                'category_id' => 1,
                'name' => "Product {$productId}",
                'sku' => "SKU-{$productId}",
                'unit' => 'Piece',
                'cost_price' => $cogs / max(1, $unitsSold),
                'selling_price' => $revenue / max(1, $unitsSold),
                'reorder_level' => $reorder,
                'current_stock' => $stock,
                'status' => 'active',
            ]);

            DB::table('inventory')->insert([
                'business_id' => $businessId,
                'branch_id' => 10,
                'product_id' => $productId,
                'quantity' => $stock,
            ]);

            DB::table('sales')->insert([
                'business_id' => $businessId,
                'branch_id' => 10,
                'status' => 'completed',
                'sale_date' => now()->subDays(3)->toDateTimeString(),
                'subtotal' => $revenue,
                'discount_amount' => 0,
            ]);

            DB::table('sale_items')->insert([
                'business_id' => $businessId,
                'sale_id' => 100 + $productId,
                'product_id' => $productId,
                'quantity' => $unitsSold,
                'unit_cost' => $cogs / max(1, $unitsSold),
                'total_price' => $revenue,
            ]);

            if ($exceptions > 0) {
                DB::table('business_risk_events')->insert([
                    'business_id' => $businessId,
                    'branch_id' => 10,
                    'risk_code' => 'ML_EXCEPTION',
                    'subject_type' => 'product',
                    'subject_id' => $productId,
                    'severity' => 'high',
                    'description' => 'Test exception',
                    'evidence' => '{}',
                    'recommended_action' => 'Review',
                    'status' => 'open',
                    'detected_at' => now(),
                    'last_seen_at' => now(),
                ]);
            }
        }
    }

    private function requestForMl(string $uri, array $payload): Request
    {
        $request = Request::create($uri, 'POST', $payload);
        $request->attributes->set('retail_user', (object) ['id' => 1, 'business_id' => 1, 'branch_id' => 10]);

        return $request;
    }

    public function test_ml_risk_assessment_persists_predictions_from_fastapi(): void
    {
        $this->seedBusinessData();

        Http::fake([
            'http://127.0.0.1:8001/risk/predict' => Http::response([
                'available' => true,
                'method' => 'random_forest',
                'model_comparison' => ['random_forest' => ['mae' => 1.0]],
                'metrics' => ['evaluation' => 'chronological_holdout'],
                'predictions' => [
                    ['product_id' => 1, 'risk_score' => 80, 'risk_level' => 'high', 'anomaly_detected' => false],
                    ['product_id' => 3, 'risk_score' => 95, 'risk_level' => 'critical', 'anomaly_detected' => true, 'anomaly_score' => 0.8],
                ],
            ], 200),
        ]);

        $response = app(RetailApiController::class)->mlRiskAssessment($this->requestForMl('/api/risk/ml-assessment', ['days' => 30]));

        $this->assertTrue($response->getData(true)['success']);
        $data = $response->getData(true)['data'];
        $this->assertTrue($data['available']);
        $this->assertCount(2, $data['predictions']);

        // Predictions persisted with ML indicators/factors.
        $this->assertDatabaseHas('risk_predictions', [
            'business_id' => 1,
            'risk_category' => 'ml_product_risk',
            'method' => 'machine_learning',
            'risk_level' => 'critical',
        ]);
        $this->assertSame(2, DB::table('risk_predictions')->where('business_id', 1)->count());
        $stored = DB::table('risk_predictions')->first();
        $this->assertStringContainsString('product_id', $stored->indicators);
        $this->assertStringContainsString('anomaly_detected', $stored->indicators);
        $this->assertStringContainsString('random_forest', $stored->factors);
    }

    public function test_ml_risk_assessment_returns_unavailable_when_no_products(): void
    {
        $this->seedBusinessData();
        DB::table('products')->update(['status' => 'inactive']);

        Http::fake();

        $response = app(RetailApiController::class)->mlRiskAssessment($this->requestForMl('/api/risk/ml-assessment', ['days' => 30]));

        $data = $response->getData(true)['data'];
        $this->assertFalse($data['available']);
        $this->assertSame([], $data['predictions']);
        $this->assertStringContainsString('No active products', $data['reason']);
    }

    public function test_ml_risk_explain_passes_fastapi_explanations_through(): void
    {
        $this->seedBusinessData();

        Http::fake([
            'http://127.0.0.1:8001/risk/explain' => Http::response([
                'available' => true,
                'method' => 'random_forest',
                'shap_available' => true,
                'total_explanations' => 1,
                'explanations' => [
                    [
                        'product_id' => 1,
                        'risk_score' => 80,
                        'expected_value' => 50.0,
                        'method' => 'shap_tree_explainer',
                        'features' => [
                            ['feature' => 'revenue', 'shap_value' => 12.5, 'feature_value' => 300000, 'abs_importance' => 12.5],
                        ],
                    ],
                ],
                'limitations' => ['Explanations are not causal.'],
            ], 200),
        ]);

        $response = app(RetailApiController::class)->mlRiskExplain($this->requestForMl('/api/risk/ml-explain', ['days' => 30]));

        $data = $response->getData(true)['data'];
        $this->assertTrue($data['available']);
        $this->assertTrue($data['shap_available']);
        $this->assertSame(1, $data['total_explanations']);
        $this->assertSame(1, $data['explanations'][0]['product_id']);
        $this->assertSame(12.5, $data['explanations'][0]['features'][0]['shap_value']);
    }

    public function test_ml_risk_explain_returns_unavailable_when_no_products(): void
    {
        $this->seedBusinessData();
        DB::table('products')->update(['status' => 'inactive']);

        Http::fake();

        $response = app(RetailApiController::class)->mlRiskExplain($this->requestForMl('/api/risk/ml-explain', ['days' => 30]));

        $data = $response->getData(true)['data'];
        $this->assertFalse($data['available']);
        $this->assertSame([], $data['explanations']);
    }

    public function test_ml_endpoints_return_502_when_fastapi_rejects(): void
    {
        $this->seedBusinessData();

        Http::fake([
            'http://127.0.0.1:8001/risk/predict' => Http::response(['detail' => 'bad request'], 422),
        ]);

        $response = app(RetailApiController::class)->mlRiskAssessment($this->requestForMl('/api/risk/ml-assessment', ['days' => 30]));

        $this->assertSame(502, $response->getStatusCode());
        $payload = $response->getData(true);
        $this->assertFalse($payload['success']);
        $this->assertSame('bad request', $payload['details']);
    }
}
