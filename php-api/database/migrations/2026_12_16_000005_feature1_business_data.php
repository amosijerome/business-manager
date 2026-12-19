<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('businesses')) {
            Schema::table('businesses', function (Blueprint $table): void {
                if (!Schema::hasColumn('businesses', 'category')) {
                    $table->string('category')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'email')) {
                    $table->string('email')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'phone')) {
                    $table->string('phone')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'address')) {
                    $table->text('address')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'city')) {
                    $table->string('city')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'country')) {
                    $table->string('country')->nullable();
                }
                if (!Schema::hasColumn('businesses', 'tax_rate')) {
                    $table->decimal('tax_rate', 6, 2)->default(0);
                }
            });
        }

        if (!Schema::hasTable('customer_payments')) {
            Schema::create('customer_payments', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->unsignedInteger('customer_id');
                $table->unsignedInteger('sale_id')->nullable();
                $table->decimal('amount', 15, 2);
                $table->string('payment_method', 30);
                $table->string('reference', 100)->nullable();
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamp('paid_at');
                $table->timestamps();
                $table->index(['business_id', 'customer_id', 'paid_at']);
            });
        }

        if (!Schema::hasTable('supplier_payments')) {
            Schema::create('supplier_payments', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->unsignedInteger('supplier_id');
                $table->unsignedInteger('purchase_order_id')->nullable();
                $table->decimal('amount', 15, 2);
                $table->string('payment_method', 30);
                $table->string('reference', 100)->nullable();
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamp('paid_at');
                $table->timestamps();
                $table->index(['business_id', 'supplier_id', 'paid_at']);
            });
        }

        if (Schema::hasTable('customers') && !Schema::hasColumn('customers', 'category')) {
            Schema::table('customers', function (Blueprint $table): void {
                $table->string('category')->nullable();
            });
        }

        if (Schema::hasTable('products') && !Schema::hasColumn('products', 'barcode')) {
            Schema::table('products', function (Blueprint $table): void {
                $table->string('barcode')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_payments');
        Schema::dropIfExists('customer_payments');
    }
};
