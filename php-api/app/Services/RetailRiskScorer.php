<?php

namespace App\Services;

class RetailRiskScorer
{
    private const WEIGHTS = [
        'financial' => 30,
        'inventory' => 25,
        'sales' => 20,
        'customer_credit' => 15,
        'supplier' => 10,
    ];

    public function score(array $categoryScores): array
    {
        $contributions = [];
        $weightedTotal = 0;
        foreach (self::WEIGHTS as $category => $weight) {
            $categoryScore = max(0, min(100, (int) ($categoryScores[$category] ?? 0)));
            $contribution = round($categoryScore * $weight / 100, 1);
            $contributions[$category] = [
                'score' => $categoryScore,
                'weight' => $weight,
                'contribution' => $contribution,
            ];
            $weightedTotal += $contribution;
        }

        $overall = (int) round(max(0, min(100, $weightedTotal)));
        return [
            'score' => $overall,
            'level' => $this->level($overall),
            'weights' => self::WEIGHTS,
            'contributions' => $contributions,
            'method' => 'configurable_weighted_rule_baseline',
        ];
    }

    public function level(int $score): string
    {
        return $score >= 85 ? 'critical'
            : ($score >= 65 ? 'high'
            : ($score >= 35 ? 'moderate'
            : 'low'));
    }
}
