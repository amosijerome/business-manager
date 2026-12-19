<?php

namespace Tests\Unit;

use App\Services\RetailRiskScorer;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class RetailRiskScorerTest extends TestCase
{
    #[Test]
    public function it_calculates_a_weighted_overall_score_and_level(): void
    {
        $result = (new RetailRiskScorer())->score([
            'financial' => 80,
            'inventory' => 60,
            'sales' => 40,
            'customer_credit' => 50,
            'supplier' => 20,
        ]);

        $this->assertSame(57, $result['score']);
        $this->assertSame('moderate', $result['level']);
        $this->assertSame(30, $result['weights']['financial']);
        $this->assertSame(24.0, $result['contributions']['financial']['contribution']);
    }

    #[Test]
    public function it_clamps_category_scores(): void
    {
        $scorer = new RetailRiskScorer();
        $result = $scorer->score([
            'financial' => 200,
            'inventory' => -20,
        ]);

        $this->assertSame(30, $result['score']);
        $this->assertSame('low', $result['level']);
    }
}
