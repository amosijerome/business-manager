<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class RetailCreditAndSupplierAnalyzer
{
    public function analyze(object $user): array
    {
        $today = CarbonImmutable::now()->startOfDay();

        $customerRows = DB::table('customers')
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->where('balance', '>', 0)
            ->get(['id', 'full_name', 'company_name', 'credit_limit', 'balance']);

        $creditExposure = 0.0;
        $customers = [];
        foreach ($customerRows as $customer) {
            $sales = DB::table('sales')
                ->where('business_id', $user->business_id)
                ->where('customer_id', $customer->id)
                ->whereIn('payment_status', ['unpaid', 'partial'])
                ->where('status', 'completed')
                ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
                ->get(['sale_date', 'balance']);

            $aging = ['0-30' => 0.0, '31-60' => 0.0, '61-90' => 0.0, '90+' => 0.0];
            foreach ($sales as $sale) {
                $days = CarbonImmutable::parse($sale->sale_date)->startOfDay()->diffInDays($today, false);
                $days = max(0, $days);
                $balance = (float) $sale->balance;
                $bucket = $days <= 30 ? '0-30' : ($days <= 60 ? '31-60' : ($days <= 90 ? '61-90' : '90+'));
                $aging[$bucket] += $balance;
            }

            $balance = (float) $customer->balance;
            $creditLimit = (float) $customer->credit_limit;
            $utilization = $creditLimit > 0 ? round($balance / $creditLimit * 100, 1) : null;
            $overdue = $aging['61-90'] + $aging['90+'];
            $score = min(100, (int) round(
                ($overdue > 0 ? 45 : 0)
                + ($utilization !== null && $utilization >= 90 ? 30 : ($utilization !== null && $utilization >= 70 ? 15 : 0))
                + ($aging['90+'] > 0 ? 25 : 0)
            ));
            $creditExposure += $balance;
            $customers[] = [
                'customerId' => (int) $customer->id,
                'name' => $customer->company_name ?: $customer->full_name,
                'balance' => $balance,
                'creditLimit' => $creditLimit,
                'creditUtilizationPercent' => $utilization,
                'aging' => $aging,
                'overdueBalance' => $overdue,
                'riskScore' => $score,
                'riskLevel' => (new RetailRiskScorer())->level($score),
                'method' => 'transparent_sales_age_and_credit_limit_rules',
            ];
        }

        $customerRisk = $customerRows->isEmpty()
            ? 0
            : (int) round(collect($customers)->avg('riskScore'));

        $supplierRows = DB::table('suppliers')
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->get(['id', 'name', 'balance']);

        $totalPurchaseValue = (float) DB::table('purchase_orders')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->whereIn('status', ['sent', 'partial', 'received'])
            ->sum('total_amount');
        $suppliers = [];
        foreach ($supplierRows as $supplier) {
            $orders = DB::table('purchase_orders')
                ->where('business_id', $user->business_id)
                ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
                ->where('supplier_id', $supplier->id)
                ->whereIn('status', ['sent', 'partial', 'received'])
                ->get(['order_date', 'expected_date', 'total_amount', 'status', 'updated_at']);

            $received = $orders->where('status', 'received');
            $lateCount = 0;
            $deliveryDays = [];
            foreach ($received as $order) {
                if ($order->expected_date) {
                    $expected = CarbonImmutable::parse($order->expected_date)->startOfDay();
                    $completed = CarbonImmutable::parse($order->updated_at)->startOfDay();
                    $lateCount += $completed->gt($expected) ? 1 : 0;
                    $orderDate = CarbonImmutable::parse($order->order_date)->startOfDay();
                    $deliveryDays[] = max(0, $orderDate->diffInDays($completed, false));
                }
            }
            $overdueCount = $orders->whereIn('status', ['sent', 'partial'])->filter(function ($order) use ($today): bool {
                return $order->expected_date && $today->gt(CarbonImmutable::parse($order->expected_date)->startOfDay());
            })->count();

            $supplierValue = (float) $orders->sum('total_amount');
            $dependencyPercent = $totalPurchaseValue > 0 ? round($supplierValue / $totalPurchaseValue * 100, 1) : 0.0;
            $lateRate = $received->count() > 0 ? $lateCount / $received->count() : 0.0;
            $score = min(100, (int) round(
                ($lateRate * 50)
                + min(25, $overdueCount * 10)
                + ($dependencyPercent >= 50 ? 25 : ($dependencyPercent >= 35 ? 15 : 0))
            ));
            $suppliers[] = [
                'supplierId' => (int) $supplier->id,
                'name' => $supplier->name,
                'balance' => (float) $supplier->balance,
                'purchaseValue' => $supplierValue,
                'dependencyPercent' => $dependencyPercent,
                'lateDeliveryCount' => $lateCount,
                'overdueOrderCount' => $overdueCount,
                'averageDeliveryDays' => count($deliveryDays) > 0 ? round(array_sum($deliveryDays) / count($deliveryDays), 1) : null,
                'riskScore' => $score,
                'riskLevel' => (new RetailRiskScorer())->level($score),
                'method' => 'transparent_order_dates_and_purchase_dependency_rules',
            ];
        }

        $supplierRisk = $supplierRows->isEmpty()
            ? 0
            : (int) round(collect($suppliers)->avg('riskScore'));

        return [
            'customerCredit' => [
                'riskScore' => $customerRisk,
                'riskLevel' => (new RetailRiskScorer())->level($customerRisk),
                'totalExposure' => $creditExposure,
                'customers' => $customers,
            ],
            'supplier' => [
                'riskScore' => $supplierRisk,
                'riskLevel' => (new RetailRiskScorer())->level($supplierRisk),
                'suppliers' => $suppliers,
            ],
        ];
    }
}
