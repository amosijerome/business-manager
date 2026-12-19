<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('sale_items') && !Schema::hasColumn('sale_items', 'unit_cost')) {
            Schema::table('sale_items', function (Blueprint $table): void {
                $table->decimal('unit_cost', 15, 2)->nullable();
            });
        }

        if (Schema::hasTable('purchase_orders') && !Schema::hasColumn('purchase_orders', 'transport_cost')) {
            Schema::table('purchase_orders', function (Blueprint $table): void {
                $table->decimal('transport_cost', 15, 2)->default(0);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('sale_items') && Schema::hasColumn('sale_items', 'unit_cost')) {
            Schema::table('sale_items', function (Blueprint $table): void {
                $table->dropColumn('unit_cost');
            });
        }

        if (Schema::hasTable('purchase_orders') && Schema::hasColumn('purchase_orders', 'transport_cost')) {
            Schema::table('purchase_orders', function (Blueprint $table): void {
                $table->dropColumn('transport_cost');
            });
        }
    }
};
