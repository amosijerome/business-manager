<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('model_versions')) {
            Schema::create('model_versions', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id')->nullable();
                $table->string('model_name', 100);
                $table->string('model_type', 50);
                $table->string('version', 50);
                $table->string('status', 20)->default('rule_based');
                $table->longText('training_metadata')->nullable();
                $table->timestamp('trained_at')->nullable();
                $table->timestamps();
                $table->unique(['business_id', 'model_name', 'version']);
            });
        }

        if (!Schema::hasTable('model_evaluations')) {
            Schema::create('model_evaluations', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedBigInteger('model_version_id');
                $table->string('metric_name', 50);
                $table->decimal('metric_value', 12, 6);
                $table->timestamp('evaluated_at');
                $table->timestamps();
                $table->index(['model_version_id', 'metric_name']);
            });
        }

        if (!Schema::hasTable('risk_predictions')) {
            Schema::create('risk_predictions', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('risk_category', 32);
                $table->string('method', 32)->default('rule_based');
                $table->unsignedBigInteger('model_version_id')->nullable();
                $table->integer('risk_score');
                $table->string('risk_level', 16);
                $table->decimal('confidence', 5, 4)->nullable();
                $table->longText('indicators');
                $table->longText('factors');
                $table->longText('recommendations');
                $table->timestamp('prediction_date');
                $table->timestamps();
                $table->index(['business_id', 'risk_category', 'prediction_date']);
            });
        }

        if (!Schema::hasTable('ai_recommendations')) {
            Schema::create('ai_recommendations', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('recommendation_type', 32);
                $table->text('recommendation');
                $table->string('source', 32)->default('rule_based');
                $table->string('status', 16)->default('open');
                $table->timestamp('generated_at');
                $table->timestamps();
                $table->index(['business_id', 'status', 'generated_at']);
            });
        }

        if (!Schema::hasTable('market_data')) {
            Schema::create('market_data', function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('product_id')->nullable();
                $table->string('source_type', 24);
                $table->string('source_name', 200)->nullable();
                $table->date('observed_at');
                $table->decimal('market_price', 15, 2)->nullable();
                $table->decimal('competitor_price', 15, 2)->nullable();
                $table->integer('demand_index')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->index(['business_id', 'product_id', 'observed_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('market_data');
        Schema::dropIfExists('ai_recommendations');
        Schema::dropIfExists('risk_predictions');
        Schema::dropIfExists('model_evaluations');
        Schema::dropIfExists('model_versions');
    }
};
