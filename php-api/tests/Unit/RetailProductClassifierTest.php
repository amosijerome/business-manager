<?php

namespace Tests\Unit;

use App\Services\RetailProductClassifier;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class RetailProductClassifierTest extends TestCase
{
    #[Test]
    public function it_classifies_negative_profit_as_high_risk(): void
    {
        $classified = (new RetailProductClassifier())->classify([[
            'productId' => 1,
            'name' => 'Loss item',
            'grossProfit' => -500,
            'revenueGrowthPercent' => -30,
            'grossMarginPercent' => -10,
            'averageStockHoldingDays' => 120,
            'fastMoving' => false,
            'slowMoving' => true,
            'capitalLocked' => true,
        ]]);

        $this->assertSame('high_risk', $classified[0]['classification']);
        $this->assertStringContainsString('negative', $classified[0]['classificationReasons'][0]);
    }

    #[Test]
    public function it_classifies_fast_positive_growth_product_as_high_performing(): void
    {
        $classified = (new RetailProductClassifier())->classify([[
            'productId' => 2,
            'name' => 'Winner',
            'grossProfit' => 900,
            'revenueGrowthPercent' => 15,
            'grossMarginPercent' => 25,
            'averageStockHoldingDays' => 12,
            'fastMoving' => true,
            'slowMoving' => false,
            'capitalLocked' => false,
        ]]);

        $this->assertSame('high_performing', $classified[0]['classification']);
    }
}
