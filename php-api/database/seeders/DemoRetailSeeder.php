<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DemoRetailSeeder extends Seeder
{
    public function run(): void
    {
        $businessId = 1;
        $branchId = 1;
        $userId = 1;
        $now = now();

        $categories = [
            'Groceries',
            'Beverages',
            'Personal Care',
            'Household',
        ];
        foreach ($categories as $index => $name) {
            DB::table('categories')->updateOrInsert(
                ['business_id' => $businessId, 'name' => $name],
                ['status' => 'active']
            );
        }

        $categoryIds = DB::table('categories')
            ->where('business_id', $businessId)
            ->pluck('id', 'name');

        $suppliers = [
            ['S001', 'Jambo Wholesale', 'Asha Mwinyi', '+255 712 400 111', 'Dar es Salaam'],
            ['S002', 'Coast Food Suppliers', 'Hassan Omar', '+255 713 500 222', 'Dar es Salaam'],
            ['S003', 'Daily Care Distributors', 'Neema Mushi', '+255 784 600 333', 'Mwanza'],
        ];
        foreach ($suppliers as $index => $supplier) {
            DB::table('suppliers')->updateOrInsert(
                ['business_id' => $businessId, 'supplier_code' => $supplier[0]],
                [
                    'name' => $supplier[1],
                    'contact_person' => $supplier[2],
                    'phone' => $supplier[3],
                    'city' => $supplier[4],
                    'country' => 'Tanzania',
                    'status' => 'active',
                    'balance' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]
            );
        }

        $products = [
            ['P001', 'Rice 5kg', 'Groceries', 22000, 28500, 15, 12, 1],
            ['P002', 'Cooking Oil 2L', 'Groceries', 10500, 14500, 18, 8, 1],
            ['P003', 'Milk 1L', 'Beverages', 1500, 2300, 30, 5, 2],
            ['P004', 'Soft Drinks 500ml', 'Beverages', 850, 1500, 40, 4, 2],
            ['P005', 'Bath Soap', 'Personal Care', 1800, 3000, 24, 14, 3],
            ['P006', 'Laundry Detergent', 'Household', 6500, 9500, 12, 3, 3],
            ['P007', 'Toothpaste', 'Personal Care', 3500, 5000, 20, 2, 3],
            ['P008', 'Sugar 1kg', 'Groceries', 2800, 3600, 25, 20, 1],
        ];
        foreach ($products as $index => $product) {
            DB::table('products')->updateOrInsert(
                ['business_id' => $businessId, 'product_code' => $product[0]],
                [
                    'name' => $product[1],
                    'category_id' => $categoryIds[$product[2]],
                    'status' => 'active',
                    'unit' => 'piece',
                    'cost_price' => $product[3],
                    'selling_price' => $product[4],
                    'current_stock' => $product[5],
                    'reorder_level' => $product[6],
                    'supplier_id' => $product[7],
                    'tax_rate' => 0,
                    'sku' => $product[0],
                    'description' => 'Demo stock item',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]
            );
            $productId = DB::table('products')
                ->where('business_id', $businessId)
                ->where('product_code', $product[0])
                ->value('id');
            DB::table('inventory')->updateOrInsert(
                ['business_id' => $businessId, 'branch_id' => $branchId, 'product_id' => $productId],
                ['quantity' => $product[5], 'last_updated' => $now]
            );
        }

        $customers = [
            ['C001', 'Grace Mollel', 'Mollel Mini Mart', '+255 718 111 111'],
            ['C002', 'Joseph Kweka', 'Kweka General Store', '+255 754 222 222'],
            ['C003', 'Fatuma Salim', null, '+255 765 333 333'],
            ['C004', 'Daniel Msangi', 'Msangi Corner Shop', '+255 786 444 444'],
        ];
        foreach ($customers as $index => $customer) {
            DB::table('customers')->updateOrInsert(
                ['business_id' => $businessId, 'customer_code' => $customer[0]],
                [
                    'full_name' => $customer[1],
                    'company_name' => $customer[2],
                    'phone' => $customer[3],
                    'credit_limit' => 500000,
                    'balance' => 0,
                    'status' => 'active',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]
            );
        }

        $expenseCategoryId = DB::table('expense_categories')->updateOrInsert(
            ['business_id' => $businessId, 'name' => 'Operations'],
            ['status' => 'active', 'created_at' => $now, 'updated_at' => $now]
        );
        $expenseCategoryId = DB::table('expense_categories')
            ->where('business_id', $businessId)
            ->where('name', 'Operations')
            ->value('id');

        DB::table('sale_items')->delete();
        DB::table('sales')->delete();
        DB::table('expenses')->delete();

        $saleNumber = 1;
        for ($week = 15; $week >= 0; $week--) {
            $days = 4 + (($week % 3) * 1);
            for ($day = 0; $day < $days; $day++) {
                $saleDate = now()->subWeeks($week)->subDays($day % 4)->setTime(9 + ($day % 8), 15, 0);
                $productId = 1 + (($week + $day) % 8);
                $quantity = 2 + (($week * 3 + $day) % 5);
                $product = DB::table('products')->where('id', $productId)->first();
                $subtotal = (float) $product->selling_price * $quantity;
                $saleId = DB::table('sales')->insertGetId([
                    'business_id' => $businessId,
                    'branch_id' => $branchId,
                    'customer_id' => 1 + (($week + $day) % 4),
                    'status' => 'completed',
                    'sale_date' => $saleDate,
                    'sale_number' => sprintf('SALE-%04d', $saleNumber),
                    'subtotal' => $subtotal,
                    'discount_amount' => 0,
                    'discount_percent' => 0,
                    'tax_amount' => 0,
                    'total_amount' => $subtotal,
                    'paid_amount' => $subtotal,
                    'balance' => 0,
                    'payment_status' => 'paid',
                    'payment_method' => $day % 2 === 0 ? 'cash' : 'mobile_money',
                    'created_by' => $userId,
                    'created_at' => $saleDate,
                    'updated_at' => $saleDate,
                ]);
                DB::table('sale_items')->insert([
                    'business_id' => $businessId,
                    'sale_id' => $saleId,
                    'product_id' => $productId,
                    'quantity' => $quantity,
                    'unit_cost' => $product->cost_price,
                    'unit_price' => $product->selling_price,
                    'total_price' => $subtotal,
                    'created_at' => $saleDate,
                ]);
                $saleNumber++;
            }
        }

        for ($monthOffset = 0; $monthOffset < 4; $monthOffset++) {
            $expenseDate = now()->subMonths($monthOffset)->startOfMonth()->addDays(2);
            foreach ([45000, 28000, 35000] as $index => $amount) {
                DB::table('expenses')->insert([
                    'business_id' => $businessId,
                    'branch_id' => $branchId,
                    'category_id' => $expenseCategoryId,
                    'approval_status' => 'approved',
                    'expense_date' => $expenseDate->copy()->addDays($index),
                    'amount' => $amount,
                    'description' => ['Shop rent', 'Utilities', 'Store transport'][$index],
                    'payment_method' => 'cash',
                    'approved_by' => $userId,
                    'approved_at' => $expenseDate,
                    'created_by' => $userId,
                    'created_at' => $expenseDate,
                    'updated_at' => $expenseDate,
                ]);
            }
        }

        $this->command?->info('Demo retail data seeded: 8 products, 4 customers, 3 suppliers, 12+ weeks of sales, and approved expenses.');
    }
}
