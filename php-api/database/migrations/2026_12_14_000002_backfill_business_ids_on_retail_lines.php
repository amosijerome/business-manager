<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('sale_items') && Schema::hasTable('sales')) {
            if (!Schema::hasColumn('sale_items', 'business_id')) {
                Schema::table('sale_items', function (Blueprint $table): void {
                    $table->unsignedInteger('business_id')->default(0);
                    $table->index(['business_id', 'sale_id'], 'sale_items_business_sale_idx');
                });
            }
            if (DB::connection()->getDriverName() === 'mysql') {
                DB::statement(
                    'UPDATE sale_items AS item ' .
                    'INNER JOIN sales AS sale ON sale.id = item.sale_id ' .
                    'SET item.business_id = sale.business_id'
                );
            } else {
                DB::table('sale_items')->orderBy('id')->chunkById(500, function ($items): void {
                    foreach ($items as $item) {
                        $businessId = DB::table('sales')->where('id', $item->sale_id)->value('business_id');
                        if ($businessId !== null) {
                            DB::table('sale_items')->where('id', $item->id)->update(['business_id' => $businessId]);
                        }
                    }
                });
            }
            $hasUnassignedSaleItems = DB::table('sale_items as item')
                ->leftJoin('sales as sale', 'sale.id', '=', 'item.sale_id')
                ->whereNull('sale.id')
                ->orWhereColumn('item.business_id', '<>', 'sale.business_id')
                ->exists();
            if ($hasUnassignedSaleItems) {
                throw new \RuntimeException('Cannot assign every sale item to its owning business.');
            }
        }

        if (!Schema::hasTable('purchase_order_items') || !Schema::hasTable('purchase_orders')) {
            return;
        }
        if (!Schema::hasColumn('purchase_order_items', 'business_id')) {
            Schema::table('purchase_order_items', function (Blueprint $table): void {
                $table->unsignedInteger('business_id')->default(0);
                $table->index(['business_id', 'purchase_order_id'], 'purchase_order_items_business_order_idx');
            });
        }

        if (DB::connection()->getDriverName() === 'mysql') {
            DB::statement(
                'UPDATE purchase_order_items AS item ' .
                'INNER JOIN purchase_orders AS purchase_order ON purchase_order.id = item.purchase_order_id ' .
                'SET item.business_id = purchase_order.business_id'
            );
        } else {
            DB::table('purchase_order_items')->orderBy('id')->chunkById(500, function ($items): void {
                foreach ($items as $item) {
                    $businessId = DB::table('purchase_orders')
                        ->where('id', $item->purchase_order_id)
                        ->value('business_id');
                    if ($businessId !== null) {
                        DB::table('purchase_order_items')->where('id', $item->id)->update(['business_id' => $businessId]);
                    }
                }
            });
        }
        $hasUnassignedPurchaseItems = DB::table('purchase_order_items as item')
            ->leftJoin('purchase_orders as purchase_order', 'purchase_order.id', '=', 'item.purchase_order_id')
            ->whereNull('purchase_order.id')
            ->orWhereColumn('item.business_id', '<>', 'purchase_order.business_id')
            ->exists();
        if ($hasUnassignedPurchaseItems) {
            throw new \RuntimeException('Cannot assign every purchase order item to its owning business.');
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('sale_items') && Schema::hasColumn('sale_items', 'business_id')) {
            Schema::table('sale_items', function (Blueprint $table): void {
                $table->dropColumn('business_id');
            });
        }

        if (Schema::hasTable('purchase_order_items') && Schema::hasColumn('purchase_order_items', 'business_id')) {
            Schema::table('purchase_order_items', function (Blueprint $table): void {
                $table->dropColumn('business_id');
            });
        }
    }
};
