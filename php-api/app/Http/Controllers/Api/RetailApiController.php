<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\RetailBusinessAssistant;
use App\Services\RetailCreditAndSupplierAnalyzer;
use App\Services\RetailRiskAnalyzer;
use App\Services\RetailRiskEventRecorder;
use App\Services\RetailSalesForecaster;
use App\Services\RetailRiskScorer;
use App\Services\RetailProductPerformanceAnalyzer;
use App\Services\RetailProductClassifier;
use App\Services\RetailRiskAssessmentEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class RetailApiController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Retail API is healthy',
            'timestamp' => now()->toISOString(),
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);
        $user = DB::table('users')->where('email', $validated['email'])->first();

        $businessIsActive = $user && DB::table('businesses')
            ->where('id', $user->business_id)
            ->where('status', 'active')
            ->exists();
        if (!$user || !$businessIsActive || $user->status !== 'active' || !Hash::check($validated['password'], $user->password_hash)) {
            return response()->json(['success' => false, 'message' => 'Invalid email or password'], 401);
        }
        if (Schema::hasColumn('users', 'email_verified_at') && empty($user->email_verified_at)) {
            return response()->json([
                'success' => false,
                'message' => 'Verify your email address before signing in.',
                'code' => 'EMAIL_NOT_VERIFIED',
            ], 403);
        }

        $tokens = DB::transaction(fn () => $this->issueTokenPair((int) $user->id));
        DB::table('users')->where('id', $user->id)->update(['last_login' => now(), 'updated_at' => now()]);
        if (Schema::hasTable('audit_logs')) {
            DB::table('audit_logs')->insert([
                'business_id' => $user->business_id,
                'user_id' => $user->id,
                'action' => 'login',
                'entity_type' => 'user',
                'entity_id' => $user->id,
                'details' => json_encode(['result' => 'success'], JSON_THROW_ON_ERROR),
                'ip_address' => $request->ip(),
                'user_agent' => substr((string) $request->userAgent(), 0, 500),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Login successful',
            'data' => [
                'user' => $this->userPayload($user),
                'tokens' => $tokens,
            ],
        ]);
    }

    public function registerBusinessOwner(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'businessName' => ['required', 'string', 'min:2', 'max:200'],
            'fullName' => ['required', 'string', 'min:2', 'max:200'],
            'email' => ['required', 'email', 'max:200'],
            'password' => ['required', 'string', 'min:12', 'regex:/[A-Z]/', 'regex:/[a-z]/', 'regex:/[0-9]/'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:50'],
            'city' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);
        $email = Str::lower(trim($validated['email']));
        if (DB::table('users')->whereRaw('LOWER(email) = ?', [$email])->exists()) {
            return response()->json(['success' => false, 'message' => 'An account already exists for this email address'], 409);
        }

        $result = DB::transaction(function () use ($validated, $email): array {
            $businessId = DB::table('businesses')->insertGetId([
                'name' => trim($validated['businessName']),
                'status' => 'active',
                'currency' => 'TZS',
                'city' => $validated['city'] ?? null,
                'phone' => $validated['phone'] ?? null,
            ]);
            $branchId = DB::table('branches')->insertGetId([
                'business_id' => $businessId,
                'name' => 'Main Branch',
                'code' => 'MAIN',
                'status' => 'active',
            ]);
            $roleId = DB::table('roles')->where('name', 'Business Administrator')->value('id');
            if (!$roleId) {
                $roleId = DB::table('roles')->insertGetId([
                    'name' => 'Business Administrator',
                    'description' => 'Full access for the registered business owner',
                ]);
                foreach (DB::table('permissions')->get(['id']) as $permission) {
                    DB::table('role_permissions')->insert([
                        'role_id' => $roleId,
                        'permission_id' => $permission->id,
                    ]);
                }
            }
            $userId = DB::table('users')->insertGetId([
                'business_id' => $businessId,
                'branch_id' => $branchId,
                'username' => Str::slug(Str::before($email, '@')),
                'email' => $email,
                'password_hash' => Hash::make($validated['password']),
                'full_name' => trim($validated['fullName']),
                'phone' => $validated['phone'] ?? null,
                'status' => 'active',
                'email_verified_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('user_roles')->insert(['user_id' => $userId, 'role_id' => $roleId]);

            $plainToken = Str::random(64);
            DB::table('email_verification_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token_hash' => hash('sha256', $plainToken),
                    'expires_at' => now()->addHours(24),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );
            return ['userId' => $userId, 'email' => $email, 'plainToken' => $plainToken];
        });

        $this->sendVerificationEmail($result['email'], $result['plainToken']);
        return $this->success([
            'verificationRequired' => true,
            'email' => $result['email'],
        ], 'Account created. Check your email to verify the account.', 201);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $validated = $request->validate(['token' => ['required', 'string', 'size:64']]);
        $tokenHash = hash('sha256', $validated['token']);
        $record = DB::table('email_verification_tokens')
            ->where('token_hash', $tokenHash)
            ->where('expires_at', '>', now())
            ->first();
        if (!$record) {
            return response()->json(['success' => false, 'message' => 'This verification link is invalid or expired'], 400);
        }
        $updated = DB::table('users')->whereRaw('LOWER(email) = ?', [Str::lower($record->email)])
            ->update(['email_verified_at' => now(), 'status' => 'active', 'updated_at' => now()]);
        DB::table('email_verification_tokens')->where('email', $record->email)->delete();
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'The account for this verification link could not be found'], 404);
        }
        return $this->success(['verified' => true], 'Email address verified. You can now sign in.');
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $validated = $request->validate(['email' => ['required', 'email', 'max:200']]);
        $email = Str::lower(trim($validated['email']));
        $user = DB::table('users')->whereRaw('LOWER(email) = ?', [$email])->first();
        if ($user && empty($user->email_verified_at)) {
            $plainToken = Str::random(64);
            DB::table('email_verification_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token_hash' => hash('sha256', $plainToken),
                    'expires_at' => now()->addHours(24),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );
            $this->sendVerificationEmail($email, $plainToken);
        }
        return $this->success(null, 'If an unverified account exists for this email, a verification link has been sent.');
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate(['email' => ['required', 'email', 'max:200']]);
        $email = Str::lower(trim($validated['email']));
        $user = DB::table('users')->whereRaw('LOWER(email) = ?', [$email])->where('status', 'active')->first();
        if ($user) {
            $plainToken = Str::random(64);
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token_hash' => hash('sha256', $plainToken),
                    'expires_at' => now()->addHour(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]
            );
            $this->sendPasswordResetEmail($email, $plainToken);
        }
        return $this->success(null, 'If an account exists for this email, password reset instructions have been sent.');
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string', 'size:64'],
            'password' => ['required', 'string', 'min:12', 'regex:/[A-Z]/', 'regex:/[a-z]/', 'regex:/[0-9]/'],
        ]);
        $tokenHash = hash('sha256', $validated['token']);
        $record = DB::table('password_reset_tokens')
            ->where('token_hash', $tokenHash)
            ->where('expires_at', '>', now())
            ->first();
        if (!$record) {
            return response()->json(['success' => false, 'message' => 'This reset link is invalid or expired'], 400);
        }
        $user = DB::table('users')->whereRaw('LOWER(email) = ?', [Str::lower($record->email)])->first();
        if (!$user) {
            DB::table('password_reset_tokens')->where('email', $record->email)->delete();
            return response()->json(['success' => false, 'message' => 'The account for this reset link could not be found'], 404);
        }
        DB::transaction(function () use ($user, $validated, $record): void {
            DB::table('users')->where('id', $user->id)->update([
                'password_hash' => Hash::make($validated['password']),
                'updated_at' => now(),
            ]);
            DB::table('password_reset_tokens')->where('email', $record->email)->delete();
            DB::table('api_access_tokens')->where('user_id', $user->id)->delete();
        });
        return $this->success(['passwordReset' => true], 'Password reset successfully. All existing sessions were signed out.');
    }

    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'oldPassword' => ['required', 'string'],
            'newPassword' => ['required', 'string', 'min:12', 'regex:/[A-Z]/', 'regex:/[a-z]/', 'regex:/[0-9]/'],
        ]);
        $user = $this->user($request);
        if (!Hash::check($validated['oldPassword'], $user->password_hash)) {
            return response()->json(['success' => false, 'message' => 'The current password is incorrect'], 422);
        }
        DB::transaction(function () use ($user, $validated): void {
            DB::table('users')->where('id', $user->id)->update([
                'password_hash' => Hash::make($validated['newPassword']),
                'updated_at' => now(),
            ]);
            DB::table('api_access_tokens')->where('user_id', $user->id)->delete();
        });
        return $this->success(['passwordChanged' => true], 'Password changed. Please sign in again.');
    }

    public function refresh(Request $request): JsonResponse
    {
        $validated = $request->validate(['refreshToken' => ['required', 'string']]);
        $tokenHash = hash('sha256', $validated['refreshToken']);
        $token = DB::table('api_access_tokens')
            ->where('token_hash', $tokenHash)
            ->where('token_type', 'refresh')
            ->where('expires_at', '>', now())
            ->first();

        if (!$token) {
            return response()->json(['success' => false, 'message' => 'Invalid or expired refresh token'], 401);
        }
        $activeUser = DB::table('users')
            ->join('businesses', 'businesses.id', '=', 'users.business_id')
            ->where('users.id', $token->user_id)
            ->where('users.status', 'active')
            ->where('businesses.status', 'active')
            ->exists();
        if (!$activeUser) {
            return response()->json(['success' => false, 'message' => 'This account is not active'], 401);
        }

        $tokens = DB::transaction(function () use ($token, $tokenHash): array {
            DB::table('api_access_tokens')->where('token_hash', $tokenHash)->delete();
            return $this->issueTokenPair((int) $token->user_id);
        });

        return response()->json(['success' => true, 'message' => 'Token refreshed', 'data' => ['tokens' => $tokens]]);
    }

    public function me(Request $request): JsonResponse
    {
        return $this->success($this->userPayload($this->user($request)));
    }

    public function logout(Request $request): JsonResponse
    {
        DB::table('api_access_tokens')
            ->where('user_id', $this->user($request)->id)
            ->delete();

        return $this->success(null, 'Logout successful');
    }

    public function categories(Request $request): JsonResponse
    {
        $rows = DB::table('categories')
            ->where('business_id', $this->user($request)->business_id)
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'status']);

        return $this->success(['data' => $rows]);
    }

    public function createCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);
        $user = $this->user($request);
        if (DB::table('categories')->where('business_id', $user->business_id)->whereRaw('LOWER(name) = ?', [strtolower(trim($data['name']))])->exists()) {
            return response()->json(['success' => false, 'message' => 'Category name already exists'], 422);
        }
        $now = now();
        $id = DB::table('categories')->insertGetId([
            'business_id' => $user->business_id,
            'name' => trim($data['name']),
            'status' => $data['status'] ?? 'active',
        ]);
        $category = DB::table('categories')->where('id', $id)->first();
        return $this->success((array) $category, 'Category created', 201);
    }

    public function updateCategory(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);
        $user = $this->user($request);
        $category = DB::table('categories')->where('id', $id)->where('business_id', $user->business_id)->first();
        if (!$category) {
            return response()->json(['success' => false, 'message' => 'Category not found'], 404);
        }
        if (DB::table('categories')->where('business_id', $user->business_id)->where('id', '!=', $id)->whereRaw('LOWER(name) = ?', [strtolower(trim($data['name']))])->exists()) {
            return response()->json(['success' => false, 'message' => 'Category name already exists'], 422);
        }
        DB::table('categories')->where('id', $id)->update([
            'name' => trim($data['name']),
            'status' => $data['status'] ?? $category->status,
        ]);
        return $this->success((array) DB::table('categories')->where('id', $id)->first(), 'Category updated');
    }

    public function archiveCategory(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = DB::table('categories')->where('id', $id)->where('business_id', $user->business_id)->update(['status' => 'inactive']);
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'Category not found'], 404);
        }
        return $this->success(null, 'Category archived');
    }

    public function customers(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 10;
        $query = DB::table('customers')
            ->where('business_id', $user->business_id)
            ->where('status', 'active');
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('full_name', 'like', $search)
                    ->orWhere('company_name', 'like', $search)
                    ->orWhere('phone', 'like', $search);
            });
        }
        $total = (clone $query)->count();
        $customers = $query->orderBy('full_name')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get(['id', 'business_id', 'customer_code', 'full_name', 'company_name', 'email', 'phone', 'address', 'city', 'credit_limit', 'balance', 'status', 'created_at', 'updated_at'])
            ->map(fn ($customer) => [
                'id' => (int) $customer->id,
                'businessId' => (int) $customer->business_id,
                'customerCode' => $customer->customer_code,
                'fullName' => $customer->full_name,
                'companyName' => $customer->company_name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'address' => $customer->address,
                'city' => $customer->city,
                'creditLimit' => (float) $customer->credit_limit,
                'balance' => (float) $customer->balance,
                'status' => $customer->status,
                'createdAt' => $customer->created_at,
                'updatedAt' => $customer->updated_at,
            ]);

        return response()->json([
            'success' => true,
            'message' => 'Customers retrieved',
            'data' => ['data' => $customers, 'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)]],
        ]);
    }

    public function customer(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $customer = DB::table('customers')->where('business_id', $user->business_id)->where('id', $id)->first();
        if (!$customer) {
            return response()->json(['success' => false, 'message' => 'Customer not found'], 404);
        }
        return $this->success([
            'id' => (int) $customer->id,
            'businessId' => (int) $customer->business_id,
            'customerCode' => $customer->customer_code,
            'fullName' => $customer->full_name,
            'companyName' => $customer->company_name,
            'email' => $customer->email,
            'phone' => $customer->phone,
            'address' => $customer->address,
            'city' => $customer->city,
            'category' => $customer->category ?? null,
            'creditLimit' => (float) $customer->credit_limit,
            'balance' => (float) $customer->balance,
            'status' => $customer->status,
            'createdAt' => $customer->created_at,
            'updatedAt' => $customer->updated_at,
        ]);
    }

    public function createCustomer(Request $request): JsonResponse
    {
        $data = $this->validateCustomer($request);
        $user = $this->user($request);
        if (DB::table('customers')->where('business_id', $user->business_id)->where('customer_code', $data['customerCode'])->exists()) {
            return response()->json(['success' => false, 'message' => 'Customer code already exists'], 422);
        }
        $now = now();
        $id = DB::table('customers')->insertGetId([
            'business_id' => $user->business_id,
            'customer_code' => $data['customerCode'],
            'full_name' => $data['fullName'],
            'company_name' => $data['companyName'] ?: null,
            'email' => $data['email'] ?: null,
            'phone' => $data['phone'] ?: null,
            'address' => $data['address'] ?: null,
            'city' => $data['city'] ?: null,
            'category' => $data['category'] ?: null,
            'credit_limit' => $data['creditLimit'],
            'balance' => 0,
            'status' => $data['status'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        return $this->customer($request, $id);
    }

    public function updateCustomer(Request $request, int $id): JsonResponse
    {
        $data = $this->validateCustomer($request);
        $user = $this->user($request);
        $exists = DB::table('customers')->where('id', $id)->where('business_id', $user->business_id)->exists();
        if (!$exists) {
            return response()->json(['success' => false, 'message' => 'Customer not found'], 404);
        }
        if (DB::table('customers')->where('business_id', $user->business_id)->where('customer_code', $data['customerCode'])->where('id', '!=', $id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Customer code already exists'], 422);
        }
        DB::table('customers')->where('id', $id)->update([
            'customer_code' => $data['customerCode'],
            'full_name' => $data['fullName'],
            'company_name' => $data['companyName'] ?: null,
            'email' => $data['email'] ?: null,
            'phone' => $data['phone'] ?: null,
            'address' => $data['address'] ?: null,
            'city' => $data['city'] ?: null,
            'category' => $data['category'] ?: null,
            'credit_limit' => $data['creditLimit'],
            'status' => $data['status'],
            'updated_at' => now(),
        ]);
        return $this->customer($request, $id);
    }

    public function archiveCustomer(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = DB::table('customers')->where('id', $id)->where('business_id', $user->business_id)->update([
            'status' => 'inactive',
            'updated_at' => now(),
        ]);
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'Customer not found'], 404);
        }
        return $this->success(null, 'Customer archived');
    }

    public function recordCustomerPayment(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'paymentMethod' => ['required', 'in:cash,bank,mobile_money,card,other'],
            'saleId' => ['nullable', 'integer'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        try {
            $payment = DB::transaction(function () use ($data, $user, $id): array {
                $customer = DB::table('customers')->where('id', $id)->where('business_id', $user->business_id)->lockForUpdate()->first();
                if (!$customer) {
                    throw new \DomainException('Customer not found');
                }
                $amount = (float) $data['amount'];
                if ($amount > (float) $customer->balance) {
                    throw new \DomainException('Payment cannot exceed the customer outstanding balance.');
                }
                $now = now();
                $paymentId = DB::table('customer_payments')->insertGetId([
                    'business_id' => $user->business_id,
                    'branch_id' => $user->branch_id,
                    'customer_id' => $id,
                    'sale_id' => $data['saleId'] ?? null,
                    'amount' => $amount,
                    'payment_method' => $data['paymentMethod'],
                    'reference' => $data['reference'] ?? null,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $user->id,
                    'paid_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('customers')->where('id', $id)->update([
                    'balance' => max(0, (float) $customer->balance - $amount),
                    'updated_at' => $now,
                ]);
                if (!empty($data['saleId'])) {
                    $sale = DB::table('sales')->where('id', $data['saleId'])->where('business_id', $user->business_id)
                        ->where('customer_id', $id)
                        ->lockForUpdate()->first();
                    if (!$sale) {
                        throw new \DomainException('Sale not found for this customer.');
                    }
                    if ($amount > round((float) $sale->balance, 2)) {
                        throw new \DomainException('Payment cannot exceed the selected sale balance.');
                    }
                    $newPaid = round(min((float) $sale->total_amount, (float) $sale->paid_amount + $amount), 2);
                    $newBalance = max(0, round((float) $sale->total_amount - $newPaid, 2));
                    DB::table('sales')->where('id', $sale->id)->update([
                        'paid_amount' => $newPaid,
                        'balance' => $newBalance,
                        'payment_status' => $newBalance <= 0 ? 'paid' : ($newPaid <= 0 ? 'unpaid' : 'partial'),
                        'updated_at' => $now,
                    ]);
                }
                return ['id' => $paymentId, 'amount' => $amount, 'customerBalance' => max(0, (float) $customer->balance - $amount)];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }
        return $this->success($payment, 'Customer payment recorded', 201);
    }

    private function validateCustomer(Request $request): array
    {
        return $request->validate([
            'customerCode' => ['required', 'string', 'max:50'],
            'fullName' => ['required', 'string', 'min:2', 'max:100'],
            'companyName' => ['nullable', 'string', 'max:200'],
            'email' => ['nullable', 'email', 'max:100'],
            'phone' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:500'],
            'city' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:50'],
            'creditLimit' => ['sometimes', 'numeric', 'min:0'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]) + [
            'companyName' => null,
            'email' => null,
            'phone' => null,
            'address' => null,
            'city' => null,
            'category' => null,
            'creditLimit' => 0,
            'status' => 'active',
        ];
    }

    public function businessModules(Request $request): JsonResponse
    {
        return $this->success(['modules' => [
            'dashboard', 'products', 'sales', 'inventory', 'customers', 'suppliers',
            'purchases', 'expenses', 'reports', 'notifications',
        ]]);
    }

    public function businessProfile(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $business = DB::table('businesses')->where('id', $user->business_id)->first();
        return $this->success([
            'id' => (int) $business->id,
            'name' => $business->name,
            'category' => $business->category ?? null,
            'registrationNumber' => $business->registration_number ?? null,
            'businessType' => $business->business_type ?? null,
            'email' => $business->email ?? null,
            'phone' => $business->phone ?? null,
            'address' => $business->address ?? null,
            'city' => $business->city ?? null,
            'country' => $business->country ?? null,
            'openingDate' => $business->opening_date ?? null,
            'currency' => $business->currency ?? 'TZS',
            'taxRate' => (float) ($business->tax_rate ?? 0),
            'openingCapital' => (float) ($business->opening_capital ?? 0),
            'revenueTarget' => (float) ($business->revenue_target ?? 0),
            'profitTarget' => (float) ($business->profit_target ?? 0),
            'timezone' => $business->timezone ?? 'Africa/Dar_es_Salaam',
            'weekStartsOn' => $business->week_starts_on ?? 'monday',
            'defaultPaymentMethod' => $business->default_payment_method ?? 'cash',
            'financialYearStartMonth' => (int) ($business->financial_year_start_month ?? 1),
            'status' => $business->status,
        ]);
    }

    public function updateBusinessProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:200'],
            'category' => ['nullable', 'string', 'max:100'],
            'registrationNumber' => ['nullable', 'string', 'max:100'],
            'businessType' => ['nullable', 'string', 'max:80'],
            'email' => ['nullable', 'email', 'max:200'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:500'],
            'city' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'openingDate' => ['nullable', 'date', 'before_or_equal:today'],
            'currency' => ['required', 'string', 'size:3'],
            'taxRate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'openingCapital' => ['sometimes', 'numeric', 'min:0'],
            'revenueTarget' => ['sometimes', 'numeric', 'min:0'],
            'profitTarget' => ['sometimes', 'numeric', 'min:0'],
            'timezone' => ['sometimes', 'required', 'timezone'],
            'weekStartsOn' => ['sometimes', 'required', 'in:monday,sunday'],
            'defaultPaymentMethod' => ['sometimes', 'required', 'in:cash,mobile_money,bank_transfer,card,cheque'],
            'financialYearStartMonth' => ['sometimes', 'required', 'integer', 'between:1,12'],
        ]);
        $user = $this->user($request);
        $columns = [
            'name' => 'name',
            'category' => 'category',
            'registrationNumber' => 'registration_number',
            'businessType' => 'business_type',
            'email' => 'email',
            'phone' => 'phone',
            'address' => 'address',
            'city' => 'city',
            'country' => 'country',
            'openingDate' => 'opening_date',
            'taxRate' => 'tax_rate',
            'openingCapital' => 'opening_capital',
            'revenueTarget' => 'revenue_target',
            'profitTarget' => 'profit_target',
            'timezone' => 'timezone',
            'weekStartsOn' => 'week_starts_on',
            'defaultPaymentMethod' => 'default_payment_method',
            'financialYearStartMonth' => 'financial_year_start_month',
        ];
        $updates = [];
        foreach ($columns as $input => $column) {
            if (array_key_exists($input, $data)) {
                $updates[$column] = $data[$input];
            }
        }
        $updates['currency'] = strtoupper($data['currency']);
        DB::table('businesses')->where('id', $user->business_id)->update($updates);
        return $this->businessProfile($request);
    }

    public function settings(Request $request): JsonResponse
    {
        $profile = $this->businessProfile($request)->getData(true)['data'] ?? [];
        $user = $this->user($request);
        return $this->success([
            'business' => $profile,
            'profile' => [
                'firstName' => $user->full_name,
                'lastName' => '',
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => 'Retail team',
                'language' => 'en',
            ],
            'notifications' => [
                'emailAlerts' => true,
                'lowStock' => true,
                'newSale' => true,
                'newCustomer' => false,
                'invoiceDue' => true,
                'systemUpdates' => false,
            ],
            'security' => ['twoFactor' => false, 'sessionTimeout' => '30'],
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'business' => ['required', 'array'],
            'profile' => ['sometimes', 'array'],
            'notifications' => ['sometimes', 'array'],
            'security' => ['sometimes', 'array'],
        ]);
        $businessRequest = Request::create('/api/business/profile', 'PUT', $data['business']);
        $businessRequest->attributes->set('retail_user', $this->user($request));
        return $this->updateBusinessProfile($businessRequest);
    }

    public function securityAudit(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $rows = Schema::hasTable('audit_logs')
            ? DB::table('audit_logs')
                ->where('business_id', $user->business_id)
                ->orderByDesc('created_at')
                ->limit(100)
                ->get(['action', 'entity_type', 'entity_id', 'details', 'ip_address', 'user_agent', 'created_at'])
                ->map(function ($row): array {
                    $row->details = $row->details ? json_decode($row->details, true) : null;
                    return (array) $row;
                })
                ->all()
            : [];
        return $this->success([
            'rows' => $rows,
            'authentication' => 'hashed bearer access and rotating refresh credentials',
            'tenantIsolation' => 'business_id and assigned branch_id enforced by retail middleware',
            'validation' => 'Laravel request validation',
            'rateLimiting' => 'login and refresh endpoints are throttled',
        ]);
    }

    public function branches(Request $request, int $businessId): JsonResponse
    {
        $user = $this->user($request);
        if ((int) $user->business_id !== $businessId) {
            return response()->json(['success' => false, 'message' => 'Business not found'], 404);
        }
        $branches = DB::table('branches')
            ->where('business_id', $businessId)
            ->where('status', 'active')
            ->when($user->branch_id, fn ($query) => $query->where('id', $user->branch_id))
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'status']);

        return $this->success($branches);
    }

    public function inventory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'branchId' => ['sometimes', 'integer'],
            'lowStock' => ['sometimes', 'boolean'],
            'outOfStock' => ['sometimes', 'boolean'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 50;
        $branchId = !empty($user->branch_id)
            ? (int) $user->branch_id
            : (!empty($validated['branchId']) ? (int) $validated['branchId'] : $this->activeBranchId($user));
        if (!DB::table('branches')->where('id', $branchId)->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            return response()->json(['success' => false, 'message' => 'Branch does not belong to this business'], 422);
        }
        $query = DB::table('products')
            ->leftJoin('categories', function ($join): void {
                $join->on('categories.id', '=', 'products.category_id')
                    ->on('categories.business_id', '=', 'products.business_id');
            })
            ->leftJoin('inventory', function ($join) use ($user, $branchId): void {
                $join->on('inventory.product_id', '=', 'products.id')
                    ->on('inventory.business_id', '=', 'products.business_id')
                    ->where('inventory.business_id', '=', $user->business_id)
                    ->where('inventory.branch_id', '=', $branchId);
            })
            ->where('products.business_id', $user->business_id)
            ->select('products.*', 'categories.name as category_name', 'inventory.id as inventory_id', 'inventory.quantity as branch_quantity', 'inventory.last_updated', 'inventory.branch_id');
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('products.name', 'like', $search)
                    ->orWhere('products.sku', 'like', $search)
                    ->orWhere('products.product_code', 'like', $search);
            });
        }
        if (!empty($validated['outOfStock'])) {
            $query->where(function ($subQuery): void {
                $subQuery->whereNull('inventory.quantity')->orWhere('inventory.quantity', 0);
            });
        } elseif (!empty($validated['lowStock'])) {
            $query->whereRaw('COALESCE(inventory.quantity, 0) <= products.reorder_level')
                ->where('products.reorder_level', '>', 0);
        }

        $total = (clone $query)->count('products.id');
        $rows = $query->orderBy('products.name')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get()
            ->map(function ($product) use ($user, $branchId): array {
                $quantity = (int) ($product->branch_quantity ?? 0);

                return [
                    'id' => $product->inventory_id ? (int) $product->inventory_id : null,
                    'businessId' => (int) $user->business_id,
                    'branchId' => $branchId,
                    'productId' => (int) $product->id,
                    'quantity' => $quantity,
                    'lastUpdated' => $product->last_updated ?? $product->updated_at,
                    'branch' => DB::table('branches')->where('id', $branchId)->first(['id', 'name', 'code']),
                    'product' => $this->formatProduct($product),
                    'isLowStock' => (int) $product->reorder_level > 0 && $quantity <= (int) $product->reorder_level,
                    'isOutOfStock' => $quantity === 0,
                    'stockValue' => (float) $product->cost_price * $quantity,
                ];
            });

        return response()->json([
            'success' => true,
            'message' => 'Inventory retrieved',
            'data' => ['data' => $rows, 'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'totalPages' => (int) ceil($total / $limit)]],
        ]);
    }

    public function lowStockCount(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $count = DB::table('products')
            ->leftJoin('inventory', function ($join) use ($user): void {
                $join->on('inventory.product_id', '=', 'products.id')
                    ->on('inventory.business_id', '=', 'products.business_id')
                    ->where('inventory.business_id', '=', $user->business_id);
                if ($user->branch_id) {
                    $join->where('inventory.branch_id', '=', $user->branch_id);
                }
            })
            ->where('products.business_id', $user->business_id)
            ->where('products.status', 'active')
            ->where('products.reorder_level', '>', 0)
            ->whereRaw('COALESCE(inventory.quantity, products.current_stock) <= products.reorder_level')
            ->distinct('products.id')
            ->count('products.id');

        return $this->success(['count' => $count]);
    }

    public function inventoryMovements(Request $request): JsonResponse
    {
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'branchId' => ['required', 'integer'],
        ]);
        $user = $this->user($request);
        $branch = $this->branchForUser($user, (int) $data['branchId']);
        $page = $data['page'] ?? 1;
        $limit = $data['limit'] ?? 20;
        $query = DB::table('stock_movements')
            ->join('products', function ($join): void {
                $join->on('products.id', '=', 'stock_movements.product_id')
                    ->on('products.business_id', '=', 'stock_movements.business_id');
            })
            ->join('branches', function ($join): void {
                $join->on('branches.id', '=', 'stock_movements.branch_id')
                    ->on('branches.business_id', '=', 'stock_movements.business_id');
            })
            ->leftJoin('users', function ($join): void {
                $join->on('users.id', '=', 'stock_movements.created_by')
                    ->on('users.business_id', '=', 'stock_movements.business_id');
            })
            ->where('stock_movements.business_id', $user->business_id)
            ->where('stock_movements.branch_id', $branch->id);
        $total = (clone $query)->count('stock_movements.id');
        $movements = $query->orderByDesc('stock_movements.created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get([
                'stock_movements.id',
                'stock_movements.movement_type as movementType',
                'stock_movements.quantity',
                'stock_movements.previous_stock as previousStock',
                'stock_movements.new_stock as newStock',
                'stock_movements.notes',
                'stock_movements.created_at as createdAt',
                'products.id as productId',
                'products.sku',
                'products.name as productName',
                'products.unit',
                'branches.id as branchId',
                'branches.name as branchName',
                'branches.code as branchCode',
                'users.id as userId',
                'users.full_name as userName',
                'users.email as userEmail',
            ])
            ->map(fn ($movement) => [
                'id' => (int) $movement->id,
                'movementType' => $movement->movementType,
                'quantity' => (int) $movement->quantity,
                'previousStock' => (int) $movement->previousStock,
                'newStock' => (int) $movement->newStock,
                'notes' => $movement->notes,
                'createdAt' => $movement->createdAt,
                'branch' => ['id' => (int) $movement->branchId, 'name' => $movement->branchName, 'code' => $movement->branchCode],
                'product' => ['id' => (int) $movement->productId, 'sku' => $movement->sku, 'name' => $movement->productName, 'unit' => $movement->unit],
                'user' => $movement->userId ? ['id' => (int) $movement->userId, 'fullName' => $movement->userName, 'email' => $movement->userEmail] : null,
            ]);

        return $this->success([
            'data' => $movements,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'totalPages' => (int) ceil($total / $limit)],
        ]);
    }

    public function adjustInventory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'businessId' => ['required', 'integer'],
            'branchId' => ['required', 'integer'],
            'productId' => ['required', 'integer'],
            'adjustmentType' => ['required', 'in:ADD,SUBTRACT,SET'],
            'quantity' => ['required', 'integer', 'min:0'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $user = $this->user($request);
        if ((int) $user->business_id !== (int) $data['businessId']) {
            return response()->json(['success' => false, 'message' => 'Business not found'], 404);
        }
        $branch = $this->branchForUser($user, (int) $data['branchId']);

        try {
            $item = DB::transaction(function () use ($data, $user, $branch): array {
                $product = DB::table('products')->where('id', $data['productId'])
                    ->where('business_id', $user->business_id)->lockForUpdate()->first();
                if (!$product) {
                    throw new \DomainException('Product not found');
                }
                $inventory = DB::table('inventory')->where('business_id', $user->business_id)
                    ->where('branch_id', $branch->id)->where('product_id', $product->id)
                    ->lockForUpdate()->first();
                $previous = (int) ($inventory->quantity ?? 0);
                $newQuantity = match ($data['adjustmentType']) {
                    'ADD' => $previous + $data['quantity'],
                    'SUBTRACT' => $previous - $data['quantity'],
                    default => $data['quantity'],
                };
                if ($newQuantity < 0) {
                    throw new \DomainException("Insufficient stock. Available: {$previous}.");
                }
                $now = now();
                $inventoryId = $inventory?->id;
                if ($inventory) {
                    DB::table('inventory')->where('id', $inventory->id)->update([
                        'quantity' => $newQuantity,
                        'last_updated' => $now,
                    ]);
                } else {
                    $inventoryId = DB::table('inventory')->insertGetId([
                        'business_id' => $user->business_id,
                        'branch_id' => $branch->id,
                        'product_id' => $product->id,
                        'quantity' => $newQuantity,
                        'last_updated' => $now,
                    ]);
                }

                if ($newQuantity !== $previous) {
                    $totalStock = (int) DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('product_id', $product->id)->sum('quantity');
                    DB::table('products')->where('id', $product->id)->update([
                        'current_stock' => $totalStock,
                        'updated_at' => $now,
                    ]);
                    DB::table('stock_movements')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $branch->id,
                        'product_id' => $product->id,
                        'movement_type' => $data['adjustmentType'] === 'ADD'
                            ? 'in'
                            : ($data['adjustmentType'] === 'SUBTRACT' ? 'out' : 'adjustment'),
                        'quantity' => abs($newQuantity - $previous),
                        'previous_stock' => $previous,
                        'new_stock' => $newQuantity,
                        'reference_type' => 'manual_adjustment',
                        'notes' => $data['reason'],
                        'created_by' => $user->id,
                        'created_at' => $now,
                    ]);
                }

                $updatedProduct = DB::table('products')
                    ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
                    ->where('products.id', $product->id)
                    ->select('products.*', 'categories.name as category_name')
                    ->first();

                return [
                    'id' => (int) $inventoryId,
                    'businessId' => (int) $user->business_id,
                    'branchId' => (int) $branch->id,
                    'productId' => (int) $product->id,
                    'quantity' => $newQuantity,
                    'lastUpdated' => $now->toISOString(),
                    'branch' => ['id' => (int) $branch->id, 'name' => $branch->name, 'code' => $branch->code],
                    'product' => $this->formatProduct($updatedProduct),
                    'isLowStock' => (int) $updatedProduct->reorder_level > 0 && $newQuantity <= (int) $updatedProduct->reorder_level,
                    'isOutOfStock' => $newQuantity === 0,
                    'stockValue' => (float) $updatedProduct->cost_price * $newQuantity,
                ];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }

        return $this->success($item, 'Inventory adjustment recorded');
    }

    public function stockTake(Request $request): JsonResponse
    {
        $data = $request->validate([
            'businessId' => ['required', 'integer'],
            'branchId' => ['required', 'integer'],
            'items' => ['required', 'array', 'min:1', 'max:500'],
            'items.*.productId' => ['required', 'integer', 'distinct'],
            'items.*.countedQuantity' => ['required', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
        $user = $this->user($request);
        if ((int) $user->business_id !== (int) $data['businessId']) {
            return response()->json(['success' => false, 'message' => 'Business not found'], 404);
        }
        $branch = $this->branchForUser($user, (int) $data['branchId']);

        try {
            $result = DB::transaction(function () use ($data, $user, $branch): array {
                $details = [];
                $items = collect($data['items'])->sortBy('productId');
                foreach ($items as $item) {
                    $product = DB::table('products')->where('id', $item['productId'])
                        ->where('business_id', $user->business_id)->lockForUpdate()->first();
                    if (!$product) {
                        throw new \DomainException("Product {$item['productId']} was not found.");
                    }
                    $inventory = DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('branch_id', $branch->id)->where('product_id', $product->id)
                        ->lockForUpdate()->first();
                    $systemQuantity = (int) ($inventory->quantity ?? 0);
                    $countedQuantity = (int) $item['countedQuantity'];
                    $difference = $countedQuantity - $systemQuantity;
                    $now = now();

                    if ($difference !== 0) {
                        if ($inventory) {
                            DB::table('inventory')->where('id', $inventory->id)->update([
                                'quantity' => $countedQuantity,
                                'last_updated' => $now,
                            ]);
                        } else {
                            DB::table('inventory')->insert([
                                'business_id' => $user->business_id,
                                'branch_id' => $branch->id,
                                'product_id' => $product->id,
                                'quantity' => $countedQuantity,
                                'last_updated' => $now,
                            ]);
                        }
                        DB::table('stock_movements')->insert([
                            'business_id' => $user->business_id,
                            'branch_id' => $branch->id,
                            'product_id' => $product->id,
                            'movement_type' => 'adjustment',
                            'quantity' => abs($difference),
                            'previous_stock' => $systemQuantity,
                            'new_stock' => $countedQuantity,
                            'reference_type' => 'stock_take',
                            'notes' => $data['notes'] ?? 'Physical stock count',
                            'created_by' => $user->id,
                            'created_at' => $now,
                        ]);
                        $totalStock = (int) DB::table('inventory')->where('business_id', $user->business_id)
                            ->where('product_id', $product->id)->sum('quantity');
                        DB::table('products')->where('id', $product->id)->update([
                            'current_stock' => $totalStock,
                            'updated_at' => $now,
                        ]);
                    }

                    $details[] = [
                        'productId' => (int) $product->id,
                        'product' => ['id' => (int) $product->id, 'sku' => $product->sku, 'name' => $product->name],
                        'systemQuantity' => $systemQuantity,
                        'countedQuantity' => $countedQuantity,
                        'difference' => $difference,
                        'adjusted' => $difference !== 0,
                    ];
                }

                return [
                    'branch' => ['id' => (int) $branch->id, 'name' => $branch->name],
                    'totalItems' => count($details),
                    'discrepancies' => count(array_filter($details, fn ($detail) => $detail['adjusted'])),
                    'details' => $details,
                ];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }

        return $this->success($result, 'Stock count recorded');
    }

    public function products(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'categoryId' => ['sometimes', 'integer'],
            'status' => ['sometimes', 'in:active,inactive,discontinued'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 100;
        $query = DB::table('products')
            ->leftJoin('categories', function ($join): void {
                $join->on('categories.id', '=', 'products.category_id')
                    ->on('categories.business_id', '=', 'products.business_id');
            })
            ->where('products.business_id', $user->business_id)
            ->select('products.*', 'categories.name as category_name');

        if (!empty($validated['status'])) {
            $query->where('products.status', $validated['status']);
        }
        if (!empty($validated['categoryId'])) {
            $query->where('products.category_id', $validated['categoryId']);
        }
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('products.name', 'like', $search)
                    ->orWhere('products.sku', 'like', $search)
                    ->orWhere('products.product_code', 'like', $search);
            });
        }

        $total = (clone $query)->count('products.id');
        $rows = $query->orderByDesc('products.created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get()
            ->map(fn ($product) => $this->formatProduct($product));

        return response()->json([
            'success' => true,
            'message' => 'Products retrieved',
            'data' => [
                'data' => $rows,
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                    'totalPages' => (int) ceil($total / $limit),
                ],
            ],
        ]);
    }

    public function createProduct(Request $request): JsonResponse
    {
        $data = $request->validate([
            'categoryId' => ['nullable', 'integer'],
            'productCode' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:200'],
            'sku' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'costPrice' => ['required', 'numeric', 'min:0'],
            'sellingPrice' => ['required', 'numeric', 'min:0'],
            'reorderLevel' => ['required', 'integer', 'min:0'],
            'maximumStock' => ['sometimes', 'integer', 'min:0'],
            'wholesalePrice' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'barcode' => ['sometimes', 'nullable', 'string', 'max:100'],
            'expiryDate' => ['sometimes', 'nullable', 'date'],
            'supplierId' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'currentStock' => ['sometimes', 'integer', 'min:0'],
            'unit' => ['required', 'string', 'max:50'],
            'status' => ['required', 'in:active,inactive,discontinued'],
        ]);
        $user = $this->user($request);
        if (!empty($data['categoryId']) && !DB::table('categories')
            ->where('id', $data['categoryId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Category does not belong to this business'], 422);
        }
        if (!empty($data['supplierId']) && !DB::table('suppliers')
            ->where('id', $data['supplierId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Supplier does not belong to this business'], 422);
        }
        $duplicate = DB::table('products')
            ->where('business_id', $user->business_id)
            ->where(function ($query) use ($data): void {
                $query->where('product_code', $data['productCode']);
                if (!empty($data['sku'])) {
                    $query->orWhere('sku', $data['sku']);
                }
            })->exists();
        if ($duplicate) {
            return response()->json(['success' => false, 'message' => 'Product code or SKU already exists'], 409);
        }

        $productId = DB::transaction(function () use ($data, $user): int {
            $now = now();
            $id = DB::table('products')->insertGetId([
                'business_id' => $user->business_id,
                'category_id' => $data['categoryId'] ?? null,
                'product_code' => $data['productCode'],
                'name' => $data['name'],
                'sku' => $data['sku'] ?? null,
                'description' => $data['description'] ?? null,
                'cost_price' => $data['costPrice'],
                'selling_price' => $data['sellingPrice'],
                'reorder_level' => $data['reorderLevel'],
                'maximum_stock' => $data['maximumStock'] ?? 0,
                'wholesale_price' => $data['wholesalePrice'] ?? null,
                'barcode' => $data['barcode'] ?? null,
                'expiry_date' => $data['expiryDate'] ?? null,
                'supplier_id' => $data['supplierId'] ?? null,
                'current_stock' => $data['currentStock'] ?? 0,
                'unit' => $data['unit'],
                'status' => $data['status'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            if (($data['currentStock'] ?? 0) > 0) {
                $branchId = $this->activeBranchId($user);
                DB::table('inventory')->insert([
                    'business_id' => $user->business_id,
                    'branch_id' => $branchId,
                    'product_id' => $id,
                    'quantity' => $data['currentStock'],
                    'last_updated' => $now,
                ]);
                DB::table('stock_movements')->insert([
                    'business_id' => $user->business_id,
                    'branch_id' => $branchId,
                    'product_id' => $id,
                    'movement_type' => 'in',
                    'quantity' => $data['currentStock'],
                    'previous_stock' => 0,
                    'new_stock' => $data['currentStock'],
                    'reference_type' => 'opening_stock',
                    'notes' => 'Opening stock recorded when product was created',
                    'created_by' => $user->id,
                    'created_at' => $now,
                ]);
            }

            return $id;
        });

        $product = DB::table('products')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->where('products.id', $productId)
            ->select('products.*', 'categories.name as category_name')
            ->first();

        return $this->success($this->formatProduct($product), 'Product created', 201);
    }

    public function importProducts(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'products' => ['required', 'array', 'min:1', 'max:500'],
            'products.*.name' => ['required', 'string', 'max:200'],
            'products.*.sku' => ['nullable', 'string', 'max:100'],
            'products.*.categoryId' => ['nullable', 'integer'],
            'products.*.costPrice' => ['required', 'numeric', 'min:0'],
            'products.*.sellingPrice' => ['required', 'numeric', 'min:0'],
            'products.*.currentStock' => ['sometimes', 'integer', 'min:0'],
            'products.*.reorderLevel' => ['sometimes', 'integer', 'min:0'],
        ]);
        $user = $this->user($request);

        try {
            $count = DB::transaction(function () use ($validated, $user): int {
            $branchId = null;
            foreach ($validated['products'] as $index => $item) {
                if (!empty($item['categoryId']) && !DB::table('categories')
                    ->where('id', $item['categoryId'])->where('business_id', $user->business_id)->exists()) {
                    throw new \DomainException("Row " . ($index + 1) . " has a category outside this business.");
                }
                if (!empty($item['sku']) && DB::table('products')->where('business_id', $user->business_id)->where('sku', $item['sku'])->exists()) {
                    throw new \DomainException("SKU {$item['sku']} already exists.");
                }
                $stock = (int) ($item['currentStock'] ?? 0);
                $code = 'IMP-' . $user->business_id . '-' . now()->format('ymdHis') . '-' . Str::upper(Str::random(5));
                $now = now();
                $productId = DB::table('products')->insertGetId([
                    'business_id' => $user->business_id,
                    'category_id' => $item['categoryId'] ?? null,
                    'product_code' => $code,
                    'name' => $item['name'],
                    'sku' => $item['sku'] ?? null,
                    'cost_price' => $item['costPrice'],
                    'selling_price' => $item['sellingPrice'],
                    'reorder_level' => $item['reorderLevel'] ?? 10,
                    'current_stock' => $stock,
                    'unit' => 'PCS',
                    'status' => 'active',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                if ($stock > 0) {
                    $branchId ??= $this->activeBranchId($user);
                    DB::table('inventory')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $branchId,
                        'product_id' => $productId,
                        'quantity' => $stock,
                        'last_updated' => $now,
                    ]);
                    DB::table('stock_movements')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $branchId,
                        'product_id' => $productId,
                        'movement_type' => 'in',
                        'quantity' => $stock,
                        'previous_stock' => 0,
                        'new_stock' => $stock,
                        'reference_type' => 'opening_stock',
                        'notes' => 'Opening stock recorded during product import',
                        'created_by' => $user->id,
                        'created_at' => $now,
                    ]);
                }
            }

                return count($validated['products']);
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }

        return $this->success(['count' => $count], "{$count} products imported");
    }

    public function updateProduct(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'categoryId' => ['nullable', 'integer'],
            'productCode' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:200'],
            'sku' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'costPrice' => ['required', 'numeric', 'min:0'],
            'sellingPrice' => ['required', 'numeric', 'min:0'],
            'reorderLevel' => ['required', 'integer', 'min:0'],
            'maximumStock' => ['sometimes', 'integer', 'min:0'],
            'wholesalePrice' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'barcode' => ['sometimes', 'nullable', 'string', 'max:100'],
            'expiryDate' => ['sometimes', 'nullable', 'date'],
            'supplierId' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'unit' => ['required', 'string', 'max:50'],
            'status' => ['required', 'in:active,inactive,discontinued'],
        ]);
        $user = $this->user($request);
        $product = DB::table('products')->where('id', $id)->where('business_id', $user->business_id)->first();
        if (!$product) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }
        if (!empty($data['categoryId']) && !DB::table('categories')
            ->where('id', $data['categoryId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Category does not belong to this business'], 422);
        }
        if (!empty($data['supplierId']) && !DB::table('suppliers')
            ->where('id', $data['supplierId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Supplier does not belong to this business'], 422);
        }
        $duplicate = DB::table('products')
            ->where('business_id', $user->business_id)
            ->where('id', '<>', $id)
            ->where(function ($query) use ($data): void {
                $query->where('product_code', $data['productCode']);
                if (!empty($data['sku'])) {
                    $query->orWhere('sku', $data['sku']);
                }
            })
            ->exists();
        if ($duplicate) {
            return response()->json(['success' => false, 'message' => 'Product code or SKU already exists'], 409);
        }

        DB::table('products')->where('id', $id)->update([
            'category_id' => $data['categoryId'] ?? null,
            'product_code' => $data['productCode'],
            'name' => $data['name'],
            'sku' => $data['sku'] ?? null,
            'description' => $data['description'] ?? null,
            'cost_price' => $data['costPrice'],
            'selling_price' => $data['sellingPrice'],
            'reorder_level' => $data['reorderLevel'],
            'maximum_stock' => $data['maximumStock'] ?? $product->maximum_stock ?? 0,
            'wholesale_price' => array_key_exists('wholesalePrice', $data) ? $data['wholesalePrice'] : $product->wholesale_price,
            'barcode' => array_key_exists('barcode', $data) ? $data['barcode'] : $product->barcode,
            'expiry_date' => array_key_exists('expiryDate', $data) ? $data['expiryDate'] : $product->expiry_date,
            'supplier_id' => array_key_exists('supplierId', $data) ? $data['supplierId'] : $product->supplier_id,
            'unit' => $data['unit'],
            'status' => $data['status'],
            'updated_at' => now(),
        ]);

        $updated = DB::table('products')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->where('products.id', $id)
            ->select('products.*', 'categories.name as category_name')
            ->first();

        return $this->success($this->formatProduct($updated), 'Product updated');
    }

    public function archiveProduct(Request $request, int $id): JsonResponse
    {
        $updated = DB::table('products')
            ->where('id', $id)
            ->where('business_id', $this->user($request)->business_id)
            ->update(['status' => 'inactive', 'updated_at' => now()]);
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }

        return $this->success(null, 'Product archived. Existing sales and stock history were preserved.');
    }

    public function updateStock(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'quantity' => ['required', 'integer', 'min:1'],
            'type' => ['required', 'in:ADD,SUBTRACT'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $user = $this->user($request);
        $branchId = $this->activeBranchId($user);

        $product = DB::transaction(function () use ($data, $id, $user, $branchId) {
            $product = DB::table('products')
                ->where('id', $id)
                ->where('business_id', $user->business_id)
                ->lockForUpdate()
                ->first();
            if (!$product) {
                return null;
            }

            $inventory = DB::table('inventory')
                ->where('business_id', $user->business_id)
                ->where('branch_id', $branchId)
                ->where('product_id', $id)
                ->lockForUpdate()
                ->first();
            $previous = (int) ($inventory->quantity ?? 0);
            if ($data['type'] === 'SUBTRACT' && $previous < $data['quantity']) {
                return ['insufficient' => true, 'available' => $previous];
            }
            $newQuantity = $data['type'] === 'ADD'
                ? $previous + $data['quantity']
                : $previous - $data['quantity'];
            $now = now();

            if ($inventory) {
                DB::table('inventory')->where('id', $inventory->id)->update([
                    'quantity' => $newQuantity,
                    'last_updated' => $now,
                ]);
            } else {
                DB::table('inventory')->insert([
                    'business_id' => $user->business_id,
                    'branch_id' => $branchId,
                    'product_id' => $id,
                    'quantity' => $newQuantity,
                    'last_updated' => $now,
                ]);
            }

            $totalStock = (int) DB::table('inventory')
                ->where('business_id', $user->business_id)
                ->where('product_id', $id)
                ->sum('quantity');
            DB::table('products')->where('id', $id)->update(['current_stock' => $totalStock, 'updated_at' => $now]);
            DB::table('stock_movements')->insert([
                'business_id' => $user->business_id,
                'branch_id' => $branchId,
                'product_id' => $id,
                'movement_type' => $data['type'] === 'ADD' ? 'in' : 'out',
                'quantity' => $data['quantity'],
                'previous_stock' => $previous,
                'new_stock' => $newQuantity,
                'reference_type' => 'manual_adjustment',
                'notes' => $data['reason'],
                'created_by' => $user->id,
                'created_at' => $now,
            ]);

            return DB::table('products')
                ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
                ->where('products.id', $id)
                ->select('products.*', 'categories.name as category_name')
                ->first();
        });

        if (!$product) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }
        if (is_array($product) && isset($product['insufficient'])) {
            return response()->json(['success' => false, 'message' => 'Insufficient stock', 'available' => $product['available']], 422);
        }

        return $this->success($this->formatProduct($product), 'Stock updated');
    }

    public function suppliers(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 10;
        $query = DB::table('suppliers')->where('business_id', $user->business_id);
        if (!empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($builder) use ($search): void {
                $builder->where('name', 'like', $search)
                    ->orWhere('supplier_code', 'like', $search)
                    ->orWhere('phone', 'like', $search);
            });
        }
        $total = (clone $query)->count();
        $rows = $query->orderBy('name')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get([
                'id', 'business_id', 'supplier_code', 'name', 'contact_person',
                'email', 'phone', 'address', 'city', 'country', 'balance',
                'status', 'created_at', 'updated_at',
            ])
            ->map(fn ($supplier): array => [
                'id' => (int) $supplier->id,
                'businessId' => (int) $supplier->business_id,
                'supplierCode' => $supplier->supplier_code,
                'name' => $supplier->name,
                'contactPerson' => $supplier->contact_person,
                'email' => $supplier->email,
                'phone' => $supplier->phone,
                'address' => $supplier->address,
                'city' => $supplier->city,
                'country' => $supplier->country,
                'balance' => (float) $supplier->balance,
                'status' => $supplier->status,
                'createdAt' => $supplier->created_at,
                'updatedAt' => $supplier->updated_at,
            ]);

        return $this->success([
            'data' => $rows,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)],
        ], 'Suppliers retrieved');
    }

    public function supplier(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $supplier = DB::table('suppliers')->where('business_id', $user->business_id)->where('id', $id)->first();
        if (!$supplier) {
            return response()->json(['success' => false, 'message' => 'Supplier not found'], 404);
        }
        return $this->success([
            'id' => (int) $supplier->id,
            'businessId' => (int) $supplier->business_id,
            'supplierCode' => $supplier->supplier_code,
            'name' => $supplier->name,
            'contactPerson' => $supplier->contact_person,
            'email' => $supplier->email,
            'phone' => $supplier->phone,
            'address' => $supplier->address,
            'city' => $supplier->city,
            'country' => $supplier->country,
            'balance' => (float) $supplier->balance,
            'status' => $supplier->status,
            'createdAt' => $supplier->created_at,
            'updatedAt' => $supplier->updated_at,
        ]);
    }

    public function createSupplier(Request $request): JsonResponse
    {
        $data = $this->validateSupplier($request);
        $user = $this->user($request);
        if (DB::table('suppliers')->where('business_id', $user->business_id)->where('supplier_code', $data['supplierCode'])->exists()) {
            return response()->json(['success' => false, 'message' => 'Supplier code already exists'], 422);
        }
        $now = now();
        $id = DB::table('suppliers')->insertGetId([
            'business_id' => $user->business_id,
            'supplier_code' => $data['supplierCode'],
            'name' => $data['name'],
            'contact_person' => $data['contactPerson'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'address' => $data['address'],
            'city' => $data['city'],
            'country' => $data['country'],
            'balance' => 0,
            'status' => $data['status'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        return $this->supplier($request, $id);
    }

    public function updateSupplier(Request $request, int $id): JsonResponse
    {
        $data = $this->validateSupplier($request);
        $user = $this->user($request);
        $exists = DB::table('suppliers')->where('id', $id)->where('business_id', $user->business_id)->exists();
        if (!$exists) {
            return response()->json(['success' => false, 'message' => 'Supplier not found'], 404);
        }
        if (DB::table('suppliers')->where('business_id', $user->business_id)->where('supplier_code', $data['supplierCode'])->where('id', '!=', $id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Supplier code already exists'], 422);
        }
        DB::table('suppliers')->where('id', $id)->update([
            'supplier_code' => $data['supplierCode'],
            'name' => $data['name'],
            'contact_person' => $data['contactPerson'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'address' => $data['address'],
            'city' => $data['city'],
            'country' => $data['country'],
            'status' => $data['status'],
            'updated_at' => now(),
        ]);
        return $this->supplier($request, $id);
    }

    public function archiveSupplier(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = DB::table('suppliers')->where('id', $id)->where('business_id', $user->business_id)->update([
            'status' => 'inactive',
            'updated_at' => now(),
        ]);
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'Supplier not found'], 404);
        }
        return $this->success(null, 'Supplier archived');
    }

    public function recordSupplierPayment(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'paymentMethod' => ['required', 'in:cash,bank,mobile_money,card,other'],
            'purchaseOrderId' => ['nullable', 'integer'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        try {
            $payment = DB::transaction(function () use ($data, $user, $id): array {
                $supplier = DB::table('suppliers')->where('id', $id)->where('business_id', $user->business_id)->lockForUpdate()->first();
                if (!$supplier) {
                    throw new \DomainException('Supplier not found');
                }
                if (!empty($data['purchaseOrderId'])) {
                    $poExists = DB::table('purchase_orders')
                        ->where('id', $data['purchaseOrderId'])
                        ->where('business_id', $user->business_id)
                        ->where('supplier_id', $id)
                        ->exists();
                    if (!$poExists) {
                        throw new \DomainException('Purchase order not found for this supplier.');
                    }
                }
                $amount = (float) $data['amount'];
                if ($amount > (float) $supplier->balance) {
                    throw new \DomainException('Payment cannot exceed the supplier outstanding balance.');
                }
                $now = now();
                $paymentId = DB::table('supplier_payments')->insertGetId([
                    'business_id' => $user->business_id,
                    'branch_id' => $user->branch_id,
                    'supplier_id' => $id,
                    'purchase_order_id' => $data['purchaseOrderId'] ?? null,
                    'amount' => $amount,
                    'payment_method' => $data['paymentMethod'],
                    'reference' => $data['reference'] ?? null,
                    'notes' => $data['notes'] ?? null,
                    'created_by' => $user->id,
                    'paid_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('suppliers')->where('id', $id)->update([
                    'balance' => max(0, (float) $supplier->balance - $amount),
                    'updated_at' => $now,
                ]);
                return ['id' => $paymentId, 'amount' => $amount, 'supplierBalance' => max(0, (float) $supplier->balance - $amount)];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }
        return $this->success($payment, 'Supplier payment recorded', 201);
    }

    private function validateSupplier(Request $request): array
    {
        return $request->validate([
            'supplierCode' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'min:2', 'max:200'],
            'contactPerson' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:100'],
            'phone' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:500'],
            'city' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]) + [
            'contactPerson' => null,
            'email' => null,
            'phone' => null,
            'address' => null,
            'city' => null,
            'country' => null,
            'status' => 'active',
        ];
    }

    public function purchaseOrders(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:draft,sent,partial,received,cancelled'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 10;
        $query = DB::table('purchase_orders as po')
            ->join('suppliers as s', function ($join): void {
                $join->on('s.id', '=', 'po.supplier_id')->on('s.business_id', '=', 'po.business_id');
            })
            ->where('po.business_id', $user->business_id)
            ->when($user->branch_id, fn ($builder) => $builder->where('po.branch_id', $user->branch_id));
        if (!empty($validated['status'])) {
            $query->where('po.status', $validated['status']);
        }
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($builder) use ($search): void {
                $builder->where('po.po_number', 'like', $search)
                    ->orWhere('s.name', 'like', $search)
                    ->orWhere('po.notes', 'like', $search);
            });
        }
        $total = (clone $query)->count('po.id');
        $orders = $query->orderByDesc('po.created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get([
                'po.id', 'po.business_id', 'po.branch_id', 'po.po_number',
                'po.supplier_id', 'po.order_date', 'po.expected_date',
                'po.total_amount', 'po.transport_cost', 'po.status', 'po.notes',
                'po.created_at', 'po.updated_at', 's.name as supplier_name',
            ]);
        $orderIds = $orders->pluck('id')->all();
        $itemsByOrder = $orderIds === []
            ? collect()
            : DB::table('purchase_order_items as poi')
                ->join('purchase_orders as po', 'po.id', '=', 'poi.purchase_order_id')
                ->join('products as p', function ($join): void {
                    $join->on('p.id', '=', 'poi.product_id')->on('p.business_id', '=', 'po.business_id');
                })
                ->where('po.business_id', $user->business_id)
                ->whereIn('poi.purchase_order_id', $orderIds)
                ->where('poi.business_id', $user->business_id)
                ->get([
                    'poi.id', 'poi.purchase_order_id', 'poi.product_id',
                    'poi.quantity', 'poi.unit_price', 'poi.total_price',
                    'poi.received_qty', 'p.name as product_name', 'p.sku as product_sku',
                ])
                ->groupBy('purchase_order_id');
        $data = $orders->map(fn ($order): array => $this->formatPurchaseOrder($order, $itemsByOrder->get($order->id, collect())));
        $currency = DB::table('businesses')->where('id', $user->business_id)->value('currency');

        return $this->success([
            'data' => $data,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)],
            'currency' => $currency ?: 'TZS',
        ], 'Purchase orders retrieved');
    }

    public function createPurchaseOrder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'supplierId' => ['required', 'integer', 'min:1'],
            'orderDate' => ['sometimes', 'date'],
            'expectedDate' => ['nullable', 'date'],
            'transportCost' => ['sometimes', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.productId' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.unitPrice' => ['required', 'numeric', 'gt:0'],
        ]);
        $user = $this->user($request);
        $branchId = $this->activeBranchId($user);
        $supplierExists = DB::table('suppliers')
            ->where('id', $data['supplierId'])
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->exists();
        if (!$supplierExists) {
            return response()->json(['success' => false, 'message' => 'Supplier not found or inactive'], 422);
        }

        $productIds = array_column($data['items'], 'productId');
        $products = DB::table('products')
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->whereIn('id', $productIds)
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();
        if (count($products) !== count($productIds)) {
            return response()->json(['success' => false, 'message' => 'One or more products are unavailable'], 422);
        }

        $subtotal = array_sum(array_map(
            fn ($item): float => (float) $item['unitPrice'] * (int) $item['quantity'],
            $data['items']
        ));
        $transportCost = (float) ($data['transportCost'] ?? 0);
        $now = now();
        $poNumber = 'PO-BR' . $branchId . '-' . now()->format('ym') . '-' . Str::upper(Str::random(6));
        $orderId = DB::transaction(function () use ($data, $user, $branchId, $subtotal, $transportCost, $now, $poNumber): int {
            $id = DB::table('purchase_orders')->insertGetId([
                'business_id' => $user->business_id,
                'branch_id' => $branchId,
                'po_number' => $poNumber,
                'supplier_id' => $data['supplierId'],
                'order_date' => $data['orderDate'] ?? $now->toDateString(),
                'expected_date' => $data['expectedDate'] ?? null,
                'total_amount' => $subtotal + $transportCost,
                'transport_cost' => $transportCost,
                'status' => 'draft',
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            foreach ($data['items'] as $item) {
                $lineTotal = (float) $item['unitPrice'] * (int) $item['quantity'];
                DB::table('purchase_order_items')->insert([
                    'business_id' => $user->business_id,
                    'purchase_order_id' => $id,
                    'product_id' => $item['productId'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unitPrice'],
                    'total_price' => $lineTotal,
                    'received_qty' => 0,
                    'created_at' => $now,
                ]);
            }

            return $id;
        });

        return $this->success($this->getPurchaseOrderPayload($orderId, (int) $user->business_id), 'Purchase order recorded', 201);
    }

    public function sendPurchaseOrder(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = DB::table('purchase_orders')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->where('status', 'draft')
            ->update(['status' => 'sent', 'updated_at' => now()]);
        if ($updated !== 1) {
            return response()->json(['success' => false, 'message' => 'Draft purchase order not found'], 404);
        }

        return $this->success($this->getPurchaseOrderPayload($id, (int) $user->business_id), 'Purchase order sent');
    }

    public function receivePurchaseOrder(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.itemId' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.receivedQty' => ['required', 'integer', 'min:0'],
        ]);
        $user = $this->user($request);

        try {
            DB::transaction(function () use ($data, $id, $user): void {
                $order = DB::table('purchase_orders')
                    ->where('id', $id)
                    ->where('business_id', $user->business_id)
                    ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
                    ->lockForUpdate()
                    ->first();
                if (!$order || !in_array($order->status, ['sent', 'partial'], true)) {
                    throw new \DomainException('Only sent or partially received purchase orders can be received.');
                }
                $orderItems = DB::table('purchase_order_items')
                    ->where('purchase_order_id', $id)
                    ->get()
                    ->keyBy('id');
                $requestedQty = 0;
                foreach ($data['items'] as $receivedItem) {
                    $requested = (int) $receivedItem['receivedQty'];
                    $requestedQty += $requested;
                    if ($requested === 0) {
                        continue;
                    }
                    $item = $orderItems->get($receivedItem['itemId']);
                    if (!$item || $requested > ((int) $item->quantity - (int) $item->received_qty)) {
                        throw new \DomainException('Received quantity exceeds the outstanding quantity for a purchase item.');
                    }
                    $product = DB::table('products')
                        ->where('id', $item->product_id)
                        ->where('business_id', $user->business_id)
                        ->lockForUpdate()
                        ->first();
                    if (!$product) {
                        throw new \DomainException('A purchase order product is no longer available.');
                    }

                    $inventory = DB::table('inventory')
                        ->where('business_id', $user->business_id)
                        ->where('branch_id', $order->branch_id)
                        ->where('product_id', $item->product_id)
                        ->lockForUpdate()
                        ->first();
                    $previousBranchStock = (int) ($inventory->quantity ?? 0);
                    $newBranchStock = $previousBranchStock + $requested;
                    $previousTotalStock = (int) $product->current_stock;
                    if ($previousTotalStock > 0 && (float) $product->cost_price <= 0) {
                        throw new \DomainException('Set a valid current unit cost before receiving stock for this product.');
                    }
                    $itemSubtotal = (float) DB::table('purchase_order_items')
                        ->where('purchase_order_id', $id)
                        ->sum('total_price');
                    $freightPerUnit = $itemSubtotal > 0
                        ? ((float) $order->transport_cost * (float) $item->unit_price / $itemSubtotal)
                        : 0.0;
                    $landedUnitCost = (float) $item->unit_price + $freightPerUnit;
                    $newTotalStock = $previousTotalStock + $requested;
                    $weightedAverageCost = $newTotalStock > 0
                        ? (($previousTotalStock * (float) $product->cost_price) + ($requested * $landedUnitCost)) / $newTotalStock
                        : $landedUnitCost;
                    $now = now();

                    if ($inventory) {
                        DB::table('inventory')->where('id', $inventory->id)->update([
                            'quantity' => $newBranchStock,
                            'last_updated' => $now,
                        ]);
                    } else {
                        DB::table('inventory')->insert([
                            'business_id' => $user->business_id,
                            'branch_id' => $order->branch_id,
                            'product_id' => $item->product_id,
                            'quantity' => $newBranchStock,
                            'last_updated' => $now,
                        ]);
                    }
                    DB::table('products')->where('id', $item->product_id)->where('business_id', $user->business_id)->update([
                        'current_stock' => $newTotalStock,
                        'cost_price' => round($weightedAverageCost, 2),
                        'updated_at' => $now,
                    ]);
                    DB::table('purchase_order_items')->where('id', $item->id)->update([
                        'received_qty' => (int) $item->received_qty + $requested,
                    ]);
                    DB::table('stock_movements')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $order->branch_id,
                        'product_id' => $item->product_id,
                        'movement_type' => 'in',
                        'quantity' => $requested,
                        'previous_stock' => $previousBranchStock,
                        'new_stock' => $newBranchStock,
                        'reference_type' => 'purchase_order',
                        'reference_id' => $id,
                        'notes' => 'Stock received for purchase order ' . $order->po_number,
                        'created_by' => $user->id,
                        'created_at' => $now,
                    ]);
                }
                if ($requestedQty < 1) {
                    throw new \DomainException('Enter at least one received item quantity.');
                }

                $outstanding = DB::table('purchase_order_items')
                    ->where('purchase_order_id', $id)
                    ->whereRaw('received_qty < quantity')
                    ->exists();
                DB::table('purchase_orders')->where('id', $id)->update([
                    'status' => $outstanding ? 'partial' : 'received',
                    'updated_at' => now(),
                ]);
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }

        return $this->success($this->getPurchaseOrderPayload($id, (int) $user->business_id), 'Purchase stock received');
    }

    public function expenseCategories(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $categories = DB::table('expense_categories')
            ->where('business_id', $user->business_id)
            ->orderBy('name')
            ->get(['id', 'business_id', 'name', 'description', 'status', 'created_at'])
            ->map(fn ($category): array => [
                'id' => (int) $category->id,
                'businessId' => (int) $category->business_id,
                'name' => $category->name,
                'description' => $category->description,
                'status' => $category->status,
                'createdAt' => $category->created_at,
            ]);

        return $this->success($categories, 'Expense categories retrieved');
    }

    public function expenses(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'approvalStatus' => ['sometimes', 'in:pending,approved,rejected'],
            'categoryId' => ['sometimes', 'integer', 'min:1'],
            'search' => ['sometimes', 'string', 'max:200'],
            'startDate' => ['sometimes', 'date'],
            'endDate' => ['sometimes', 'date', 'after_or_equal:startDate'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 10;
        $query = DB::table('expenses as e')
            ->join('expense_categories as c', function ($join): void {
                $join->on('c.id', '=', 'e.category_id')->on('c.business_id', '=', 'e.business_id');
            })
            ->where('e.business_id', $user->business_id)
            ->when($user->branch_id, fn ($builder) => $builder->where('e.branch_id', $user->branch_id));
        if (!empty($validated['approvalStatus'])) {
            $query->where('e.approval_status', $validated['approvalStatus']);
        }
        if (!empty($validated['categoryId'])) {
            $query->where('e.category_id', $validated['categoryId']);
        }
        if (!empty($validated['search'])) {
            $search = '%' . trim($validated['search']) . '%';
            $query->where(function ($builder) use ($search): void {
                $builder->where('e.description', 'like', $search)
                    ->orWhere('c.name', 'like', $search);
            });
        }
        if (!empty($validated['startDate'])) {
            $query->where('e.expense_date', '>=', $validated['startDate']);
        }
        if (!empty($validated['endDate'])) {
            $query->where('e.expense_date', '<=', $validated['endDate']);
        }
        $total = (clone $query)->count('e.id');
        $summary = (clone $query)
            ->selectRaw('COUNT(e.id) AS total_count')
            ->selectRaw('COALESCE(SUM(e.amount), 0) AS total_amount')
            ->selectRaw("COALESCE(SUM(CASE WHEN e.approval_status = 'approved' THEN e.amount ELSE 0 END), 0) AS approved_amount")
            ->selectRaw("COALESCE(SUM(CASE WHEN e.approval_status = 'pending' THEN e.amount ELSE 0 END), 0) AS pending_amount")
            ->selectRaw("COALESCE(SUM(CASE WHEN e.approval_status = 'rejected' THEN e.amount ELSE 0 END), 0) AS rejected_amount")
            ->first();
        $rows = $query->orderByDesc('e.expense_date')
            ->orderByDesc('e.id')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get([
                'e.id', 'e.business_id', 'e.branch_id', 'e.expense_number',
                'e.category_id', 'e.description', 'e.amount', 'e.expense_date',
                'e.payment_method', 'e.receipt', 'e.approval_status', 'e.notes',
                'e.created_by', 'e.created_at', 'e.updated_at', 'c.name as category_name',
            ])
            ->map(fn ($expense): array => $this->formatExpense($expense));

        return response()->json([
            'success' => true,
            'message' => 'Expenses retrieved',
            'data' => $rows,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)],
            'summary' => [
                'totalCount' => (int) $summary->total_count,
                'totalAmount' => (float) $summary->total_amount,
                'approvedAmount' => (float) $summary->approved_amount,
                'pendingAmount' => (float) $summary->pending_amount,
                'rejectedAmount' => (float) $summary->rejected_amount,
            ],
        ]);
    }

    public function expense(Request $request, int $id): JsonResponse
    {
        $expense = $this->findExpense($id, $this->user($request));
        if (!$expense) {
            return response()->json(['success' => false, 'message' => 'Expense not found'], 404);
        }

        return $this->success($this->formatExpense($expense), 'Expense retrieved');
    }

    public function createExpense(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branchId' => ['required', 'integer', 'min:1'],
            'categoryId' => ['required', 'integer', 'min:1'],
            'description' => ['required', 'string', 'max:2000'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'expenseDate' => ['required', 'date'],
            'paymentMethod' => ['nullable', 'in:cash,mobile_money,bank_transfer,cheque,card'],
            'receipt' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        $branch = DB::table('branches')
            ->where('id', $data['branchId'])
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->when($user->branch_id, fn ($query) => $query->where('id', $user->branch_id))
            ->exists();
        $category = DB::table('expense_categories')
            ->where('id', $data['categoryId'])
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->exists();
        if (!$branch || !$category) {
            return response()->json(['success' => false, 'message' => 'Select an active branch and expense category belonging to your business'], 422);
        }

        $now = now();
        $expenseNumber = 'EXP-' . $data['branchId'] . '-' . now()->format('ymdHis') . '-' . Str::upper(Str::random(4));
        $id = DB::table('expenses')->insertGetId([
            'business_id' => $user->business_id,
            'branch_id' => $data['branchId'],
            'expense_number' => $expenseNumber,
            'category_id' => $data['categoryId'],
            'description' => trim($data['description']),
            'amount' => $data['amount'],
            'expense_date' => $data['expenseDate'],
            'payment_method' => $data['paymentMethod'] ?? null,
            'receipt' => $data['receipt'] ?? null,
            'approval_status' => 'pending',
            'notes' => $data['notes'] ?? null,
            'created_by' => $user->id,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return $this->success($this->formatExpense($this->findExpense($id, $user)), 'Expense recorded and awaiting approval', 201);
    }

    public function updateExpense(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'categoryId' => ['sometimes', 'integer', 'min:1'],
            'description' => ['sometimes', 'string', 'max:2000'],
            'amount' => ['sometimes', 'numeric', 'gt:0'],
            'expenseDate' => ['sometimes', 'date'],
            'paymentMethod' => ['sometimes', 'nullable', 'in:cash,mobile_money,bank_transfer,cheque,card'],
            'receipt' => ['sometimes', 'nullable', 'string', 'max:255'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        $expense = DB::table('expenses')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->first();
        if (!$expense) {
            return response()->json(['success' => false, 'message' => 'Expense not found'], 404);
        }
        if ($expense->approval_status !== 'pending') {
            return response()->json(['success' => false, 'message' => 'Only pending expenses can be edited'], 409);
        }
        if (isset($data['categoryId']) && !DB::table('expense_categories')
            ->where('id', $data['categoryId'])
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->exists()) {
            return response()->json(['success' => false, 'message' => 'Expense category not found or inactive'], 422);
        }
        $updates = [];
        foreach ([
            'categoryId' => 'category_id',
            'description' => 'description',
            'amount' => 'amount',
            'expenseDate' => 'expense_date',
            'paymentMethod' => 'payment_method',
            'receipt' => 'receipt',
            'notes' => 'notes',
        ] as $input => $column) {
            if (array_key_exists($input, $data)) {
                $updates[$column] = $input === 'description' ? trim($data[$input]) : $data[$input];
            }
        }
        $updates['updated_at'] = now();
        DB::table('expenses')->where('id', $id)->where('business_id', $user->business_id)->update($updates);

        return $this->success($this->formatExpense($this->findExpense($id, $user)), 'Expense updated');
    }

    public function approveExpense(Request $request, int $id): JsonResponse
    {
        return $this->updateExpenseApproval($request, $id, 'approved');
    }

    public function rejectExpense(Request $request, int $id): JsonResponse
    {
        return $this->updateExpenseApproval($request, $id, 'rejected');
    }

    public function deleteExpense(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $deleted = DB::table('expenses')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->whereIn('approval_status', ['pending', 'rejected'])
            ->delete();
        if (!$deleted) {
            return response()->json(['success' => false, 'message' => 'Expense not found or already approved'], 404);
        }

        return $this->success(null, 'Expense deleted');
    }

    public function recordInventoryException(Request $request): JsonResponse
    {
        $data = $request->validate([
            'businessId' => ['required', 'integer'],
            'branchId' => ['required', 'integer'],
            'productId' => ['required', 'integer'],
            'exceptionType' => ['required', 'in:damaged,expired,returned,lost'],
            'quantity' => ['required', 'integer', 'min:1'],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
        $user = $this->user($request);
        if ((int) $user->business_id !== (int) $data['businessId']) {
            return response()->json(['success' => false, 'message' => 'Business not found'], 404);
        }
        $branch = $this->branchForUser($user, (int) $data['branchId']);
        try {
            $result = DB::transaction(function () use ($data, $user, $branch): array {
                $product = DB::table('products')->where('id', $data['productId'])
                    ->where('business_id', $user->business_id)->lockForUpdate()->first();
                if (!$product) {
                    throw new \DomainException('Product not found');
                }
                $inventory = DB::table('inventory')->where('business_id', $user->business_id)
                    ->where('branch_id', $branch->id)->where('product_id', $product->id)
                    ->lockForUpdate()->first();
                $previous = (int) ($inventory->quantity ?? 0);
                $quantity = (int) $data['quantity'];
                if ($quantity > $previous) {
                    throw new \DomainException("Insufficient stock. Available: {$previous}.");
                }
                $now = now();
                $newQuantity = $previous - $quantity;
                if ($inventory) {
                    DB::table('inventory')->where('id', $inventory->id)->update([
                        'quantity' => $newQuantity,
                        'last_updated' => $now,
                    ]);
                } else {
                    throw new \DomainException('No inventory record exists for this branch.');
                }
                $totalStock = (int) DB::table('inventory')->where('business_id', $user->business_id)
                    ->where('product_id', $product->id)->sum('quantity');
                DB::table('products')->where('id', $product->id)->update([
                    'current_stock' => $totalStock,
                    'updated_at' => $now,
                ]);
                $movementId = DB::table('stock_movements')->insertGetId([
                    'business_id' => $user->business_id,
                    'branch_id' => $branch->id,
                    'product_id' => $product->id,
                    'movement_type' => 'out',
                    'quantity' => $quantity,
                    'previous_stock' => $previous,
                    'new_stock' => $newQuantity,
                    'reference_type' => $data['exceptionType'],
                    'reference_id' => null,
                    'notes' => trim(($data['reference'] ? $data['reference'] . ': ' : '') . ($data['notes'] ?? 'Inventory exception')),
                    'created_by' => $user->id,
                    'created_at' => $now,
                ]);
                return [
                    'movementId' => $movementId,
                    'exceptionType' => $data['exceptionType'],
                    'quantity' => $quantity,
                    'previousStock' => $previous,
                    'newStock' => $newQuantity,
                    'productId' => (int) $product->id,
                    'recordedAt' => $now->toISOString(),
                ];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }
        return $this->success($result, 'Inventory exception recorded', 201);
    }

    public function inventoryAlerts(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'severity' => ['sometimes', 'in:low,medium,high,critical'],
            'isResolved' => ['sometimes', 'boolean'],
            'alertType' => ['sometimes', 'string', 'max:50'],
        ]);
        $user = $this->user($request);
        if (!Schema::hasTable('inventory_alerts')) {
            return $this->success(['data' => [], 'pagination' => ['page' => 1, 'limit' => 20, 'total' => 0, 'totalPages' => 0]], 'Inventory alerts table not available');
        }
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 20;
        $query = DB::table('inventory_alerts')->where('business_id', $user->business_id);
        if (!empty($validated['severity'])) {
            $query->where('severity', $validated['severity']);
        }
        if (isset($validated['isResolved'])) {
            $query->where('is_resolved', $validated['isResolved'] ? 1 : 0);
        }
        if (!empty($validated['alertType'])) {
            $query->where('alert_type', $validated['alertType']);
        }
        if ($user->branch_id) {
            $query->where(function ($q) use ($user): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $user->branch_id);
            });
        }
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get(['id', 'business_id', 'branch_id', 'product_id', 'alert_type', 'severity', 'title', 'message', 'is_resolved', 'resolved_at', 'created_at'])
            ->map(fn ($row): array => [
                'id' => (int) $row->id,
                'businessId' => (int) $row->business_id,
                'branchId' => $row->branch_id ? (int) $row->branch_id : null,
                'productId' => $row->product_id ? (int) $row->product_id : null,
                'alertType' => $row->alert_type,
                'severity' => $row->severity,
                'title' => $row->title,
                'message' => $row->message,
                'isResolved' => (bool) $row->is_resolved,
                'resolvedAt' => $row->resolved_at,
                'createdAt' => $row->created_at,
            ]);

        return $this->success([
            'data' => $rows,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'totalPages' => (int) ceil($total / $limit)],
        ], 'Inventory alerts retrieved');
    }

    public function createInventoryAlert(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'productId' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'branchId' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'alertType' => ['required', 'string', 'max:50'],
            'severity' => ['required', 'in:low,medium,high,critical'],
            'title' => ['required', 'string', 'min:2', 'max:200'],
            'message' => ['required', 'string', 'min:2', 'max:2000'],
        ]);
        $user = $this->user($request);
        if (!Schema::hasTable('inventory_alerts')) {
            return response()->json(['success' => false, 'message' => 'Inventory alerts table not available'], 503);
        }
        if (!empty($validated['productId']) && !DB::table('products')->where('id', $validated['productId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Product does not belong to this business'], 422);
        }
        if (!empty($validated['branchId'])) {
            $branch = DB::table('branches')->where('id', $validated['branchId'])->where('business_id', $user->business_id)->where('status', 'active')->first();
            if (!$branch) {
                return response()->json(['success' => false, 'message' => 'Branch does not belong to this business or is inactive'], 422);
            }
        }
        $now = now();
        $id = DB::table('inventory_alerts')->insertGetId([
            'business_id' => $user->business_id,
            'branch_id' => $validated['branchId'] ?? null,
            'product_id' => $validated['productId'] ?? null,
            'alert_type' => trim($validated['alertType']),
            'severity' => $validated['severity'],
            'title' => trim($validated['title']),
            'message' => trim($validated['message']),
            'is_resolved' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $alert = DB::table('inventory_alerts')->where('id', $id)->first();
        return $this->success([
            'id' => (int) $alert->id,
            'businessId' => (int) $alert->business_id,
            'branchId' => $alert->branch_id ? (int) $alert->branch_id : null,
            'productId' => $alert->product_id ? (int) $alert->product_id : null,
            'alertType' => $alert->alert_type,
            'severity' => $alert->severity,
            'title' => $alert->title,
            'message' => $alert->message,
            'isResolved' => (bool) $alert->is_resolved,
            'createdAt' => $alert->created_at,
        ], 'Inventory alert created', 201);
    }

    public function resolveInventoryAlert(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        if (!Schema::hasTable('inventory_alerts')) {
            return response()->json(['success' => false, 'message' => 'Inventory alerts table not available'], 503);
        }
        $updated = DB::table('inventory_alerts')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->where('is_resolved', 0)
            ->update([
                'is_resolved' => 1,
                'resolved_at' => now(),
                'resolved_by' => $user->id,
                'updated_at' => now(),
            ]);
        if (!$updated) {
            return response()->json(['success' => false, 'message' => 'Inventory alert not found or already resolved'], 404);
        }
        return $this->success(null, 'Inventory alert resolved');
    }

    public function transactionHistory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'limit' => ['sometimes', 'integer', 'min:1', 'max:500'],
            'startDate' => ['sometimes', 'date_format:Y-m-d'],
            'endDate' => ['sometimes', 'date_format:Y-m-d'],
        ]);
        $user = $this->user($request);
        $limit = $validated['limit'] ?? 100;
        $start = $validated['startDate'] ?? null;
        $end = $validated['endDate'] ?? null;
        $transactions = [];

        $sales = DB::table('sales')->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->when($start, fn ($q) => $q->whereDate('sale_date', '>=', $start))
            ->when($end, fn ($q) => $q->whereDate('sale_date', '<=', $end))
            ->orderByDesc('sale_date')->limit($limit)
            ->get(['id', 'sale_number', 'sale_date', 'total_amount', 'status'])
            ->each(fn ($row) => $transactions[] = [
                'type' => 'sale', 'id' => (int) $row->id, 'reference' => $row->sale_number,
                'date' => $row->sale_date, 'amount' => (float) $row->total_amount, 'status' => $row->status,
            ]);

        $purchases = DB::table('purchase_orders')->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->when($start, fn ($q) => $q->whereDate('order_date', '>=', $start))
            ->when($end, fn ($q) => $q->whereDate('order_date', '<=', $end))
            ->orderByDesc('order_date')->limit($limit)
            ->get(['id', 'po_number', 'order_date', 'total_amount', 'status'])
            ->each(fn ($row) => $transactions[] = [
                'type' => 'purchase', 'id' => (int) $row->id, 'reference' => $row->po_number,
                'date' => $row->order_date, 'amount' => (float) $row->total_amount, 'status' => $row->status,
            ]);

        $expenses = DB::table('expenses')->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->when($start, fn ($q) => $q->whereDate('expense_date', '>=', $start))
            ->when($end, fn ($q) => $q->whereDate('expense_date', '<=', $end))
            ->orderByDesc('expense_date')->limit($limit)
            ->get(['id', 'expense_number', 'expense_date', 'amount', 'approval_status'])
            ->each(fn ($row) => $transactions[] = [
                'type' => 'expense', 'id' => (int) $row->id, 'reference' => $row->expense_number ?: ('EXP-' . $row->id),
                'date' => $row->expense_date, 'amount' => (float) $row->amount, 'status' => $row->approval_status,
            ]);

        usort($transactions, fn ($a, $b) => strcmp((string) $b['date'], (string) $a['date']));
        return $this->success(array_slice($transactions, 0, $limit));
    }

    public function returnSale(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
            'refundMethod' => ['nullable', 'in:cash,bank,mobile_money,card,other'],
            'refundReference' => ['nullable', 'string', 'max:100'],
        ]);
        $user = $this->user($request);
        try {
            $result = DB::transaction(function () use ($data, $user, $id): array {
                $refundMethod = $data['refundMethod'] ?? null;
                $refundId = null;
                $refundAmount = 0.0;
                $sale = DB::table('sales')
                    ->where('id', $id)
                    ->where('business_id', $user->business_id)
                    ->whereIn('status', ['completed'])
                    ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
                    ->lockForUpdate()
                    ->first();
                if (!$sale) {
                    throw new \DomainException('Completed sale not found or it has already been returned.');
                }
                $items = DB::table('sale_items')
                    ->where('sale_id', $id)
                    ->where('business_id', $user->business_id)
                    ->get();
                $now = now();
                if ($refundMethod !== null) {
                    $refundAmount = round((float) $sale->paid_amount, 2);
                    if ($refundAmount > 0) {
                        $refundId = DB::table('sale_refunds')->insertGetId([
                            'business_id' => $user->business_id,
                            'sale_id' => (int) $sale->id,
                            'amount' => $refundAmount,
                            'refund_method' => $refundMethod,
                            'reference' => $data['refundReference'] ?? null,
                            'notes' => 'Refund for returned sale ' . $sale->sale_number,
                            'created_by' => $user->id,
                            'refunded_at' => $now,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
                foreach ($items as $item) {
                    $inventory = DB::table('inventory')
                        ->where('business_id', $user->business_id)
                        ->where('branch_id', $sale->branch_id)
                        ->where('product_id', $item->product_id)
                        ->lockForUpdate()
                        ->first();
                    $previous = (int) ($inventory->quantity ?? 0);
                    $newQuantity = $previous + (int) $item->quantity;
                    if ($inventory) {
                        DB::table('inventory')->where('id', $inventory->id)->update([
                            'quantity' => $newQuantity,
                            'last_updated' => $now,
                        ]);
                    } else {
                        DB::table('inventory')->insert([
                            'business_id' => $user->business_id,
                            'branch_id' => $sale->branch_id,
                            'product_id' => $item->product_id,
                            'quantity' => $newQuantity,
                            'last_updated' => $now,
                        ]);
                    }
                    $totalStock = (int) DB::table('inventory')
                        ->where('business_id', $user->business_id)
                        ->where('product_id', $item->product_id)
                        ->sum('quantity');
                    DB::table('products')->where('id', $item->product_id)->update([
                        'current_stock' => $totalStock,
                        'updated_at' => $now,
                    ]);
                    DB::table('stock_movements')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $sale->branch_id,
                        'product_id' => $item->product_id,
                        'movement_type' => 'in',
                        'quantity' => (int) $item->quantity,
                        'previous_stock' => $previous,
                        'new_stock' => $newQuantity,
                        'reference_type' => 'sale_return',
                        'reference_id' => $sale->id,
                        'notes' => $data['reason'],
                        'created_by' => $user->id,
                        'created_at' => $now,
                    ]);
                }

                if ($sale->customer_id) {
                    $outstanding = (float) $sale->balance;
                    if ($outstanding > 0) {
                        $customer = DB::table('customers')->where('id', $sale->customer_id)
                            ->where('business_id', $user->business_id)
                            ->lockForUpdate()->first();
                        if ($customer) {
                            DB::table('customers')->where('id', $sale->customer_id)
                                ->where('business_id', $user->business_id)
                                ->update(['balance' => max(0, round((float) $customer->balance - $outstanding, 2)), 'updated_at' => $now]);
                        }
                    }
                }
                DB::table('sales')->where('id', $sale->id)->update([
                    'status' => 'returned',
                    'balance' => 0,
                    'paid_amount' => 0,
                    'payment_status' => $refundAmount > 0 ? 'refunded' : 'paid',
                    'notes' => trim(($sale->notes ? $sale->notes . "\n" : '') . 'Return: ' . $data['reason']),
                    'updated_at' => $now,
                ]);
                return [
                    'saleId' => (int) $sale->id,
                    'status' => 'returned',
                    'returnedAmount' => (float) $sale->total_amount,
                    'refundId' => $refundId ? (int) $refundId : null,
                    'refundAmount' => $refundAmount,
                    'refundMethod' => $refundMethod,
                    'itemsRestocked' => $items->count(),
                    'recordedAt' => $now->toISOString(),
                    'reason' => $data['reason'],
                ];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }
        return $this->success($result, 'Sale return recorded', 201);
    }

    public function salesCatalog(Request $request): JsonResponse
    {
        $request->validate(['branchId' => ['sometimes', 'integer']]);
        $user = $this->user($request);
        $branchId = $user->branch_id
            ? (int) $user->branch_id
            : (int) $request->query('branchId', 0);
        $branchesQuery = DB::table('branches')
            ->where('business_id', $user->business_id)
            ->where('status', 'active');
        if ($user->branch_id) {
            $branchesQuery->where('id', $user->branch_id);
        }
        $branches = $branchesQuery->orderBy('name')->get(['id', 'name', 'code']);
        if ($branchId && !$branches->contains(fn ($branch) => (int) $branch->id === $branchId)) {
            return response()->json(['success' => false, 'message' => 'Branch does not belong to this business'], 422);
        }

        $products = collect();
        if ($branchId) {
            $products = DB::table('inventory')
                ->join('products', function ($join): void {
                    $join->on('products.id', '=', 'inventory.product_id')
                        ->on('products.business_id', '=', 'inventory.business_id');
                })
                ->where('inventory.business_id', $user->business_id)
                ->where('inventory.branch_id', $branchId)
                ->where('products.status', 'active')
                ->where('inventory.quantity', '>', 0)
                ->orderBy('products.name')
                ->get([
                    'products.id',
                    'products.product_code as productCode',
                    'products.name',
                    'products.selling_price as sellingPrice',
                    'products.unit',
                    'inventory.quantity',
                ])
                ->map(fn ($product) => [
                    'id' => (int) $product->id,
                    'productCode' => $product->productCode,
                    'name' => $product->name,
                    'sellingPrice' => (float) $product->sellingPrice,
                    'unit' => $product->unit,
                    'quantity' => (int) $product->quantity,
                ]);
        }

        $business = DB::table('businesses')->where('id', $user->business_id)->first(['currency']);
        return $this->success([
            'currency' => ($business->currency ?? null) ?: 'TZS',
            'branches' => $branches,
            'products' => $products,
        ]);
    }

    public function sales(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:completed,cancelled,returned'],
        ]);
        $user = $this->user($request);
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 20;
        $query = DB::table('sales')
            ->leftJoin('customers', function ($join): void {
                $join->on('customers.id', '=', 'sales.customer_id')
                    ->on('customers.business_id', '=', 'sales.business_id');
            })
            ->where('sales.business_id', $user->business_id)
            ->when($user->branch_id, fn ($builder) => $builder->where('sales.branch_id', $user->branch_id));
        if (!empty($validated['status'])) {
            $query->where('sales.status', $validated['status']);
        }
        if (!empty($validated['search'])) {
            $search = '%' . addcslashes($validated['search'], '%_\\') . '%';
            $query->where(function ($subQuery) use ($search): void {
                $subQuery->where('sales.sale_number', 'like', $search)
                    ->orWhere('customers.full_name', 'like', $search);
            });
        }

        $total = (clone $query)->count('sales.id');
        $rows = $query->orderByDesc('sales.created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get([
                'sales.id',
                'sales.sale_number as saleNumber',
                'sales.sale_date as saleDate',
                'sales.subtotal',
                'sales.total_amount as totalAmount',
                'sales.paid_amount as paidAmount',
                'sales.balance',
                'sales.status',
                'sales.payment_status as paymentStatus',
                'sales.payment_method as paymentMethod',
                'customers.id as customerId',
                'customers.full_name as customerName',
            ])
            ->map(function ($sale): array {
                return [
                    'id' => (int) $sale->id,
                    'saleNumber' => $sale->saleNumber,
                    'saleDate' => $sale->saleDate,
                    'subtotal' => $sale->subtotal,
                    'totalAmount' => $sale->totalAmount,
                    'paidAmount' => $sale->paidAmount,
                    'balance' => $sale->balance,
                    'status' => $sale->status,
                    'paymentStatus' => $sale->paymentStatus,
                    'paymentMethod' => $sale->paymentMethod,
                    'customer' => $sale->customerId ? ['id' => (int) $sale->customerId, 'fullName' => $sale->customerName] : null,
                    '_count' => ['items' => DB::table('sale_items')->where('sale_id', $sale->id)->count()],
                ];
            });

        return response()->json([
            'success' => true,
            'message' => 'Sales retrieved',
            'data' => $rows,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'totalPages' => (int) ceil($total / $limit)],
        ]);
    }

    public function createSale(Request $request): JsonResponse
    {
        $data = $request->validate([
            'branchId' => ['required', 'integer'],
            'customerId' => ['nullable', 'integer'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.productId' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'discountPercent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'discountAmount' => ['sometimes', 'numeric', 'min:0'],
            'taxAmount' => ['sometimes', 'numeric', 'min:0'],
            'paymentMethod' => ['required', 'in:cash,bank,mobile_money,card,other'],
            'paidAmount' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        if ($user->branch_id && (int) $user->branch_id !== (int) $data['branchId']) {
            return response()->json(['success' => false, 'message' => 'You cannot record sales for another branch'], 403);
        }
        if (!DB::table('branches')->where('id', $data['branchId'])->where('business_id', $user->business_id)->where('status', 'active')->exists()) {
            return response()->json(['success' => false, 'message' => 'Branch does not belong to this business'], 422);
        }
        if (!empty($data['customerId']) && !DB::table('customers')
            ->where('id', $data['customerId'])->where('business_id', $user->business_id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Customer does not belong to this business'], 422);
        }

        try {
            $sale = DB::transaction(function () use ($data, $user): array {
                $items = [];
                $subtotal = 0.0;
                $requestedItems = collect($data['items'])
                    ->groupBy('productId')
                    ->map(fn ($productItems, $productId) => [
                        'productId' => (int) $productId,
                        'quantity' => $productItems->sum('quantity'),
                    ])
                    ->sortKeys();
                foreach ($requestedItems as $item) {
                    $product = DB::table('products')
                        ->where('id', $item['productId'])
                        ->where('business_id', $user->business_id)
                        ->where('status', 'active')
                        ->lockForUpdate()
                        ->first();
                    if (!$product) {
                        throw new \DomainException("Product {$item['productId']} is unavailable.");
                    }

                    $inventory = DB::table('inventory')
                        ->where('business_id', $user->business_id)
                        ->where('branch_id', $data['branchId'])
                        ->where('product_id', $product->id)
                        ->lockForUpdate()
                        ->first();
                    if (!$inventory || (int) $inventory->quantity < (int) $item['quantity']) {
                        throw new \DomainException("Insufficient stock for {$product->name}.");
                    }

                    $unitPrice = (float) $product->selling_price;
                    $totalPrice = $unitPrice * (int) $item['quantity'];
                    $items[] = ['product' => $product, 'quantity' => (int) $item['quantity'], 'unitPrice' => $unitPrice, 'totalPrice' => $totalPrice, 'inventory' => $inventory];
                    $subtotal += $totalPrice;
                }

                $subtotal = round($subtotal, 2);
                $discountAmount = round((float) ($data['discountAmount'] ?? 0), 2);
                if ($discountAmount === 0.0 && !empty($data['discountPercent'])) {
                    $discountAmount = round($subtotal * ((float) $data['discountPercent'] / 100), 2);
                }
                $taxAmount = round((float) ($data['taxAmount'] ?? 0), 2);
                if ($discountAmount > $subtotal) {
                    throw new \DomainException('Discount cannot exceed the subtotal.');
                }
                $totalAmount = round($subtotal - $discountAmount + $taxAmount, 2);
                $paidAmount = round((float) $data['paidAmount'], 2);
                if ($paidAmount > $totalAmount) {
                    throw new \DomainException('Amount paid cannot exceed the sale total.');
                }
                $balance = round(max(0.0, $totalAmount - $paidAmount), 2);
                if ($balance > 0 && empty($data['customerId'])) {
                    throw new \DomainException('Select a customer to record an outstanding balance.');
                }

                $branch = DB::table('branches')->where('id', $data['branchId'])->first(['code']);
                $saleNumber = 'SAL-' . $branch->code . '-' . now()->format('ymd-His') . '-' . Str::upper(Str::random(4));
                $now = now();
                $saleId = DB::table('sales')->insertGetId([
                    'business_id' => $user->business_id,
                    'branch_id' => $data['branchId'],
                    'sale_number' => $saleNumber,
                    'customer_id' => $data['customerId'] ?? null,
                    'sale_date' => $now,
                    'subtotal' => $subtotal,
                    'discount_percent' => $data['discountPercent'] ?? 0,
                    'discount_amount' => $discountAmount,
                    'tax_amount' => $taxAmount,
                    'total_amount' => $totalAmount,
                    'paid_amount' => $paidAmount,
                    'balance' => $balance,
                    'payment_status' => $paidAmount <= 0 ? 'unpaid' : ($balance <= 0 ? 'paid' : 'partial'),
                    'payment_method' => $data['paymentMethod'],
                    'notes' => $data['notes'] ?? null,
                    'status' => 'completed',
                    'created_by' => $user->id,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                foreach ($items as $item) {
                    $newQuantity = (int) $item['inventory']->quantity - $item['quantity'];
                    DB::table('sale_items')->insert([
                        'business_id' => $user->business_id,
                        'sale_id' => $saleId,
                        'product_id' => $item['product']->id,
                        'quantity' => $item['quantity'],
                        'unit_price' => $item['unitPrice'],
                        'unit_cost' => (float) $item['product']->cost_price > 0 ? $item['product']->cost_price : null,
                        'total_price' => $item['totalPrice'],
                        'created_at' => $now,
                    ]);
                    DB::table('inventory')->where('id', $item['inventory']->id)->update([
                        'quantity' => $newQuantity,
                        'last_updated' => $now,
                    ]);
                    $totalStock = (int) DB::table('inventory')->where('business_id', $user->business_id)
                        ->where('product_id', $item['product']->id)->sum('quantity');
                    DB::table('products')->where('id', $item['product']->id)->update([
                        'current_stock' => $totalStock,
                        'updated_at' => $now,
                    ]);
                    DB::table('stock_movements')->insert([
                        'business_id' => $user->business_id,
                        'branch_id' => $data['branchId'],
                        'product_id' => $item['product']->id,
                        'movement_type' => 'out',
                        'quantity' => $item['quantity'],
                        'previous_stock' => $item['inventory']->quantity,
                        'new_stock' => $newQuantity,
                        'reference_type' => 'sale',
                        'reference_id' => $saleId,
                        'notes' => 'Stock issued for sale',
                        'created_by' => $user->id,
                        'created_at' => $now,
                    ]);
                }

                if ($balance > 0 && !empty($data['customerId'])) {
                    $updatedCustomers = DB::table('customers')
                        ->where('id', $data['customerId'])
                        ->where('business_id', $user->business_id)
                        ->increment('balance', $balance, ['updated_at' => $now]);
                    if ($updatedCustomers !== 1) {
                        throw new \DomainException('Customer is no longer available for this sale.');
                    }
                }

                return [
                    'id' => $saleId,
                    'saleNumber' => $saleNumber,
                    'saleDate' => $now->toISOString(),
                    'subtotal' => $subtotal,
                    'totalAmount' => $totalAmount,
                    'paidAmount' => $paidAmount,
                    'balance' => $balance,
                    'status' => 'completed',
                    'paymentStatus' => $paidAmount <= 0 ? 'unpaid' : ($balance <= 0 ? 'paid' : 'partial'),
                    'paymentMethod' => $data['paymentMethod'],
                    '_count' => ['items' => count($items)],
                ];
            });
        } catch (\DomainException $error) {
            return response()->json(['success' => false, 'message' => $error->getMessage()], 422);
        }

        return $this->success($sale, 'Sale recorded', 201);
    }

    public function productProfile(
        Request $request,
        RetailProductPerformanceAnalyzer $performanceAnalyzer,
        RetailProductClassifier $classifier,
        RetailSalesForecaster $forecaster,
        int $id
    ): JsonResponse {
        $validated = $request->validate([
            'period' => ['sometimes', 'in:daily,weekly,monthly,quarterly,yearly,7,30,90,365'],
        ]);
        $period = $validated['period'] ?? 'monthly';
        $periodDays = match ($period) {
            'daily', '7' => 7,
            'weekly', '30', 'monthly' => 30,
            'quarterly', '90' => 90,
            'yearly', '365' => 365,
            default => 30,
        };
        $user = $this->user($request);
        $product = DB::table('products as p')
            ->leftJoin('categories as c', function ($join): void {
                $join->on('c.id', '=', 'p.category_id')
                    ->on('c.business_id', '=', 'p.business_id');
            })
            ->where('p.business_id', $user->business_id)
            ->where('p.id', $id)
            ->first([
                'p.id', 'p.name', 'p.sku', 'p.product_code', 'p.description', 'p.unit',
                'p.cost_price', 'p.selling_price', 'p.reorder_level', 'p.current_stock',
                'p.status', 'p.created_at', 'c.name as category_name',
            ]);
        if (!$product) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }

        $analysis = $performanceAnalyzer->analyze($user, $periodDays, $id);
        $row = $analysis['products'][0] ?? null;
        if (!$row) {
            return response()->json(['success' => false, 'message' => 'Product profile has no active performance record'], 404);
        }
        $classified = $classifier->classify([$row])[0];

        $salesHistory = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('si.product_id', $id)
            ->where('s.status', 'completed')
            ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
            ->orderByDesc('s.sale_date')
            ->limit(100)
            ->get(['s.sale_number', 's.sale_date', 'si.quantity', 'si.unit_price', 'si.total_price', 'si.unit_cost'])
            ->map(fn ($row) => (array) $row)
            ->all();

        $purchaseHistory = DB::table('purchase_orders as po')
            ->join('purchase_order_items as poi', function ($join): void {
                $join->on('poi.purchase_order_id', '=', 'po.id')->on('poi.business_id', '=', 'po.business_id');
            })
            ->where('po.business_id', $user->business_id)
            ->where('poi.product_id', $id)
            ->when($user->branch_id, fn ($q) => $q->where('po.branch_id', $user->branch_id))
            ->orderByDesc('po.order_date')
            ->limit(100)
            ->get(['po.po_number', 'po.order_date', 'po.status', 'poi.quantity', 'poi.received_qty', 'poi.unit_price', 'poi.total_price'])
            ->map(fn ($row) => (array) $row)
            ->all();

        $weeklyHistory = [];
        $weekStart = now()->startOfDay()->startOfWeek(Carbon::MONDAY)->subWeeks(12);
        for ($week = 0; $week < 12; $week++) {
            $date = $weekStart->copy()->addWeeks($week)->toDateString();
            $weeklyHistory[$date] = ['weekStart' => $date, 'sales' => 0.0, 'transactionCount' => 0];
        }
        $dailySales = DB::table('sales as s')
            ->join('sale_items as si', 'si.sale_id', '=', 's.id')
            ->where('s.business_id', $user->business_id)
            ->where('si.product_id', $id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $weekStart)
            ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
            ->selectRaw('DATE(s.sale_date) AS sale_date')
            ->selectRaw('SUM(si.quantity) AS quantity')
            ->selectRaw('COUNT(DISTINCT s.id) AS transaction_count')
            ->groupByRaw('DATE(s.sale_date)')
            ->get();
        foreach ($dailySales as $daily) {
            $date = Carbon::parse($daily->sale_date)->startOfWeek(Carbon::MONDAY)->toDateString();
            if (isset($weeklyHistory[$date])) {
                $weeklyHistory[$date]['sales'] += (float) $daily->quantity;
                $weeklyHistory[$date]['transactionCount'] += (int) $daily->transaction_count;
            }
        }
        $demandForecast = $forecaster->forecast(array_values($weeklyHistory));

        $stockRows = DB::table('inventory')
            ->where('business_id', $user->business_id)
            ->where('product_id', $id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->sum('quantity');

        return $this->success([
            'product' => [
                'id' => (int) $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'productCode' => $product->product_code,
                'description' => $product->description,
                'unit' => $product->unit,
                'categoryName' => $product->category_name,
                'costPrice' => (float) $product->cost_price,
                'sellingPrice' => (float) $product->selling_price,
                'reorderLevel' => (int) $product->reorder_level,
                'currentStock' => (int) $stockRows,
                'status' => $product->status,
                'createdAt' => $product->created_at,
            ],
            'performance' => $row,
            'classification' => [
                'classification' => $classified['classification'],
                'reasons' => $classified['classificationReasons'],
                'recommendation' => $classified['recommendation'],
                'confidence' => $classified['confidence'],
            ],
            'demandForecast' => $demandForecast,
            'salesHistory' => $salesHistory,
            'purchaseHistory' => $purchaseHistory,
            'limitations' => [
                'Gross profit and net-profit contribution are complete only where sale-time cost records exist.',
                'Demand forecast uses the transparent existing retail weekly trend and is not claimed to be a validated ML prediction.',
            ],
        ]);
    }

    public function productPerformance(
        Request $request,
        RetailProductPerformanceAnalyzer $analyzer,
        ?int $id = null
    ): JsonResponse {
        $validated = $request->validate([
            'period' => ['sometimes', 'in:daily,weekly,monthly,quarterly,yearly,7,30,90,365'],
        ]);
        $period = $validated['period'] ?? 'monthly';
        $periodDays = match ($period) {
            'daily', '7' => 7,
            'weekly', '30' => 30,
            'monthly' => 30,
            'quarterly', '90' => 90,
            'yearly', '365' => 365,
            default => 30,
        };
        return $this->success($analyzer->analyze($this->user($request), $periodDays, $id));
    }

    public function productClassifications(
        Request $request,
        RetailProductPerformanceAnalyzer $analyzer,
        RetailProductClassifier $classifier
    ): JsonResponse {
        $validated = $request->validate([
            'period' => ['sometimes', 'in:daily,weekly,monthly,quarterly,yearly,7,30,90,365'],
        ]);
        $period = $validated['period'] ?? 'monthly';
        $periodDays = match ($period) {
            'daily', '7' => 7,
            'weekly', '30', 'monthly' => 30,
            'quarterly', '90' => 90,
            'yearly', '365' => 365,
            default => 30,
        };
        $analysis = $analyzer->analyze($this->user($request), $periodDays);
        $classified = $classifier->classify($analysis['products']);
        $counts = [
            'high_performing' => count(array_filter($classified, fn ($row) => $row['classification'] === 'high_performing')),
            'stable_performing' => count(array_filter($classified, fn ($row) => $row['classification'] === 'stable_performing')),
            'low_performing' => count(array_filter($classified, fn ($row) => $row['classification'] === 'low_performing')),
            'high_risk' => count(array_filter($classified, fn ($row) => $row['classification'] === 'high_risk')),
        ];
        return $this->success([
            'periodDays' => $periodDays,
            'generatedAt' => now()->toISOString(),
            'counts' => $counts,
            'products' => $classified,
            'method' => 'transparent_rule_based_product_classification',
            'limitations' => [
                'Classifications require combined demand, profitability and inventory evidence.',
                'They are decision-support rules, not guaranteed conclusions or discontinuation instructions.',
            ],
        ]);
    }

    public function compareProducts(
        Request $request,
        RetailProductPerformanceAnalyzer $analyzer
    ): JsonResponse {
        $validated = $request->validate([
            'productIds' => ['required', 'string', 'max:500'],
            'period' => ['sometimes', 'in:daily,weekly,monthly,quarterly,yearly,7,30,90,365'],
        ]);
        $ids = collect(explode(',', $validated['productIds']))
            ->map(fn ($id) => (int) trim($id))
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->take(20)
            ->values();
        if ($ids->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'At least one product ID is required'], 422);
        }
        $period = $validated['period'] ?? 'monthly';
        $periodDays = match ($period) {
            'daily', '7' => 7,
            'weekly', '30', 'monthly' => 30,
            'quarterly', '90' => 90,
            'yearly', '365' => 365,
            default => 30,
        };
        $fullAnalysis = $analyzer->analyze($this->user($request), $periodDays);
        $rows = collect($fullAnalysis['products'])
            ->filter(fn (array $row): bool => $ids->contains($row['productId']))
            ->values();
        return $this->success([
            'periodDays' => $periodDays,
            'products' => $rows,
            'limitations' => ['Comparison uses the same period and same recorded-cost limitations for every product.'],
        ]);
    }

    public function dashboardIntelligence(
        Request $request,
        RetailProductPerformanceAnalyzer $performanceAnalyzer
    ): JsonResponse {
        $validated = $request->validate([
            'days' => ['sometimes', 'integer', 'in:7,30,90,365'],
            'categoryId' => ['sometimes', 'nullable', 'integer'],
            'productId' => ['sometimes', 'nullable', 'integer'],
        ]);
        $user = $this->user($request);
        $days = (int) ($validated['days'] ?? 30);
        $start = now()->startOfDay()->subDays($days - 1);
        $endExclusive = now()->startOfDay()->addDay();
        $productId = !empty($validated['productId']) ? (int) $validated['productId'] : null;

        $salesQuery = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $start)
            ->where('sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id));
        if ($productId) {
            $matchingSales = DB::table('sales as s')
                ->join('sale_items as si', 'si.sale_id', '=', 's.id')
                ->where('s.business_id', $user->business_id)
                ->where('si.product_id', $productId)
                ->where('s.status', 'completed')
                ->where('s.sale_date', '>=', $start)
                ->where('s.sale_date', '<', $endExclusive)
                ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
                ->selectRaw('DATE(s.sale_date) AS activity_date')
                ->selectRaw('SUM(si.total_price) AS sales')
                ->groupByRaw('DATE(s.sale_date)')
                ->orderByRaw('DATE(s.sale_date)')
                ->get();
        } else {
            $matchingSales = (clone $salesQuery)
                ->selectRaw('DATE(sale_date) AS activity_date')
                ->selectRaw('SUM(subtotal - discount_amount) AS sales')
                ->groupByRaw('DATE(sale_date)')
                ->orderByRaw('DATE(sale_date)')
                ->get();
        }

        $expenseQuery = DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $start->toDateString())
            ->where('expense_date', '<', $endExclusive->toDateString())
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id));
        $expensesByDay = (clone $expenseQuery)
            ->selectRaw('expense_date AS activity_date')
            ->selectRaw('SUM(amount) AS expenses')
            ->groupByRaw('expense_date')
            ->orderByRaw('expense_date')
            ->get()
            ->keyBy('activity_date');

        $dateMap = [];
        foreach ($matchingSales as $row) {
            $dateMap[$row->activity_date] = [
                'date' => $row->activity_date,
                'sales' => round((float) $row->sales, 2),
                'expenses' => round((float) (($expensesByDay[$row->activity_date] ?? null)->expenses ?? 0), 2),
            ];
        }
        foreach ($expensesByDay as $date => $row) {
            if (!isset($dateMap[$date])) {
                $dateMap[$date] = [
                    'date' => $date,
                    'sales' => 0.0,
                    'expenses' => round((float) $row->expenses, 2),
                ];
            }
        }
        ksort($dateMap);

        $purchaseQuery = DB::table('purchase_orders')
            ->where('business_id', $user->business_id)
            ->where('order_date', '>=', $start->toDateString())
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id));
        $totalPurchases = (float) (clone $purchaseQuery)->sum('total_amount');
        $totalExpenses = (float) (clone $expenseQuery)->sum('amount');

        $performance = $performanceAnalyzer->analyze($this->user($request), $days, $productId);
        $products = collect($performance['products']);
        $categoryId = !empty($validated['categoryId']) ? (int) $validated['categoryId'] : null;
        if ($categoryId) {
            $categoryName = DB::table('categories')->where('id', $categoryId)
                ->where('business_id', $user->business_id)->value('name');
            if ($categoryName) {
                $products = $products->filter(fn ($row) => $row['categoryName'] === $categoryName);
            }
        }
        $totalSales = ($productId || $categoryId)
            ? (float) $products->sum('revenue')
            : (float) (clone $salesQuery)->sum(DB::raw('subtotal - discount_amount'));

        $allProfitableOrLoss = $products->filter(fn ($row) => $row['grossProfit'] !== null)->values();
        $rankedProfit = $allProfitableOrLoss->sortByDesc('grossProfit')->values();
        $best = $rankedProfit->take(5)->map(fn ($row) => [
            'productId' => $row['productId'],
            'name' => $row['name'],
            'revenue' => $row['revenue'],
            'grossProfit' => $row['grossProfit'],
            'grossMarginPercent' => $row['grossMarginPercent'],
        ])->values();
        $worst = $allProfitableOrLoss->sortBy('grossProfit')->take(5)->map(fn ($row) => [
            'productId' => $row['productId'],
            'name' => $row['name'],
            'revenue' => $row['revenue'],
            'grossProfit' => $row['grossProfit'],
            'grossMarginPercent' => $row['grossMarginPercent'],
        ])->values();

        $grossProfit = ($productId || $categoryId)
            ? ($products->contains(fn ($row) => $row['costOfGoodsSold'] === null) ? null : round((float) $products->sum('grossProfit'), 2))
            : ($performance['summary']['totalGrossProfit'] ?? null);
        $netProfit = $grossProfit !== null ? $grossProfit - $totalExpenses : null;
        $inventoryValue = (float) $products->sum('inventoryValue');

        $previousStart = (clone $start)->subDays($days);
        $previousEnd = $start;
        $previousSales = (float) DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $previousStart)
            ->where('sale_date', '<', $previousEnd)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->sum(DB::raw('subtotal - discount_amount'));
        $previousPurchases = (float) DB::table('purchase_orders')
            ->where('business_id', $user->business_id)
            ->where('order_date', '>=', $previousStart->toDateString())
            ->where('order_date', '<', $previousEnd->toDateString())
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->sum('total_amount');
        $previousExpenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $previousStart->toDateString())
            ->where('expense_date', '<', $previousEnd->toDateString())
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->sum('amount');

        $customerDebt = (float) DB::table('customers')
            ->where('business_id', $user->business_id)
            ->where('balance', '>', 0)
            ->sum('balance');
        $supplierDebt = (float) DB::table('suppliers')
            ->where('business_id', $user->business_id)
            ->where('balance', '>', 0)
            ->sum('balance');

        $recentTransactions = DB::table('sales as s')
            ->leftJoin('customers as c', function ($join): void {
                $join->on('c.id', '=', 's.customer_id')->on('c.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
            ->orderByDesc('s.sale_date')
            ->limit(8)
            ->get(['s.id', 's.sale_number', 's.sale_date', 's.total_amount', 's.status', 's.payment_status', 'c.full_name as customer_name'])
            ->map(fn ($sale) => [
                'id' => (int) $sale->id,
                'reference' => $sale->sale_number,
                'date' => $sale->sale_date,
                'amount' => (float) $sale->total_amount,
                'status' => $sale->status,
                'paymentStatus' => $sale->payment_status ?? null,
                'customerName' => $sale->customer_name,
            ]);

        $alerts = [];
        if (Schema::hasTable('notifications')) {
            $notifications = DB::table('notifications')
                ->where('business_id', $user->business_id)
                ->where('is_read', false)
                ->orderByDesc('created_at')
                ->limit(5)
                ->get(['id', 'type', 'title', 'message', 'created_at'])
                ->map(fn ($notification) => [
                    'id' => (int) $notification->id,
                    'type' => $notification->type,
                    'title' => $notification->title,
                    'message' => $notification->message,
                    'createdAt' => $notification->created_at,
                    'source' => 'notification',
                ]);
            $alerts = array_merge($alerts, $notifications->all());
        }
        $lowStockCount = (int) DB::table('products as p')
            ->leftJoin('inventory as i', function ($join) use ($user): void {
                $join->on('i.product_id', '=', 'p.id')->on('i.business_id', '=', 'p.business_id');
                if ($user->branch_id) {
                    $join->where('i.branch_id', '=', $user->branch_id);
                }
            })
            ->where('p.business_id', $user->business_id)
            ->where('p.status', 'active')
            ->where('p.reorder_level', '>', 0)
            ->groupBy('p.id', 'p.reorder_level')
            ->havingRaw('COALESCE(SUM(i.quantity), 0) <= p.reorder_level')
            ->get(['p.id'])
            ->count();
        if ($lowStockCount > 0) {
            array_unshift($alerts, [
                'id' => null,
                'type' => 'inventory',
                'title' => 'Low-stock review required',
                'message' => "{$lowStockCount} active product(s) are at or below their reorder level.",
                'createdAt' => now()->toISOString(),
                'source' => 'inventory',
            ]);
        }

        $insights = [];
        if ($rankedProfit->isNotEmpty()) {
            $leader = $rankedProfit->first();
            $insights[] = [
                'title' => 'Strongest profit contributor',
                'message' => "{$leader['name']} produced the highest recorded gross profit in this period.",
                'value' => $leader['grossProfit'],
            ];
        }
        $lossLeader = $rankedProfit->where('grossProfit', '<', 0)->sortBy('grossProfit')->first();
        if ($lossLeader) {
            $insights[] = [
                'title' => 'Loss-making product',
                'message' => "{$lossLeader['name']} has a negative recorded gross profit.",
                'value' => $lossLeader['grossProfit'],
            ];
        }
        if ($previousSales > 0) {
            $salesChange = (($totalSales - $previousSales) / $previousSales) * 100;
            $insights[] = [
                'title' => 'Sales trend',
                'message' => abs($salesChange) < 0.05
                    ? 'Sales are broadly unchanged versus the prior comparable period.'
                    : ($salesChange > 0
                        ? 'Sales increased versus the prior comparable period.'
                        : 'Sales decreased versus the prior comparable period.'),
                'value' => round($salesChange, 2),
            ];
        }

        return $this->success([
            'periodDays' => $days,
            'filters' => [
                'categoryId' => $validated['categoryId'] ?? null,
                'productId' => $productId,
            ],
            'kpis' => [
                'salesRevenue' => round($totalSales, 2),
                'purchases' => round($totalPurchases, 2),
                'operatingExpenses' => round($totalExpenses, 2),
                'grossProfit' => $grossProfit,
                'netProfit' => $netProfit,
                'inventoryValue' => round($inventoryValue, 2),
                'customerDebt' => round($customerDebt, 2),
                'supplierDebt' => round($supplierDebt, 2),
                'outstandingDebts' => round($customerDebt + $supplierDebt, 2),
            ],
            'comparison' => [
                'salesRevenue' => $this->percentageChange($totalSales, $previousSales),
                'purchases' => $this->percentageChange($totalPurchases, $previousPurchases),
                'operatingExpenses' => $this->percentageChange($totalExpenses, $previousExpenses),
                'previousPeriod' => [
                    'salesRevenue' => round($previousSales, 2),
                    'purchases' => round($previousPurchases, 2),
                    'operatingExpenses' => round($previousExpenses, 2),
                ],
            ],
            'trend' => array_values($dateMap),
            'bestProducts' => $best,
            'worstProducts' => $worst,
            'slowMovingProducts' => $products->filter(fn ($row) => $row['slowMoving'] === true)->take(8)->map(fn ($row) => [
                'productId' => $row['productId'],
                'name' => $row['name'],
                'revenue' => $row['revenue'],
                'currentStock' => $row['currentStock'],
                'inventoryValue' => $row['inventoryValue'],
            ])->values(),
            'recentTransactions' => $recentTransactions,
            'alerts' => array_slice($alerts, 0, 8),
            'insights' => $insights,
            'movement' => [
                'fastMoving' => $products->where('fastMoving', true)->count(),
                'slowMoving' => $products->where('slowMoving', true)->count(),
                'capitalLocked' => $products->where('capitalLocked', true)->count(),
                'lossProducts' => $products->where('profitStatus', 'loss')->count(),
                'highRiskProducts' => $products->filter(fn ($row) => $row['capitalLocked'] === true || $row['profitStatus'] === 'loss')->count(),
            ],
            'limitations' => $performance['limitations'],
        ]);
    }

    public function detailedRiskAssessment(
        Request $request,
        RetailProductPerformanceAnalyzer $performanceAnalyzer,
        RetailRiskAssessmentEngine $riskEngine
    ): JsonResponse {
        $validated = $request->validate([
            'period' => ['sometimes', 'in:daily,weekly,monthly,quarterly,yearly,7,30,90,365'],
        ]);
        $period = $validated['period'] ?? 'monthly';
        $periodDays = match ($period) {
            'daily', '7' => 7,
            'weekly', '30', 'monthly' => 30,
            'quarterly', '90' => 90,
            'yearly', '365' => 365,
            default => 30,
        };
        $analysis = $performanceAnalyzer->analyze($this->user($request), $periodDays);
        return $this->success($riskEngine->assess($this->user($request), $analysis['products'], $periodDays));
    }

    public function dataQualitySummary(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $missingCostUnits = (int) DB::table('sale_items as si')
            ->join('sales as s', function ($join): void {
                $join->on('s.id', '=', 'si.sale_id')->on('s.business_id', '=', 'si.business_id');
            })
            ->where('si.business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
            ->whereNull('si.unit_cost')
            ->sum('si.quantity');
        $pendingExpenses = (int) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->where('approval_status', 'pending')
            ->count();
        $duplicateSubquery = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->select('sale_number')
            ->groupBy('sale_number')
            ->havingRaw('COUNT(*) > 1');
        $duplicateNumbers = (int) DB::query()->fromSub($duplicateSubquery, 'duplicate_sales')->count();

        $values = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', now()->subDays(90))
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->orderBy('sale_date')
            ->pluck('total_amount')
            ->map(fn ($value) => (float) $value)
            ->all();
        $outlierCount = 0;
        if (count($values) >= 8) {
            sort($values);
            $count = count($values);
            $median = $count % 2
                ? $values[intdiv($count, 2)]
                : ($values[intdiv($count, 2) - 1] + $values[intdiv($count, 2)]) / 2;
            $deviations = array_map(fn ($value) => abs($value - $median), $values);
            sort($deviations);
            $mad = $count % 2
                ? $deviations[intdiv($count, 2)]
                : ($deviations[intdiv($count, 2) - 1] + $deviations[intdiv($count, 2)]) / 2;
            if ($mad > 0) {
                foreach ($values as $value) {
                    $score = 0.6745 * ($value - $median) / $mad;
                    if (abs($score) >= 3.5) {
                        $outlierCount++;
                    }
                }
            } else {
                $q1 = $values[(int) floor(($count - 1) * 0.25)];
                $q3 = $values[(int) floor(($count - 1) * 0.75)];
                $iqr = $q3 - $q1;
                if ($iqr > 0) {
                    foreach ($values as $value) {
                        if ($value < $q1 - 1.5 * $iqr || $value > $q3 + 1.5 * $iqr) {
                            $outlierCount++;
                        }
                    }
                } else {
                    foreach ($values as $value) {
                        if (abs($value - $median) > 0.00001) {
                            $outlierCount++;
                        }
                    }
                }
            }
        }

        return $this->success([
            'missingCostUnits' => $missingCostUnits,
            'pendingExpenses' => $pendingExpenses,
            'duplicateSaleNumbers' => $duplicateNumbers,
            'outlierSales90Days' => $outlierCount,
            'generatedAt' => now()->toISOString(),
            'checks' => [
                'missingCostHistory' => $missingCostUnits === 0 ? 'passed' : 'review',
                'expenseApproval' => $pendingExpenses === 0 ? 'passed' : 'review',
                'duplicateTransactions' => $duplicateNumbers === 0 ? 'passed' : 'review',
                'salesOutliers' => $outlierCount === 0 ? 'passed' : 'review',
            ],
        ]);
    }

    public function profitLossForecast(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'horizonDays' => ['required', 'integer', 'in:7,30,90,180'],
            'historyDays' => ['sometimes', 'integer', 'in:30,90,365'],
        ]);
        $user = $this->user($request);
        $horizon = (int) $validated['horizonDays'];
        $historyDays = (int) ($validated['historyDays'] ?? 90);
        $today = now()->startOfDay();
        $start = $today->copy()->subDays($historyDays - 1);
        $endExclusive = $today->copy()->addDay();

        // Query sales headers and sale_items separately so multi-line sales never duplicate revenue.
        $salesSummary = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $start)
            ->where('sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->selectRaw('COALESCE(SUM(subtotal - discount_amount), 0) AS sales, COUNT(*) AS sales_count')
            ->first();

        $cogsSummary = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')
                    ->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $start)
            ->where('s.sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
            ->selectRaw('COALESCE(SUM(CASE WHEN si.unit_cost IS NOT NULL THEN si.quantity * si.unit_cost ELSE 0 END), 0) AS captured_cogs')
            ->selectRaw('COALESCE(SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity ELSE 0 END), 0) AS missing_cost_units')
            ->first();

        $historicalSales = (float) ($salesSummary->sales ?? 0);
        $capturedCogs = (float) ($cogsSummary->captured_cogs ?? 0);
        $missingCostUnits = (int) ($cogsSummary->missing_cost_units ?? 0);
        $historicalExpenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $start->toDateString())
            ->where('expense_date', '<', $endExclusive->toDateString())
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->sum('amount');

        $weeklyHistory = [];
        $weekStart = $today->copy()->startOfWeek(Carbon::MONDAY)->subWeeks(52);
        for ($week = 0; $week < 52; $week++) {
            $date = $weekStart->copy()->addWeeks($week)->toDateString();
            $weeklyHistory[$date] = ['date' => $date, 'sales' => 0.0];
        }
        $dailyRows = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $weekStart)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->selectRaw('DATE(sale_date) AS sale_date')
            ->selectRaw('SUM(subtotal - discount_amount) AS sales')
            ->groupByRaw('DATE(sale_date)')
            ->orderByRaw('DATE(sale_date)')
            ->get();
        foreach ($dailyRows as $row) {
            $date = Carbon::parse($row->sale_date)->startOfWeek(Carbon::MONDAY)->toDateString();
            if (isset($weeklyHistory[$date])) {
                $weeklyHistory[$date]['sales'] += (float) $row->sales;
            }
        }

        $forecast = [
            'available' => false,
            'reason' => 'AI forecast unavailable.',
            'forecasts' => [],
        ];
        $serviceUrl = rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');
        try {
            $response = Http::timeout(30)->post($serviceUrl . '/forecast', [
                'history' => array_values($weeklyHistory),
                'horizon_days' => $horizon,
                'granularity' => 'weekly',
            ]);
            if ($response->successful()) {
                $forecast = $response->json();
            }
        } catch (\Throwable $error) {
            $forecast['reason'] = 'The AI forecasting service is unavailable.';
        }

        $actualAverageSales = $historyDays > 0 ? $historicalSales / $historyDays : 0;
        $expenseDailyAverage = $historyDays > 0 ? $historicalExpenses / $historyDays : 0;
        $cogsRatio = $missingCostUnits === 0 && $historicalSales > 0
            ? $capturedCogs / $historicalSales
            : null;

        $predictedSales = null;
        $predictedCogs = null;
        $predictedGrossProfit = null;
        $predictedExpenses = null;
        $predictedNetProfit = null;
        $method = 'insufficient_data';

        if (($forecast['available'] ?? false) === true) {
            $horizonCount = (int) ceil($horizon / 7);
            $predictedSales = array_sum(array_column(array_slice($forecast['forecasts'], 0, $horizonCount), 'sales'));
            $method = 'ai_sales_forecast_with_actual_accounting_rates';
            if ($cogsRatio !== null) {
                $predictedCogs = $predictedSales * $cogsRatio;
                $predictedGrossProfit = $predictedSales - $predictedCogs;
            }
            $predictedExpenses = $expenseDailyAverage * $horizon;
            if ($predictedGrossProfit !== null) {
                $predictedNetProfit = $predictedGrossProfit - $predictedExpenses;
            }
        } else {
            $predictedExpenses = $expenseDailyAverage * $horizon;
            $predictedSales = null;
        }

        return $this->success([
            'horizonDays' => $horizon,
            'historyDays' => $historyDays,
            'baseline' => [
                'sales' => round($historicalSales, 2),
                'capturedCogs' => round($capturedCogs, 2),
                'grossProfit' => $missingCostUnits === 0 ? round($historicalSales - $capturedCogs, 2) : null,
                'approvedExpenses' => round($historicalExpenses, 2),
                'averageDailySales' => round($actualAverageSales, 2),
            ],
            'forecast' => [
                'available' => (bool) (($forecast['available'] ?? false)),
                'method' => $method,
                'modelMethod' => $forecast['method'] ?? null,
                'metrics' => $forecast['metrics'] ?? null,
                'expectedSalesRevenue' => $predictedSales !== null ? round($predictedSales, 2) : null,
                'expectedCostOfGoodsSold' => $predictedCogs !== null ? round($predictedCogs, 2) : null,
                'expectedGrossProfit' => $predictedGrossProfit !== null ? round($predictedGrossProfit, 2) : null,
                'expectedOperatingExpenses' => $predictedExpenses !== null ? round($predictedExpenses, 2) : null,
                'expectedNetProfit' => $predictedNetProfit !== null ? round($predictedNetProfit, 2) : null,
                'potentialLoss' => $predictedNetProfit !== null && $predictedNetProfit < 0
                    ? round(abs($predictedNetProfit), 2)
                    : 0,
                'periodForecasts' => $forecast['forecasts'] ?? [],
                'reason' => $forecast['reason'] ?? null,
                'limitations' => [
                    'Predicted figures are not actual financial results.',
                    'COGS is derived from the recorded actual COGS-to-sales ratio only when cost snapshots are complete.',
                    'Expense projection uses the current history-period daily average; it is not an evaluated AI forecast.',
                    'Tax, stock availability, promotions and seasonality may affect outcomes.',
                ],
            ],
        ]);
    }

    public function aiForecast(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'horizonDays' => ['sometimes', 'integer', 'in:7,30,90,180'],
            'granularity' => ['sometimes', 'in:daily,weekly'],
            'productId' => ['sometimes', 'nullable', 'integer'],
        ]);
        $user = $this->user($request);
        $horizon = (int) ($validated['horizonDays'] ?? 30);
        $granularity = $validated['granularity'] ?? 'weekly';
        $serviceUrl = rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');

        $history = [];
        $lineNetSql = 'CASE WHEN si.id IS NULL THEN s.subtotal - s.discount_amount WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * COALESCE(s.discount_amount, 0) / s.subtotal)) ELSE 0 END ELSE si.total_price END';
        if ($granularity === 'weekly') {
            $weekCursor = now()->startOfDay()->startOfWeek(Carbon::MONDAY)->subWeeks(52);
            $weeks = [];
            for ($w = 0; $w < 52; $w++) {
                $weeks[$weekCursor->copy()->addWeeks($w)->toDateString()] = 0.0;
            }
            $rows = DB::table('sales as s')
                ->leftJoin('sale_items as si', function ($join): void {
                    $join->on('si.sale_id', '=', 's.id')
                        ->on('si.business_id', '=', 's.business_id');
                })
                ->where('s.business_id', $user->business_id)
                ->where('s.status', 'completed')
                ->where('s.sale_date', '>=', $weekCursor)
                ->where('s.sale_date', '<', now()->startOfDay()->startOfWeek(Carbon::MONDAY))
                ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
                ->when(!empty($validated['productId']), fn ($q) => $q->where('si.product_id', $validated['productId']))
                ->selectRaw('DATE(s.sale_date) AS sale_date')
                ->selectRaw("SUM({$lineNetSql}) AS sales")
                ->groupByRaw('DATE(s.sale_date)')
                ->orderByRaw('DATE(s.sale_date)')
                ->get();
            foreach ($rows as $row) {
                $week = Carbon::parse($row->sale_date)->startOfWeek(Carbon::MONDAY)->toDateString();
                if (array_key_exists($week, $weeks)) {
                    $weeks[$week] += (float) $row->sales;
                }
            }
            foreach ($weeks as $week => $sales) {
                $history[] = ['date' => $week, 'sales' => round($sales, 2)];
            }
        } else {
            $start = now()->startOfDay()->subDays(364);
            $daysMap = [];
            for ($d = 0; $d < 365; $d++) {
                $daysMap[$start->copy()->addDays($d)->toDateString()] = 0.0;
            }
            $rows = DB::table('sales as s')
                ->leftJoin('sale_items as si', function ($join): void {
                    $join->on('si.sale_id', '=', 's.id')
                        ->on('si.business_id', '=', 's.business_id');
                })
                ->where('s.business_id', $user->business_id)
                ->where('s.status', 'completed')
                ->where('s.sale_date', '>=', $start)
                ->when($user->branch_id, fn ($q) => $q->where('s.branch_id', $user->branch_id))
                ->when(!empty($validated['productId']), fn ($q) => $q->where('si.product_id', $validated['productId']))
                ->selectRaw('DATE(s.sale_date) AS sale_date')
                ->selectRaw("SUM({$lineNetSql}) AS sales")
                ->groupByRaw('DATE(s.sale_date)')
                ->orderByRaw('DATE(s.sale_date)')
                ->get();
            foreach ($rows as $row) {
                if (array_key_exists($row->sale_date, $daysMap)) {
                    $daysMap[$row->sale_date] = (float) $row->sales;
                }
            }
            // Trim leading zero-only days before the first recorded sale while keeping all subsequent zeros.
            $started = false;
            foreach ($daysMap as $day => $sales) {
                if ($sales > 0) {
                    $started = true;
                }
                if ($started) {
                    $history[] = ['date' => $day, 'sales' => round($sales, 2)];
                }
            }
        }

        try {
            $response = Http::timeout(30)->post($serviceUrl . '/forecast', [
                'history' => $history,
                'horizon_days' => $horizon,
                'granularity' => $granularity,
            ]);
        } catch (\Throwable $error) {
            return response()->json([
                'success' => false,
                'message' => 'The AI forecasting service is unavailable.',
                'details' => app()->environment('local') ? $error->getMessage() : null,
            ], 503);
        }

        if (!$response->successful()) {
            return response()->json([
                'success' => false,
                'message' => 'The AI forecasting service rejected the request.',
                'details' => $response->json('detail'),
            ], 502);
        }

        $result = $response->json();
        if (($result['available'] ?? false) === true) {
            $errorPct = (float) ($result['metrics']['wape_percent'] ?? $result['metrics']['mape_percent'] ?? 0);
            $errorRisk = min(60, max(0, $errorPct * 0.6));
            $histSlice = array_slice($history, -min(4, count($history)));
            $fcSlice = array_slice($result['forecasts'] ?? [], 0, min(4, count($result['forecasts'] ?? [])));
            $histAvg = count($histSlice) > 0 ? array_sum(array_column($histSlice, 'sales')) / count($histSlice) : 0;
            $fcAvg = count($fcSlice) > 0 ? array_sum(array_column($fcSlice, 'sales')) / count($fcSlice) : $histAvg;
            $declinePct = $histAvg > 0 ? max(0, (($histAvg - $fcAvg) / $histAvg) * 100) : 0;
            $trendRisk = min(40, $declinePct * 0.8);
            $forecastRiskScore = (int) round(min(100, max(0, $errorRisk + $trendRisk)));
            $forecastRiskLevel = (new RetailRiskScorer())->level($forecastRiskScore);
            DB::table('risk_predictions')->insert([
                'business_id' => $user->business_id,
                'branch_id' => $user->branch_id,
                'risk_category' => 'sales_forecast',
                'method' => 'machine_learning',
                'risk_score' => $forecastRiskScore,
                'risk_level' => $forecastRiskLevel,
                'confidence' => null,
                'indicators' => json_encode([
                    'horizonDays' => $horizon,
                    'granularity' => $granularity,
                    'productId' => $validated['productId'] ?? null,
                    'errorRiskComponent' => round($errorRisk, 2),
                    'trendDeclineRiskComponent' => round($trendRisk, 2),
                    'projectedChangePercent' => $histAvg > 0 ? round((($fcAvg - $histAvg) / $histAvg) * 100, 2) : null,
                ], JSON_THROW_ON_ERROR),
                'factors' => json_encode($result['metrics'], JSON_THROW_ON_ERROR),
                'recommendations' => json_encode([
                    'Use forecast ranges for planning only.',
                    'Compare predictions against actual sales and retrain as records accumulate.',
                ], JSON_THROW_ON_ERROR),
                'prediction_date' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
        return $this->success($result);
    }

    public function aiAnomalies(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['sometimes', 'in:sales,expenses'],
            'days' => ['sometimes', 'integer', 'in:30,90,365'],
        ]);
        $user = $this->user($request);
        $kind = $validated['kind'] ?? 'sales';
        $days = (int) ($validated['days'] ?? 90);
        $start = now()->startOfDay()->subDays($days - 1);
        $dates = [];
        $values = [];
        if ($kind === 'sales') {
            $rows = DB::table('sales')
                ->where('business_id', $user->business_id)
                ->where('status', 'completed')
                ->where('sale_date', '>=', $start)
                ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
                ->selectRaw('DATE(sale_date) AS activity_date')
                ->selectRaw('SUM(subtotal - discount_amount) AS amount')
                ->groupByRaw('DATE(sale_date)')
                ->orderByRaw('DATE(sale_date)')
                ->get();
        } else {
            $rows = DB::table('expenses')
                ->where('business_id', $user->business_id)
                ->where('approval_status', 'approved')
                ->where('expense_date', '>=', $start->toDateString())
                ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
                ->selectRaw('expense_date AS activity_date')
                ->selectRaw('SUM(amount) AS amount')
                ->groupByRaw('expense_date')
                ->orderByRaw('expense_date')
                ->get();
        }
        foreach ($rows as $row) {
            $dates[] = $row->activity_date;
            $values[] = (float) $row->amount;
        }
        $serviceUrl = rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');
        try {
            $response = Http::timeout(30)->post($serviceUrl . '/anomalies', [
                'values' => $values,
                'dates' => $dates,
            ]);
        } catch (\Throwable $error) {
            return response()->json([
                'success' => false,
                'message' => 'The AI anomaly service is unavailable.',
                'details' => app()->environment('local') ? $error->getMessage() : null,
            ], 503);
        }
        if (!$response->successful()) {
            return response()->json(['success' => false, 'message' => 'The AI anomaly service rejected the request.'], 502);
        }
        return $this->success($response->json());
    }

    public function riskAssessment(
        Request $request,
        RetailRiskAnalyzer $analyzer,
        RetailSalesForecaster $forecaster,
        RetailRiskEventRecorder $riskEvents,
        ?RetailCreditAndSupplierAnalyzer $creditAndSupplier = null,
        ?RetailRiskScorer $scorer = null
    ): JsonResponse
    {
        $creditAndSupplier ??= app(RetailCreditAndSupplierAnalyzer::class);
        $scorer ??= app(RetailRiskScorer::class);
        $validated = $request->validate(['days' => ['sometimes', 'integer', 'in:7,30,90,365']]);
        $user = $this->user($request);
        $days = (int) ($validated['days'] ?? 30);
        $today = now()->startOfDay();
        $currentStart = $today->copy()->subDays($days - 1);
        $previousStart = $currentStart->copy()->subDays($days);
        $endExclusive = $today->copy()->addDay();

        $stockRows = DB::table('inventory')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->select('product_id')
            ->selectRaw('SUM(quantity) AS quantity')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $products = DB::table('products')
            ->leftJoin('categories', function ($join): void {
                $join->on('categories.id', '=', 'products.category_id')
                    ->on('categories.business_id', '=', 'products.business_id');
            })
            ->where('products.business_id', $user->business_id)
            ->where('products.status', 'active')
            ->orderBy('products.name')
            ->get([
                'products.id',
                'products.name',
                'products.sku',
                'products.unit',
                'products.cost_price',
                'products.selling_price',
                'products.reorder_level',
                'products.current_stock',
                'categories.name as category_name',
            ]);

        $sales = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', $previousStart)
            ->where('s.sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->select('si.product_id')
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN si.quantity ELSE 0 END) AS units_sold', [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS revenue', [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date < ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS previous_revenue', [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN COALESCE(si.unit_cost, 0) * si.quantity ELSE 0 END) AS cost_of_goods_sold', [$currentStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? AND si.unit_cost IS NULL THEN si.quantity ELSE 0 END) AS missing_cost_units', [$currentStart])
            ->groupBy('si.product_id')
            ->get()
            ->keyBy('product_id');

        $inputs = $products->map(function ($product) use ($stockRows, $sales): array {
            $stock = $stockRows->get($product->id);
            $salesRow = $sales->get($product->id);
            $revenue = (float) ($salesRow->revenue ?? 0);
            $missingCostUnits = (int) ($salesRow->missing_cost_units ?? 0);
            $capturedGrossProfit = $missingCostUnits > 0
                ? null
                : $revenue - (float) ($salesRow->cost_of_goods_sold ?? 0);

            return [
                'productId' => (int) $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'categoryName' => $product->category_name,
                'unit' => $product->unit,
                'currentStock' => $stock ? (int) $stock->quantity : (int) $product->current_stock,
                'reorderLevel' => (int) $product->reorder_level,
                'costPrice' => (float) $product->cost_price,
                'sellingPrice' => (float) $product->selling_price,
                'unitsSold' => (int) ($salesRow->units_sold ?? 0),
                'revenue' => $revenue,
                'previousRevenue' => (float) ($salesRow->previous_revenue ?? 0),
                'capturedGrossProfit' => $capturedGrossProfit,
                'grossProfitMethod' => $missingCostUnits > 0 ? 'insufficient_historical_cost_data' : 'weighted_average_sale_snapshot',
                'missingCostUnits' => $missingCostUnits,
            ];
        })->all();

        $assessed = $analyzer->assess($inputs, $days);
        $riskEvents->record($assessed, $user, $days);
        $missingSalesCost = collect($assessed)->contains(fn ($product) => $product['unitsSold'] > 0 && $product['estimatedGrossProfit'] === null);
        $missingStockCost = collect($assessed)->contains(fn ($product) => $product['currentStock'] > 0 && $product['costPrice'] <= 0);
        $business = DB::table('businesses')->where('id', $user->business_id)->first(['name', 'currency']);
        $operatingExpenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $currentStart->toDateString())
            ->where('expense_date', '<', $endExclusive->toDateString())
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->sum('amount');
        $grossProfit = $missingSalesCost
            ? null
            : array_sum(array_map(fn ($product) => $product['estimatedGrossProfit'] ?? 0, $assessed));
        $forecastWeekStart = $today->copy()->startOfWeek(Carbon::MONDAY);
        $forecastHistoryStart = $forecastWeekStart->copy()->subWeeks(12);
        $dailySales = DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $forecastHistoryStart)
            ->where('sale_date', '<', $forecastWeekStart)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->selectRaw('DATE(sale_date) AS sale_day, SUM(subtotal - discount_amount) AS net_sales, COUNT(*) AS transaction_count')
            ->groupByRaw('DATE(sale_date)')
            ->get();
        $weeklyHistory = [];
        for ($week = 0; $week < 12; $week++) {
            $weekStart = $forecastHistoryStart->copy()->addWeeks($week)->toDateString();
            $weeklyHistory[$weekStart] = ['weekStart' => $weekStart, 'sales' => 0.0, 'transactionCount' => 0];
        }
        foreach ($dailySales as $dailySale) {
            $weekStart = Carbon::parse($dailySale->sale_day)->startOfWeek(Carbon::MONDAY)->toDateString();
            if (isset($weeklyHistory[$weekStart])) {
                $weeklyHistory[$weekStart]['sales'] += (float) $dailySale->net_sales;
                $weeklyHistory[$weekStart]['transactionCount'] += (int) $dailySale->transaction_count;
            }
        }
        $salesForecast = $forecaster->forecast(array_values($weeklyHistory));

        $summary = [
            'activeProducts' => count($assessed),
            'productsNeedingAttention' => count(array_filter($assessed, fn ($product) => $product['riskLevel'] !== 'low')),
            'highRiskProducts' => count(array_filter($assessed, fn ($product) => $product['riskLevel'] === 'high')),
            'lowStockProducts' => count(array_filter($assessed, fn ($product) => $product['reorderLevel'] > 0 && $product['currentStock'] <= $product['reorderLevel'])),
            'slowMovingProducts' => count(array_filter($assessed, fn ($product) => collect($product['riskReasons'])->contains(fn ($reason) => str_contains($reason, 'No sales were recorded') || str_contains($reason, 'below the')))),
            'decliningProducts' => count(array_filter($assessed, fn ($product) => collect($product['riskReasons'])->contains(fn ($reason) => str_contains($reason, 'fell by at least')))),
            'salesRevenue' => array_sum(array_column($assessed, 'revenue')),
            'estimatedGrossProfit' => $grossProfit,
            'operatingExpenses' => $operatingExpenses,
            'estimatedNetProfit' => $grossProfit === null ? null : $grossProfit - $operatingExpenses,
            'stockValueAtCost' => $missingStockCost ? null : array_sum(array_map(fn ($product) => $product['stockValueAtCost'] ?? 0, $assessed)),
            'costPricedProducts' => count(array_filter($assessed, fn ($product) => $product['costPrice'] > 0)),
        ];
        usort($assessed, function ($left, $right): int {
            $riskOrder = ['high' => 0, 'medium' => 1, 'low' => 2];
            return ($riskOrder[$left['riskLevel']] <=> $riskOrder[$right['riskLevel']])
                ?: (($right['stockValueAtCost'] ?? 0) <=> ($left['stockValueAtCost'] ?? 0))
                ?: ($right['unitsSold'] <=> $left['unitsSold']);
        });

        $creditSupplier = $creditAndSupplier->analyze($user);
        $highInventory = (int) round($summary['lowStockProducts'] / max(1, $summary['activeProducts']) * 100);
        $decliningSalesCount = $summary['decliningProducts'];
        $salesRisk = (int) round(
            min(100, ($decliningSalesCount / max(1, $summary['activeProducts']) * 60)
                + ($salesForecast['available'] && ($salesForecast['trendPercent'] ?? 0) < -20 ? 40 : 0))
        );
        $inventoryRisk = min(100, $highInventory + $summary['slowMovingProducts'] * 5);
        $expensePressure = $grossProfit !== null && $grossProfit > 0
            ? (int) round(min(100, $operatingExpenses / $grossProfit * 80))
            : ($operatingExpenses > 0 ? 75 : 0);
        $financialRisk = min(100, $expensePressure + ($grossProfit !== null && $grossProfit < 0 ? 25 : 0));
        $overallRisk = $scorer->score([
            'financial' => $financialRisk,
            'inventory' => $inventoryRisk,
            'sales' => $salesRisk,
            'customer_credit' => $creditSupplier['customerCredit']['riskScore'],
            'supplier' => $creditSupplier['supplier']['riskScore'],
        ]);
        DB::table('risk_predictions')->insert([
            'business_id' => $user->business_id,
            'branch_id' => $user->branch_id,
            'risk_category' => 'overall_retail',
            'method' => 'rule_based',
            'risk_score' => $overallRisk['score'],
            'risk_level' => $overallRisk['level'],
            'confidence' => null,
            'indicators' => json_encode([
                'financialRisk' => $financialRisk,
                'inventoryRisk' => $inventoryRisk,
                'salesRisk' => $salesRisk,
                'customerCreditRisk' => $creditSupplier['customerCredit']['riskScore'],
                'supplierRisk' => $creditSupplier['supplier']['riskScore'],
            ], JSON_THROW_ON_ERROR),
            'factors' => json_encode([
                'expensePressure' => $expensePressure,
                'lowStockProducts' => $summary['lowStockProducts'],
                'decliningProducts' => $decliningSalesCount,
                'outstandingCustomerExposure' => $creditSupplier['customerCredit']['totalExposure'],
            ], JSON_THROW_ON_ERROR),
            'recommendations' => json_encode([
                'Review high-contributing risk categories and validate the underlying records.',
                'This is a transparent rule-based assessment, not a calibrated machine-learning prediction.',
            ], JSON_THROW_ON_ERROR),
            'prediction_date' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        if (in_array($overallRisk['level'], ['high', 'critical'], true)) {
            $alreadyCreated = DB::table('notifications')
                ->where('user_id', $user->id)
                ->where('type', 'retail_risk')
                ->whereDate('created_at', now()->toDateString())
                ->exists();
            if (!$alreadyCreated) {
                DB::table('notifications')->insert([
                    'business_id' => $user->business_id,
                    'user_id' => $user->id,
                    'type' => 'retail_risk',
                    'title' => strtoupper($overallRisk['level']) . ' retail business risk',
                    'message' => 'The rule-based overall retail risk score is ' . $overallRisk['score'] . '/100. Review contributing financial, inventory, sales, customer-credit and supplier indicators.',
                    'data' => json_encode($overallRisk, JSON_THROW_ON_ERROR),
                    'is_read' => false,
                    'created_at' => now(),
                ]);
            }
        }

        return $this->success([
            'generatedAt' => now()->toISOString(),
            'periodDays' => $days,
            'business' => ['name' => $business->name ?? '', 'currency' => ($business->currency ?? null) ?: 'TZS'],
            'summary' => $summary,
            'overallRisk' => $overallRisk,
            'categoryRisks' => [
                'financial' => ['score' => $financialRisk, 'level' => $scorer->level($financialRisk)],
                'inventory' => ['score' => $inventoryRisk, 'level' => $scorer->level($inventoryRisk)],
                'sales' => ['score' => $salesRisk, 'level' => $scorer->level($salesRisk)],
                'customerCredit' => $creditSupplier['customerCredit'],
                'supplier' => $creditSupplier['supplier'],
            ],
            'products' => $assessed,
            'salesForecast' => $salesForecast,
            'limitations' => [
                'Gross profit uses the weighted-average unit cost captured when each sale was recorded. Older sale lines without a cost snapshot are excluded from profit totals until historical cost data is available; this is not FIFO accounting.',
                'Current stock valuation uses the recorded product weighted-average cost. Purchase transportation cost is allocated to received product value.',
                'Risk signals are transparent rules for review, not guarantees or automatic purchasing instructions. Verify records, seasonality, supplier lead times, and product condition before acting.',
                'Damaged or expired stock cannot be identified unless it has been recorded as a stock movement.',
            ],
        ]);
    }

    public function riskHistory(Request $request, RetailRiskEventRecorder $riskEvents): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', 'in:open,resolved'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        return $this->success($riskEvents->history(
            $this->user($request),
            $validated['status'] ?? null,
            $validated['limit'] ?? 50,
        ));
    }

    public function assistantAsk(Request $request, RetailBusinessAssistant $assistant): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'min:2', 'max:500'],
        ]);

        return $this->success($assistant->answer($validated['question'], $this->user($request)));
    }

    public function creditAndSupplierRisk(Request $request, RetailCreditAndSupplierAnalyzer $analyzer): JsonResponse
    {
        return $this->success($analyzer->analyze($this->user($request)));
    }

    public function marketData(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'productId' => ['sometimes', 'nullable', 'integer'],
            'sourceType' => ['required', 'in:manual,import,external'],
            'sourceName' => ['nullable', 'string', 'max:200'],
            'observedAt' => ['required', 'date_format:Y-m-d'],
            'marketPrice' => ['nullable', 'numeric', 'min:0'],
            'competitorPrice' => ['nullable', 'numeric', 'min:0'],
            'demandIndex' => ['nullable', 'integer', 'min:0', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        if (!empty($validated['productId'])) {
            $exists = DB::table('products')->where('id', $validated['productId'])
                ->where('business_id', $user->business_id)->exists();
            if (!$exists) {
                return response()->json(['success' => false, 'message' => 'Product does not belong to this business'], 422);
            }
        }
        $id = DB::table('market_data')->insertGetId([
            'business_id' => $user->business_id,
            'product_id' => $validated['productId'] ?? null,
            'source_type' => $validated['sourceType'],
            'source_name' => $validated['sourceName'] ?? null,
            'observed_at' => $validated['observedAt'],
            'market_price' => $validated['marketPrice'] ?? null,
            'competitor_price' => $validated['competitorPrice'] ?? null,
            'demand_index' => $validated['demandIndex'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $row = DB::table('market_data')->where('id', $id)->first();
        return $this->success((array) $row, 'Market data recorded', 201);
    }

    public function marketDataList(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'productId' => ['sometimes', 'integer'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:500'],
        ]);
        $user = $this->user($request);
        $rows = DB::table('market_data')
            ->leftJoin('products', function ($join): void {
                $join->on('products.id', '=', 'market_data.product_id')
                    ->on('products.business_id', '=', 'market_data.business_id');
            })
            ->where('market_data.business_id', $user->business_id)
            ->when(!empty($validated['productId']), fn ($q) => $q->where('market_data.product_id', $validated['productId']))
            ->orderByDesc('observed_at')
            ->limit($validated['limit'] ?? 100)
            ->get([
                'market_data.id',
                'market_data.product_id as productId',
                'products.name as productName',
                'market_data.source_type as sourceType',
                'market_data.source_name as sourceName',
                'market_data.observed_at as observedAt',
                'market_data.market_price as marketPrice',
                'market_data.competitor_price as competitorPrice',
                'market_data.demand_index as demandIndex',
                'market_data.notes',
            ]);
        return $this->success($rows);
    }

    public function csvReport(Request $request, string $type)
    {
        $user = $this->user($request);
        $validated = $request->validate([
            'startDate' => ['sometimes', 'date_format:Y-m-d'],
            'endDate' => ['sometimes', 'date_format:Y-m-d'],
            'branchId' => ['sometimes', 'integer'],
        ]);
        $start = $validated['startDate'] ?? now()->subDays(30)->toDateString();
        $end = $validated['endDate'] ?? now()->toDateString();

        $headers = ['date', 'reference', 'name', 'quantity', 'amount', 'status'];
        $rows = [];
        if ($type === 'sales') {
            $headers = ['sale_date', 'sale_number', 'customer', 'total_amount', 'paid_amount', 'balance', 'payment_status', 'status'];
            $rows = DB::table('sales')
                ->leftJoin('customers', function ($join): void {
                    $join->on('customers.id', '=', 'sales.customer_id')
                        ->on('customers.business_id', '=', 'sales.business_id');
                })
                ->where('sales.business_id', $user->business_id)
                ->whereBetween('sales.sale_date', [$start . ' 00:00:00', $end . ' 23:59:59'])
                ->when($user->branch_id, fn ($q) => $q->where('sales.branch_id', $user->branch_id))
                ->orderBy('sales.sale_date')
                ->get([
                    'sales.sale_date', 'sales.sale_number',
                    'customers.full_name',
                    'sales.total_amount', 'sales.paid_amount', 'sales.balance', 'sales.payment_status', 'sales.status',
                ])
                ->map(fn ($row) => [
                    $row->sale_date, $row->sale_number, $row->full_name ?? '',
                    $row->total_amount, $row->paid_amount, $row->balance, $row->payment_status, $row->status,
                ])->all();
        } elseif ($type === 'expenses') {
            $headers = ['expense_date', 'category', 'description', 'amount', 'approval_status'];
            $rows = DB::table('expenses as e')
                ->leftJoin('expense_categories as ec', function ($join): void {
                    $join->on('ec.id', '=', 'e.category_id')->on('ec.business_id', '=', 'e.business_id');
                })
                ->where('e.business_id', $user->business_id)
                ->whereBetween('e.expense_date', [$start, $end])
                ->when($user->branch_id, fn ($q) => $q->where('e.branch_id', $user->branch_id))
                ->orderBy('e.expense_date')
                ->get(['e.expense_date', 'ec.name', 'e.description', 'e.amount', 'e.approval_status'])
                ->map(fn ($row) => [$row->expense_date, $row->name ?? '', $row->description ?? '', $row->amount, $row->approval_status])
                ->all();
        } elseif ($type === 'inventory') {
            $headers = ['product', 'sku', 'quantity', 'reorder_level', 'cost_price', 'stock_value'];
            $rows = DB::table('inventory as i')
                ->join('products as p', function ($join): void {
                    $join->on('p.id', '=', 'i.product_id')->on('p.business_id', '=', 'i.business_id');
                })
                ->where('i.business_id', $user->business_id)
                ->when($user->branch_id, fn ($q) => $q->where('i.branch_id', $user->branch_id))
                ->orderBy('p.name')
                ->get(['p.name', 'p.sku', 'i.quantity', 'p.reorder_level', 'p.cost_price'])
                ->map(fn ($row) => [
                    $row->name, $row->sku, $row->quantity, $row->reorder_level,
                    $row->cost_price, round((float) $row->quantity * (float) $row->cost_price, 2),
                ])->all();
        } else {
            $headers = ['risk_category', 'method', 'risk_score', 'risk_level', 'prediction_date'];
            $rows = DB::table('risk_predictions')
                ->where('business_id', $user->business_id)
                ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
                ->orderByDesc('prediction_date')
                ->limit(500)
                ->get(['risk_category', 'method', 'risk_score', 'risk_level', 'prediction_date'])
                ->map(fn ($row) => [$row->risk_category, $row->method, $row->risk_score, $row->risk_level, $row->prediction_date])
                ->all();
        }

        $filename = 'retail-' . $type . '-' . now()->format('Ymd-His') . '.csv';
        return response()->streamDownload(function () use ($headers, $rows): void {
            $output = fopen('php://output', 'w');
            if ($output !== false) {
                fputcsv($output, $headers);
                foreach ($rows as $row) {
                    $safeRow = array_map(fn ($cell) => is_string($cell) && $cell !== '' && in_array($cell[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'" . $cell : $cell, $row);
                    fputcsv($output, $safeRow);
                }
                fclose($output);
            }
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function whatIf(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'priceChangePercent' => ['sometimes', 'numeric', 'min:-100', 'max:500'],
            'salesVolumeChangePercent' => ['sometimes', 'numeric', 'min:-100', 'max:500'],
            'expenseChangePercent' => ['sometimes', 'numeric', 'min:-100', 'max:500'],
        ]);
        $user = $this->user($request);
        $days = 30;
        $start = now()->startOfDay()->subDays($days - 1);
        $sales = (float) DB::table('sales')
            ->where('business_id', $user->business_id)
            ->where('status', 'completed')
            ->where('sale_date', '>=', $start)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->sum(DB::raw('subtotal - discount_amount'));
        $expenses = (float) DB::table('expenses')
            ->where('business_id', $user->business_id)
            ->where('approval_status', 'approved')
            ->where('expense_date', '>=', $start->toDateString())
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->sum('amount');
        $priceFactor = 1 + ((float) ($validated['priceChangePercent'] ?? 0) / 100);
        $volumeFactor = 1 + ((float) ($validated['salesVolumeChangePercent'] ?? 0) / 100);
        $expenseFactor = 1 + ((float) ($validated['expenseChangePercent'] ?? 0) / 100);
        $projectedSales = $sales * $priceFactor * $volumeFactor;
        $projectedExpenses = $expenses * $expenseFactor;

        return $this->success([
            'baseline' => ['sales' => $sales, 'approvedExpenses' => $expenses, 'periodDays' => $days],
            'scenario' => [
                'priceChangePercent' => (float) ($validated['priceChangePercent'] ?? 0),
                'salesVolumeChangePercent' => (float) ($validated['salesVolumeChangePercent'] ?? 0),
                'expenseChangePercent' => (float) ($validated['expenseChangePercent'] ?? 0),
            ],
            'projection' => [
                'sales' => round($projectedSales, 2),
                'approvedExpenses' => round($projectedExpenses, 2),
                'netBeforeCostAdjustment' => round($projectedSales - $projectedExpenses, 2),
            ],
            'limitations' => [
                'This is a deterministic arithmetic scenario, not a validated demand or profitability model.',
                'It does not adjust for fixed/variable cost mix, tax, stock availability, or elasticity.',
            ],
        ]);
    }

    public function notifications(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'isRead' => ['sometimes', 'boolean'],
            'type' => ['sometimes', 'string', 'max:50'],
        ]);
        $user = $this->user($request);
        $query = DB::table('notifications')
            ->where(function ($q) use ($user): void {
                $q->where('user_id', $user->id)
                    ->orWhere(function ($shared) use ($user): void {
                        $shared->whereNull('user_id')->where(function ($business) use ($user): void {
                            $business->whereNull('business_id')->orWhere('business_id', $user->business_id);
                        });
                    });
            })
            ->when(isset($validated['isRead']), fn ($q) => $q->where('is_read', $validated['isRead']))
            ->when(!empty($validated['type']), fn ($q) => $q->where('type', $validated['type']));
        $page = $validated['page'] ?? 1;
        $limit = $validated['limit'] ?? 20;
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('created_at')
            ->offset(($page - 1) * $limit)
            ->limit($limit)
            ->get(['id', 'user_id', 'type', 'title', 'message', 'data', 'is_read', 'created_at'])
            ->map(function ($row): array {
                $row->data = $row->data ? json_decode($row->data, true) : null;
                $row->userId = $row->user_id ? (int) $row->user_id : null;
                $row->isRead = (bool) $row->is_read;
                $row->createdAt = $row->created_at;
                unset($row->is_read, $row->user_id, $row->created_at);
                return (array) $row;
            });

        return response()->json([
            'success' => true,
            'message' => 'Notifications retrieved',
            'data' => $rows,
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)],
        ]);
    }

    public function unreadNotificationCount(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $count = DB::table('notifications')->where('is_read', false)
            ->where(function ($q) use ($user): void {
                $q->where('user_id', $user->id)
                    ->orWhere(function ($shared) use ($user): void {
                        $shared->whereNull('user_id')->where(function ($business) use ($user): void {
                            $business->whereNull('business_id')->orWhere('business_id', $user->business_id);
                        });
                    });
            })->count();
        return $this->success(['count' => $count], 'Unread notification count retrieved');
    }

    public function markNotificationRead(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $updated = $this->ownedNotificationQuery($user)->where('id', $id)->update(['is_read' => true]);
        if (!$updated) return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        return $this->success($this->notificationPayload($this->ownedNotificationQuery($user)->where('id', $id)->first()), 'Notification marked as read');
    }

    public function markAllNotificationsRead(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $count = $this->ownedNotificationQuery($user)->where('is_read', false)->update(['is_read' => true]);
        return $this->success(['count' => $count], 'Notifications marked as read');
    }

    public function deleteNotification(Request $request, int $id): JsonResponse
    {
        $user = $this->user($request);
        $deleted = $this->ownedNotificationQuery($user)->where('id', $id)->delete();
        if (!$deleted) return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        return $this->success(null, 'Notification dismissed');
    }

    private function notificationQuery(object $user): \Illuminate\Database\Query\Builder
    {
        return DB::table('notifications')->where(function ($q) use ($user): void {
            $q->where('user_id', $user->id)
                ->orWhere(function ($shared) use ($user): void {
                    $shared->whereNull('user_id')->where(function ($business) use ($user): void {
                        $business->whereNull('business_id')->orWhere('business_id', $user->business_id);
                    });
                });
        });
    }

    private function ownedNotificationQuery(object $user): \Illuminate\Database\Query\Builder
    {
        return DB::table('notifications')->where(function ($q) use ($user): void {
            $q->where('user_id', $user->id)
                ->orWhere(function ($business) use ($user): void {
                    $business->where('business_id', $user->business_id)->whereNull('user_id');
                });
        });
    }

    private function notificationPayload(?object $row): ?array
    {
        if (!$row) return null;
        return [
            'id' => (int) $row->id,
            'userId' => $row->user_id ? (int) $row->user_id : null,
            'type' => $row->type,
            'title' => $row->title,
            'message' => $row->message,
            'data' => $row->data ? json_decode($row->data, true) : null,
            'isRead' => (bool) $row->is_read,
            'createdAt' => $row->created_at,
        ];
    }

    public function predictionHistory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'limit' => ['sometimes', 'integer', 'min:1', 'max:200'],
        ]);
        $user = $this->user($request);
        $rows = DB::table('risk_predictions')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->orderByDesc('prediction_date')
            ->limit($validated['limit'] ?? 50)
            ->get(['risk_category', 'method', 'risk_score', 'risk_level', 'confidence', 'indicators', 'factors', 'recommendations', 'prediction_date'])
            ->map(function ($row): array {
                $row->indicators = json_decode($row->indicators, true);
                $row->factors = json_decode($row->factors, true);
                $row->recommendations = json_decode($row->recommendations, true);
                return (array) $row;
            });
        return $this->success($rows);
    }

    public function mlRiskAssessment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'days' => ['sometimes', 'integer', 'in:7,30,90,365'],
            'method' => ['sometimes', 'string', 'in:random_forest,xgboost,ensemble'],
        ]);
        $user = $this->user($request);
        $days = (int) ($validated['days'] ?? 30);
        $method = $validated['method'] ?? 'ensemble';
        $serviceUrl = rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');

        $windowStart = now()->startOfDay()->subDays(max(0, $days - 1));
        $endExclusive = now()->startOfDay()->addDay();

        $stockRows = DB::table('inventory')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->select('product_id')
            ->selectRaw('SUM(quantity) AS quantity')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $products = DB::table('products')
            ->leftJoin('categories', function ($join): void {
                $join->on('categories.id', '=', 'products.category_id')
                    ->on('categories.business_id', '=', 'products.business_id');
            })
            ->where('products.business_id', $user->business_id)
            ->where('products.status', 'active')
            ->orderBy('products.name')
            ->get([
                'products.id',
                'products.name',
                'products.sku',
                'products.unit',
                'products.cost_price',
                'products.selling_price',
                'products.reorder_level',
                'products.current_stock',
                'categories.name as category_name',
            ]);

        $sales = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', now()->startOfDay()->subDays($days * 2))
            ->where('s.sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->select('si.product_id')
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN si.quantity ELSE 0 END) AS units_sold', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS revenue', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN COALESCE(si.unit_cost, 0) * si.quantity ELSE 0 END) AS cost_of_goods_sold', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date < ? AND s.sale_date >= ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS previous_revenue', [$windowStart, now()->startOfDay()->subDays($days * 2)])
            ->groupBy('si.product_id')
            ->get()
            ->keyBy('product_id');

        $exceptionCounts = DB::table('business_risk_events')
            ->where('business_id', $user->business_id)
            ->where('subject_type', 'product')
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->where('detected_at', '>=', $windowStart)
            ->select('subject_id as product_id')
            ->selectRaw('COUNT(*) as exception_count')
            ->groupBy('subject_id')
            ->get()
            ->keyBy('product_id');

        $features = [];
        foreach ($products as $product) {
            $stock = $stockRows->get($product->id);
            $salesRow = $sales->get($product->id);
            $currentStock = (float) ($stock->quantity ?? $product->current_stock ?? 0);
            $unitsSold = (float) ($salesRow->units_sold ?? 0);
            $revenue = (float) ($salesRow->revenue ?? 0);
            $cogs = (float) ($salesRow->cost_of_goods_sold ?? 0);
            $grossProfit = $revenue - $cogs;
            $prevRevenue = (float) ($salesRow->previous_revenue ?? 0);
            $revenueGrowth = $prevRevenue > 0 ? (($revenue - $prevRevenue) / $prevRevenue) * 100 : 0;
            $holdingDays = $unitsSold > 0 ? ($currentStock / $unitsSold) * $days : 90;
            $exceptionCount = (int) ($exceptionCounts->get($product->id)->exception_count ?? 0);

            $features[] = [
                'product_id' => (int) $product->id,
                'sales' => $unitsSold,
                'revenue' => $revenue,
                'cost_of_goods_sold' => $cogs,
                'gross_profit' => $grossProfit,
                'current_stock' => $currentStock,
                'reorder_level' => (float) ($product->reorder_level ?? 0),
                'stock_holding_days' => $holdingDays,
                'units_sold' => $unitsSold,
                'revenue_growth_percent' => round($revenueGrowth, 2),
                'damage_events' => 0,
                'exception_count' => $exceptionCount,
            ];
        }

        if (empty($features)) {
            return $this->success([
                'available' => false,
                'reason' => 'No active products found for ML risk assessment.',
                'predictions' => [],
                'method' => $method,
            ]);
        }

        try {
            $response = Http::timeout(60)->post($serviceUrl . '/risk/predict', [
                'features' => $features,
                'method' => $method,
            ]);
        } catch (\Throwable $error) {
            return response()->json([
                'success' => false,
                'message' => 'The AI risk assessment service is unavailable.',
                'details' => app()->environment('local') ? $error->getMessage() : null,
            ], 503);
        }

        if (!$response->successful()) {
            return response()->json([
                'success' => false,
                'message' => 'The AI risk assessment service rejected the request.',
                'details' => $response->json('detail'),
            ], 502);
        }

        $result = $response->json();

        if (($result['available'] ?? false) === true && isset($result['predictions'])) {
            $now = now();
            foreach ($result['predictions'] as $prediction) {
                $productId = $prediction['product_id'] ?? null;
                if ($productId === null) {
                    continue;
                }
                DB::table('risk_predictions')->insert([
                    'business_id' => $user->business_id,
                    'branch_id' => $user->branch_id,
                    'risk_category' => 'ml_product_risk',
                    'method' => 'machine_learning',
                    'risk_score' => (int) $prediction['risk_score'],
                    'risk_level' => $prediction['risk_level'],
                    'confidence' => null,
                    'indicators' => json_encode([
                        'product_id' => $productId,
                        'ml_raw_score' => $prediction['ml_raw_score'] ?? null,
                        'anomaly_detected' => $prediction['anomaly_detected'] ?? false,
                        'anomaly_score' => $prediction['anomaly_score'] ?? null,
                        'cluster_id' => $prediction['cluster_id'] ?? null,
                        'center_distance' => $prediction['center_distance'] ?? null,
                    ], JSON_THROW_ON_ERROR),
                    'factors' => json_encode([
                        'method' => $method,
                        'model_comparison' => $result['model_comparison'] ?? null,
                        'metrics' => $result['metrics'] ?? null,
                    ], JSON_THROW_ON_ERROR),
                    'recommendations' => json_encode([
                        'Review products with critical or high ML risk scores.',
                        'Investigate anomaly-detected products for data quality issues.',
                        'Use cluster segmentation to prioritize risk mitigation.',
                    ], JSON_THROW_ON_ERROR),
                    'prediction_date' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        return $this->success($result);
    }

    public function mlRiskExplain(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'days' => ['sometimes', 'integer', 'in:7,30,90,365'],
            'method' => ['sometimes', 'string', 'in:random_forest,xgboost,ensemble'],
        ]);
        $user = $this->user($request);
        $days = (int) ($validated['days'] ?? 30);
        $method = $validated['method'] ?? 'ensemble';
        $serviceUrl = rtrim((string) config('services.ai.url', 'http://127.0.0.1:8001'), '/');

        $windowStart = now()->startOfDay()->subDays(max(0, $days - 1));
        $endExclusive = now()->startOfDay()->addDay();

        $stockRows = DB::table('inventory')
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->select('product_id')
            ->selectRaw('SUM(quantity) AS quantity')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $products = DB::table('products')
            ->where('products.business_id', $user->business_id)
            ->where('products.status', 'active')
            ->orderBy('products.name')
            ->get([
                'products.id',
                'products.name',
                'products.cost_price',
                'products.selling_price',
                'products.reorder_level',
                'products.current_stock',
            ]);

        $sales = DB::table('sales as s')
            ->join('sale_items as si', function ($join): void {
                $join->on('si.sale_id', '=', 's.id')->on('si.business_id', '=', 's.business_id');
            })
            ->where('s.business_id', $user->business_id)
            ->where('s.status', 'completed')
            ->where('s.sale_date', '>=', now()->startOfDay()->subDays($days * 2))
            ->where('s.sale_date', '<', $endExclusive)
            ->when($user->branch_id, fn ($query) => $query->where('s.branch_id', $user->branch_id))
            ->select('si.product_id')
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN si.quantity ELSE 0 END) AS units_sold', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS revenue', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date >= ? THEN COALESCE(si.unit_cost, 0) * si.quantity ELSE 0 END) AS cost_of_goods_sold', [$windowStart])
            ->selectRaw('SUM(CASE WHEN s.sale_date < ? AND s.sale_date >= ? THEN CASE WHEN s.subtotal > 0 THEN CASE WHEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) > 0 THEN si.total_price * (1.0 - (1.0 * s.discount_amount / s.subtotal)) ELSE 0 END ELSE si.total_price END ELSE 0 END) AS previous_revenue', [$windowStart, now()->startOfDay()->subDays($days * 2)])
            ->groupBy('si.product_id')
            ->get()
            ->keyBy('product_id');

        $features = [];
        foreach ($products as $product) {
            $stock = $stockRows->get($product->id);
            $salesRow = $sales->get($product->id);
            $currentStock = (float) ($stock->quantity ?? $product->current_stock ?? 0);
            $unitsSold = (float) ($salesRow->units_sold ?? 0);
            $revenue = (float) ($salesRow->revenue ?? 0);
            $cogs = (float) ($salesRow->cost_of_goods_sold ?? 0);
            $grossProfit = $revenue - $cogs;
            $prevRevenue = (float) ($salesRow->previous_revenue ?? 0);
            $revenueGrowth = $prevRevenue > 0 ? (($revenue - $prevRevenue) / $prevRevenue) * 100 : 0;
            $holdingDays = $unitsSold > 0 ? ($currentStock / $unitsSold) * $days : 90;

            $features[] = [
                'product_id' => (int) $product->id,
                'sales' => $unitsSold,
                'revenue' => $revenue,
                'cost_of_goods_sold' => $cogs,
                'gross_profit' => $grossProfit,
                'current_stock' => $currentStock,
                'reorder_level' => (float) ($product->reorder_level ?? 0),
                'stock_holding_days' => $holdingDays,
                'units_sold' => $unitsSold,
                'revenue_growth_percent' => round($revenueGrowth, 2),
                'damage_events' => 0,
                'exception_count' => 0,
            ];
        }

        if (empty($features)) {
            return $this->success([
                'available' => false,
                'reason' => 'No active products found for SHAP explanations.',
                'explanations' => [],
            ]);
        }

        try {
            $response = Http::timeout(60)->post($serviceUrl . '/risk/explain', [
                'features' => $features,
                'method' => $method,
            ]);
        } catch (\Throwable $error) {
            return response()->json([
                'success' => false,
                'message' => 'The AI risk explanation service is unavailable.',
                'details' => app()->environment('local') ? $error->getMessage() : null,
            ], 503);
        }

        if (!$response->successful()) {
            return response()->json([
                'success' => false,
                'message' => 'The AI risk explanation service rejected the request.',
                'details' => $response->json('detail'),
            ], 502);
        }

        return $this->success($response->json());
    }

    private function updateExpenseApproval(Request $request, int $id, string $status): JsonResponse
    {
        $validated = $request->validate([
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'reason' => [$status === 'rejected' ? 'required' : 'nullable', 'string', 'max:2000'],
        ]);
        $user = $this->user($request);
        $updates = [
            'approval_status' => $status,
            'approved_by' => $user->id,
            'approved_at' => now(),
            'updated_at' => now(),
        ];
        if (array_key_exists('reason', $validated) || array_key_exists('notes', $validated)) {
            $updates['notes'] = $validated['reason'] ?? $validated['notes'];
        }
        $updated = DB::table('expenses')
            ->where('id', $id)
            ->where('business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('branch_id', $user->branch_id))
            ->where('approval_status', 'pending')
            ->update($updates);
        if ($updated !== 1) {
            return response()->json(['success' => false, 'message' => 'Pending expense not found'], 404);
        }

        return $this->success($this->formatExpense($this->findExpense($id, $user)), "Expense {$status}");
    }

    private function findExpense(int $id, object $user): ?object
    {
        return DB::table('expenses as e')
            ->join('expense_categories as c', function ($join): void {
                $join->on('c.id', '=', 'e.category_id')->on('c.business_id', '=', 'e.business_id');
            })
            ->where('e.id', $id)
            ->where('e.business_id', $user->business_id)
            ->when($user->branch_id, fn ($query) => $query->where('e.branch_id', $user->branch_id))
            ->first([
                'e.id', 'e.business_id', 'e.branch_id', 'e.expense_number',
                'e.category_id', 'e.description', 'e.amount', 'e.expense_date',
                'e.payment_method', 'e.receipt', 'e.approval_status', 'e.notes',
                'e.created_by', 'e.created_at', 'e.updated_at', 'c.name as category_name',
            ]);
    }

    private function formatExpense(object $expense): array
    {
        return [
            'id' => (int) $expense->id,
            'businessId' => (int) $expense->business_id,
            'branchId' => (int) $expense->branch_id,
            'expenseNumber' => $expense->expense_number,
            'categoryId' => (int) $expense->category_id,
            'category' => ['id' => (int) $expense->category_id, 'name' => $expense->category_name],
            'description' => $expense->description,
            'amount' => (float) $expense->amount,
            'expenseDate' => $expense->expense_date,
            'paymentMethod' => $expense->payment_method,
            'receipt' => $expense->receipt,
            'approvalStatus' => $expense->approval_status,
            'notes' => $expense->notes,
            'createdBy' => (int) $expense->created_by,
            'createdAt' => $expense->created_at,
            'updatedAt' => $expense->updated_at,
        ];
    }

    private function getPurchaseOrderPayload(int $id, int $businessId): ?array
    {
        $order = DB::table('purchase_orders as po')
            ->join('suppliers as s', function ($join): void {
                $join->on('s.id', '=', 'po.supplier_id')->on('s.business_id', '=', 'po.business_id');
            })
            ->where('po.id', $id)
            ->where('po.business_id', $businessId)
            ->first([
                'po.id', 'po.business_id', 'po.branch_id', 'po.po_number',
                'po.supplier_id', 'po.order_date', 'po.expected_date',
                'po.total_amount', 'po.transport_cost', 'po.status', 'po.notes',
                'po.created_at', 'po.updated_at', 's.name as supplier_name',
            ]);
        if (!$order) {
            return null;
        }
        $items = DB::table('purchase_order_items as poi')
            ->join('products as p', function ($join) use ($businessId): void {
                $join->on('p.id', '=', 'poi.product_id')->where('p.business_id', '=', $businessId);
            })
            ->where('poi.purchase_order_id', $id)
        ->where('poi.business_id', $businessId)
            ->orderBy('poi.id')
            ->get([
                'poi.id', 'poi.product_id', 'poi.quantity', 'poi.unit_price',
                'poi.total_price', 'poi.received_qty', 'p.name as product_name', 'p.sku as product_sku',
            ]);

        return $this->formatPurchaseOrder($order, $items);
    }

    private function formatPurchaseOrder(object $order, iterable $items): array
    {
        return [
            'id' => (int) $order->id,
            'businessId' => (int) $order->business_id,
            'branchId' => (int) $order->branch_id,
            'poNumber' => $order->po_number,
            'supplierId' => (int) $order->supplier_id,
            'supplier' => ['id' => (int) $order->supplier_id, 'name' => $order->supplier_name],
            'orderDate' => $order->order_date,
            'expectedDate' => $order->expected_date,
            'totalAmount' => (float) $order->total_amount,
            'transportCost' => (float) $order->transport_cost,
            'status' => $order->status,
            'notes' => $order->notes,
            'items' => collect($items)->map(fn ($item): array => [
                'id' => (int) $item->id,
                'productId' => (int) $item->product_id,
                'quantity' => (int) $item->quantity,
                'unitPrice' => (float) $item->unit_price,
                'totalPrice' => (float) $item->total_price,
                'receivedQty' => (int) $item->received_qty,
                'product' => [
                    'id' => (int) $item->product_id,
                    'name' => $item->product_name,
                    'sku' => $item->product_sku,
                ],
            ])->values()->all(),
        ];
    }

    private function sendVerificationEmail(string $email, string $plainToken): void
    {
        $link = rtrim((string) config('services.frontend.url', 'http://127.0.0.1:5173'), '/') . '/verify-email?token=' . urlencode($plainToken);
        try {
            Mail::raw("Verify your Smart Risk account by opening this link:\n\n{$link}\n\nThis link expires in 24 hours.", function ($message) use ($email): void {
                $message->to($email)->subject('Verify your Smart Risk account');
            });
        } catch (\Throwable $error) {
            report($error);
        }
    }

    private function sendPasswordResetEmail(string $email, string $plainToken): void
    {
        $link = rtrim((string) config('services.frontend.url', 'http://127.0.0.1:5173'), '/') . '/reset-password?token=' . urlencode($plainToken);
        try {
            Mail::raw("Reset your Smart Risk password by opening this link:\n\n{$link}\n\nThis link expires in one hour.", function ($message) use ($email): void {
                $message->to($email)->subject('Reset your Smart Risk password');
            });
        } catch (\Throwable $error) {
            report($error);
        }
    }

    private function issueTokenPair(int $userId): array
    {
        $accessToken = $this->storeToken($userId, 'access', now()->addMinutes(15));
        $refreshToken = $this->storeToken($userId, 'refresh', now()->addDays(7));

        return ['accessToken' => $accessToken, 'refreshToken' => $refreshToken];
    }

    private function storeToken(int $userId, string $type, Carbon $expiresAt): string
    {
        $token = Str::random(80);
        DB::table('api_access_tokens')->insert([
            'user_id' => $userId,
            'token_hash' => hash('sha256', $token),
            'token_type' => $type,
            'expires_at' => $expiresAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $token;
    }

    private function userPayload(object $user): array
    {
        $businessCurrency = DB::table('businesses')
            ->where('id', $user->business_id)
            ->value('currency');
        $permissions = DB::table('user_roles')
            ->join('role_permissions', 'role_permissions.role_id', '=', 'user_roles.role_id')
            ->join('permissions', 'permissions.id', '=', 'role_permissions.permission_id')
            ->where('user_roles.user_id', $user->id)
            ->select('permissions.module', 'permissions.action')
            ->get()
            ->map(fn ($permission) => "{$permission->module}.{$permission->action}")
            ->unique()
            ->values()
            ->all();
        $roles = DB::table('user_roles')
            ->join('roles', 'roles.id', '=', 'user_roles.role_id')
            ->where('user_roles.user_id', $user->id)
            ->get(['roles.id', 'roles.name', 'roles.description']);

        return [
            'id' => (int) $user->id,
            'businessId' => (int) $user->business_id,
            'branchId' => $user->branch_id ? (int) $user->branch_id : null,
            'currency' => $businessCurrency ?: 'TZS',
            'username' => $user->username,
            'email' => $user->email,
            'fullName' => $user->full_name,
            'phone' => $user->phone,
            'status' => $user->status,
            'roles' => $roles,
            'permissions' => $permissions,
        ];
    }

    private function user(Request $request): object
    {
        return $request->attributes->get('retail_user');
    }

    private function activeBranchId(object $user): int
    {
        if ($user->branch_id) {
            $branch = DB::table('branches')
                ->where('id', $user->branch_id)
                ->where('business_id', $user->business_id)
                ->where('status', 'active')
                ->first();
            if ($branch) {
                return (int) $branch->id;
            }
            abort(403, 'Your assigned branch is not active. Contact your business administrator.');
        }

        $branch = DB::table('branches')
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->orderBy('id')
            ->first();
        if (!$branch) {
            abort(422, 'An active branch is required to record stock.');
        }

        return (int) $branch->id;
    }

    private function branchForUser(object $user, int $branchId): object
    {
        $branch = DB::table('branches')
            ->where('id', $branchId)
            ->where('business_id', $user->business_id)
            ->where('status', 'active')
            ->first(['id', 'name', 'code']);
        if (!$branch || ($user->branch_id && (int) $user->branch_id !== $branchId)) {
            abort(404, 'Branch not found or unavailable to this user.');
        }

        return $branch;
    }

    private function formatProduct(object $product): array
    {
        return [
            'id' => (int) $product->id,
            'businessId' => (int) $product->business_id,
            'categoryId' => $product->category_id ? (int) $product->category_id : null,
            'productCode' => $product->product_code,
            'name' => $product->name,
            'sku' => $product->sku,
            'description' => $product->description,
            'costPrice' => (float) $product->cost_price,
            'sellingPrice' => (float) $product->selling_price,
            'wholesalePrice' => isset($product->wholesale_price) ? (float) $product->wholesale_price : null,
            'barcode' => $product->barcode ?? null,
            'expiryDate' => $product->expiry_date ?? null,
            'maximumStock' => (int) ($product->maximum_stock ?? 0),
            'taxRate' => (float) $product->tax_rate,
            'reorderLevel' => (int) $product->reorder_level,
            'currentStock' => (int) $product->current_stock,
            'unit' => $product->unit,
            'supplierId' => $product->supplier_id ? (int) $product->supplier_id : null,
            'image' => $product->image,
            'category' => $product->category_id ? ['id' => (int) $product->category_id, 'name' => $product->category_name] : null,
            'status' => $product->status,
            'createdAt' => $product->created_at,
            'updatedAt' => $product->updated_at,
            'isLowStock' => (int) $product->reorder_level > 0 && (int) $product->current_stock <= (int) $product->reorder_level,
            'isOutOfStock' => (int) $product->current_stock === 0,
        ];
    }

    private function percentageChange(float $current, float $previous): ?float
    {
        if (abs($previous) < 0.00001) {
            return $current > 0 ? 100.0 : null;
        }
        return round((($current - $previous) / $previous) * 100, 2);
    }

    private function success(mixed $data, string $message = 'Request successful', int $status = 200): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $status);
    }
}
