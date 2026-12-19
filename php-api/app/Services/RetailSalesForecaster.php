<?php

namespace App\Services;

class RetailSalesForecaster
{
    public function forecast(array $weeklyHistory): array
    {
        $activeWeeks = count(array_filter(
            $weeklyHistory,
            fn (array $week): bool => (int) ($week['transactionCount'] ?? 0) > 0
        ));
        if (count($weeklyHistory) !== 12 || $activeWeeks < 8) {
            return [
                'available' => false,
                'reason' => 'A trend projection requires 12 complete weeks of history with sales in at least 8 of those weeks.',
                'method' => null,
                'activeWeeks' => $activeWeeks,
                'history' => $weeklyHistory,
                'trendPercent' => null,
                'weeks' => [],
            ];
        }

        $values = array_map(fn (array $week): float => max(0, (float) $week['sales']), $weeklyHistory);
        $meanX = 5.5;
        $meanY = array_sum($values) / count($values);
        $numerator = 0.0;
        $denominator = 0.0;
        foreach ($values as $index => $value) {
            $numerator += ($index - $meanX) * ($value - $meanY);
            $denominator += ($index - $meanX) ** 2;
        }
        $slope = $denominator > 0 ? $numerator / $denominator : 0.0;
        $forecast = [];
        $lastWeek = $weeklyHistory[11]['weekStart'];
        for ($offset = 1; $offset <= 4; $offset++) {
            $date = new \DateTimeImmutable($lastWeek);
            $weekStart = $date->modify('+' . $offset . ' week')->format('Y-m-d');
            $forecast[] = [
                'weekStart' => $weekStart,
                'sales' => round(max(0, $meanY + $slope * (11 + $offset - $meanX)), 2),
            ];
        }
        $firstFour = array_sum(array_slice($values, 0, 4));
        $lastFour = array_sum(array_slice($values, -4));

        return [
            'available' => true,
            'reason' => null,
            'method' => 'Linear trend over 12 completed weeks; advisory and not a validated machine-learning prediction.',
            'activeWeeks' => $activeWeeks,
            'history' => $weeklyHistory,
            'trendPercent' => $firstFour > 0 ? round((($lastFour - $firstFour) / $firstFour) * 100, 1) : null,
            'weeks' => $forecast,
        ];
    }
}
