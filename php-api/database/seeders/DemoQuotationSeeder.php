<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DemoQuotationSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            $this->command?->warn('Demo quotations are only seeded in local and testing environments.');

            return;
        }

        if (!Schema::hasTable('quotations') || !Schema::hasTable('quotation_items')) {
            $this->command?->warn('Quotation tables are missing; run migrations before seeding demo quotations.');

            return;
        }

        $business = DB::table('businesses')->orderBy('id')->first();
        if (!$business) {
            $this->command?->warn('No business is available; demo quotations were not created.');

            return;
        }

        $businessId = (int) $business->id;
        $branch = DB::table('branches')
            ->where('business_id', $businessId)
            ->where('status', 'active')
            ->orderBy('id')
            ->first();
        $user = DB::table('users')
            ->where('business_id', $businessId)
            ->orderBy('id')
            ->first();
        $customers = DB::table('customers')
            ->where('business_id', $businessId)
            ->where('status', 'active')
            ->orderBy('id')
            ->limit(3)
            ->get();
        $products = DB::table('products')
            ->where('business_id', $businessId)
            ->where('status', 'active')
            ->orderBy('id')
            ->limit(3)
            ->get();

        if (!$branch || !$user || $customers->count() < 3 || $products->count() < 3) {
            $this->command?->warn('Demo quotations need an active branch, user, three customers, and three products for the selected business.');

            return;
        }

        $now = now();
        $examples = [
            ['number' => 'DEMO-QUO-001', 'status' => 'draft', 'customer' => $customers[0], 'product' => $products[0], 'quantity' => 3, 'age' => 2],
            ['number' => 'DEMO-QUO-002', 'status' => 'sent', 'customer' => $customers[1], 'product' => $products[1], 'quantity' => 5, 'age' => 5],
            ['number' => 'DEMO-QUO-003', 'status' => 'accepted', 'customer' => $customers[2], 'product' => $products[2], 'quantity' => 2, 'age' => 8],
        ];
        $created = 0;

        foreach ($examples as $example) {
            if (DB::table('quotations')
                ->where('business_id', $businessId)
                ->where('quote_number', $example['number'])
                ->exists()) {
                continue;
            }

            $product = $example['product'];
            $unitPrice = (float) $product->selling_price;
            $quantity = (float) $example['quantity'];
            $subtotal = $unitPrice * $quantity;
            $quoteDate = $now->copy()->subDays($example['age']);
            $quotationId = DB::table('quotations')->insertGetId([
                'business_id' => $businessId,
                'branch_id' => (int) $branch->id,
                'customer_id' => (int) $example['customer']->id,
                'quote_number' => $example['number'],
                'quote_date' => $quoteDate->toDateString(),
                'valid_until' => $now->copy()->addDays(14)->toDateString(),
                'subtotal' => $subtotal,
                'discount_percent' => 0,
                'discount_amount' => 0,
                'tax_amount' => 0,
                'total_amount' => $subtotal,
                'status' => $example['status'],
                'notes' => 'Sample quotation for the local demo.',
                'created_by' => (int) $user->id,
                'created_at' => $quoteDate,
                'updated_at' => $quoteDate,
            ]);

            DB::table('quotation_items')->insert([
                'business_id' => $businessId,
                'quotation_id' => $quotationId,
                'product_id' => (int) $product->id,
                'description' => $product->name,
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'total_price' => $subtotal,
                'created_at' => $quoteDate,
                'updated_at' => $quoteDate,
            ]);
            $created++;
        }

        $this->command?->info("Demo quotations ready: {$created} new sample quotations created.");
    }
}
