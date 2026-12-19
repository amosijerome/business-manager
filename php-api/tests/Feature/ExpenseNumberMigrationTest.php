<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ExpenseNumberMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_migration_adds_and_backfills_expense_numbers(): void
    {
        Schema::create('expenses', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('business_id');
        });
        DB::table('expenses')->insert([
            ['id' => 12, 'business_id' => 7],
            ['id' => 31, 'business_id' => 7],
        ]);

        $migration = require database_path('migrations/2026_12_18_000004_add_expense_number_to_expenses.php');
        $migration->up();

        $this->assertSame('EXP-000012', DB::table('expenses')->where('id', 12)->value('expense_number'));
        $this->assertSame('EXP-000031', DB::table('expenses')->where('id', 31)->value('expense_number'));
    }
}
