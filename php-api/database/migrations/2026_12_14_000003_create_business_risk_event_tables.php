<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('business_risk_events')) {
            Schema::create('business_risk_events', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('risk_code', 64);
                $table->string('subject_type', 32);
                $table->unsignedInteger('subject_id')->nullable();
                $table->string('severity', 16);
                $table->text('description');
                $table->longText('evidence');
                $table->decimal('financial_impact', 15, 2)->nullable();
                $table->text('recommended_action');
                $table->string('status', 16)->default('open');
                $table->timestamp('detected_at');
                $table->timestamp('last_seen_at');
                $table->timestamp('resolved_at')->nullable();
                $table->unsignedInteger('created_by')->nullable();
                $table->timestamps();
                $table->index(['business_id', 'status', 'last_seen_at'], 'risk_events_business_status_seen_idx');
                $table->index(['business_id', 'subject_type', 'subject_id'], 'risk_events_business_subject_idx');
            });
        }

        if (!Schema::hasTable('business_risk_event_history')) {
            Schema::create('business_risk_event_history', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedBigInteger('risk_event_id');
                $table->string('status', 16);
                $table->text('note')->nullable();
                $table->unsignedInteger('changed_by')->nullable();
                $table->timestamp('created_at');
                $table->index(['risk_event_id', 'created_at'], 'risk_event_history_event_created_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('business_risk_event_history');
        Schema::dropIfExists('business_risk_events');
    }
};
