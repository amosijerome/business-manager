<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('sale_refunds')) {
            Schema::create('sale_refunds', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('sale_id');
                $table->decimal('amount', 15, 2);
                $table->string('refund_method', 30);
                $table->string('reference', 100)->nullable();
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by')->nullable();
                $table->timestamp('refunded_at');
                $table->timestamps();
                $table->index(['business_id', 'sale_id'], 'sale_refunds_business_sale_idx');
                $table->index(['business_id', 'refunded_at'], 'sale_refunds_business_time_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_refunds');
    }
};