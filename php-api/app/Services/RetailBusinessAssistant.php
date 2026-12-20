<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class RetailBusinessAssistant
{
    public function answer(string $question, object $user): array
    {
        $question = trim($question);
        $isSwahili = preg_match('/\b(mauzo|faida|hisa|bidhaa|mtaji|deni|madeni|gharama|duka|wiki)\b/iu', $question) === 1;
        $start = now()->subDays(30);
        $sales = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $start)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id));
        $salesTotal = (float) (clone $sales)->sum('total_amount');
        $salesCount = (int) (clone $sales)->count();
        $costRows = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $start)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->selectRaw('SUM(si.quantity) AS units, SUM(si.total_price) AS line_revenue, SUM(COALESCE(si.unit_cost, 0) * si.quantity) AS cost')
            ->selectRaw('SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity ELSE 0 END) AS missing_units')
            ->first();
        $stock = DB::table('inventory as i')
            ->join('products as p', function ($join): void {
                $join->on('p.id', '=', 'i.product_id')->on('p.business_id', '=', 'i.business_id');
            })
            ->where('i.business_id', $user->business_id)
            ->where('p.status', 'active')
            ->when($user->branch_id, fn ($query) => $query->where('i.branch_id', $user->branch_id))
            ->selectRaw('SUM(i.quantity) AS units')
            ->selectRaw('SUM(i.quantity * p.cost_price) AS known_value')
            ->selectRaw('SUM(CASE WHEN i.quantity > 0 AND p.cost_price <= 0 THEN i.quantity ELSE 0 END) AS unknown_units')
            ->first();
        $lowStock = DB::table('inventory as i')
            ->join('products as p', function ($join): void {
                $join->on('p.id', '=', 'i.product_id')->on('p.business_id', '=', 'i.business_id');
            })
            ->where('i.business_id', $user->business_id)
            ->where('p.status', 'active')
            ->whereColumn('i.quantity', '<=', 'p.reorder_level')
            ->where('p.reorder_level', '>', 0)
            ->when($user->branch_id, fn ($query) => $query->where('i.branch_id', $user->branch_id))
            ->orderBy('i.quantity')
            ->limit(5)
            ->get(['p.name', 'i.quantity', 'p.reorder_level']);
        $expenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $start->toDateString())
            ->where('expense_date', '<=', now()->toDateString())
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->sum('amount');
        $business = DB::table('businesses')->where('id', $user->business_id)->first(['currency']);
        $currency = $business->currency ?: 'TZS';

        $productRows = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')
                    ->on('si.business_id', '=', 's.business_id');
            })
            ->join('products as p', function ($join): void {
                $join->on('p.id', '=', 'si.product_id')
                    ->on('p.business_id', '=', 'si.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $start)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->select('p.id', 'p.name', 'p.reorder_level', 'p.selling_price')
            ->selectRaw('SUM(si.quantity) AS units_sold')
            ->selectRaw('SUM(si.total_price) AS revenue')
            ->selectRaw('SUM(CASE WHEN si.unit_cost IS NOT NULL THEN si.quantity * si.unit_cost ELSE 0 END) AS captured_cogs')
            ->selectRaw('SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity ELSE 0 END) AS missing_units')
            ->groupBy('p.id', 'p.name', 'p.reorder_level', 'p.selling_price')
            ->orderByDesc('revenue')
            ->get();
        $ranked = $productRows->map(function ($row) use ($currency): array {
            $revenue = (float) $row->revenue;
            $missing = (int) $row->missing_units;
            $cogs = (float) $row->captured_cogs;
            $gross = $missing === 0 ? $revenue - $cogs : null;
            $margin = $gross !== null && $revenue > 0 ? $gross / $revenue * 100 : null;
            return [
                'id' => (int) $row->id,
                'name' => $row->name,
                'unitsSold' => (int) $row->units_sold,
                'revenue' => $revenue,
                'grossProfit' => $gross,
                'margin' => $margin,
                'reorderLevel' => (int) $row->reorder_level,
                'sellingPrice' => (float) $row->selling_price,
            ];
        })->all();

        if (preg_match('/\b(highest|best|contribut|growth|profitabl|top)\b/iu', $question)) {
            $topic = 'product_growth';
            $rankedProfit = collect($ranked)->filter(fn ($row) => $row['grossProfit'] !== null)
                ->sortByDesc('grossProfit')->values();
            $best = $rankedProfit->first();
            if ($best) {
                $answer = $isSwahili
                    ? "{$best['name']} inaonekana kuwa mchangiaji mkubwa wa faida ghafi katika siku 30 zilizopita."
                    : "{$best['name']} appears to be the strongest recorded gross-profit contributor in the last 30 days.";
                $facts = [
                    $this->fact('Supporting situation', 'Ranked from completed sales in the last 30 days'),
                    $this->fact('Historical record', "{$best['unitsSold']} units sold, " . $this->money($best['revenue'], $currency) . ' revenue'),
                    $this->fact('Financial analysis', $this->money($best['grossProfit'], $currency) . ' gross profit'),
                    $this->fact('Predicted outcome', 'Demand may remain strongest for this product only if sales and cost evidence are sustained'),
                    $this->fact('Recommended action', 'Review available capital and supplier lead time before selectively increasing replenishment'),
                    $this->fact('Confidence and limitations', 'Evidence-based from 30-day records; missing or changing cost history limits certainty'),
                ];
            } else {
                $answer = $isSwahili
                    ? 'Mchangiaji mkuu wa faida hauwezi kuthibitishwa kwa sababu gharama za kihistoria hazijakamilika.'
                    : 'The top gross-profit contributor cannot be confirmed because historical unit-cost records are incomplete.';
                $facts = [$this->fact('Limitation', 'At least one sale line is missing unit-cost history')];
            }
        } elseif (preg_match('/\b(loss|losses|causing|negative|hasa hasara|hasara)\b/iu', $question)) {
            $topic = 'product_losses';
            $losses = collect($ranked)->filter(fn ($row) => $row['grossProfit'] !== null && $row['grossProfit'] < 0)->values();
            if ($losses->isNotEmpty()) {
                $names = $losses->take(5)->map(fn ($row) => "{$row['name']} (" . $this->money($row['grossProfit'], $currency) . ')')->implode(', ');
                $answer = $isSwahili
                    ? "Bidhaa zenye faida ghafi hasi ni: {$names}."
                    : "Products with recorded negative gross profit are: {$names}.";
            } else {
                $answer = $isSwahili
                    ? 'Hakuna bidhaa inayojulikana kuwa na hasara ghafi katika rekodi za siku 30 zilizopita; lakini gharama zilizokosekana zinaweza kuzuia hitimisho kamili.'
                    : 'No product has a confirmed negative gross profit in the last 30-day records; incomplete cost history may prevent a complete conclusion.';
            }
            $facts = [
                $this->fact('Supporting situation', 'Gross profit was calculated only from sale-time unit-cost snapshots'),
                $this->fact('Historical record', count($ranked) . ' products had sales in the review period'),
                $this->fact('Financial analysis', 'Negative gross profit means recorded revenue was below captured COGS'),
                $this->fact('Predicted outcome', 'Continued loss is possible but not guaranteed'),
                $this->fact('Recommended action', 'Verify selling price, discounts and supplier cost before further purchasing'),
                $this->fact('Confidence and limitations', 'Confirmed only where every sale line has captured unit cost'),
            ];
        } elseif (preg_match('/\b(purchase|reorder|buy|stock should|nunua|mchakato|hisa)\b/iu', $question) && preg_match('/\b(more|how much|reduce|stop|declining|increase|punguza|acha|nunua|ongeza)\b/iu', $question)) {
            $topic = 'purchase_recommendation';
            $rankedTop = collect($ranked)->sortByDesc('unitsSold')->take(5)->values();
            $topNames = $rankedTop->isNotEmpty()
                ? $rankedTop->map(fn ($row) => "{$row['name']} ({$row['unitsSold']} sold)")->implode(', ')
                : 'No products have recorded sales';
            $answer = $isSwahili
                ? "Mawazo ya ununuzi lazima yanategemea mauzo, faida na hisa: {$topNames}."
                : "Purchase decisions should be based on sales, profitability and stock: {$topNames}.";
            $facts = [
                $this->fact('Supporting situation', 'Fastest-sales ranking from the last 30 days'),
                $this->fact('Historical record', $topNames),
                $this->fact('Financial analysis', 'The advisor does not recommend quantities until available stock and supplier lead time are verified'),
                $this->fact('Predicted outcome', 'Demand may continue where recent sales are strong'),
                $this->fact('Recommended action', 'Increase cautiously only for profitable fast-moving products; reduce slow-moving or loss-making stock'),
                $this->fact('Confidence and limitations', 'No automatic purchase orders or quantities are generated'),
            ];
        } elseif (preg_match('/\b(declining|slow|reduce|stop|discontinue|kupungua|polepole|acha)\b/iu', $question)) {
            $topic = 'declining_products';
            $declining = collect($ranked)->filter(fn ($row) => $row['unitsSold'] === 0 || ($row['margin'] !== null && $row['margin'] < 5))->take(5)->values();
            $names = $declining->isNotEmpty()
                ? $declining->map(fn ($row) => $row['name'])->implode(', ')
                : 'No product currently meets the low-sales or margin rule';
            $answer = $isSwahili
                ? "Bidhaa zinazohitaji ukaguzi ni: {$names}."
                : "Products requiring review include: {$names}.";
            $facts = [
                $this->fact('Supporting situation', 'No sales or margin below 5 percent is used as a review signal'),
                $this->fact('Historical record', $names),
                $this->fact('Financial analysis', 'Low demand or weak margin may tie up capital'),
                $this->fact('Predicted outcome', 'Continued weak performance is a possibility, not a guarantee'),
                $this->fact('Recommended action', 'Review pricing, placement and supplier cost before reducing or stopping purchases'),
                $this->fact('Confidence and limitations', 'Seasonality and missing records may affect conclusions'),
            ];
        } elseif (preg_match('/\b(capital|inventory value|stock value|money is invested|mtaji|thamani)\b/iu', $question)) {
            $topic = 'inventory_value';
            $knownValue = (float) ($stock->known_value ?? 0);
            $unknownUnits = (int) ($stock->unknown_units ?? 0);
            $answer = $unknownUnits > 0
                ? ($isSwahili
                    ? "Thamani kamili ya bidhaa haiwezi kuthibitishwa: vipande {$unknownUnits} havina gharama iliyorekodiwa."
                    : "A complete inventory valuation is unavailable because {$unknownUnits} in-stock units have no recorded cost.")
                : ($isSwahili
                    ? 'Thamani ya sasa ya bidhaa kwa gharama iliyorekodiwa ni ' . $this->money($knownValue, $currency) . '.'
                    : 'Current inventory value at recorded cost is ' . $this->money($knownValue, $currency) . '.');
            $facts = [
                $this->fact($isSwahili ? 'Vipande vilivyohesabiwa' : 'Units counted', (string) (int) ($stock->units ?? 0)),
                $this->fact($isSwahili ? 'Vipande visivyo na gharama' : 'Units missing cost', (string) $unknownUnits),
            ];
        } elseif (preg_match('/\b(predict|predicted|forecast|future|tabiri|utabiri)\b/iu', $question) && preg_match('/\b(profit|profitability|loss|sales|revenue|faida|mauzo)\b/iu', $question)) {
            $topic = 'prediction_guidance';
            $hasCostCoverage = (int) ($costRows->missing_units ?? 0) === 0;
            $grossProfit = (float) ($costRows->line_revenue ?? 0) - (float) ($costRows->cost ?? 0);
            $netProfit = $hasCostCoverage ? $grossProfit - $expenses : null;
            $answer = $isSwahili
                ? 'Utabiri wa faida na mauzo unahitaji angalau vipindi 12 vya kihistoria kupitia injini ya AI (Dashboard → AI sales forecast / Profit & Loss forecast).'
                : 'Predicted profitability and sales are generated from evaluated historical models on the Dashboard (AI sales forecast and Future Profit & Loss forecast), not from this quick Q&A summary.';
            $facts = [
                $this->fact('Actual 30-day sales (not a prediction)', $this->money($salesTotal, $currency)),
                $this->fact('Actual 30-day net profit', $netProfit !== null ? $this->money($netProfit, $currency) : 'Unavailable (missing historical unit-cost snapshots)'),
                $this->fact('Confidence and limitations', 'Do not confuse past actuals with future predictions; review MAE/RMSE and baseline comparison in the forecast panel.'),
            ];
        } elseif (preg_match('/\b(profit|faida|margin|net)\b/iu', $question)) {
            $topic = 'profit';
            $hasCostCoverage = (int) ($costRows->missing_units ?? 0) === 0;
            $grossProfit = (float) ($costRows->line_revenue ?? 0) - (float) ($costRows->cost ?? 0);
            $answer = $isSwahili
                ? ($hasCostCoverage
                    ? 'Faida ghafi iliyokokotolewa kwa mauzo yenye gharama zilizorekodiwa katika siku 30 zilizopita ni ' . $this->money($grossProfit, $currency) . '. Faida baada ya gharama za uendeshaji zilizoidhinishwa ni ' . $this->money($grossProfit - $expenses, $currency) . '.'
                    : 'Faida kamili haiwezi kuthibitishwa kwa sababu baadhi ya mauzo hayana gharama ya kihistoria iliyorekodiwa.')
                : ($hasCostCoverage
                    ? 'Recorded gross profit for the last 30 days is ' . $this->money($grossProfit, $currency) . '; estimated net profit after approved operating expenses is ' . $this->money($grossProfit - $expenses, $currency) . '.'
                    : 'Complete profit cannot be verified because some sales are missing historical unit-cost records.');
            $facts = [
                $this->fact($isSwahili ? 'Mauzo yaliyokamilika' : 'Completed sales', (string) $salesCount),
                $this->fact($isSwahili ? 'Gharama zilizoidhinishwa' : 'Approved operating expenses', $this->money($expenses, $currency)),
                $this->fact($isSwahili ? 'Vipande visivyo na gharama' : 'Units missing cost history', (string) (int) ($costRows->missing_units ?? 0)),
            ];
        } elseif (preg_match('/\b(stock|inventory|hisa|bidhaa|reorder)\b/iu', $question)) {
            $topic = 'stock';
            $answer = $isSwahili
                ? 'Kuna bidhaa ' . $lowStock->count() . ' zilizo katika kiwango cha chini au chini yake.'
                : 'There are ' . $lowStock->count() . ' products at or below their reorder level in your branch scope.';
            $facts = $lowStock->map(fn ($product) => "{$product->name}: {$product->quantity} (reorder at {$product->reorder_level})")->all();
            if ($facts === []) {
                $facts[] = $isSwahili ? 'Hakuna bidhaa iliyofikia kiwango cha chini.' : 'No products currently meet the low-stock rule.';
            }
        } elseif (preg_match('/\b(risk|risks|danger|cash|expense|supplier|vat|hatari|gharama|mtoaji)\b/iu', $question)) {
            $topic = 'business_risk';
            $netPosition = $costRows->missing_units == 0
                ? ((float) $costRows->line_revenue - (float) $costRows->cost - $expenses)
                : null;
            $answer = $isSwahili
                ? 'Hatari zinazoweza kuathiri biashara yanapaswa kuthibitishwa kupitia mauzo, gharama, hisa na madeni yasiyolipwa.'
                : 'Potential business risks should be reviewed across sales decline, costs, stock, cash, customer debt and supplier dependency.';
            $facts = [
                $this->fact('Supporting situation', 'Uses 30-day actual sales, approved expenses, stock and credit indicators'),
                $this->fact('Historical record', $this->money($salesTotal, $currency) . ' sales; ' . $this->money($expenses, $currency) . ' approved expenses'),
                $this->fact('Financial analysis', $netPosition !== null ? $this->money($netPosition, $currency) . ' estimated net position' : 'Net position unavailable until missing cost history is complete'),
                $this->fact('Predicted outcome', 'A risk may intensify if declining demand or low stock persists'),
                $this->fact('Recommended action', 'Prioritize critical and high product risks, review credit and supplier concentration'),
                $this->fact('Confidence and limitations', 'Evidence-based rule assessment, not a calibrated loss guarantee'),
            ];
        } elseif (preg_match('/\b(improve|action|steps|strategy|kuboresha|hatua|ongeza)\b/iu', $question)) {
            $topic = 'business_improvement';
            $answer = $isSwahili
                ? 'Ukaguzi wa kwanza ni bei, kiwango cha hisa, gharama za uendeshaji na bidhaa zenye mauzo mazuri.'
                : 'Start with pricing, reorder levels, operating expenses and products with the strongest verified contribution.';
            $facts = [
                $this->fact('Supporting situation', 'Based on recorded 30-day sales and approved expenses'),
                $this->fact('Historical record', $this->money($salesTotal, $currency) . ' sales; ' . $this->money($expenses, $currency) . ' expenses'),
                $this->fact('Financial analysis', $costRows->missing_units == 0 ? 'Cost coverage is complete for the sold units reviewed' : 'Profit conclusions are incomplete for units missing cost history'),
                $this->fact('Predicted outcome', 'Improvement depends on converting demand evidence into margin-positive purchasing and pricing'),
                $this->fact('Recommended action', 'Protect fast profitable stock, reduce slow stock, control expense growth and review supplier terms'),
                $this->fact('Confidence and limitations', 'Recommendations are decision support and require owner review'),
            ];
        } elseif (preg_match('/\b(sales|revenue|mauzo|mapato)\b/iu', $question)) {
            $topic = 'sales';
            $answer = $isSwahili
                ? "Mauzo {$salesCount} yaliyokamilika katika siku 30 zilizopita yalirekodi mapato ya " . $this->money($salesTotal, $currency) . '.'
                : "{$salesCount} completed sales in the last 30 days recorded revenue of " . $this->money($salesTotal, $currency) . '.';
            $facts = [$this->fact($isSwahili ? 'Kipindi' : 'Period', $isSwahili ? 'Siku 30 zilizopita' : 'Last 30 days')];
        } else {
            $topic = 'supported_topics';
            $answer = $isSwahili
                ? 'Naweza kujibu kuhusu mauzo, faida yenye gharama zilizorekodiwa, bidhaa zilizo chini ya kiwango, na thamani ya bidhaa.'
                : 'I can answer about recent sales, profit when cost history is complete, low-stock products, and inventory value.';
            $facts = [];
        }

        return ['topic' => $topic, 'answer' => $answer, 'facts' => $facts];
    }

    private function money(float $amount, string $currency): string
    {
        return $currency . ' ' . number_format($amount, 2, '.', ',');
    }

    private function fact(string $label, string $value): string
    {
        return "{$label}: {$value}";
    }
}
