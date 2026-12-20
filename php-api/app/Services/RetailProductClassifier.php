<?php

namespace App\Services;

class RetailProductClassifier
{
    public function classify(array $products): array
    {
        return array_map(function (array $product): array {
            $grossProfit = $product['grossProfit'];
            $growth = $product['revenueGrowthPercent'];
            $margin = $product['grossMarginPercent'];
            $holdingDays = $product['averageStockHoldingDays'];
            $fastMoving = (bool) $product['fastMoving'];
            $slowMoving = (bool) $product['slowMoving'];
            $capitalLocked = (bool) $product['capitalLocked'];

            $classification = 'stable_performing';
            $reasons = [];

            if ($grossProfit !== null && $grossProfit < 0) {
                $classification = 'high_risk';
                $reasons[] = 'Recorded gross profit is negative.';
            } elseif ($capitalLocked || ($holdingDays !== null && $holdingDays >= 90)) {
                $classification = 'high_risk';
                $reasons[] = 'Stock is accumulating or has an estimated holding period of at least 90 days.';
            } elseif ($slowMoving || ($growth !== null && $growth <= -20) || ($margin !== null && $margin < 5)) {
                $classification = 'low_performing';
                if ($slowMoving) {
                    $reasons[] = 'Product demand or sales velocity is below the comparison threshold.';
                }
                if ($growth !== null && $growth <= -20) {
                    $reasons[] = 'Revenue declined by at least 20 percent from the previous period.';
                }
                if ($margin !== null && $margin < 5) {
                    $reasons[] = 'Gross margin is below 5 percent.';
                }
            } elseif ($fastMoving && $grossProfit !== null && $grossProfit > 0
                && ($growth === null || $growth >= 0)
                && ($margin === null || $margin >= 10)) {
                $classification = 'high_performing';
                $reasons[] = 'Product has positive gross profit and fast or positive demand signals.';
                if ($growth !== null && $growth >= 10) {
                    $reasons[] = 'Revenue grew by at least 10 percent.';
                }
            } else {
                $reasons[] = 'Sales, profitability and inventory indicators are within the stable review range.';
            }

            $recommendationAction = 'monitor';
            $recommendation = match ($classification) {
                'high_performing' => 'Review available capital and supplier lead time before selectively increasing replenishment.',
                'low_performing' => 'Reduce replenishment, review pricing and placement, and investigate declining demand.',
                'high_risk' => 'Review product viability and consider stopping future purchases unless a documented recovery action exists.',
                default => 'Continue selling and monitor demand, margin and stock movement.',
            };
            if ($classification === 'high_performing') {
                $recommendationAction = ($growth !== null && $growth >= 10) ? 'growth_opportunity' : 'continue_purchasing';
            } elseif ($classification === 'low_performing') {
                $recommendationAction = ($margin !== null && $margin < 5) ? 'poor_profitability' : 'reduce_quantity';
            } elseif ($classification === 'high_risk') {
                $recommendationAction = ($grossProfit !== null && $grossProfit < 0)
                    ? 'temporarily_avoid'
                    : (($holdingDays !== null && $holdingDays >= 90) ? 'inventory_loss_risk' : 'review_for_discontinuation');
            }
            $periodDays = (int) ($product['periodDays'] ?? 30);
            if ($periodDays < 30 && $recommendationAction === 'review_for_discontinuation') {
                $recommendationAction = 'reduce_quantity';
                $recommendation = 'The selected period is shorter than 30 days. Review longer history, margin, and seasonality before reducing or discontinuing purchases.';
            }

            $confidence = 'insufficient';
            if ($grossProfit !== null && $growth !== null && $holdingDays !== null) {
                $confidence = 'moderate';
            } elseif ($grossProfit !== null || $growth !== null) {
                $confidence = 'limited';
            }

            return $product + [
                'classification' => $classification,
                'classificationReasons' => $reasons,
                'recommendationAction' => $recommendationAction,
                'recommendation' => $recommendation,
                'confidence' => $confidence,
            ];
        }, $products);
    }
}
