<?php

namespace App\Services;

class RetailRiskAnalyzer
{
    public function assess(array $products, int $periodDays): array
    {
        $categoryBenchmarks = [];
        foreach ($products as $product) {
            $category = $product['categoryName'] ?? 'Uncategorized';
            $categoryBenchmarks[$category] ??= ['velocities' => [], 'stockValues' => []];
            if ($product['unitsSold'] > 0) {
                $categoryBenchmarks[$category]['velocities'][] = $product['unitsSold'];
            }
            if ($product['currentStock'] > 0 && $product['costPrice'] > 0) {
                $categoryBenchmarks[$category]['stockValues'][] = $product['currentStock'] * $product['costPrice'];
            }
        }

        return array_map(function (array $product) use ($periodDays, $categoryBenchmarks): array {
            $averageDailySales = $product['unitsSold'] / $periodDays;
            $stockCoverDays = $averageDailySales > 0 ? $product['currentStock'] / $averageDailySales : null;
            $stockValueAtCost = $product['costPrice'] > 0 ? $product['currentStock'] * $product['costPrice'] : null;
            $hasCapturedGrossProfit = array_key_exists('capturedGrossProfit', $product);
            $estimatedGrossProfit = $hasCapturedGrossProfit
                ? $product['capturedGrossProfit']
                : ($product['costPrice'] > 0
                    ? $product['revenue'] - ($product['unitsSold'] * $product['costPrice'])
                    : null);
            $estimatedGrossMarginPercent = $product['revenue'] > 0 && $estimatedGrossProfit !== null
                ? ($estimatedGrossProfit / $product['revenue']) * 100
                : null;
            $grossProfitPerUnit = $product['unitsSold'] > 0 && $estimatedGrossProfit !== null
                ? $estimatedGrossProfit / $product['unitsSold']
                : null;
            $grossProfitMethod = $product['grossProfitMethod']
                ?? ($product['costPrice'] > 0 ? 'current_cost_estimate' : 'insufficient_cost_data');

            $category = $product['categoryName'] ?? 'Uncategorized';
            $benchmark = $categoryBenchmarks[$category] ?? ['velocities' => [], 'stockValues' => []];
            $medianVelocity = $this->median($benchmark['velocities']);
            $medianStockValue = $this->median($benchmark['stockValues']);
            $belowCategoryVelocity = $medianVelocity !== null
                && $product['unitsSold'] > 0
                && $product['unitsSold'] < $medianVelocity;
            $highCapitalSlowMover = $belowCategoryVelocity
                && $stockValueAtCost !== null
                && $medianStockValue !== null
                && $stockValueAtCost > $medianStockValue;
            $noSalesWithStock = $product['currentStock'] > 0 && $product['unitsSold'] === 0;
            $decliningSales = $product['previousRevenue'] > 0
                && $product['revenue'] <= $product['previousRevenue'] * 0.8;
            $outOfStockWithSales = $product['currentStock'] === 0 && $product['unitsSold'] > 0;

            $riskReasons = [];
            if ($outOfStockWithSales) {
                $riskReasons[] = 'Recorded sales in this period, but no stock is currently available.';
            } elseif ($product['reorderLevel'] > 0 && $product['currentStock'] <= $product['reorderLevel']) {
                $riskReasons[] = 'Stock is at or below the product reorder level.';
            }
            if ($noSalesWithStock) {
                $riskReasons[] = "No sales were recorded in the selected {$periodDays}-day period.";
            } elseif ($highCapitalSlowMover) {
                $riskReasons[] = 'Sales are below the category median while above-median capital remains in stock.';
            } elseif ($belowCategoryVelocity && $product['currentStock'] > 0) {
                $riskReasons[] = 'Sales are below the median for products in this category.';
            }
            if ($decliningSales) {
                $riskReasons[] = 'Recorded sales revenue fell by at least 20% from the previous period.';
            }
            if ($estimatedGrossProfit !== null && $estimatedGrossProfit < 0) {
                $riskReasons[] = $grossProfitMethod === 'weighted_average_sale_snapshot'
                    ? 'Gross profit is negative using the recorded sale-time weighted-average cost.'
                    : 'Estimated sales revenue is below cost at the currently recorded unit cost.';
            } elseif (($product['missingCostUnits'] ?? 0) > 0) {
                $riskReasons[] = 'Gross profit is unavailable for some sales because their historical cost was not recorded.';
            }

            $performance = $noSalesWithStock || $highCapitalSlowMover
                || ($estimatedGrossProfit !== null && $estimatedGrossProfit < 0)
                ? 'poor'
                : ($product['unitsSold'] > 0 && $estimatedGrossProfit !== null
                    && $estimatedGrossProfit > 0
                    && ($medianVelocity === null || $product['unitsSold'] >= $medianVelocity)
                    ? 'good'
                    : 'average');
            $riskLevel = $outOfStockWithSales || ($estimatedGrossProfit !== null && $estimatedGrossProfit < 0)
                ? 'high'
                : (count($riskReasons) > 0 ? 'medium' : 'low');
            $recommendation = 'Continue monitoring sales, margin, and stock levels.';
            if ($outOfStockWithSales || ($product['reorderLevel'] > 0 && $product['currentStock'] <= $product['reorderLevel'])) {
                $recommendation = 'Review recent demand and supplier lead time before deciding whether to replenish.';
            } elseif ($estimatedGrossProfit !== null && $estimatedGrossProfit < 0) {
                $recommendation = 'Verify the selling price, discounts, and current supplier cost before the next purchase or sale.';
            } elseif ($noSalesWithStock || $highCapitalSlowMover || $belowCategoryVelocity) {
                $recommendation = 'Review stock age, pricing, placement, and seasonality before reordering.';
            } elseif ($decliningSales) {
                $recommendation = 'Check for seasonality or missing records and compare sales before changing purchase plans.';
            }

            return $product + [
                'averageDailySales' => $averageDailySales,
                'stockCoverDays' => $stockCoverDays,
                'stockValueAtCost' => $stockValueAtCost,
                'estimatedGrossProfit' => $estimatedGrossProfit,
                'estimatedGrossMarginPercent' => $estimatedGrossMarginPercent,
                'grossProfitPerUnit' => $grossProfitPerUnit,
                'grossProfitMethod' => $grossProfitMethod,
                'performance' => $performance,
                'riskLevel' => $riskLevel,
                'riskReasons' => $riskReasons,
                'recommendation' => $recommendation,
            ];
        }, $products);
    }

    private function median(array $values): ?float
    {
        if ($values === []) {
            return null;
        }
        sort($values, SORT_NUMERIC);
        $middle = intdiv(count($values), 2);

        return count($values) % 2 === 0
            ? ($values[$middle - 1] + $values[$middle]) / 2
            : (float) $values[$middle];
    }
}
