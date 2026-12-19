<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use RuntimeException;

class SetupRetailDemo extends Command
{
    protected $signature = 'retail:demo-setup';

    protected $description = 'Create the local SQLite demo account and retail dashboard schema';

    public function handle(): int
    {
        if (!$this->laravel->environment('local') || DB::connection()->getDriverName() !== 'sqlite') {
            $this->error('Demo setup is restricted to the local SQLite environment.');

            return self::FAILURE;
        }

        $this->createBaseTables();
        $this->seedDemoAccount();

        $this->info('Local retail demo is ready. Sign in with admin@demo.com / Password123!.');

        return self::SUCCESS;
    }

    private function createBaseTables(): void
    {
        $tables = [
            'businesses' => function (Blueprint $table): void {
                $table->increments('id');
                $table->string('name');
                $table->string('status');
                $table->string('currency')->nullable();
            },
            'branches' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('name');
                $table->string('code');
                $table->string('status');
            },
            'users' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('username');
                $table->string('email')->unique();
                $table->string('password_hash');
                $table->string('full_name');
                $table->string('phone')->nullable();
                $table->string('status');
                $table->timestamp('last_login')->nullable();
                $table->timestamps();
            },
            'roles' => function (Blueprint $table): void {
                $table->increments('id');
                $table->string('name');
                $table->string('description')->nullable();
            },
            'permissions' => function (Blueprint $table): void {
                $table->increments('id');
                $table->string('module');
                $table->string('action');
            },
            'user_roles' => function (Blueprint $table): void {
                $table->unsignedInteger('user_id');
                $table->unsignedInteger('role_id');
            },
            'role_permissions' => function (Blueprint $table): void {
                $table->unsignedInteger('role_id');
                $table->unsignedInteger('permission_id');
            },
            'categories' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('name');
                $table->string('status')->default('active');
            },
            'products' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('status');
                $table->string('name');
                $table->string('product_code')->nullable();
                $table->string('sku')->nullable();
                $table->text('description')->nullable();
                $table->unsignedInteger('category_id')->nullable();
                $table->string('unit')->default('piece');
                $table->decimal('cost_price', 15, 2)->default(0);
                $table->decimal('selling_price', 15, 2)->default(0);
                $table->decimal('tax_rate', 6, 2)->default(0);
                $table->unsignedInteger('reorder_level')->default(1);
                $table->unsignedInteger('current_stock')->default(0);
                $table->unsignedInteger('supplier_id')->nullable();
                $table->string('image')->nullable();
                $table->timestamps();
            },
            'inventory' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('product_id');
                $table->unsignedInteger('quantity')->default(0);
                $table->timestamp('last_updated')->nullable();
            },
            'stock_movements' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->unsignedInteger('product_id');
                $table->string('movement_type');
                $table->unsignedInteger('quantity');
                $table->unsignedInteger('previous_stock');
                $table->unsignedInteger('new_stock');
                $table->string('reference_type');
                $table->unsignedInteger('reference_id')->nullable();
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->dateTime('created_at');
            },
            'sales' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->string('status');
                $table->dateTime('sale_date');
                $table->decimal('subtotal', 15, 2)->default(0);
                $table->decimal('discount_amount', 15, 2)->default(0);
            },
            'sale_items' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('sale_id');
                $table->unsignedInteger('product_id');
                $table->unsignedInteger('quantity');
                $table->decimal('unit_cost', 15, 2)->nullable();
                $table->decimal('total_price', 15, 2)->default(0);
            },
            'expenses' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id')->nullable();
                $table->string('approval_status');
                $table->date('expense_date');
                $table->decimal('amount', 15, 2)->default(0);
            },
        ];

        foreach ($tables as $name => $definition) {
            if (!Schema::hasTable($name)) {
                Schema::create($name, $definition);
            }
        }

        if (!Schema::hasColumn('categories', 'status')) {
            Schema::table('categories', function (Blueprint $table): void {
                $table->string('status')->default('active');
            });
        }
        $productColumns = [
            'product_code' => fn (Blueprint $table) => $table->string('product_code')->nullable(),
            'description' => fn (Blueprint $table) => $table->text('description')->nullable(),
            'tax_rate' => fn (Blueprint $table) => $table->decimal('tax_rate', 6, 2)->default(0),
            'supplier_id' => fn (Blueprint $table) => $table->unsignedInteger('supplier_id')->nullable(),
            'image' => fn (Blueprint $table) => $table->string('image')->nullable(),
            'created_at' => fn (Blueprint $table) => $table->timestamp('created_at')->nullable(),
            'updated_at' => fn (Blueprint $table) => $table->timestamp('updated_at')->nullable(),
        ];
        foreach ($productColumns as $column => $definition) {
            if (!Schema::hasColumn('products', $column)) {
                Schema::table('products', $definition);
            }
        }

        foreach (['business_risk_events', 'business_risk_event_history'] as $name) {
            if (!Schema::hasTable($name)) {
                throw new RuntimeException("Run database migrations before demo setup; missing {$name}.");
            }
        }

        $missingTables = [
            'customers' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('customer_code')->nullable();
                $table->string('full_name');
                $table->string('company_name')->nullable();
                $table->string('email')->nullable();
                $table->string('phone')->nullable();
                $table->text('address')->nullable();
                $table->string('city')->nullable();
                $table->decimal('credit_limit', 15, 2)->default(0);
                $table->decimal('balance', 15, 2)->default(0);
                $table->string('status')->default('active');
                $table->timestamps();
            },
            'suppliers' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('supplier_code')->nullable();
                $table->string('name');
                $table->string('contact_person')->nullable();
                $table->string('email')->nullable();
                $table->string('phone')->nullable();
                $table->text('address')->nullable();
                $table->string('city')->nullable();
                $table->string('country')->nullable();
                $table->decimal('balance', 15, 2)->default(0);
                $table->string('status')->default('active');
                $table->timestamps();
            },
            'expense_categories' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->string('name');
                $table->text('description')->nullable();
                $table->string('status')->default('active');
                $table->timestamps();
            },
            'purchase_orders' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id');
                $table->unsignedInteger('branch_id');
                $table->string('po_number');
                $table->unsignedInteger('supplier_id');
                $table->date('order_date');
                $table->date('expected_date')->nullable();
                $table->decimal('total_amount', 15, 2)->default(0);
                $table->decimal('transport_cost', 15, 2)->default(0);
                $table->string('status')->default('draft');
                $table->text('notes')->nullable();
                $table->unsignedInteger('created_by');
                $table->timestamps();
            },
            'purchase_order_items' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('business_id')->nullable();
                $table->unsignedInteger('purchase_order_id');
                $table->unsignedInteger('product_id');
                $table->integer('quantity');
                $table->decimal('unit_price', 15, 2)->default(0);
                $table->decimal('total_price', 15, 2)->default(0);
                $table->integer('received_qty')->default(0);
                $table->timestamp('created_at')->nullable();
            },
            'notifications' => function (Blueprint $table): void {
                $table->increments('id');
                $table->unsignedInteger('user_id')->nullable();
                $table->string('type');
                $table->string('title');
                $table->text('message');
                $table->text('data')->nullable();
                $table->boolean('is_read')->default(false);
                $table->timestamp('created_at')->nullable();
            },
        ];
        foreach ($missingTables as $name => $definition) {
            if (!Schema::hasTable($name)) {
                Schema::create($name, $definition);
            }
        }

        $tableColumns = [
            'sales' => [
                'sale_number' => fn (Blueprint $table) => $table->string('sale_number')->nullable(),
                'customer_id' => fn (Blueprint $table) => $table->unsignedInteger('customer_id')->nullable(),
                'discount_percent' => fn (Blueprint $table) => $table->decimal('discount_percent', 6, 2)->default(0),
                'tax_amount' => fn (Blueprint $table) => $table->decimal('tax_amount', 15, 2)->default(0),
                'total_amount' => fn (Blueprint $table) => $table->decimal('total_amount', 15, 2)->default(0),
                'paid_amount' => fn (Blueprint $table) => $table->decimal('paid_amount', 15, 2)->default(0),
                'balance' => fn (Blueprint $table) => $table->decimal('balance', 15, 2)->default(0),
                'payment_status' => fn (Blueprint $table) => $table->string('payment_status')->default('paid'),
                'payment_method' => fn (Blueprint $table) => $table->string('payment_method')->default('cash'),
                'notes' => fn (Blueprint $table) => $table->text('notes')->nullable(),
                'created_by' => fn (Blueprint $table) => $table->unsignedInteger('created_by')->nullable(),
                'created_at' => fn (Blueprint $table) => $table->timestamp('created_at')->nullable(),
                'updated_at' => fn (Blueprint $table) => $table->timestamp('updated_at')->nullable(),
            ],
            'sale_items' => [
                'unit_price' => fn (Blueprint $table) => $table->decimal('unit_price', 15, 2)->default(0),
                'created_at' => fn (Blueprint $table) => $table->timestamp('created_at')->nullable(),
            ],
            'expenses' => [
                'category_id' => fn (Blueprint $table) => $table->unsignedInteger('category_id')->nullable(),
                'description' => fn (Blueprint $table) => $table->text('description')->nullable(),
                'payment_method' => fn (Blueprint $table) => $table->string('payment_method')->default('cash'),
                'receipt' => fn (Blueprint $table) => $table->string('receipt')->nullable(),
                'notes' => fn (Blueprint $table) => $table->text('notes')->nullable(),
                'approved_by' => fn (Blueprint $table) => $table->unsignedInteger('approved_by')->nullable(),
                'approved_at' => fn (Blueprint $table) => $table->timestamp('approved_at')->nullable(),
                'created_by' => fn (Blueprint $table) => $table->unsignedInteger('created_by')->nullable(),
                'created_at' => fn (Blueprint $table) => $table->timestamp('created_at')->nullable(),
                'updated_at' => fn (Blueprint $table) => $table->timestamp('updated_at')->nullable(),
            ],
        ];
        foreach ($tableColumns as $tableName => $columns) {
            foreach ($columns as $column => $definition) {
                if (Schema::hasTable($tableName) && !Schema::hasColumn($tableName, $column)) {
                    Schema::table($tableName, $definition);
                }
            }
        }
    }

    private function seedDemoAccount(): void
    {
        DB::table('businesses')->updateOrInsert(['id' => 1], [
            'name' => 'Demo Retail',
            'status' => 'active',
            'currency' => 'TZS',
        ]);
        DB::table('branches')->updateOrInsert(['id' => 1], [
            'business_id' => 1,
            'name' => 'Main Branch',
            'code' => 'MAIN',
            'status' => 'active',
        ]);
        DB::table('users')->updateOrInsert(['email' => 'admin@demo.com'], [
            'id' => 1,
            'business_id' => 1,
            'branch_id' => 1,
            'username' => 'admin',
            'password_hash' => Hash::make('Password123!'),
            'full_name' => 'System Administrator',
            'phone' => '+1234567890',
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('roles')->updateOrInsert(['id' => 1], [
            'name' => 'Demo Administrator',
            'description' => 'Local demo access',
        ]);
        DB::table('user_roles')->updateOrInsert(['user_id' => 1, 'role_id' => 1]);

        foreach ([
            ['module' => 'reports', 'action' => 'view'],
            ['module' => 'products', 'action' => 'view'],
            ['module' => 'products', 'action' => 'create'],
            ['module' => 'products', 'action' => 'update'],
            ['module' => 'products', 'action' => 'delete'],
            ['module' => 'inventory', 'action' => 'view'],
            ['module' => 'inventory', 'action' => 'update'],
            ['module' => 'sales', 'action' => 'view'],
            ['module' => 'sales', 'action' => 'create'],
            ['module' => 'sales', 'action' => 'update'],
            ['module' => 'customers', 'action' => 'view'],
            ['module' => 'invoices', 'action' => 'view'],
            ['module' => 'invoices', 'action' => 'create'],
            ['module' => 'invoices', 'action' => 'update'],
            ['module' => 'invoices', 'action' => 'delete'],
            ['module' => 'payments', 'action' => 'view'],
            ['module' => 'payments', 'action' => 'create'],
            ['module' => 'purchase', 'action' => 'read'],
            ['module' => 'purchase', 'action' => 'create'],
            ['module' => 'purchase', 'action' => 'update'],
            ['module' => 'purchase', 'action' => 'receive'],
            ['module' => 'expenses', 'action' => 'view'],
            ['module' => 'expenses', 'action' => 'create'],
            ['module' => 'expenses', 'action' => 'update'],
            ['module' => 'expenses', 'action' => 'approve'],
            ['module' => 'expenses', 'action' => 'delete'],
        ] as $permission) {
            $permissionId = DB::table('permissions')->where($permission)->value('id');
            if (!$permissionId) {
                $permissionId = DB::table('permissions')->insertGetId($permission);
            }
            DB::table('role_permissions')->updateOrInsert([
                'role_id' => 1,
                'permission_id' => $permissionId,
            ]);
        }
    }
}
