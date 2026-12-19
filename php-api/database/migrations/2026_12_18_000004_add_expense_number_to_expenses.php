<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('expenses')) {
            return;
        }

        if (!Schema::hasColumn('expenses', 'expense_number')) {
            Schema::table('expenses', function (Blueprint $table): void {
                $table->string('expense_number', 80)->nullable();
            });
        }

        DB::table('expenses')
            ->where(function ($query): void {
                $query->whereNull('expense_number')->orWhere('expense_number', '');
            })
            ->orderBy('id')
            ->get(['id'])
            ->each(function (object $expense): void {
                DB::table('expenses')
                    ->where('id', $expense->id)
                    ->update(['expense_number' => sprintf('EXP-%06d', $expense->id)]);
            });
    }

    public function down(): void
    {
        if (Schema::hasTable('expenses') && Schema::hasColumn('expenses', 'expense_number')) {
            Schema::table('expenses', function (Blueprint $table): void {
                $table->dropColumn('expense_number');
            });
        }
    }
};
