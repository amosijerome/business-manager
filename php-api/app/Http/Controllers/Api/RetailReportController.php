<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class RetailReportController extends Controller
{
    public function sales(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $sales = $this->salesQuery($filters);
        $summary = (clone $sales)->selectRaw('COUNT(*) AS total_sales, COALESCE(SUM(total_amount), 0) AS total')->first();
        $daily = (clone $sales)->selectRaw('DATE(sale_date) AS date, COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS count')
            ->groupByRaw('DATE(sale_date)')->orderByRaw('DATE(sale_date)')->get();

        return $this->success([
            'summary' => [
                'totalSales' => (int) $summary->total_sales,
                'total' => (float) $summary->total,
            ],
            'dailyBreakdown' => $daily->map(fn ($row): array => [
                'date' => $row->date,
                'total' => (float) $row->total,
                'count' => (int) $row->count,
            ])->all(),
        ], 'Sales report retrieved');
    }

    public function topProducts(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $limit = min((int) $request->input('limit', 5), 100);
        $rows = DB::table('sale_items as si')
            ->join('sales as s', function ($join): void {
                $join->on('s.id', '=', 'si.sale_id')->on('s.business_id', '=', 'si.business_id');
            })
            ->join('products as p', function ($join): void {
                $join->on('p.id', '=', 'si.product_id')->on('p.business_id', '=', 'si.business_id');
            })
            ->where('s.business_id', $filters['businessId'])
            ->where('s.status', 'completed')
            ->whereBetween('s.sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->when($filters['branchId'], fn ($query) => $query->where('s.branch_id', $filters['branchId']))
            ->selectRaw('p.id AS product_id, p.name AS product_name, SUM(si.quantity) AS total_quantity, SUM(si.total_price) AS total_amount')
            ->groupBy('p.id', 'p.name')
            ->orderByDesc('total_amount')
            ->limit($limit)->get();

        return $this->success($rows, 'Top selling products retrieved');
    }

    public function financialSummary(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $sales = (clone $this->salesQuery($filters))
            ->selectRaw('COALESCE(SUM(subtotal - discount_amount), 0) AS revenue')
            ->selectRaw('COALESCE(SUM(total_amount), 0) AS gross_revenue_with_tax')
            ->selectRaw('COALESCE(SUM(paid_amount), 0) AS payments_received')
            ->selectRaw('COALESCE(SUM(tax_amount), 0) AS tax_collected')
            ->selectRaw('COALESCE(SUM(subtotal - discount_amount), 0) AS taxable_sales')
            ->first();
        $costs = DB::table('sale_items as si')
            ->join('sales as s', function ($join): void {
                $join->on('s.id', '=', 'si.sale_id')->on('s.business_id', '=', 'si.business_id');
            })
            ->where('s.business_id', $filters['businessId'])->where('s.status', 'completed')
            ->whereBetween('s.sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->when($filters['branchId'], fn ($query) => $query->where('s.branch_id', $filters['branchId']))
            ->selectRaw('COALESCE(SUM(si.quantity * si.unit_cost), 0) AS captured_cost')
            ->selectRaw('COALESCE(SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity ELSE 0 END), 0) AS missing_cost_units')
            ->selectRaw('COUNT(si.id) AS line_count')
            ->first();

        $expenses = (float) DB::table('expenses')->where('business_id', $filters['businessId'])
            ->where('approval_status', 'approved')
            ->whereBetween('expense_date', [$filters['start'], $filters['end']])
            ->when($filters['branchId'], fn ($query) => $query->where('branch_id', $filters['branchId']))
            ->sum('amount');
        $refunds = (float) DB::table('sale_refunds as r')
            ->join('sales as s', function ($join): void {
                $join->on('s.id', '=', 'r.sale_id')->on('s.business_id', '=', 'r.business_id');
            })
            ->where('r.business_id', $filters['businessId'])
            ->whereBetween('s.sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->sum('r.amount');
        $currency = DB::table('businesses')->where('id', $filters['businessId'])->value('currency') ?: 'TZS';
        $revenue = (float) $sales->revenue;
        $costDataComplete = (float) $costs->missing_cost_units === 0.0
            && ($revenue === 0.0 || (int) $costs->line_count > 0);
        $grossProfit = $costDataComplete ? $revenue - (float) $costs->captured_cost : null;
        $profit = $grossProfit !== null ? $grossProfit - $expenses : null;

        return $this->success([
            'revenue' => round($revenue, 2),
            'grossRevenueWithTax' => round((float) $sales->gross_revenue_with_tax, 2),
            'costOfGoodsSold' => $costDataComplete ? round((float) $costs->captured_cost, 2) : null,
            'grossProfit' => $grossProfit !== null ? round($grossProfit, 2) : null,
            'paymentsReceived' => round((float) $sales->payments_received, 2),
            'taxCollected' => round((float) $sales->tax_collected, 2),
            'taxableSales' => round((float) $sales->taxable_sales, 2),
            'currency' => $currency,
            'expenses' => round($expenses, 2),
            'refunds' => round($refunds, 2),
            'profit' => $profit !== null ? round($profit, 2) : null,
            'profitMargin' => $profit !== null && $revenue > 0 ? round(($profit / $revenue) * 100, 4) : null,
            'costDataComplete' => $costDataComplete,
            'missingCostUnits' => (int) $costs->missing_cost_units,
        ], 'Financial summary retrieved');
    }

    public function inventory(Request $request): JsonResponse
    {
        $filters = $this->filters($request, false);
        $quantityExpression = $filters['branchId']
            ? 'COALESCE(SUM(i.quantity), 0)'
            : 'COALESCE(SUM(i.quantity), p.current_stock, 0)';
        $products = DB::table('products as p')
            ->leftJoin('inventory as i', function ($join) use ($filters): void {
                $join->on('i.product_id', '=', 'p.id')->on('i.business_id', '=', 'p.business_id');
                if ($filters['branchId']) $join->where('i.branch_id', $filters['branchId']);
            })
            ->where('p.business_id', $filters['businessId'])
            ->selectRaw("p.id, p.name, p.sku, p.cost_price, p.reorder_level, {$quantityExpression} AS quantity")
            ->groupBy('p.id', 'p.name', 'p.sku', 'p.cost_price', 'p.reorder_level', 'p.current_stock')
            ->get();

        $quantity = (int) $products->sum('quantity');
        $value = (float) $products->sum(fn ($row) => (float) $row->quantity * (float) $row->cost_price);
        return $this->success([
            'totalValue' => $value,
            'totalItems' => $products->count(),
            'lowStockItems' => $products->filter(fn ($row) => (int) $row->quantity <= (int) $row->reorder_level)->count(),
            'totalQuantity' => $quantity,
        ], 'Inventory report retrieved');
    }

    public function salesByProduct(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $lineNetRevenueSql = 'CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) ELSE 0 END ELSE si.total_price END';
        $rows = DB::table('sale_items as si')
            ->join('sales as s', function ($join): void {
                $join->on('s.id', '=', 'si.sale_id')->on('s.business_id', '=', 'si.business_id');
            })
            ->join('products as p', function ($join): void {
                $join->on('p.id', '=', 'si.product_id')->on('p.business_id', '=', 'si.business_id');
            })
            ->where('s.business_id', $filters['businessId'])->where('s.status', 'completed')
            ->whereBetween('s.sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->when($filters['branchId'], fn ($query) => $query->where('s.branch_id', $filters['branchId']))
            ->selectRaw("p.name AS product_name, SUM(si.quantity) AS units_sold, SUM({$lineNetRevenueSql}) AS revenue, CASE WHEN SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity ELSE 0 END) > 0 OR SUM({$lineNetRevenueSql}) = 0 THEN NULL ELSE ((SUM({$lineNetRevenueSql}) - SUM(si.unit_cost * si.quantity)) / SUM({$lineNetRevenueSql})) * 100 END AS profit_margin")
            ->groupBy('p.id', 'p.name')->orderByDesc('revenue')->get();
        return $this->success($rows, 'Sales by product retrieved');
    }

    public function salesByCustomer(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $rows = DB::table('sales as s')
            ->join('customers as c', function ($join): void {
                $join->on('c.id', '=', 's.customer_id')->on('c.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $filters['businessId'])->where('s.status', 'completed')
            ->whereBetween('s.sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->when($filters['branchId'], fn ($query) => $query->where('s.branch_id', $filters['branchId']))
            ->selectRaw('c.id AS customer_id, c.full_name AS customer_name, COUNT(*) AS orders_count, SUM(s.total_amount) AS total_spent, MAX(s.sale_date) AS last_order_date')
            ->groupBy('c.id', 'c.full_name')->orderByDesc('total_spent')->get();
        return $this->success($rows, 'Sales by customer retrieved');
    }

    public function customerAging(Request $request): JsonResponse
    {
        $filters = $this->filters($request, false);
        $rows = DB::table('invoices as i')
            ->join('customers as c', function ($join): void {
                $join->on('c.id', '=', 'i.customer_id')->on('c.business_id', '=', 'i.business_id');
            })
            ->where('i.business_id', $filters['businessId'])
            ->where('i.balance', '>', 0)
            ->where('i.due_date', '<=', now()->toDateString())
            ->whereNotIn('i.status', ['cancelled', 'paid', 'draft'])
            ->when($filters['branchId'], fn ($query) => $query->where('i.branch_id', $filters['branchId']))
            ->get(['c.id as customer_id', 'c.full_name as customer_name', 'c.company_name', 'i.balance', 'i.due_date']);
        $today = Carbon::today();
        $grouped = $rows->groupBy('customer_id')->map(function ($invoices) use ($today): array {
            $first = $invoices->first();
            $row = [
                'customerName' => $first->company_name ?: $first->customer_name,
                'totalOutstanding' => 0.0,
                'days0to30' => 0.0,
                'days31to60' => 0.0,
                'days61to90' => 0.0,
                'days90plus' => 0.0,
            ];
            foreach ($invoices as $invoice) {
                $amount = (float) $invoice->balance;
                $days = max(0, Carbon::parse($invoice->due_date)->diffInDays($today, false));
                $bucket = $days <= 30 ? 'days0to30' : ($days <= 60 ? 'days31to60' : ($days <= 90 ? 'days61to90' : 'days90plus'));
                $row['totalOutstanding'] += $amount;
                $row[$bucket] += $amount;
            }
            return $row;
        })->sortByDesc('totalOutstanding')->values();
        return $this->success($grouped, 'Customer aging retrieved');
    }

    public function financialStatements(Request $request): JsonResponse
    {
        $filters = $this->filters($request);
        $summary = $this->financialSummary($request)->getData(true)['data'];
        $inventory = $this->inventory($request)->getData(true)['data'];
        $receivables = (float) DB::table('invoices')->where('business_id', $filters['businessId'])
            ->where('balance', '>', 0)->when($filters['branchId'], fn ($q) => $q->where('branch_id', $filters['branchId']))
            ->sum('balance');
        $customerBalance = (float) DB::table('customers')->where('business_id', $filters['businessId'])->sum('balance');
        $supplierBalance = (float) DB::table('suppliers')->where('business_id', $filters['businessId'])->sum('balance');
        $business = DB::table('businesses')->where('id', $filters['businessId'])->first();
        $openingCapital = (float) ($business->opening_capital ?? 0);
        $cashIn = (float) $summary['paymentsReceived'];
        $cashOut = (float) $summary['expenses'];

        return $this->success([
            'incomeStatement' => [
                'revenue' => (float) $summary['revenue'],
                'costOfGoodsSold' => $summary['costDataComplete'] ? (float) ($summary['costOfGoodsSold'] ?? 0) : null,
                'grossProfit' => $summary['costDataComplete'] ? (float) ($summary['grossProfit'] ?? 0) : null,
                'operatingExpenses' => (float) $summary['expenses'],
                'netProfit' => $summary['profit'],
                'profitMargin' => $summary['profitMargin'],
                'costDataComplete' => $summary['costDataComplete'],
            ],
            'balanceSheet' => [
                'assets' => [
                    'inventory' => (float) $inventory['totalValue'],
                    'accountsReceivable' => max($receivables, $customerBalance),
                ],
                'liabilities' => [
                    'accountsPayable' => $supplierBalance,
                ],
                'openingCapital' => $openingCapital,
                'revenueTarget' => (float) ($business->revenue_target ?? 0),
                'profitTarget' => (float) ($business->profit_target ?? 0),
            ],
            'cashFlow' => [
                'openingBalance' => $openingCapital,
                'cashReceived' => $cashIn,
                'cashPaidOut' => $cashOut,
                'netCashFlow' => $cashIn - $cashOut,
                'closingBalance' => $openingCapital + $cashIn - $cashOut,
            ],
        ], 'Financial statements retrieved');
    }

    public function export(Request $request, string $type): \Illuminate\Http\Response|JsonResponse
    {
        $filters = $this->filters($request);
        $format = strtolower((string) $request->input('format', 'csv'));
        if (!in_array($type, ['sales', 'inventory', 'expenses', 'risk', 'financial'], true)) {
            return response()->json(['success' => false, 'message' => 'Unsupported report type'], 422);
        }
        if (!in_array($format, ['csv', 'excel', 'pdf'], true)) {
            return response()->json(['success' => false, 'message' => 'Unsupported export format'], 422);
        }

        $rows = [];
        $title = ucwords(str_replace('-', ' ', $type)) . ' Report';
        if ($type === 'sales') {
            $rows = $this->salesQuery($filters)
                ->get(['sale_number', 'sale_date', 'customer_id', 'subtotal', 'discount_amount', 'tax_amount', 'total_amount', 'paid_amount', 'payment_method', 'status'])
                ->map(fn ($row) => (array) $row)->all();
        } elseif ($type === 'inventory') {
            $rows = $this->inventory($request)->getData(true)['data'];
            $rows = [['metric' => 'totalValue', 'value' => $rows['totalValue']], ['metric' => 'totalQuantity', 'value' => $rows['totalQuantity']], ['metric' => 'lowStockItems', 'value' => $rows['lowStockItems']]];
        } elseif ($type === 'financial') {
            $statement = $this->financialStatements($request)->getData(true)['data'];
            $rows = [
                ['section' => 'Income Statement', 'metric' => 'Revenue', 'value' => $statement['incomeStatement']['revenue']],
                ['section' => 'Income Statement', 'metric' => 'Net Profit', 'value' => $statement['incomeStatement']['netProfit']],
                ['section' => 'Cash Flow', 'metric' => 'Net Cash Flow', 'value' => $statement['cashFlow']['netCashFlow']],
                ['section' => 'Cash Flow', 'metric' => 'Closing Balance', 'value' => $statement['cashFlow']['closingBalance']],
            ];
        } elseif ($type === 'expenses') {
            $rows = DB::table('expenses as e')
                ->leftJoin('expense_categories as c', function ($join): void {
                    $join->on('c.id', '=', 'e.category_id')->on('c.business_id', '=', 'e.business_id');
                })
                ->where('e.business_id', $filters['businessId'])
                ->whereBetween('e.expense_date', [$filters['start'], $filters['end']])
                ->when($filters['branchId'], fn ($query) => $query->where('e.branch_id', $filters['branchId']))
                ->get([
                    'e.expense_number',
                    'e.expense_date',
                    'c.name as category',
                    'e.description',
                    'e.amount',
                    'e.payment_method',
                    'e.approval_status',
                ])
                ->map(fn ($row) => (array) $row)->all();
        } else {
            $rows = $this->riskRows($filters);
        }

        $filename = $type . '-report-' . now()->format('Y-m-d');
        if ($format === 'csv' || $format === 'excel') {
            $stream = fopen('php://temp', 'r+');
            if ($rows) {
                fputcsv($stream, array_keys((array) reset($rows)));
                foreach ($rows as $row) {
                    fputcsv($stream, array_map([$this, 'sanitizeCsvCell'], array_values((array) $row)));
                }
            }
            rewind($stream);
            $content = stream_get_contents($stream);
            fclose($stream);
            $mime = $format === 'excel' ? 'application/vnd.ms-excel' : 'text/csv';
            $extension = $format === 'excel' ? 'xls' : 'csv';
            return response($content, 200, [
                'Content-Type' => $mime . '; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filename}.{$extension}\"",
            ]);
        }

        $header = $rows ? array_keys((array) reset($rows)) : ['No data'];
        $htmlRows = collect($rows)->map(function ($row) use ($header): string {
            $cells = collect($header)->map(fn ($key) => '<td>' . htmlspecialchars((string) ($row[$key] ?? '')) . '</td>')->implode('');
            return '<tr>' . $cells . '</tr>';
        })->implode('');
        $htmlHeader = collect($header)->map(fn ($key) => '<th>' . htmlspecialchars((string) $key) . '</th>')->implode('');
        $html = '<!doctype html><html><head><meta charset="utf-8"><title>' . htmlspecialchars($title) . '</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#1e293b}h1{font-size:22px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:12px}th{background:#f1f5f9}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Save as PDF</button><h1>' . htmlspecialchars($title) . '</h1><p>Generated ' . now()->format('Y-m-d H:i') . '</p><table><thead><tr>' . $htmlHeader . '</tr></thead><tbody>' . $htmlRows . '</tbody></table></body></html>';
        return response($html, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Content-Disposition' => "inline; filename=\"{$filename}.html\"",
        ]);
    }

    private function riskRows(array $filters): array
    {
        if (!Schema::hasTable('risk_assessments')) {
            return [];
        }
        return DB::table('risk_assessments')->where('business_id', $filters['businessId'])
            ->when($filters['branchId'] && Schema::hasColumn('risk_assessments', 'branch_id'), fn ($q) => $q->where('branch_id', $filters['branchId']))
            ->orderByDesc('assessment_date')
            ->limit(500)
            ->get(['assessment_date', 'overall_score', 'overall_level', 'category_scores', 'recommendations'])
            ->map(fn ($row) => [
                'assessmentDate' => $row->assessment_date,
                'overallScore' => (float) $row->overall_score,
                'overallLevel' => $row->overall_level,
                'categoryScores' => $row->category_scores,
                'recommendations' => $row->recommendations,
            ])->all();
    }

    public function paymentReconciliation(Request $request): JsonResponse
    {
        $filters = $this->filters($request, false);
        $hasCustomerPayments = Schema::hasTable('customer_payments');
        $hasSupplierPayments = Schema::hasTable('supplier_payments');
        $hasPurchaseOrders = Schema::hasTable('purchase_orders');

        $customerPayments = $hasCustomerPayments
            ? DB::table('customer_payments')->where('business_id', $filters['businessId'])
                ->select('customer_id', DB::raw('SUM(CASE WHEN sale_id IS NULL THEN amount ELSE 0 END) AS paid_unlinked'))
                ->groupBy('customer_id')
            : null;
        $customerReceivables = DB::table('sales')
            ->where('business_id', $filters['businessId'])
            ->where('status', '!=', 'returned')
            ->whereNotNull('customer_id')
            ->select('customer_id', DB::raw('SUM(balance) AS outstanding'))
            ->groupBy('customer_id');

        $customers = DB::table('customers as c')
            ->leftJoinSub($customerReceivables, 'r', fn ($join) => $join->on('c.id', '=', 'r.customer_id'))
            ->when($customerPayments, fn ($query, $sub) => $query->leftJoinSub($sub, 'p', fn ($join) => $join->on('c.id', '=', 'p.customer_id')), fn ($query) => $query)
            ->where('c.business_id', $filters['businessId'])
            ->select(
                'c.id',
                'c.full_name',
                'c.balance',
                DB::raw('COALESCE(r.outstanding, 0) AS outstanding_sales'),
                DB::raw('COALESCE(p.paid_unlinked, 0) AS payments_received'),
                DB::raw('ROUND(c.balance - (COALESCE(r.outstanding, 0) - COALESCE(p.paid_unlinked, 0)), 2) AS discrepancy')
            )
            ->orderByDesc('c.balance')
            ->get()
            ->map(fn ($row): array => [
                'customerId' => (int) $row->id,
                'customerName' => $row->full_name,
                'balance' => (float) $row->balance,
                'outstandingSales' => (float) $row->outstanding_sales,
                'paymentsReceived' => (float) $row->payments_received,
                'discrepancy' => (float) $row->discrepancy,
                'reconciled' => abs((float) $row->discrepancy) < 0.01,
            ])->all();

        $supplierPayments = $hasSupplierPayments
            ? DB::table('supplier_payments')->where('business_id', $filters['businessId'])
                ->select('supplier_id', DB::raw('SUM(amount) AS paid'))
                ->groupBy('supplier_id')
            : null;
        $openPurchaseOrders = $hasPurchaseOrders
            ? DB::table('purchase_orders')
                ->where('business_id', $filters['businessId'])
                ->where('status', '!=', 'received')
                ->select('supplier_id', DB::raw('COUNT(*) AS open_orders'), DB::raw('SUM(total_amount) AS open_total'))
                ->groupBy('supplier_id')
            : null;

        $suppliers = DB::table('suppliers as s')
            ->leftJoinSub($openPurchaseOrders, 'po', fn ($join) => $join->on('s.id', '=', 'po.supplier_id'))
            ->when($supplierPayments, fn ($query, $sub) => $query->leftJoinSub($sub, 'p', fn ($join) => $join->on('s.id', '=', 'p.supplier_id')), fn ($query) => $query)
            ->where('s.business_id', $filters['businessId'])
            ->select(
                's.id',
                's.name',
                's.balance',
                DB::raw('COALESCE(p.paid, 0) AS payments_received'),
                DB::raw('COALESCE(po.open_orders, 0) AS open_purchase_orders'),
                DB::raw('COALESCE(po.open_total, 0) AS open_purchase_total')
            )
            ->orderByDesc('s.balance')
            ->get()
            ->map(fn ($row): array => [
                'supplierId' => (int) $row->id,
                'supplierName' => $row->name,
                'balance' => (float) $row->balance,
                'paymentsReceived' => (float) $row->payments_received,
                'openPurchaseOrders' => (int) $row->open_purchase_orders,
                'openPurchaseTotal' => (float) $row->open_purchase_total,
            ])->all();

        return $this->success([
            'customers' => $customers,
            'suppliers' => $suppliers,
            'customerDiscrepancies' => count(array_filter($customers, fn (array $row): bool => !$row['reconciled'])),
            'supplierPaymentsReceived' => array_sum(array_column($suppliers, 'payments_received')),
        ], 'Payment reconciliation retrieved');
    }

    private function filters(Request $request, bool $includeDates = true): array
    {
        $validated = $request->validate([
            'startDate' => ['sometimes', 'date_format:Y-m-d'],
            'endDate' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:startDate'],
            'branchId' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->attributes->get('retail_user');
        $branchId = !empty($user->branch_id) ? (int) $user->branch_id : ($validated['branchId'] ?? null);
        if ($branchId && !DB::table('branches')->where('id', $branchId)->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            abort(422, 'Branch does not belong to this business');
        }
        return [
            'businessId' => (int) $user->business_id,
            'branchId' => $branchId,
            'start' => $includeDates ? ($validated['startDate'] ?? now()->subDays(29)->toDateString()) : null,
            'end' => $includeDates ? ($validated['endDate'] ?? now()->toDateString()) : null,
        ];
    }

    private function salesQuery(array $filters): \Illuminate\Database\Query\Builder
    {
        return DB::table('sales')->where('business_id', $filters['businessId'])
            ->where('status', 'completed')
            ->whereBetween('sale_date', [$filters['start'] . ' 00:00:00', $filters['end'] . ' 23:59:59'])
            ->when($filters['branchId'], fn ($query) => $query->where('branch_id', $filters['branchId']));
    }

    private function sanitizeCsvCell(mixed $value): mixed
    {
        if (is_string($value) && $value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $value;
        }
        return $value;
    }

    private function success(mixed $data, string $message): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data]);
    }
}
