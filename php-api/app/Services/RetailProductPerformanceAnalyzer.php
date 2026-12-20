<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class RetailProductPerformanceAnalyzer
{
    public function analyze(object $user, int $periodDays, ?int $productId = null): array
    {
        $today = now()->startOfDay();
        $currentStart = $today->copy()->subDays($periodDays - 1);
        $previousStart = $currentStart->copy()->subDays($periodDays);
        $endExclusive = $today->copy()->addDay();

        $allProducts = DB::table('products')
            ->leftJoin('categories', function ($join): void {
                $join->on('categories.id', '=', 'products.category_id')
                    ->on('categories.business_id', '=', 'products.business_id');
            })
            ->where('products.business_id', $user->business_id)
            ->where('products.status', 'active')
            ->orderBy('products.name')
            ->get([
                'products.id',
                'products.name',
                'products.sku',
                'products.unit',
                'products.cost_price',
                'products.selling_price',
                'products.reorder_level',
                'products.current_stock',
                'categories.name as category_name',
            ]);

        $products = $productId
            ? $allProducts->where('id', $productId)->values()
            : $allProducts;

        if ($products->isEmpty()) {
            return [
                'periodDays' => $periodDays,
                'generatedAt' => now()->toISOString(),
                'summary' => [],
                'products' => [],
                'limitations' => ['No active products are available for period analysis.'],
            ];
        }

        $lineNetRevenueSql = 'CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) ELSE 0 END ELSE COALESCE(si.total_price, si.unit_price * si.quantity) END';
        $sales = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')
                    ->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $previousStart)
            ->where('s.sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->select('si.product_id')
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN si.quantity ELSE 0 END) AS quantity_sold', [$currentStart])
            ->selectRaw("SUM(CASE WHEN s.sale_date >= ? THEN {$lineNetRevenueSql} ELSE 0 END) AS revenue", [$currentStart])
            ->selectRaw("SUM(CASE WHEN s.sale_date < ? THEN {$lineNetRevenueSql} ELSE 0 END) AS previous_revenue", [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN COALESCE(si.unit_cost, 0) * si.quantity ELSE 0 END) AS captured_cogs', [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? AND si.unit_cost IS NULL THEN si.quantity ELSE 0 END) AS missing_cost_units', [$currentStart])
            ->groupBy('si.product_id')
            ->get()
            ->keyBy('product_id');

        $purchases = DB::table('purchase_orders as po')
            ->join('purchase_order_items as poi', function ($join): void {
                $join->on('poi.purchase_order_id', '=', 'po.id')
                    ->on('poi.business_id', '=', 'po.business_id');
            })
            ->where('po.business_id', $user->business_id)
            ->where('po.order_date', '>=', $previousStart->toDateString())
            ->where('po.order_date', '<', $endExclusive->toDateString())
            ->whereIn('po.status', ['sent', 'partial', 'received'])
            ->when($user->branch_id, fn ($query) => $query->where('po.branch_id', $user->branch_id))
            ->select('poi.product_id')
            ->selectRaw('SUM(CASE WHEN po.order_date >= ? THEN poi.received_qty ELSE 0 END) AS quantity_purchased', [$currentStart->toDateString()])
            ->selectRaw('SUM(CASE WHEN po.order_date >= ? THEN poi.received_qty * poi.unit_price ELSE 0 END) AS purchase_cost', [$currentStart->toDateString()])
            ->selectRaw('SUM(CASE WHEN po.order_date < ? THEN poi.received_qty ELSE 0 END) AS previous_quantity_purchased', [$currentStart->toDateString()])
            ->groupBy('poi.product_id')
            ->get()
            ->keyBy('product_id');

        $stockRows = DB::table('inventory')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->select('product_id')
            ->selectRaw('SUM(quantity) AS quantity')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $approvedExpenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $currentStart->toDateString())
            ->where('expense_date', '<', $endExclusive->toDateString())
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->sum('amount');

        $mapProduct = function ($product) use ($sales, $purchases, $stockRows, $periodDays): array {
            $sale = $sales->get($product->id);
            $purchase = $purchases->get($product->id);
            $stock = $stockRows->get($product->id);

            $quantitySold = (int) ($sale->quantity_sold ?? 0);
            $revenue = (float) ($sale->revenue ?? 0);
            $previousRevenue = (float) ($sale->previous_revenue ?? 0);
            $missingCostUnits = (int) ($sale->missing_cost_units ?? 0);
            $cogs = $missingCostUnits > 0 ? null : (float) ($sale->captured_cogs ?? 0);
            $grossProfit = $cogs !== null ? $revenue - $cogs : null;
            $grossMargin = $revenue > 0 && $grossProfit !== null ? $grossProfit / $revenue * 100 : null;
            $quantityPurchased = (int) ($purchase->quantity_purchased ?? 0);
            $previousQuantityPurchased = (int) ($purchase->previous_quantity_purchased ?? 0);
            $purchaseCost = (float) ($purchase->purchase_cost ?? 0);
            $currentStock = $stock !== null
                ? (int) $stock->quantity
                : (int) $product->current_stock;
            $averageInventoryCost = $currentStock * (float) $product->cost_price;
            $inventoryTurnover = $averageInventoryCost > 0 && $cogs !== null
                ? $cogs / $averageInventoryCost
                : null;
            $averageDailySales = $quantitySold / $periodDays;
            $stockHoldingDays = $averageDailySales > 0 ? $currentStock / $averageDailySales : null;
            $revenueGrowth = $previousRevenue > 0
                ? ($revenue - $previousRevenue) / $previousRevenue * 100
                : null;

            $profitStatus = $quantitySold === 0
                ? 'no_sales'
                : ($grossProfit !== null && $grossProfit < 0
                    ? 'loss'
                    : ($grossProfit !== null && $grossProfit > 0 ? 'profit' : 'insufficient_cost_data'));

            return [
                'productId' => (int) $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'categoryName' => $product->category_name,
                'unit' => $product->unit,
                'periodDays' => $periodDays,
                'quantityPurchased' => $quantityPurchased,
                'previousQuantityPurchased' => $previousQuantityPurchased,
                'purchaseCost' => round($purchaseCost, 2),
                'quantitySold' => $quantitySold,
                'revenue' => round($revenue, 2),
                'previousRevenue' => round($previousRevenue, 2),
                'revenueGrowthPercent' => $revenueGrowth !== null ? round($revenueGrowth, 2) : null,
                'costOfGoodsSold' => $cogs !== null ? round($cogs, 2) : null,
                'grossProfit' => $grossProfit !== null ? round($grossProfit, 2) : null,
                'grossMarginPercent' => $grossMargin !== null ? round($grossMargin, 2) : null,
                'currentStock' => $currentStock,
                'inventoryValue' => round($averageInventoryCost, 2),
                'inventoryTurnover' => $inventoryTurnover !== null ? round($inventoryTurnover, 3) : null,
                'averageStockHoldingDays' => $stockHoldingDays !== null ? round($stockHoldingDays, 1) : null,
                'averageDailySales' => round($averageDailySales, 3),
                'profitStatus' => $profitStatus,
                'missingCostUnits' => $missingCostUnits,
            ];
        };

        // Compute benchmarks and total gross profit across all active products so
        // single-product queries never distort category medians or expense allocation.
        $benchmarkResults = $allProducts->map($mapProduct);
        $results = $productId
            ? $benchmarkResults->where('productId', $productId)->values()
            : $benchmarkResults;

        $categoryVelocities = $benchmarkResults
            ->groupBy(fn ($row) => $row['categoryName'] ?: 'Uncategorized')
            ->map(fn ($rows) => $rows->pluck('quantitySold')->filter(fn ($value) => $value > 0)->sort()->values());
        $medianForCategory = function ($categoryName) use ($categoryVelocities): ?float {
            $velocities = $categoryVelocities->get($categoryName ?: 'Uncategorized');
            if (!$velocities || $velocities->isEmpty()) return null;
            return (float) $velocities->median();
        };

        $totalPositiveGrossProfit = (float) $benchmarkResults->sum(fn ($item) => max(0, $item['grossProfit'] ?? 0));
        $enriched = $results->map(function ($row) use ($medianForCategory, $approvedExpenses, $totalPositiveGrossProfit, $periodDays): array {
            $medianVelocity = $medianForCategory($row['categoryName']);
            $fastMoving = $row['quantitySold'] > 0
                && ($medianVelocity === null || $row['quantitySold'] >= $medianVelocity);
            $slowMoving = $row['currentStock'] > 0
                && ($row['quantitySold'] === 0 || ($medianVelocity !== null && $row['quantitySold'] < $medianVelocity));
            // Only flag zero-sale stock as capital-locked when the observation window is at least 30 days.
            $capitalLocked = $row['currentStock'] > 0
                && (
                    ($row['averageStockHoldingDays'] !== null && $row['averageStockHoldingDays'] >= 60)
                    || ($row['averageStockHoldingDays'] === null && $periodDays >= 30)
                );

            $allocatedExpense = $approvedExpenses > 0 && $totalPositiveGrossProfit > 0 && $row['grossProfit'] !== null && $row['grossProfit'] > 0
                ? $approvedExpenses * $row['grossProfit'] / $totalPositiveGrossProfit
                : 0.0;
            $netProfitContribution = $row['grossProfit'] !== null
                ? $row['grossProfit'] - $allocatedExpense
                : null;

            $row['fastMoving'] = $fastMoving;
            $row['slowMoving'] = $slowMoving;
            $row['capitalLocked'] = $capitalLocked;
            $row['estimatedAllocatedOperatingExpense'] = round($allocatedExpense, 2);
            $row['netProfitContribution'] = $netProfitContribution !== null ? round($netProfitContribution, 2) : null;
            $row['movementLabel'] = $fastMoving ? 'fast_moving' : ($slowMoving ? 'slow_moving' : 'steady');
            return $row;
        });

        $ranked = $enriched->sortByDesc(fn ($row) => $row['grossProfit'] ?? PHP_INT_MIN)->values();
        $summary = [
            'activeProducts' => $enriched->count(),
            'totalRevenue' => round($enriched->sum('revenue'), 2),
            'totalPurchaseCost' => round($enriched->sum('purchaseCost'), 2),
            'totalCostOfGoodsSold' => $enriched->contains(fn ($row) => $row['costOfGoodsSold'] === null)
                ? null
                : round($enriched->sum('costOfGoodsSold'), 2),
            'totalGrossProfit' => $enriched->contains(fn ($row) => $row['grossProfit'] === null)
                ? null
                : round($enriched->sum('grossProfit'), 2),
            'approvedOperatingExpenses' => round($approvedExpenses, 2),
            'fastMovingProducts' => $enriched->where('fastMoving', true)->count(),
            'slowMovingProducts' => $enriched->where('slowMoving', true)->count(),
            'capitalLockedProducts' => $enriched->where('capitalLocked', true)->count(),
            'lossProducts' => $enriched->where('profitStatus', 'loss')->count(),
            'bestProduct' => $ranked->first(),
            'worstProduct' => $enriched->sortBy(fn ($row) => $row['grossProfit'] ?? PHP_INT_MAX)->first(),
        ];

        return [
            'periodDays' => $periodDays,
            'generatedAt' => now()->toISOString(),
            'summary' => $summary,
            'products' => $enriched->all(),
            'limitations' => [
                'COGS and gross profit are complete only for sale lines with recorded historical unit cost.',
                'Net profit contribution proportionally allocates approved operating expenses to positive gross-profit products; it is an estimate, not ledger-posted product profit.',
                'Inventory turnover and stock-holding estimates use current end stock and recorded cost.',
            ],
        ];
    }
}
