<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class RetailRiskAssessmentEngine
{
    public function assess(object $user, array $products, int $periodDays): array
    {
        $productRows = [];
        $componentTotals = [
            'profitability' => [],
            'inventory' => [],
            'demand' => [],
            'damageExpiry' => [],
            'losses' => [],
        ];
        foreach ($products as $product) {
            $factors = [];
            $profitability = 0;
            $margin = $product['grossMarginPercent'];
            if ($product['grossProfit'] !== null && $product['grossProfit'] < 0) {
                $profitability = 100;
                $factors[] = 'Negative recorded gross profit';
            } elseif ($margin !== null && $margin < 5) {
                $profitability = 70;
                $factors[] = 'Gross margin below 5 percent';
            } elseif ($margin === null) {
                $profitability = 30;
                $factors[] = 'Cost history is incomplete';
            }

            $inventory = 0;
            $holding = $product['averageStockHoldingDays'];
            if ((int) $product['currentStock'] === 0 && (int) $product['quantitySold'] > 0) {
                $inventory = 90;
                $factors[] = 'Sales were recorded while current stock was zero';
            } elseif ($holding !== null && $holding >= 90) {
                $inventory = 85;
                $factors[] = 'Estimated stock holding period is at least 90 days';
            } elseif ((bool) $product['slowMoving']) {
                $inventory = 60;
                $factors[] = 'Product is slow-moving';
            }

            $demand = 0;
            $growth = $product['revenueGrowthPercent'];
            if ((int) $product['quantitySold'] === 0 && (int) $product['currentStock'] > 0) {
                $demand = 80;
                $factors[] = 'No sales were recorded while stock remained available';
            } elseif ($growth !== null && $growth <= -20) {
                $demand = 75;
                $factors[] = 'Revenue declined by at least 20 percent';
            }

            $windowStart = now()->startOfDay()->subDays(max(0, $periodDays - 1));
            $exceptionCount = Schema::hasTable('stock_movements')
                ? (int) DB::table('stock_movements')
                    ->where('business_id', $user->business_id)
                    ->where('product_id', $product['productId'])
                    ->whereIn('reference_type', ['damaged', 'expired', 'lost', 'returned'])
                    ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
                    ->when(Schema::hasColumn('stock_movements', 'created_at'), fn ($query) => $query->where('created_at', '>=', $windowStart))
                    ->count()
                : 0;
            $damageExpiry = min(100, $exceptionCount * 25);
            if ($exceptionCount > 0) {
                $factors[] = "{$exceptionCount} damage, expiry, return or loss record(s) in the last {$periodDays} day(s)";
            }

            // Avoid double-counting negative gross margin across both profitability and losses.
            // Losses captures operational shrinkage/loss risk separately when damage/expiry events occur
            // or when net profit contribution is negative while gross margin was not already negative.
            $netContribution = $product['netProfitContribution'] ?? null;
            $lossesScore = $exceptionCount > 0
                ? min(100, $exceptionCount * 35)
                : ($netContribution !== null && $netContribution < 0 && ($margin === null || $margin >= 0) ? 60 : 0);

            $score = (int) round(
                $profitability * 0.30
                + $inventory * 0.25
                + $demand * 0.20
                + $damageExpiry * 0.15
                + $lossesScore * 0.10
            );
            $score = max(0, min(100, $score));
            $componentTotals['profitability'][] = $profitability;
            $componentTotals['inventory'][] = $inventory;
            $componentTotals['demand'][] = $demand;
            $componentTotals['damageExpiry'][] = $damageExpiry;
            $componentTotals['losses'][] = $lossesScore;

            $level = $this->level($score);
            $consequence = $score >= 85
                ? 'Immediate risk of financial loss, capital lock-up, or lost customer sales.'
                : ($score >= 65
                    ? 'Elevated risk of reduced profitability, overstocking, or stockout disruption.'
                    : ($score >= 35
                        ? 'Moderate risk of weakening margin or slower stock turnover if unaddressed.'
                        : 'Low immediate operational risk under current recorded metrics.'));

            $productRows[] = [
                'productId' => $product['productId'],
                'name' => $product['name'],
                'riskScore' => $score,
                'riskLevel' => $level,
                'riskCategory' => $this->dominantCategory($profitability, $inventory, $demand, $damageExpiry, $lossesScore),
                'supportingIndicators' => [
                    'grossMarginPercent' => $margin,
                    'revenueGrowthPercent' => $growth,
                    'averageStockHoldingDays' => $holding,
                    'exceptionCount' => $exceptionCount,
                    'currentStock' => (int) $product['currentStock'],
                    'quantitySold' => (int) $product['quantitySold'],
                ],
                'factors' => $factors,
                'explanation' => $factors === [] ? 'No adverse risk indicators were triggered in this period.' : implode(' ', $factors),
                'potentialConsequences' => $consequence,
                'recommendation' => $this->recommendation($score, $factors),
                'periodDays' => $periodDays,
                'confidence' => $margin !== null && $growth !== null ? 'limited' : 'insufficient',
            ];
        }

        usort($productRows, fn (array $a, array $b): int => $b['riskScore'] <=> $a['riskScore']);

        $financial = $this->average($componentTotals['profitability']);
        $inventoryRisk = $this->average($componentTotals['inventory']);
        $demandRisk = $this->average($componentTotals['demand']);
        $damageRisk = $this->average($componentTotals['damageExpiry']);
        $lossRisk = $this->average($componentTotals['losses']);
        $overall = $products === [] ? 0 : (int) round(
            $financial * 0.30
            + $inventoryRisk * 0.25
            + $demandRisk * 0.20
            + $damageRisk * 0.15
            + $lossRisk * 0.10
        );

        return [
            'generatedAt' => now()->toISOString(),
            'periodDays' => $periodDays,
            'overallRisk' => [
                'riskScore' => $overall,
                'riskLevel' => $this->level($overall),
                'method' => 'weighted_retail_rule_baseline',
                'weights' => [
                    'profitability' => 30,
                    'inventory' => 25,
                    'demand' => 20,
                    'damage_expiry' => 15,
                    'losses' => 10,
                ],
            ],
            'categoryRisks' => [
                'financial' => ['riskScore' => $financial, 'riskLevel' => $this->level($financial)],
                'inventory' => ['riskScore' => $inventoryRisk, 'riskLevel' => $this->level($inventoryRisk)],
                'demand' => ['riskScore' => $demandRisk, 'riskLevel' => $this->level($demandRisk)],
                'damageExpiry' => ['riskScore' => $damageRisk, 'riskLevel' => $this->level($damageRisk)],
                'losses' => ['riskScore' => $lossRisk, 'riskLevel' => $this->level($lossRisk)],
            ],
            'products' => $productRows,
            'limitations' => [
                'Risk scores are transparent rule-based assessments from recorded retail data.',
                'They are not calibrated machine-learning probabilities and must not be treated as confirmed losses.',
            ],
        ];
    }

    public function level(int $score): string
    {
        return $score >= 85 ? 'critical'
            : ($score >= 65 ? 'high'
            : ($score >= 35 ? 'moderate'
            : 'low'));
    }

    private function average(array $values): int
    {
        return $values === [] ? 0 : (int) round(array_sum($values) / count($values));
    }

    private function dominantCategory(int $profitability, int $inventory, int $demand, int $damageExpiry, int $losses): string
    {
        $scores = [
            'profitability' => $profitability,
            'inventory' => $inventory,
            'demand' => $demand,
            'damage_expiry' => $damageExpiry,
            'operational_loss' => $losses,
        ];
        arsort($scores);
        $top = array_key_first($scores);

        return ($scores[$top] ?? 0) === 0 ? 'low_risk' : (string) $top;
    }

    private function recommendation(int $score, array $factors): string
    {
        if ($score >= 85) {
            return 'Treat as a critical review item and verify records before changing purchase or viability decisions.';
        }
        if ($score >= 65) {
            return 'Review demand, cost, stock and damage records before the next replenishment.';
        }
        if ($score >= 35) {
            return 'Monitor this product and investigate the contributing factors.';
        }
        return 'Continue monitoring under the normal review schedule.';
    }
}
