<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\RetailApiController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class BusinessProfileConfigurationTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_configuration_is_saved_and_partial_updates_preserve_existing_values(): void
    {
        Schema::create('businesses', function (Blueprint $table): void {
            $table->increments('id');
            $table->string('name');
            $table->string('category')->nullable();
            $table->string('email')->nullable();
            $table->string('phone')->nullable();
            $table->string('address')->nullable();
            $table->string('city')->nullable();
            $table->string('country')->nullable();
            $table->string('currency')->nullable();
            $table->decimal('tax_rate', 6, 2)->default(0);
            $table->decimal('opening_capital', 15, 2)->default(0);
            $table->decimal('revenue_target', 15, 2)->default(0);
            $table->decimal('profit_target', 15, 2)->default(0);
            $table->string('status')->default('active');
        });
        DB::table('businesses')->insert(['id' => 17, 'name' => 'Original', 'currency' => 'TZS']);

        $migration = require database_path('migrations/2026_12_18_000003_extend_business_profile_configuration.php');
        $migration->up();
        $this->assertTrue(Schema::hasColumns('businesses', [
            'registration_number',
            'business_type',
            'opening_date',
            'timezone',
            'week_starts_on',
            'default_payment_method',
            'financial_year_start_month',
        ]));

        $user = (object) ['business_id' => 17];
        $controller = new RetailApiController();
        $request = Request::create('/api/business/profile', 'PUT', [
            'name' => 'Northstar Retail',
            'currency' => 'kes',
            'registrationNumber' => 'REG-1001',
            'businessType' => 'Limited liability company',
            'openingDate' => '2020-05-10',
            'timezone' => 'Africa/Nairobi',
            'weekStartsOn' => 'sunday',
            'defaultPaymentMethod' => 'mobile_money',
            'financialYearStartMonth' => 4,
            'openingCapital' => 250000,
        ]);
        $request->attributes->set('retail_user', $user);
        $response = $controller->updateBusinessProfile($request)->getData(true);

        $this->assertTrue($response['success']);
        $this->assertSame('KES', $response['data']['currency']);
        $this->assertSame('REG-1001', $response['data']['registrationNumber']);
        $this->assertSame('Africa/Nairobi', $response['data']['timezone']);
        $this->assertSame(4, $response['data']['financialYearStartMonth']);

        $partialRequest = Request::create('/api/business/profile', 'PUT', [
            'name' => 'Northstar Stores',
            'currency' => 'KES',
        ]);
        $partialRequest->attributes->set('retail_user', $user);
        $controller->updateBusinessProfile($partialRequest);

        $business = DB::table('businesses')->where('id', 17)->first();
        $this->assertSame('Northstar Stores', $business->name);
        $this->assertSame('REG-1001', $business->registration_number);
        $this->assertSame(250000.0, (float) $business->opening_capital);
    }
}
