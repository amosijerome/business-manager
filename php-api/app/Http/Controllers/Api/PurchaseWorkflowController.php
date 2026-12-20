<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PurchaseWorkflowController extends Controller
{
    public function requisitions(Request $request): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'status' => ['sometimes', 'in:pending,approved,rejected,converted'],
            'search' => ['sometimes', 'string', 'max:100'],
        ]);
        $page = (int) ($validated['page'] ?? 1);
        $limit = (int) ($validated['limit'] ?? 100);
        $query = DB::table('purchase_requisitions')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->when($validated['status'] ?? null, fn ($q, $status) => $q->where('status', $status));
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($q) use ($search): void {
                $q->where('requisition_number', 'like', $search)->orWhere('notes', 'like', $search);
            });
        }
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('created_at')->offset(($page - 1) * $limit)->limit($limit)->get();
        $data = $rows->map(fn ($row) => $this->requisitionPayload((int) $row->id, $row))->all();
        return $this->success($data, 'Purchase requisitions retrieved', [
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => max(1, (int) ceil($total / $limit)),
        ]);
    }

    public function createRequisition(Request $request): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $validated = $request->validate([
            'requiredDate' => ['sometimes', 'nullable', 'date'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.productId' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'items.*.notes' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $productIds = collect($validated['items'])->pluck('productId')->unique()->values();
        $validCount = DB::table('products')
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->whereIn('id', $productIds)
            ->count();
        if ($validCount !== $productIds->count()) {
            return response()->json(['success' => false, 'message' => 'One or more products are invalid or inactive'], 422);
        }

        $id = DB::transaction(function () use ($user, $validated): int {
            $number = 'PR-' . now()->format('Ymd') . '-' . strtoupper(substr(hash('sha256', Str::random(16)), 0, 8));
            $requisitionId = DB::table('purchase_requisitions')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $user->branch_id,
                'requisition_number' => $number,
                'required_date' => $validated['requiredDate'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'status' => 'pending',
                'requested_by' => $user->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            foreach ($validated['items'] as $item) {
                DB::table('purchase_requisition_items')->insert([
                    'business_id' => $user->business_id,
                    'requisition_id' => $requisitionId,
                    'product_id' => $item['productId'],
                    'quantity' => $item['quantity'],
                    'notes' => $item['notes'] ?? null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
            return $requisitionId;
        });
        $row = DB::table('purchase_requisitions')->where('id', $id)->first();
        return $this->success($this->requisitionPayload($id, $row), 'Purchase requisition submitted', null, 201);
    }

    public function decideRequisition(Request $request, int $id): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $row = DB::table('purchase_requisitions')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->first();
        if (!$row) {
            return response()->json(['success' => false, 'message' => 'Purchase requisition not found'], 404);
        }
        if ($row->status !== 'pending') {
            return response()->json(['success' => false, 'message' => 'Only pending requisitions can be decided'], 422);
        }
        $decision = str_ends_with($request->path(), '/approve') ? 'approved' : 'rejected';
        $validated = $request->validate([
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);
        if ($decision === 'rejected' && empty($validated['reason'])) {
            return response()->json(['success' => false, 'message' => 'A rejection reason is required'], 422);
        }
        DB::table('purchase_requisitions')->where('id', $id)->update([
            'status' => $decision,
            'approver_id' => $user->id,
            'approved_at' => $decision === 'approved' ? now() : null,
            'rejected_at' => $decision === 'rejected' ? now() : null,
            'decision_note' => $decision === 'rejected'
                ? ($validated['reason'] ?? null)
                : ($validated['notes'] ?? null),
            'updated_at' => now(),
        ]);
        $updated = DB::table('purchase_requisitions')->where('id', $id)->first();
        return $this->success($this->requisitionPayload($id, $updated), $decision === 'approved' ? 'Requisition approved' : 'Requisition rejected');
    }

    public function createQuote(Request $request, int $id): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $requisition = DB::table('purchase_requisitions')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->first();
        if (!$requisition) {
            return response()->json(['success' => false, 'message' => 'Purchase requisition not found'], 404);
        }
        $validated = $request->validate([
            'supplierId' => ['required', 'integer', 'min:1'],
            'validUntil' => ['sometimes', 'nullable', 'date'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.productId' => ['required', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unitPrice' => ['required', 'numeric', 'gte:0'],
        ]);
        if (!DB::table('suppliers')->where('id', $validated['supplierId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Supplier not found'], 422);
        }
        $quoteProductIds = collect($validated['items'])->pluck('productId')->unique()->values();
        $validQuoteProducts = DB::table('products')
            ->where('business_id', $user->business_id)
            ->whereIn('id', $quoteProductIds)
            ->count();
        if ($validQuoteProducts !== $quoteProductIds->count()) {
            return response()->json(['success' => false, 'message' => 'One or more quote products do not belong to this business'], 422);
        }
        $quoteId = DB::transaction(function () use ($user, $requisition, $validated): int {
            $total = 0.0;
            foreach ($validated['items'] as $item) {
                $total += (float) $item['quantity'] * (float) $item['unitPrice'];
            }
            $quoteId = DB::table('supplier_quotes')->insertGetId([
                'business_id' => $user->business_id,
                'requisition_id' => $requisition->id,
                'supplier_id' => $validated['supplierId'],
                'quote_number' => 'SQ-' . now()->format('Ymd') . '-' . strtoupper(substr(hash('sha256', Str::random(16)), 0, 8)),
                'valid_until' => $validated['validUntil'] ?? null,
                'total_amount' => $total,
                'notes' => $validated['notes'] ?? null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            foreach ($validated['items'] as $item) {
                DB::table('supplier_quote_items')->insert([
                    'business_id' => $user->business_id,
                    'quote_id' => $quoteId,
                    'product_id' => $item['productId'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unitPrice'],
                    'total_price' => (float) $item['quantity'] * (float) $item['unitPrice'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
            return $quoteId;
        });
        $row = DB::table('supplier_quotes')->where('id', $quoteId)->first();
        return $this->success($this->quotePayload($quoteId, $row), 'Supplier quote recorded', null, 201);
    }

    public function compareQuotes(Request $request, int $id): JsonResponse
    {
        $user = $request->attributes->get('retail_user');
        $exists = DB::table('purchase_requisitions')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->exists();
        if (!$exists) {
            return response()->json(['success' => false, 'message' => 'Purchase requisition not found'], 404);
        }
        $rows = DB::table('supplier_quotes')->where('business_id', $user->business_id)->where('requisition_id', $id)->orderBy('total_amount')->get();
        $rankings = $rows->values()->map(function ($row, $index) {
            $payload = $this->quotePayload((int) $row->id, $row);
            $payload['rank'] = $index + 1;
            return $payload;
        })->all();
        return $this->success([
            'rankings' => $rankings,
            'bestQuote' => $rankings[0] ?? null,
        ], 'Supplier quote comparison retrieved');
    }

    private function requisitionPayload(int $id, object $row): array
    {
        $items = DB::table('purchase_requisition_items as i')
            ->leftJoin('products as p', function ($join): void {
                $join->on('p.id', '=', 'i.product_id')->on('p.business_id', '=', 'i.business_id');
            })
            ->where('i.requisition_id', $id)
            ->get(['i.id', 'i.product_id', 'i.quantity', 'i.notes', 'p.id as product_id_value', 'p.name as product_name', 'p.sku'])
            ->map(fn ($item) => [
                'id' => (int) $item->id,
                'productId' => (int) $item->product_id,
                'quantity' => (float) $item->quantity,
                'notes' => $item->notes,
                'product' => $item->product_id_value ? ['id' => (int) $item->product_id_value, 'name' => $item->product_name, 'sku' => $item->sku] : null,
            ]);
        $requestedBy = DB::table('users')->where('id', $row->requested_by)->first(['id', 'full_name', 'email']);
        $approver = $row->approver_id ? DB::table('users')->where('id', $row->approver_id)->first(['id', 'full_name', 'email']) : null;
        return [
            'id' => (int) $row->id,
            'requisitionNumber' => $row->requisition_number,
            'status' => $row->status,
            'requiredDate' => $row->required_date,
            'notes' => $row->notes,
            'decisionNote' => $row->decision_note,
            'createdAt' => $row->created_at,
            'user' => $requestedBy ? ['id' => (int) $requestedBy->id, 'fullName' => $requestedBy->full_name, 'email' => $requestedBy->email] : null,
            'approver' => $approver ? ['id' => (int) $approver->id, 'fullName' => $approver->full_name, 'email' => $approver->email] : null,
            'items' => $items,
        ];
    }

    private function quotePayload(int $id, object $row): array
    {
        $supplier = DB::table('suppliers')->where('id', $row->supplier_id)->first(['id', 'name', 'email']);
        $items = DB::table('supplier_quote_items as i')
            ->leftJoin('products as p', function ($join): void {
                $join->on('p.id', '=', 'i.product_id')->on('p.business_id', '=', 'i.business_id');
            })
            ->where('i.quote_id', $id)
            ->get(['i.product_id', 'i.quantity', 'i.unit_price', 'i.total_price', 'p.id as product_id_value', 'p.name as product_name', 'p.sku'])
            ->map(fn ($item) => [
                'productId' => (int) $item->product_id,
                'quantity' => (float) $item->quantity,
                'unitPrice' => (float) $item->unit_price,
                'totalPrice' => (float) $item->total_price,
                'product' => $item->product_id_value ? ['id' => (int) $item->product_id_value, 'name' => $item->product_name, 'sku' => $item->sku] : null,
            ]);
        return [
            'id' => (int) $row->id,
            'quoteNumber' => $row->quote_number,
            'totalAmount' => (float) $row->total_amount,
            'validUntil' => $row->valid_until,
            'notes' => $row->notes,
            'supplier' => $supplier ? ['id' => (int) $supplier->id, 'name' => $supplier->name, 'email' => $supplier->email] : null,
            'items' => $items,
        ];
    }

    private function success(mixed $data, string $message, ?array $pagination = null, int $status = 200): JsonResponse
    {
        $body = ['success' => true, 'message' => $message, 'data' => $data];
        if ($pagination !== null) {
            $body['pagination'] = $pagination;
        }
        return response()->json($body, $status);
    }
}
