<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class InventoryWorkflowController extends Controller
{
    public function batches(Request $request): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $validated = $request->validate([
            'branchId' => ['sometimes', 'integer'],
            'productId' => ['sometimes', 'integer'],
            'expiringWithinDays' => ['sometimes', 'integer', 'min:1', 'max:3650'],
        ]);
        if ($user->branch_id && isset($validated['branchId']) && (int) $validated['branchId'] !== (int) $user->branch_id) {
            return response()->json(['success' => false, 'message' => 'You cannot view batches for another branch'], 403);
        }
        $branchId = $user->branch_id ? (int) $user->branch_id : ($validated['branchId'] ?? null);
        $query = DB::table('product_batches as b')
            ->leftJoin('products as p', function ($join): void {
                $join->on('p.id', '=', 'b.product_id')->on('p.business_id', '=', 'b.business_id');
            })
            ->leftJoin('branches as br', function ($join): void {
                $join->on('br.id', '=', 'b.branch_id')->on('br.business_id', '=', 'b.business_id');
            })
            ->where('b.business_id', $user->business_id)
            ->when($branchId, fn ($q) => $q->where('b.branch_id', $branchId))
            ->when($validated['productId'] ?? null, fn ($q, $id) => $q->where('b.product_id', $id))
            ->when($validated['expiringWithinDays'] ?? null, function ($q, $days): void {
                $q->whereNotNull('b.expiry_date')
                    ->whereBetween('b.expiry_date', [now()->toDateString(), now()->addDays($days)->toDateString()]);
            })
            ->orderBy('b.expiry_date')
            ->get(['b.*', 'p.name as product_name', 'p.sku', 'br.name as branch_name']);

        return $this->success($query->map(fn ($row) => [
            'id' => (int) $row->id,
            'branchId' => (int) $row->branch_id,
            'branchName' => $row->branch_name,
            'productId' => (int) $row->product_id,
            'productName' => $row->product_name,
            'sku' => $row->sku,
            'batchNumber' => $row->batch_number,
            'manufacturedDate' => $row->manufactured_date,
            'expiryDate' => $row->expiry_date,
            'quantity' => (float) $row->quantity,
            'unitCost' => $row->unit_cost !== null ? (float) $row->unit_cost : null,
        ]), 'Product batches retrieved');
    }

    public function createBatch(Request $request): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $validated = $request->validate([
            'branchId' => ['required', 'integer', 'min:1'],
            'productId' => ['required', 'integer', 'min:1'],
            'batchNumber' => ['required', 'string', 'min:1', 'max:100'],
            'manufacturedDate' => ['sometimes', 'nullable', 'date'],
            'expiryDate' => ['sometimes', 'nullable', 'date', 'after_or_equal:manufacturedDate'],
            'quantity' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'unitCost' => ['sometimes', 'nullable', 'numeric', 'gte:0'],
        ]);
        if ($user->branch_id && (int) $validated['branchId'] !== (int) $user->branch_id) {
            return response()->json(['success' => false, 'message' => 'You cannot create batches for another branch'], 403);
        }
        if (!DB::table('branches')->where('id', $validated['branchId'])->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            return response()->json(['success' => false, 'message' => 'Branch not found'], 422);
        }
        if (!DB::table('products')->where('id', $validated['productId'])->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 422);
        }
        $id = DB::transaction(function () use ($user, $validated): int {
            $batchId = DB::table('product_batches')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $validated['branchId'],
                'product_id' => $validated['productId'],
                'batch_number' => trim($validated['batchNumber']),
                'manufactured_date' => $validated['manufacturedDate'] ?? null,
                'expiry_date' => $validated['expiryDate'] ?? null,
                'quantity' => $validated['quantity'],
                'unit_cost' => $validated['unitCost'] ?? null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $inventory = DB::table('inventory')->where('business_id', $user->business_id)
                ->where('branch_id', $validated['branchId'])
                ->where('product_id', $validated['productId'])
                ->lockForUpdate()->first();
            $previous = (float) ($inventory->quantity ?? 0);
            $new = $previous + (float) $validated['quantity'];
            if ($inventory) {
                DB::table('inventory')->where('id', $inventory->id)->update(['quantity' => $new, 'last_updated' => now()]);
            } else {
                DB::table('inventory')->insert([
                    'business_id' => $user->business_id,
                    'branch_id' => $validated['branchId'],
                    'product_id' => $validated['productId'],
                    'quantity' => $new,
                    'last_updated' => now(),
                ]);
            }
            $total = (float) DB::table('inventory')->where('business_id', $user->business_id)->where('product_id', $validated['productId'])->sum('quantity');
            DB::table('products')->where('id', $validated['productId'])->update(['current_stock' => $total, 'updated_at' => now()]);
            DB::table('stock_movements')->insert([
                'business_id' => $user->business_id,
                'branch_id' => $validated['branchId'],
                'product_id' => $validated['productId'],
                'movement_type' => 'in',
                'quantity' => $validated['quantity'],
                'previous_stock' => $previous,
                'new_stock' => $new,
                'reference_type' => 'batch_receipt',
                'notes' => 'Batch ' . trim($validated['batchNumber']),
                'created_by' => $user->id,
                'created_at' => now(),
            ]);
            return $batchId;
        });
        $row = DB::table('product_batches')->where('id', $id)->first();
        return $this->success([
            'id' => (int) $row->id,
            'batchNumber' => $row->batch_number,
            'quantity' => (float) $row->quantity,
            'expiryDate' => $row->expiry_date,
        ], 'Product batch recorded', 201);
    }

    public function createTransfer(Request $request): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $validated = $request->validate([
            'fromBranchId' => ['required', 'integer', 'min:1'],
            'toBranchId' => ['required', 'integer', 'min:1', 'different:fromBranchId'],
            'items' => ['required', 'array', 'min:1', 'max:500'],
            'items.*.productId' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);
        if ($user->branch_id && (int) $validated['fromBranchId'] !== (int) $user->branch_id) {
            return response()->json(['success' => false, 'message' => 'You can only transfer stock out of your assigned branch'], 403);
        }
        $branchIds = [(int) $validated['fromBranchId'], (int) $validated['toBranchId']];
        $validBranches = DB::table('branches')->where('business_id', $user->business_id)->whereIn('id', $branchIds)->where('status', 'active')->count();
        if ($validBranches !== 2) {
            return response()->json(['success' => false, 'message' => 'One or both branches are invalid'], 422);
        }

        try {
            $transferId = DB::transaction(function () use ($user, $validated): int {
                foreach ($validated['items'] as $item) {
                    $product = DB::table('products')->where('id', $item['productId'])->where('business_id', $user->business_id)->lockForUpdate()->first();
                    if (!$product) {
                        throw new \DomainException('A product was not found');
                    }
                    $from = DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('branch_id', $validated['fromBranchId'])->where('product_id', $item['productId'])
                        ->lockForUpdate()->first();
                    $available = (float) ($from->quantity ?? 0);
                    $quantity = (float) $item['quantity'];
                    if ($available < $quantity) {
                        throw new \DomainException("Insufficient stock for {$product->name}. Available: {$available}");
                    }
                    $fromNew = $available - $quantity;
                    if ($from) {
                        DB::table('inventory')->where('id', $from->id)->update(['quantity' => $fromNew, 'last_updated' => now()]);
                    }
                    $to = DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('branch_id', $validated['toBranchId'])->where('product_id', $item['productId'])
                        ->lockForUpdate()->first();
                    $toPrevious = (float) ($to->quantity ?? 0);
                    $toNew = $toPrevious + $quantity;
                    if ($to) {
                        DB::table('inventory')->where('id', $to->id)->update(['quantity' => $toNew, 'last_updated' => now()]);
                    } else {
                        DB::table('inventory')->insert([
                            'business_id' => $user->business_id,
                            'branch_id' => $validated['toBranchId'],
                            'product_id' => $item['productId'],
                            'quantity' => $toNew,
                            'last_updated' => now(),
                        ]);
                    }
                    $total = (float) DB::table('inventory')->where('business_id', $user->business_id)->where('product_id', $item['productId'])->sum('quantity');
                    DB::table('products')->where('id', $item['productId'])->update(['current_stock' => $total, 'updated_at' => now()]);
                }
                $transferId = DB::table('stock_transfers')->insertGetId([
                    'business_id' => $user->business_id,
                    'from_branch_id' => $validated['fromBranchId'],
                    'to_branch_id' => $validated['toBranchId'],
                    'transfer_number' => 'ST-' . now()->format('Ymd') . '-' . strtoupper(Str::random(8)),
                    'status' => 'completed',
                    'notes' => $validated['notes'] ?? null,
                    'created_by' => $user->id,
                    'transferred_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                foreach ($validated['items'] as $item) {
                    $now = now();
                    DB::table('stock_transfer_items')->insert([
                        'business_id' => $user->business_id,
                        'transfer_id' => $transferId,
                        'product_id' => $item['productId'],
                        'quantity' => $item['quantity'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    $fromQty = (float) DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('branch_id', $validated['fromBranchId'])->where('product_id', $item['productId'])->value('quantity');
                    $toQty = (float) DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('branch_id', $validated['toBranchId'])->where('product_id', $item['productId'])->value('quantity');
                    DB::table('stock_movements')->insert([
                        [
                            'business_id' => $user->business_id,
                            'branch_id' => $validated['fromBranchId'],
                            'product_id' => $item['productId'],
                            'movement_type' => 'out',
                            'quantity' => $item['quantity'],
                            'previous_stock' => $fromQty + (float) $item['quantity'],
                            'new_stock' => $fromQty,
                            'reference_type' => 'stock_transfer',
                            'reference_id' => $transferId,
                            'notes' => $validated['notes'] ?? 'Transfer out to branch ' . $validated['toBranchId'],
                            'created_by' => $user->id,
                            'created_at' => $now,
                        ],
                        [
                            'business_id' => $user->business_id,
                            'branch_id' => $validated['toBranchId'],
                            'product_id' => $item['productId'],
                            'movement_type' => 'in',
                            'quantity' => $item['quantity'],
                            'previous_stock' => max(0, $toQty - (float) $item['quantity']),
                            'new_stock' => $toQty,
                            'reference_type' => 'stock_transfer',
                            'reference_id' => $transferId,
                            'notes' => $validated['notes'] ?? 'Transfer in from branch ' . $validated['fromBranchId'],
                            'created_by' => $user->id,
                            'created_at' => $now,
                        ],
                    ]);
                }
                return $transferId;
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }
        $row = DB::table('stock_transfers')->where('id', $transferId)->first();
        return $this->success([
            'id' => (int) $row->id,
            'transferNumber' => $row->transfer_number,
            'status' => $row->status,
            'fromBranchId' => (int) $row->from_branch_id,
            'toBranchId' => (int) $row->to_branch_id,
            'items' => DB::table('stock_transfer_items')->where('transfer_id', $transferId)->get()->map(fn ($item) => [
                'productId' => (int) $item->product_id,
                'quantity' => (float) $item->quantity,
            ]),
        ], 'Stock transfer completed');
    }

    private function success(mixed $data, string $message, int $status = 200): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $status);
    }
}
