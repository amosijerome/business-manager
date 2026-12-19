<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('businesses')) {
            return;
        }

        Schema::table('businesses', function (Blueprint $table): void {
            if (!Schema::hasColumn('businesses', 'registration_number')) {
                $table->string('registration_number', 100)->nullable();
            }
            if (!Schema::hasColumn('businesses', 'business_type')) {
                $table->string('business_type', 80)->nullable();
            }
            if (!Schema::hasColumn('businesses', 'opening_date')) {
                $table->date('opening_date')->nullable();
            }
            if (!Schema::hasColumn('businesses', 'timezone')) {
                $table->string('timezone', 64)->default('Africa/Dar_es_Salaam');
            }
            if (!Schema::hasColumn('businesses', 'week_starts_on')) {
                $table->string('week_starts_on', 10)->default('monday');
            }
            if (!Schema::hasColumn('businesses', 'default_payment_method')) {
                $table->string('default_payment_method', 30)->default('cash');
            }
            if (!Schema::hasColumn('businesses', 'financial_year_start_month')) {
                $table->unsignedTinyInteger('financial_year_start_month')->default(1);
            }
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('businesses')) {
            return;
        }

        Schema::table('businesses', function (Blueprint $table): void {
            foreach ([
                'financial_year_start_month',
                'default_payment_method',
                'week_starts_on',
                'timezone',
                'opening_date',
                'business_type',
                'registration_number',
            ] as $column) {
                if (Schema::hasColumn('businesses', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
