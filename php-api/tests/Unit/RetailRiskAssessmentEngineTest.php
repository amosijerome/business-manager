<?php

namespace Tests\Unit;

use App\Services\RetailRiskAssessmentEngine;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class RetailRiskAssessmentEngineTest extends TestCase
{
    #[Test]
    public function it_classifies_score_ranges(): void
    {
        $engine = new RetailRiskAssessmentEngine();

        $this->assertSame('low', $engine->level(34));
        $this->assertSame('moderate', $engine->level(35));
        $this->assertSame('high', $engine->level(65));
        $this->assertSame('critical', $engine->level(85));
    }

    #[Test]
    public function it_calculates_category_and_overall_scores_from_all_products(): void
    {
        $engine = new RetailRiskAssessmentEngine();
        $user = (object) ['business_id' => 9999, 'branch_id' => null];

        $result = $engine->assess($user, [[
            'productId' => 1,
            'name' => 'Loss item',
            'grossProfit' => -100,
            'grossMarginPercent' => -10,
            'currentStock' => 20,
            'quantitySold' => 0,
            'averageStockHoldingDays' => 120,
            'revenueGrowthPercent' => -30,
            'slowMoving' => true,
        ]], 30);

        $this->assertSame(100, $result['categoryRisks']['financial']['riskScore']);
        $this->assertSame(85, $result['categoryRisks']['inventory']['riskScore']);
        $this->assertSame(80, $result['categoryRisks']['demand']['riskScore']);
        $this->assertGreaterThanOrEqual(65, $result['overallRisk']['riskScore']);
    }
}
