<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class RetailRiskEventRecorder
{
    public function record(array $products, object $user, int $periodDays): void
    {
        DB::transaction(function () use ($products, $user, $periodDays): void {
            $activeIds = [];
            foreach ($products as $product) {
                if ($product['riskReasons'] === []) {
                    continue;
                }
                $activeIds[] = $product['productId'];
                $query = DB::table('business_risk_events')
                    ->where('business_id', $user->business_id)
                    ->where('risk_code', 'product_review')
                    ->where('subject_type', 'product')
                    ->where('subject_id', $product['productId'])
                    ->where('status', 'open')
                    ->when($user->branch_id, fn ($builder) => $builder->where('branch_id', $user->branch_id), fn ($builder) => $builder->whereNull('branch_id'))
                    ->lockForUpdate();
                $existing = $query->first();
                $now = now();
                $evidence = [
                    'periodDays' => $periodDays,
                    'currentStock' => $product['currentStock'],
                    'reorderLevel' => $product['reorderLevel'],
                    'unitsSold' => $product['unitsSold'],
                    'revenue' => $product['revenue'],
                    'grossProfit' => $product['estimatedGrossProfit'],
                    'grossProfitMethod' => $product['grossProfitMethod'],
                    'reasons' => $product['riskReasons'],
                ];
                $values = [
                    'severity' => $product['riskLevel'],
                    'description' => implode(' ', $product['riskReasons']),
                    'evidence' => json_encode($evidence, JSON_THROW_ON_ERROR),
                    'financial_impact' => $product['estimatedGrossProfit'] !== null && $product['estimatedGrossProfit'] < 0
                        ? abs($product['estimatedGrossProfit'])
                        : null,
                    'recommended_action' => $product['recommendation'],
                    'last_seen_at' => $now,
                    'updated_at' => $now,
                ];
                if ($existing) {
                    DB::table('business_risk_events')->where('id', $existing->id)->update($values);
                    continue;
                }

                $eventId = DB::table('business_risk_events')->insertGetId($values + [
                    'business_id' => $user->business_id,
                    'branch_id' => $user->branch_id,
                    'risk_code' => 'product_review',
                    'subject_type' => 'product',
                    'subject_id' => $product['productId'],
                    'status' => 'open',
                    'detected_at' => $now,
                    'created_by' => $user->id,
                    'created_at' => $now,
                ]);
                DB::table('business_risk_event_history')->insert([
                    'risk_event_id' => $eventId,
                    'status' => 'open',
                    'note' => 'Risk detected from verified retail records.',
                    'changed_by' => $user->id,
                    'created_at' => $now,
                ]);
            }

            $resolved = DB::table('business_risk_events')
                ->where('business_id', $user->business_id)
                ->where('risk_code', 'product_review')
                ->where('status', 'open')
                ->when($user->branch_id, fn ($builder) => $builder->where('branch_id', $user->branch_id), fn ($builder) => $builder->whereNull('branch_id'));
            if ($activeIds !== []) {
                $resolved->whereNotIn('subject_id', $activeIds);
            }
            $resolvedEvents = $resolved->get(['id']);
            foreach ($resolvedEvents as $event) {
                DB::table('business_risk_events')->where('id', $event->id)->update([
                    'status' => 'resolved',
                    'resolved_at' => now(),
                    'updated_at' => now(),
                ]);
                DB::table('business_risk_event_history')->insert([
                    'risk_event_id' => $event->id,
                    'status' => 'resolved',
                    'note' => 'No longer detected in the latest risk assessment.',
                    'changed_by' => $user->id,
                    'created_at' => now(),
                ]);
            }
        });
    }

    public function history(object $user, ?string $status, int $limit): array
    {
        $events = DB::table('business_risk_events')
            ->leftJoin('products', function ($join): void {
                $join->on('products.id', '=', 'business_risk_events.subject_id')
                    ->on('products.business_id', '=', 'business_risk_events.business_id');
            })
            ->where('business_risk_events.business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('business_risk_events.branch_id', $user->branch_id))
            ->when($status, fn ($query) => $query->where('business_risk_events.status', $status))
            ->orderByDesc('business_risk_events.last_seen_at')
            ->limit($limit)
            ->get([
                'business_risk_events.id',
                'business_risk_events.risk_code as riskCode',
                'business_risk_events.subject_id as subjectId',
                'products.name as productName',
                'business_risk_events.severity',
                'business_risk_events.description',
                'business_risk_events.evidence',
                'business_risk_events.financial_impact as financialImpact',
                'business_risk_events.recommended_action as recommendedAction',
                'business_risk_events.status',
                'business_risk_events.detected_at as detectedAt',
                'business_risk_events.last_seen_at as lastSeenAt',
                'business_risk_events.resolved_at as resolvedAt',
            ]);

        return $events->map(function ($event): array {
            $event->history = DB::table('business_risk_event_history')
                ->where('risk_event_id', $event->id)
                ->orderBy('created_at')
                ->get(['status', 'note', 'created_at as createdAt'])
                ->toArray();
            $event->evidence = json_decode($event->evidence, true, 512, JSON_THROW_ON_ERROR);

            return (array) $event;
        })->all();
    }
}
