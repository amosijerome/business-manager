<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('notifications') && !Schema::hasColumn('notifications', 'business_id')) {
            Schema::table('notifications', function (Blueprint $table): void {
                $table->unsignedInteger('business_id')->nullable()->index();
            });
        }
        if (!Schema::hasTable('notifications')) {
            Schema::create('notifications', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id')->nullable();
                $table->unsignedInteger('user_id')->nullable();
                $table->string('type', 50);
                $table->string('title', 200);
                $table->text('message');
                $table->text('data')->nullable();
                $table->boolean('is_read')->default(false);
                $table->timestamps();
                $table->index(['business_id', 'user_id', 'is_read', 'created_at'], 'notifications_tenant_user_read_idx');
            });
        }

        if (!Schema::hasTable('quotations')) {
            Schema::create('quotations', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('customer_id');
                $table->string('quote_number', 80);
                $table->date('quote_date');
                $table->date('valid_until');
                $table->decimal('subtotal', 15, 2)->default(0);
                $table->decimal('discount_percent', 6, 2)->default(0);
                $table->decimal('discount_amount', 15, 2)->default(0);
                $table->decimal('tax_amount', 15, 2)->default(0);
                $table->decimal('total_amount', 15, 2)->default(0);
                $table->string('status', 20)->default('draft');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamps();
                $table->unique(['business_id', 'quote_number']);
                $table->index(['business_id', 'branch_id', 'status', 'quote_date'], 'quotations_business_branch_status_date_idx');
            });
        }

        if (!Schema::hasTable('quotation_items')) {
            Schema::create('quotation_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('quotation_id');
                $table->unsignedInteger('product_id')->nullable();
                $table->string('description', 500)->nullable();
                $table->decimal('quantity', 12, 3);
                $table->decimal('unit_price', 15, 2);
                $table->decimal('total_price', 15, 2);
                $table->timestamps();
                $table->index(['business_id', 'quotation_id']);
            });
        }

        if (!Schema::hasTable('invoices')) {
            Schema::create('invoices', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('customer_id');
                $table->string('invoice_number', 80);
                $table->date('invoice_date');
                $table->date('due_date');
                $table->decimal('subtotal', 15, 2)->default(0);
                $table->decimal('discount_amount', 15, 2)->default(0);
                $table->decimal('tax_amount', 15, 2)->default(0);
                $table->decimal('total_amount', 15, 2)->default(0);
                $table->decimal('paid_amount', 15, 2)->default(0);
                $table->decimal('balance', 15, 2)->default(0);
                $table->string('status', 20)->default('draft');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamps();
                $table->unique(['business_id', 'invoice_number']);
                $table->index(['business_id', 'branch_id', 'status', 'due_date'], 'invoices_business_branch_status_due_idx');
            });
        }

        if (!Schema::hasTable('invoice_items')) {
            Schema::create('invoice_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('invoice_id');
                $table->unsignedInteger('product_id')->nullable();
                $table->string('description', 500);
                $table->decimal('quantity', 12, 3);
                $table->decimal('unit_price', 15, 2);
                $table->decimal('total_price', 15, 2);
                $table->timestamps();
                $table->index(['business_id', 'invoice_id']);
            });
        }

        if (!Schema::hasTable('payments')) {
            Schema::create('payments', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('invoice_id')->nullable();
                $table->unsignedInteger('customer_id')->nullable();
                $table->string('payment_number', 80);
                $table->date('payment_date');
                $table->decimal('amount', 15, 2);
                $table->string('payment_method', 30);
                $table->string('reference', 100)->nullable();
                $table->string('status', 20)->default('successful');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamps();
                $table->unique(['business_id', 'payment_number']);
                $table->index(['business_id', 'branch_id', 'payment_date'], 'payments_business_branch_date_idx');
            });
        }

        if (!Schema::hasTable('sales_orders')) {
            Schema::create('sales_orders', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('customer_id');
                $table->unsignedBigInteger('quotation_id')->nullable();
                $table->string('order_number', 80);
                $table->date('order_date');
                $table->date('expected_date')->nullable();
                $table->decimal('total_amount', 15, 2)->default(0);
                $table->string('status', 20)->default('pending');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamps();
                $table->unique(['business_id', 'order_number']);
                $table->index(['business_id', 'branch_id', 'status', 'order_date'], 'sales_orders_business_branch_status_date_idx');
            });
        }

        if (!Schema::hasTable('sales_order_items')) {
            Schema::create('sales_order_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('sales_order_id');
                $table->unsignedInteger('product_id')->nullable();
                $table->string('description', 500);
                $table->decimal('quantity', 12, 3);
                $table->decimal('unit_price', 15, 2);
                $table->decimal('total_price', 15, 2);
                $table->timestamps();
                $table->index(['business_id', 'sales_order_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_order_items');
        Schema::dropIfExists('sales_orders');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('quotation_items');
        Schema::dropIfExists('quotations');
    }
};
