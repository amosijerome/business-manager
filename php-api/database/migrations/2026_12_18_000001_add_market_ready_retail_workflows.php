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
                if (!Schema::hasColumn('businesses', 'opening_capital')) {
                    $table->decimal('opening_capital', 15, 2)->default(0);
                }
                if (!Schema::hasColumn('businesses', 'revenue_target')) {
                    $table->decimal('revenue_target', 15, 2)->default(0);
                }
                if (!Schema::hasColumn('businesses', 'profit_target')) {
                    $table->decimal('profit_target', 15, 2)->default(0);
                }
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table): void {
                if (!Schema::hasColumn('products', 'wholesale_price')) {
                    $table->decimal('wholesale_price', 15, 2)->nullable();
                }
                if (!Schema::hasColumn('products', 'expiry_date')) {
                    $table->date('expiry_date')->nullable();
                }
                if (!Schema::hasColumn('products', 'supplier_id')) {
                    $table->unsignedInteger('supplier_id')->nullable();
                }
                if (!Schema::hasColumn('products', 'maximum_stock')) {
                    $table->decimal('maximum_stock', 12, 3)->default(0);
                }
            });
        }

        if (!Schema::hasTable('purchase_requisitions')) {
            Schema::create('purchase_requisitions', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('requisition_number', 80);
                $table->date('required_date')->nullable();
                $table->text('notes')->nullable();
                $table->string('status', 20)->default('pending');
                $table->unsignedInteger('requested_by');
                $table->unsignedInteger('approver_id')->nullable();
                $table->timestamp('approved_at')->nullable();
                $table->timestamp('rejected_at')->nullable();
                $table->text('decision_note')->nullable();
                $table->timestamps();
                $table->unique(['business_id', 'requisition_number']);
                $table->index(['business_id', 'branch_id', 'status']);
            });
        }

        if (!Schema::hasTable('purchase_requisition_items')) {
            Schema::create('purchase_requisition_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('requisition_id');
                $table->unsignedInteger('product_id');
                $table->decimal('quantity', 12, 3);
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->index(['business_id', 'requisition_id']);
            });
        }

        if (!Schema::hasTable('supplier_quotes')) {
            Schema::create('supplier_quotes', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('requisition_id');
                $table->unsignedInteger('supplier_id');
                $table->string('quote_number', 80);
                $table->date('valid_until')->nullable();
                $table->decimal('total_amount', 15, 2)->default(0);
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->index(['business_id', 'requisition_id', 'supplier_id']);
            });
        }

        if (!Schema::hasTable('supplier_quote_items')) {
            Schema::create('supplier_quote_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('quote_id');
                $table->unsignedInteger('product_id');
                $table->decimal('quantity', 12, 3);
                $table->decimal('unit_price', 15, 2);
                $table->decimal('total_price', 15, 2);
                $table->timestamps();
                $table->index(['business_id', 'quote_id']);
            });
        }

        if (!Schema::hasTable('product_batches')) {
            Schema::create('product_batches', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('product_id');
                $table->string('batch_number', 100);
                $table->date('manufactured_date')->nullable();
                $table->date('expiry_date')->nullable();
                $table->decimal('quantity', 12, 3);
                $table->decimal('unit_cost', 15, 2)->nullable();
                $table->timestamps();
                $table->index(['business_id', 'branch_id', 'product_id', 'expiry_date']);
            });
        }

        if (!Schema::hasTable('stock_transfers')) {
            Schema::create('stock_transfers', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('from_branch_id');
                $table->unsignedInteger('to_branch_id');
                $table->string('transfer_number', 80);
                $table->string('status', 20)->default('completed');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamp('transferred_at');
                $table->timestamps();
                $table->unique(['business_id', 'transfer_number']);
                $table->index(['business_id', 'from_branch_id', 'to_branch_id']);
            });
        }

        if (!Schema::hasTable('stock_transfer_items')) {
            Schema::create('stock_transfer_items', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedBigInteger('transfer_id');
                $table->unsignedInteger('product_id');
                $table->decimal('quantity', 12, 3);
                $table->timestamps();
                $table->index(['business_id', 'transfer_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_transfer_items');
        Schema::dropIfExists('stock_transfers');
        Schema::dropIfExists('product_batches');
        Schema::dropIfExists('supplier_quote_items');
        Schema::dropIfExists('supplier_quotes');
        Schema::dropIfExists('purchase_requisition_items');
        Schema::dropIfExists('purchase_requisitions');
    }
};
