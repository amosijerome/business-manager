<?php

namespace Tests\Unit;

use App\Services\RetailRiskAnalyzer;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class RetailRiskAnalyzerTest extends TestCase
{
    #[Test]
    public function it_flags_unsold_stock_and_keeps_profit_estimates_explicit(): void
    {
        $products = (new RetailRiskAnalyzer())->assess([[
            'productId' => 1,
            'name' => 'Slow seller',
            'sku' => null,
            'categoryName' => 'Grocery',
            'unit' => 'PCS',
            'currentStock' => 12,
            'reorderLevel' => 3,
            'costPrice' => 5.0,
            'sellingPrice' => 8.0,
            'unitsSold' => 0,
            'revenue' => 0.0,
            'previousRevenue' => 0.0,
        ]], 30);

        $this->assertSame('medium', $products[0]['riskLevel']);
        $this->assertSame('poor', $products[0]['performance']);
        $this->assertNull($products[0]['stockCoverDays']);
        $this->assertSame(60.0, $products[0]['stockValueAtCost']);
        $this->assertContains('No sales were recorded in the selected 30-day period.', $products[0]['riskReasons']);
    }

    #[Test]
    public function it_flags_out_of_stock_products_with_recorded_sales_as_high_risk(): void
    {
        $products = (new RetailRiskAnalyzer())->assess([[
            'productId' => 2,
            'name' => 'Popular seller',
            'sku' => null,
            'categoryName' => null,
            'unit' => 'PCS',
            'currentStock' => 0,
            'reorderLevel' => 0,
            'costPrice' => 2.0,
            'sellingPrice' => 4.0,
            'unitsSold' => 10,
            'revenue' => 40.0,
            'previousRevenue' => 30.0,
        ]], 7);

        $this->assertSame('high', $products[0]['riskLevel']);
        $this->assertEqualsWithDelta(10 / 7, $products[0]['averageDailySales'], 0.0001);
    }

    #[Test]
    public function it_uses_sale_time_weighted_cost_snapshots_for_profit_per_unit(): void
    {
        $products = (new RetailRiskAnalyzer())->assess([[
            'productId' => 3,
            'name' => 'Cooking oil',
            'sku' => null,
            'categoryName' => 'Food',
            'unit' => 'litre',
            'currentStock' => 5,
            'reorderLevel' => 1,
            'costPrice' => 20,
            'sellingPrice' => 30,
            'unitsSold' => 10,
            'revenue' => 280,
            'previousRevenue' => 250,
            'capturedGrossProfit' => 80,
            'grossProfitMethod' => 'weighted_average_sale_snapshot',
            'missingCostUnits' => 0,
        ]], 30);

        $this->assertSame(80, $products[0]['estimatedGrossProfit']);
        $this->assertSame(8, $products[0]['grossProfitPerUnit']);
        $this->assertSame('weighted_average_sale_snapshot', $products[0]['grossProfitMethod']);
    }

    #[Test]
    public function it_does_not_invent_profit_when_historical_cost_snapshots_are_missing(): void
    {
        $products = (new RetailRiskAnalyzer())->assess([[
            'productId' => 4,
            'name' => 'Soap',
            'sku' => null,
            'categoryName' => 'Household',
            'unit' => 'piece',
            'currentStock' => 5,
            'reorderLevel' => 1,
            'costPrice' => 20,
            'sellingPrice' => 30,
            'unitsSold' => 2,
            'revenue' => 60,
            'previousRevenue' => 50,
            'capturedGrossProfit' => null,
            'grossProfitMethod' => 'insufficient_historical_cost_data',
            'missingCostUnits' => 2,
        ]], 30);

        $this->assertNull($products[0]['estimatedGrossProfit']);
        $this->assertNull($products[0]['grossProfitPerUnit']);
        $this->assertContains(
            'Gross profit is unavailable for some sales because their historical cost was not recorded.',
            $products[0]['riskReasons']
        );
    }
}
