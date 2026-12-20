<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('inventory_alerts')) {
            Schema::create('inventory_alerts', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->unsignedInteger('product_id')->nullable();
                $table->string('alert_type', 50);
                $table->string('severity', 16);
                $table->string('title', 200);
                $table->text('message');
                $table->boolean('is_resolved')->default(0);
                $table->timestamp('resolved_at')->nullable();
                $table->unsignedInteger('resolved_by')->nullable();
                $table->timestamps();
                $table->index(['business_id', 'is_resolved'], 'inventory_alerts_business_resolved_idx');
                $table->index(['business_id', 'severity'], 'inventory_alerts_business_severity_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_alerts');
    }
};