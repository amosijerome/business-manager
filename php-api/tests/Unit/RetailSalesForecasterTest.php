<?php

namespace Tests\Unit;

use App\Services\RetailSalesForecaster;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class RetailSalesForecasterTest extends TestCase
{
    #[Test]
    public function it_withholds_a_forecast_until_the_complete_history_threshold_is_met(): void
    {
        $history = array_map(fn (int $index): array => [
            'weekStart' => '2026-01-' . str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT),
            'sales' => 100,
            'transactionCount' => $index < 7 ? 1 : 0,
        ], range(0, 11));

        $result = (new RetailSalesForecaster())->forecast($history);

        $this->assertFalse($result['available']);
        $this->assertSame(7, $result['activeWeeks']);
        $this->assertSame([], $result['weeks']);
    }

    #[Test]
    public function it_returns_an_advisory_trend_for_twelve_weeks_with_sufficient_activity(): void
    {
        $history = array_map(fn (int $index): array => [
            'weekStart' => (new \DateTimeImmutable('2026-01-05'))->modify("+{$index} week")->format('Y-m-d'),
            'sales' => 100 + ($index * 10),
            'transactionCount' => $index < 10 ? 1 : 0,
        ], range(0, 11));

        $result = (new RetailSalesForecaster())->forecast($history);

        $this->assertTrue($result['available']);
        $this->assertCount(4, $result['weeks']);
        $this->assertSame('2026-03-30', $result['weeks'][0]['weekStart']);
        $this->assertGreaterThan($history[11]['sales'], $result['weeks'][0]['sales']);
        $this->assertStringContainsString('not a validated', $result['method']);
    }
}
