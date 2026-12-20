<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RetailDocumentController extends Controller
{
    public function quotations(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'status' => ['sometimes', 'in:draft,sent,accepted,rejected,expired,converted'],
            'search' => ['sometimes', 'string', 'max:100'],
        ]);
        $user = $this->user($request);
        $query = $this->tenantQuery('quotations', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'quotations.customer_id')
                    ->on('customers.business_id', '=', 'quotations.business_id');
            });
        if (!empty($filters['status'])) $query->where('quotations.status', $filters['status']);
        if (!empty($filters['search'])) {
            $search = '%' . addcslashes($filters['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('quotations.quote_number', 'like', $search)
                    ->orWhere('customers.full_name', 'like', $search)
                    ->orWhere('customers.company_name', 'like', $search);
            });
        }

        $page = $filters['page'] ?? 1;
        $limit = $filters['limit'] ?? 10;
        $total = (clone $query)->count('quotations.id');
        $rows = $query->orderByDesc('quotations.created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get(['quotations.*', 'customers.full_name', 'customers.company_name'])
            ->map(fn ($row) => $this->quotationPayload($row));

        return $this->listResponse($rows, $page, $limit, $total, 'Quotations retrieved');
    }

    public function quotation(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $row = $this->tenantQuery('quotations', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'quotations.customer_id')
                    ->on('customers.business_id', '=', 'quotations.business_id');
            })
            ->where('quotations.id', $id)
            ->first(['quotations.*', 'customers.full_name', 'customers.company_name', 'customers.email', 'customers.phone']);
        if (!$row) return $this->notFound('Quotation not found');

        $payload = $this->quotationPayload($row);
        $payload['items'] = DB::table('quotation_items')
            ->leftJoin('products', function ($join): void {
                $join->on('products.id', '=', 'quotation_items.product_id')
                    ->on('products.business_id', '=', 'quotation_items.business_id');
            })
            ->where('quotation_items.business_id', $user->business_id)
            ->where('quotation_items.quotation_id', $id)
            ->get([
                'quotation_items.id', 'quotation_items.product_id', 'quotation_items.description',
                'quotation_items.quantity', 'quotation_items.unit_price', 'quotation_items.total_price',
                'products.name as product_name', 'products.sku as product_sku', 'products.unit as product_unit',
            ])
            ->map(fn ($item) => [
                'id' => (int) $item->id,
                'businessId' => (int) $user->business_id,
                'quotationId' => $id,
                'productId' => $item->product_id ? (int) $item->product_id : null,
                'description' => $item->description,
                'quantity' => (float) $item->quantity,
                'unitPrice' => (float) $item->unit_price,
                'totalPrice' => (float) $item->total_price,
                'product' => $item->product_name ? [
                    'id' => (int) $item->product_id,
                    'name' => $item->product_name,
                    'sku' => $item->product_sku,
                    'unit' => $item->product_unit,
                ] : null,
            ])->all();

        return $this->success($payload, 'Quotation retrieved');
    }

    public function createQuotation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branchId' => ['sometimes', 'integer', 'min:1'],
            'customerId' => ['required', 'integer', 'min:1'],
            'quoteDate' => ['sometimes', 'date'],
            'validUntil' => ['required', 'date', 'after_or_equal:quoteDate'],
            'discountPercent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'discountAmount' => ['sometimes', 'numeric', 'min:0'],
            'taxAmount' => ['sometimes', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.productId' => ['required', 'integer', 'min:1'],
            'items.*.description' => ['nullable', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unitPrice' => ['required', 'numeric', 'min:0'],
        ]);
        $user = $this->user($request);
        $branchId = $this->validatedBranchId($user, $data['branchId'] ?? null);
        if (!$branchId) return $this->failure('Branch does not belong to this business', 422);
        if (!DB::table('customers')->where('id', $data['customerId'])->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            return $this->failure('Customer not found or inactive', 422);
        }
        foreach ($data['items'] as $item) {
            if (!DB::table('products')->where('id', $item['productId'])->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
                return $this->failure('A selected product is not available in this business', 422);
            }
        }

        $subtotal = $this->itemSubtotal($data['items']);
        $discount = (float) ($data['discountAmount'] ?? 0);
        $tax = (float) ($data['taxAmount'] ?? 0);
        if ($discount > $subtotal) return $this->failure('Discount cannot exceed the quotation subtotal', 422);
        $now = now();
        $id = DB::transaction(function () use ($data, $user, $branchId, $subtotal, $discount, $tax, $now): int {
            $quoteNumber = $this->number('QUO', 'quotations', 'quote_number', $user->business_id, $branchId);
            $id = DB::table('quotations')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $branchId,
                'customer_id' => $data['customerId'],
                'quote_number' => $quoteNumber,
                'quote_date' => $data['quoteDate'] ?? $now->toDateString(),
                'valid_until' => $data['validUntil'],
                'subtotal' => $subtotal,
                'discount_percent' => $data['discountPercent'] ?? 0,
                'discount_amount' => $discount,
                'tax_amount' => $tax,
                'total_amount' => $subtotal - $discount + $tax,
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            foreach ($data['items'] as $item) {
                $this->insertLine('quotation_items', $user->business_id, $id, $item, $now, false);
            }
            return (int) $id;
        });

        return $this->quotation($request, $id)->setStatusCode(201);
    }

    public function updateQuotation(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'validUntil' => ['sometimes', 'date'],
            'discountPercent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'discountAmount' => ['sometimes', 'numeric', 'min:0'],
            'taxAmount' => ['sometimes', 'numeric', 'min:0'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);
        $user = $this->user($request);
        $quote = $this->tenantQuery('quotations', $user)->where('id', $id)->first();
        if (!$quote) return $this->notFound('Quotation not found');
        if ($quote->status !== 'draft') return $this->failure('Only draft quotations can be edited', 422);

        $discount = (float) ($data['discountAmount'] ?? $quote->discount_amount);
        $tax = (float) ($data['taxAmount'] ?? $quote->tax_amount);
        if ($discount > (float) $quote->subtotal) return $this->failure('Discount cannot exceed the quotation subtotal', 422);
        $update = [
            'discount_percent' => $data['discountPercent'] ?? $quote->discount_percent,
            'discount_amount' => $discount,
            'tax_amount' => $tax,
            'total_amount' => (float) $quote->subtotal - $discount + $tax,
            'updated_at' => now(),
        ];
        foreach (['validUntil' => 'valid_until', 'notes' => 'notes'] as $input => $column) {
            if (array_key_exists($input, $data)) $update[$column] = $data[$input];
        }
        DB::table('quotations')->where('id', $id)->where('business_id', $user->business_id)->update($update);
        return $this->quotation($request, $id);
    }

    public function sendQuotation(Request $request, int $id): JsonResponse
    {
        return $this->changeQuotationStatus($request, $id, ['draft'], 'sent', 'Quotation sent');
    }

    public function acceptQuotation(Request $request, int $id): JsonResponse
    {
        $result = $this->changeQuotationStatus($request, $id, ['sent'], 'accepted', 'Quotation accepted');
        return $result;
    }

    public function rejectQuotation(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:1000']]);
        $user = $this->user($request);
        $quote = $this->tenantQuery('quotations', $user)->where('id', $id)->first();
        if (!$quote) return $this->notFound('Quotation not found');
        if ($quote->status !== 'sent' || Carbon::parse($quote->valid_until)->isPast()) {
            return $this->failure('Quotation status does not allow this action', 422);
        }
        $note = trim(($quote->notes ? $quote->notes . "\n" : '') . 'Rejection reason: ' . $data['reason']);
        DB::table('quotations')->where('id', $id)->where('business_id', $user->business_id)
            ->update(['status' => 'rejected', 'notes' => $note, 'updated_at' => now()]);
        return $this->quotation($request, $id);
    }

    public function convertQuotation(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['expectedDate' => ['nullable', 'date', 'after_or_equal:today']]);
        $user = $this->user($request);
        $quote = $this->tenantQuery('quotations', $user)->where('id', $id)->first();
        if (!$quote) return $this->notFound('Quotation not found');
        if (!in_array($quote->status, ['accepted', 'converted'], true)) return $this->failure('Only accepted quotations can be converted to an order', 422);

        $order = DB::transaction(function () use ($quote, $data, $user): object {
            $existing = DB::table('sales_orders')->where('business_id', $user->business_id)->where('quotation_id', $quote->id)->first();
            if ($existing) return $existing;
            $now = now();
            $orderId = DB::table('sales_orders')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $quote->branch_id,
                'customer_id' => $quote->customer_id,
                'quotation_id' => $quote->id,
                'order_number' => $this->number('ORD', 'sales_orders', 'order_number', $user->business_id, $quote->branch_id),
                'order_date' => $now->toDateString(),
                'expected_date' => $data['expectedDate'] ?? null,
                'total_amount' => $quote->total_amount,
                'status' => 'pending',
                'notes' => $quote->notes,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $items = DB::table('quotation_items')->where('business_id', $user->business_id)->where('quotation_id', $quote->id)->get();
            foreach ($items as $item) {
                DB::table('sales_order_items')->insert([
                    'business_id' => $user->business_id,
                    'sales_order_id' => $orderId,
                    'product_id' => $item->product_id,
                    'description' => $item->description,
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'total_price' => $item->total_price,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
            DB::table('quotations')->where('id', $quote->id)->where('business_id', $user->business_id)
                ->update(['status' => 'converted', 'updated_at' => $now]);
            return DB::table('sales_orders')->where('id', $orderId)->first();
        });

        return $this->success([
            'id' => (int) $order->id,
            'orderNumber' => $order->order_number,
            'quotationId' => (int) $quote->id,
            'customerId' => (int) $quote->customer_id,
            'status' => $order->status,
            'expectedDate' => $order->expected_date,
            'totalAmount' => (float) $order->total_amount,
        ], 'Quotation converted to order', 201);
    }

    public function invoices(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'status' => ['sometimes', 'in:draft,sent,partial,paid,overdue,cancelled'],
            'search' => ['sometimes', 'string', 'max:100'],
        ]);
        $user = $this->user($request);
        $query = $this->tenantQuery('invoices', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'invoices.customer_id')
                    ->on('customers.business_id', '=', 'invoices.business_id');
            });
        if (!empty($filters['status'])) {
            if ($filters['status'] === 'overdue') {
                $query->where('invoices.due_date', '<', now()->toDateString())
                    ->whereNotIn('invoices.status', ['paid', 'cancelled']);
            } else {
                $query->where('invoices.status', $filters['status']);
            }
        }
        if (!empty($filters['search'])) {
            $search = '%' . addcslashes($filters['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('invoices.invoice_number', 'like', $search)
                    ->orWhere('customers.full_name', 'like', $search)
                    ->orWhere('customers.company_name', 'like', $search);
            });
        }
        $page = $filters['page'] ?? 1;
        $limit = $filters['limit'] ?? 10;
        $total = (clone $query)->count('invoices.id');
        $rows = $query->orderByDesc('invoices.created_at')->offset(($page - 1) * $limit)->limit($limit)
            ->get(['invoices.*', 'customers.full_name', 'customers.company_name'])
            ->map(fn ($row) => $this->invoicePayload($row));
        return $this->listResponse($rows, $page, $limit, $total, 'Invoices retrieved');
    }

    public function invoice(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $row = $this->tenantQuery('invoices', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'invoices.customer_id')
                    ->on('customers.business_id', '=', 'invoices.business_id');
            })
            ->where('invoices.id', $id)
            ->first(['invoices.*', 'customers.full_name', 'customers.company_name', 'customers.email', 'customers.phone']);
        if (!$row) return $this->notFound('Invoice not found');
        $payload = $this->invoicePayload($row);
        $payload['items'] = DB::table('invoice_items')
            ->leftJoin('products', function ($join): void {
                $join->on('products.id', '=', 'invoice_items.product_id')
                    ->on('products.business_id', '=', 'invoice_items.business_id');
            })
            ->where('invoice_items.business_id', $user->business_id)->where('invoice_items.invoice_id', $id)
            ->get(['invoice_items.*', 'products.name as product_name', 'products.sku as product_sku'])
            ->map(fn ($item) => [
                'id' => (int) $item->id,
                'businessId' => (int) $user->business_id,
                'invoiceId' => $id,
                'productId' => $item->product_id ? (int) $item->product_id : null,
                'description' => $item->description,
                'quantity' => (float) $item->quantity,
                'unitPrice' => (float) $item->unit_price,
                'totalPrice' => (float) $item->total_price,
                'product' => $item->product_name ? ['id' => (int) $item->product_id, 'name' => $item->product_name, 'sku' => $item->product_sku] : null,
            ])->all();
        return $this->success($payload, 'Invoice retrieved');
    }

    public function overdueInvoices(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $rows = $this->tenantQuery('invoices', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'invoices.customer_id')
                    ->on('customers.business_id', '=', 'invoices.business_id');
            })
            ->where('invoices.due_date', '<', now()->toDateString())
            ->whereNotIn('invoices.status', ['paid', 'cancelled'])
            ->orderBy('invoices.due_date')
            ->get(['invoices.*', 'customers.full_name', 'customers.company_name'])
            ->map(function ($row): array {
                $invoice = $this->invoicePayload($row);
                $invoice['daysOverdue'] = Carbon::parse($row->due_date)->startOfDay()->diffInDays(now()->startOfDay());
                return $invoice;
            });
        return $this->success($rows, 'Overdue invoices retrieved');
    }

    public function createInvoice(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branchId' => ['sometimes', 'integer', 'min:1'],
            'customerId' => ['required', 'integer', 'min:1'],
            'invoiceDate' => ['sometimes', 'date'],
            'dueDate' => ['required', 'date'],
            'discountAmount' => ['sometimes', 'numeric', 'min:0'],
            'taxAmount' => ['sometimes', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.productId' => ['nullable', 'integer', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unitPrice' => ['required', 'numeric', 'min:0'],
        ]);
        $user = $this->user($request);
        $branchId = $this->validatedBranchId($user, $data['branchId'] ?? null);
        if (!$branchId) return $this->failure('Branch does not belong to this business', 422);
        if (!DB::table('customers')->where('id', $data['customerId'])->where('business_id', $user->business_id)->exists()) {
            return $this->failure('Customer does not belong to this business', 422);
        }
        foreach ($data['items'] as $item) {
            if (!empty($item['productId']) && !DB::table('products')->where('id', $item['productId'])->where('business_id', $user->business_id)->exists()) {
                return $this->failure('A selected product does not belong to this business', 422);
            }
        }
        $subtotal = $this->itemSubtotal($data['items']);
        $discount = (float) ($data['discountAmount'] ?? 0);
        $tax = (float) ($data['taxAmount'] ?? 0);
        if ($discount > $subtotal) return $this->failure('Discount cannot exceed the invoice subtotal', 422);
        $total = $subtotal - $discount + $tax;
        $now = now();
        $id = DB::transaction(function () use ($data, $user, $branchId, $subtotal, $discount, $tax, $total, $now): int {
            $invoiceNumber = $this->number('INV', 'invoices', 'invoice_number', $user->business_id, $branchId);
            $id = DB::table('invoices')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $branchId,
                'customer_id' => $data['customerId'],
                'invoice_number' => $invoiceNumber,
                'invoice_date' => $data['invoiceDate'] ?? $now->toDateString(),
                'due_date' => $data['dueDate'],
                'subtotal' => $subtotal,
                'discount_amount' => $discount,
                'tax_amount' => $tax,
                'total_amount' => $total,
                'paid_amount' => 0,
                'balance' => $total,
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            foreach ($data['items'] as $item) $this->insertLine('invoice_items', $user->business_id, $id, $item, $now, true);
            DB::table('customers')->where('id', $data['customerId'])->where('business_id', $user->business_id)
                ->increment('balance', $total, ['updated_at' => $now]);
            return (int) $id;
        });
        return $this->invoice($request, $id)->setStatusCode(201);
    }

    public function updateInvoice(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'dueDate' => ['sometimes', 'date'],
            'discountAmount' => ['sometimes', 'numeric', 'min:0'],
            'taxAmount' => ['sometimes', 'numeric', 'min:0'],
            'status' => ['sometimes', 'in:draft,sent,cancelled,paid'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);
        $user = $this->user($request);
        $invoice = $this->tenantQuery('invoices', $user)->where('id', $id)->first();
        if (!$invoice) return $this->notFound('Invoice not found');
        if (in_array($invoice->status, ['paid', 'cancelled'], true)) return $this->failure('Paid or cancelled invoices cannot be changed', 422);
        if (($data['status'] ?? null) === 'paid') return $this->failure('Record a payment to settle this invoice', 422);
        $discount = (float) ($data['discountAmount'] ?? $invoice->discount_amount);
        $tax = (float) ($data['taxAmount'] ?? $invoice->tax_amount);
        if ($discount > (float) $invoice->subtotal) return $this->failure('Discount cannot exceed the invoice subtotal', 422);
        $newTotal = (float) $invoice->subtotal - $discount + $tax;
        $delta = $newTotal - (float) $invoice->total_amount;
        if ($delta !== 0.0 && (float) $invoice->paid_amount > 0) return $this->failure('Invoice totals cannot change after a payment has been received', 422);
        $update = [
            'discount_amount' => $discount,
            'tax_amount' => $tax,
            'total_amount' => $newTotal,
            'balance' => max(0, $newTotal - (float) $invoice->paid_amount),
            'updated_at' => now(),
        ];
        foreach (['dueDate' => 'due_date', 'status' => 'status', 'notes' => 'notes'] as $input => $column) {
            if (array_key_exists($input, $data)) $update[$column] = $data[$input];
        }
        DB::transaction(function () use ($invoice, $user, $newTotal, $delta, $update): void {
            DB::table('invoices')->where('id', $invoice->id)->where('business_id', $user->business_id)->update($update);
            if ($delta !== 0.0) DB::table('customers')->where('id', $invoice->customer_id)->where('business_id', $user->business_id)->increment('balance', $delta, ['updated_at' => now()]);
        });
        return $this->invoice($request, $id);
    }

    public function sendInvoice(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = $this->tenantQuery('invoices', $user)->where('id', $id)->where('status', 'draft')
            ->update(['status' => 'sent', 'updated_at' => now()]);
        if (!$updated) return $this->failure('Only draft invoices can be sent', 422);
        return $this->invoice($request, $id);
    }

    public function deleteInvoice(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $invoice = $this->tenantQuery('invoices', $user)->where('id', $id)->first();
        if (!$invoice) return $this->notFound('Invoice not found');
        if ($invoice->status !== 'draft' || (float) $invoice->paid_amount > 0) return $this->failure('Only unpaid draft invoices can be deleted', 422);
        DB::transaction(function () use ($invoice, $user): void {
            DB::table('invoice_items')->where('business_id', $user->business_id)->where('invoice_id', $invoice->id)->delete();
            DB::table('invoices')->where('business_id', $user->business_id)->where('id', $invoice->id)->delete();
            $customer = DB::table('customers')->where('id', $invoice->customer_id)->where('business_id', $user->business_id)->lockForUpdate()->first();
            if ($customer) {
                DB::table('customers')->where('id', $invoice->customer_id)->where('business_id', $user->business_id)
                    ->update(['balance' => max(0, round((float) $customer->balance - (float) $invoice->balance, 2)), 'updated_at' => now()]);
            }
        });
        return $this->success(null, 'Invoice deleted');
    }

    public function payments(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'status' => ['sometimes', 'in:pending,successful,failed,cancelled'],
            'paymentMethod' => ['sometimes', 'string', 'max:30'],
        ]);
        $user = $this->user($request);
        $query = $this->tenantQuery('payments', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'payments.customer_id')
                    ->on('customers.business_id', '=', 'payments.business_id');
            })
            ->leftJoin('invoices', function ($join): void {
                $join->on('invoices.id', '=', 'payments.invoice_id')
                    ->on('invoices.business_id', '=', 'payments.business_id');
            });
        if (!empty($filters['status'])) $query->where('payments.status', $filters['status']);
        if (!empty($filters['paymentMethod'])) $query->where('payments.payment_method', $filters['paymentMethod']);
        $page = $filters['page'] ?? 1;
        $limit = $filters['limit'] ?? 10;
        $total = (clone $query)->count('payments.id');
        $rows = $query->orderByDesc('payments.payment_date')->offset(($page - 1) * $limit)->limit($limit)
            ->get(['payments.*', 'customers.full_name', 'customers.company_name', 'invoices.invoice_number'])
            ->map(fn ($row) => $this->paymentPayload($row));
        return $this->listResponse($rows, $page, $limit, $total, 'Payments retrieved');
    }

    public function payment(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $row = $this->tenantQuery('payments', $user)
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'payments.customer_id')->on('customers.business_id', '=', 'payments.business_id');
            })
            ->leftJoin('invoices', function ($join): void {
                $join->on('invoices.id', '=', 'payments.invoice_id')->on('invoices.business_id', '=', 'payments.business_id');
            })
            ->where('payments.id', $id)
            ->first(['payments.*', 'customers.full_name', 'customers.company_name', 'invoices.invoice_number']);
        return $row ? $this->success($this->paymentPayload($row), 'Payment retrieved') : $this->notFound('Payment not found');
    }

    public function createPayment(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branchId' => ['sometimes', 'integer', 'min:1'],
            'invoiceId' => ['nullable', 'integer', 'min:1'],
            'customerId' => ['nullable', 'integer', 'min:1'],
            'paymentDate' => ['sometimes', 'date'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'paymentMethod' => ['required', 'in:cash,mobile_money,bank_transfer,cheque,card'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
        $user = $this->user($request);
        $branchId = $this->validatedBranchId($user, $data['branchId'] ?? null);
        if (!$branchId) return $this->failure('Branch does not belong to this business', 422);
        if (empty($data['invoiceId']) && empty($data['customerId'])) return $this->failure('Select an invoice or customer for this payment', 422);
        $paymentId = DB::transaction(function () use ($data, $user, $branchId): int {
            $invoice = !empty($data['invoiceId'])
                ? DB::table('invoices')->where('id', $data['invoiceId'])->where('business_id', $user->business_id)->lockForUpdate()->first()
                : null;
            if (!empty($data['invoiceId']) && !$invoice) {
                throw ValidationException::withMessages(['invoiceId' => 'Invoice does not belong to this business']);
            }
            if ($invoice && in_array($invoice->status, ['cancelled', 'paid'], true)) {
                throw ValidationException::withMessages(['invoiceId' => 'This invoice cannot receive another payment']);
            }
            $customerId = $data['customerId'] ?? ($invoice->customer_id ?? null);
            if ($customerId && !DB::table('customers')->where('id', $customerId)->where('business_id', $user->business_id)->exists()) {
                throw ValidationException::withMessages(['customerId' => 'Customer does not belong to this business']);
            }
            if ($invoice && $customerId && (int) $customerId !== (int) $invoice->customer_id) {
                throw ValidationException::withMessages(['customerId' => 'Payment customer must match the invoice customer']);
            }
            if ($invoice && (float) $data['amount'] > (float) $invoice->balance) {
                throw ValidationException::withMessages(['amount' => 'Payment exceeds the invoice balance']);
            }
            $now = now();
            $paymentId = DB::table('payments')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $branchId,
                'invoice_id' => $invoice->id ?? null,
                'customer_id' => $customerId,
                'payment_number' => $this->number('PAY', 'payments', 'payment_number', $user->business_id, $branchId),
                'payment_date' => $data['paymentDate'] ?? $now->toDateString(),
                'amount' => $data['amount'],
                'payment_method' => $data['paymentMethod'],
                'reference' => $data['reference'] ?? null,
                'status' => 'successful',
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            if ($invoice) {
                $paid = (float) $invoice->paid_amount + (float) $data['amount'];
                $balance = max(0, (float) $invoice->total_amount - $paid);
                DB::table('invoices')->where('id', $invoice->id)->where('business_id', $user->business_id)->update([
                    'paid_amount' => $paid,
                    'balance' => $balance,
                    'status' => $balance <= 0 ? 'paid' : 'partial',
                    'updated_at' => $now,
                ]);
            }
            if ($customerId) {
                $customer = DB::table('customers')->where('id', $customerId)->where('business_id', $user->business_id)->lockForUpdate()->first();
                if ($customer && !$invoice && (float) $data['amount'] > (float) $customer->balance) {
                    throw ValidationException::withMessages(['amount' => 'Payment exceeds the customer outstanding balance']);
                }
                $newCustomerBalance = max(0, round((float) ($customer->balance ?? 0) - (float) $data['amount'], 2));
                DB::table('customers')->where('id', $customerId)->where('business_id', $user->business_id)
                    ->update(['balance' => $newCustomerBalance, 'updated_at' => $now]);
            }
            return (int) $paymentId;
        });
        return $this->payment($request, $paymentId)->setStatusCode(201);
    }

    private function changeQuotationStatus(Request $request, int $id, array $allowed, string $next, string $message): JsonResponse
    {
        $user = $this->user($request);
        $quote = $this->tenantQuery('quotations', $user)->where('id', $id)->first();
        if (!$quote) return $this->notFound('Quotation not found');
        if (!in_array($quote->status, $allowed, true)) return $this->failure('Quotation status does not allow this action', 422);
        if (in_array($quote->status, ['sent', 'accepted'], true) && Carbon::parse($quote->valid_until)->isPast()) {
            return $this->failure('Expired quotations cannot be changed', 422);
        }
        if ($next === 'sent' && Carbon::parse($quote->valid_until)->isPast()) return $this->failure('Expired quotations cannot be sent', 422);
        DB::table('quotations')->where('id', $id)->where('business_id', $user->business_id)
            ->update(['status' => $next, 'updated_at' => now()]);
        $response = $this->quotation($request, $id);
        $body = $response->getData(true);
        $body['message'] = $message;
        return response()->json($body, $response->getStatusCode());
    }

    private function quotationPayload(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'businessId' => (int) $row->business_id,
            'branchId' => (int) $row->branch_id,
            'quoteNumber' => $row->quote_number,
            'customerId' => (int) $row->customer_id,
            'quoteDate' => $row->quote_date,
            'validUntil' => $row->valid_until,
            'subtotal' => (float) $row->subtotal,
            'discountPercent' => (float) $row->discount_percent,
            'discountAmount' => (float) $row->discount_amount,
            'taxAmount' => (float) $row->tax_amount,
            'totalAmount' => (float) $row->total_amount,
            'status' => $row->status === 'sent' && Carbon::parse($row->valid_until)->isPast() ? 'expired' : $row->status,
            'notes' => $row->notes,
            'createdBy' => (int) $row->created_by,
            'createdAt' => $row->created_at,
            'updatedAt' => $row->updated_at,
            'customer' => isset($row->full_name) ? [
                'id' => (int) $row->customer_id,
                'businessId' => (int) $row->business_id,
                'fullName' => $row->full_name,
                'companyName' => $row->company_name,
                'email' => $row->email ?? null,
                'phone' => $row->phone ?? null,
            ] : null,
        ];
    }

    private function invoicePayload(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'businessId' => (int) $row->business_id,
            'branchId' => (int) $row->branch_id,
            'customerId' => (int) $row->customer_id,
            'invoiceNumber' => $row->invoice_number,
            'invoiceDate' => $row->invoice_date,
            'dueDate' => $row->due_date,
            'subtotal' => (float) $row->subtotal,
            'discountAmount' => (float) $row->discount_amount,
            'taxAmount' => (float) $row->tax_amount,
            'totalAmount' => (float) $row->total_amount,
            'paidAmount' => (float) $row->paid_amount,
            'balance' => (float) $row->balance,
            'status' => $row->status !== 'paid' && $row->status !== 'cancelled' && $row->due_date < now()->toDateString() ? 'overdue' : $row->status,
            'notes' => $row->notes,
            'createdBy' => (int) $row->created_by,
            'createdAt' => $row->created_at,
            'updatedAt' => $row->updated_at,
            'customer' => isset($row->full_name) ? [
                'id' => (int) $row->customer_id,
                'businessId' => (int) $row->business_id,
                'fullName' => $row->full_name,
                'companyName' => $row->company_name,
                'email' => $row->email ?? null,
                'phone' => $row->phone ?? null,
            ] : null,
        ];
    }

    private function paymentPayload(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'businessId' => (int) $row->business_id,
            'branchId' => (int) $row->branch_id,
            'invoiceId' => $row->invoice_id ? (int) $row->invoice_id : null,
            'customerId' => $row->customer_id ? (int) $row->customer_id : null,
            'paymentNumber' => $row->payment_number,
            'paymentDate' => $row->payment_date,
            'amount' => (float) $row->amount,
            'paymentMethod' => $row->payment_method,
            'status' => $row->status,
            'reference' => $row->reference,
            'notes' => $row->notes,
            'customer' => $row->customer_id ? [
                'id' => (int) $row->customer_id,
                'fullName' => $row->full_name ?? null,
                'companyName' => $row->company_name ?? null,
            ] : null,
            'invoice' => $row->invoice_id ? [
                'id' => (int) $row->invoice_id,
                'invoiceNumber' => $row->invoice_number ?? null,
            ] : null,
            'createdAt' => $row->created_at,
            'updatedAt' => $row->updated_at,
        ];
    }

    private function insertLine(string $table, int $businessId, int $parentId, array $item, mixed $now, bool $isInvoice): void
    {
        $quantity = (float) $item['quantity'];
        $unitPrice = (float) $item['unitPrice'];
        DB::table($table)->insert([
            'business_id' => $businessId,
            $isInvoice ? 'invoice_id' : 'quotation_id' => $parentId,
            'product_id' => $item['productId'] ?? null,
            'description' => $item['description'] ?? null,
            'quantity' => $quantity,
            'unit_price' => $unitPrice,
            'total_price' => round($quantity * $unitPrice, 2),
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    private function itemSubtotal(array $items): float
    {
        return round(array_reduce($items, fn (float $sum, array $item) => $sum + (float) $item['quantity'] * (float) $item['unitPrice'], 0.0), 2);
    }

    private function number(string $prefix, string $table, string $column, int $businessId, int $branchId): string
    {
        $date = now();
        $count = DB::table($table)->where('business_id', $businessId)->where('branch_id', $branchId)
            ->whereDate('created_at', $date->toDateString())->count() + 1;
        $branchCode = DB::table('branches')->where('id', $branchId)->value('code') ?: 'BR';
        return sprintf('%s-%s-%s-%04d', $prefix, $branchCode, $date->format('ymd'), $count);
    }

    private function validatedBranchId(object $user, ?int $branchId): ?int
    {
        $branchId = $user->branch_id ? (int) $user->branch_id : ($branchId ?: $this->activeBranchId($user));
        return DB::table('branches')->where('id', $branchId)->where('business_id', $user->business_id)->where('status', 'active')->exists()
            ? $branchId
            : null;
    }

    private function activeBranchId(object $user): int
    {
        return (int) DB::table('branches')->where('business_id', $user->business_id)->where('status', 'active')->orderBy('id')->value('id');
    }

    private function user(Request $request): object
    {
        return $request->attributes->get('retail_user');
    }

    private function tenantQuery(string $table, object $user): \Illuminate\Database\Query\Builder
    {
        return DB::table($table)->where("{$table}.business_id", $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where("{$table}.branch_id", $user->branch_id));
    }

    private function listResponse(iterable $data, int $page, int $limit, int $total, string $message): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit), 'totalPages' => (int) ceil($total / $limit)],
        ]);
    }

    private function success(mixed $data, string $message, int $status = 200): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $status);
    }

    private function failure(string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $message], $status);
    }

    private function notFound(string $message): JsonResponse
    {
        return $this->failure($message, 404);
    }
}
