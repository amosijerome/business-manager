<?php

use App\Http\Controllers\Api\RetailApiController;
use App\Http\Controllers\Api\RetailDocumentController;
use App\Http\Controllers\Api\RetailReportController;
use App\Http\Controllers\Api\PurchaseWorkflowController;
use App\Http\Controllers\Api\InventoryWorkflowController;
use Illuminate\Support\Facades\Route;

Route::get('/health', [RetailApiController::class, 'health']);
Route::post('/auth/login', [RetailApiController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/refresh', [RetailApiController::class, 'refresh'])->middleware('throttle:20,1');
Route::post('/storefront/register-business', [RetailApiController::class, 'registerBusinessOwner'])->middleware('throttle:5,1');
Route::post('/auth/forgot-password', [RetailApiController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/auth/reset-password', [RetailApiController::class, 'resetPassword'])->middleware('throttle:5,1');
Route::post('/auth/verify-email', [RetailApiController::class, 'verifyEmail'])->middleware('throttle:10,1');
Route::post('/auth/resend-verification', [RetailApiController::class, 'resendVerification'])->middleware('throttle:5,1');

Route::middleware('retail.auth')->group(function (): void {
    Route::post('/auth/logout', [RetailApiController::class, 'logout']);
    Route::post('/auth/change-password', [RetailApiController::class, 'changePassword']);
    Route::get('/auth/me', [RetailApiController::class, 'me']);
    Route::get('/business/modules', [RetailApiController::class, 'businessModules']);
    Route::middleware('retail.permission:settings.view')
        ->get('/business/profile', [RetailApiController::class, 'businessProfile']);
    Route::middleware('retail.permission:settings.update')
        ->put('/business/profile', [RetailApiController::class, 'updateBusinessProfile']);
    Route::middleware('retail.permission:settings.view')
        ->get('/settings', [RetailApiController::class, 'settings']);
    Route::middleware('retail.permission:settings.update')
        ->put('/settings', [RetailApiController::class, 'updateSettings']);
    Route::middleware('retail.permission:audit.view')->group(function (): void {
        Route::get('/security/audit', [RetailApiController::class, 'securityAudit']);
        Route::get('/audit-logs', [RetailApiController::class, 'securityAudit']);
    });
    Route::middleware('retail.permission:reports.view')
        ->get('/transactions/history', [RetailApiController::class, 'transactionHistory']);
    Route::middleware('retail.permission:inventory.view')
        ->get('/businesses/{businessId}/branches', [RetailApiController::class, 'branches'])
        ->whereNumber('businessId');

    Route::middleware('retail.permission:reports.view')
        ->get('/reports/risk-assessment', [RetailApiController::class, 'riskAssessment']);
    Route::middleware('retail.permission:reports.view')
        ->get('/dashboard/intelligence', [RetailApiController::class, 'dashboardIntelligence']);
    Route::middleware('retail.permission:reports.view')
        ->get('/reports/risk-history', [RetailApiController::class, 'riskHistory']);
    Route::middleware('retail.permission:reports.view')->group(function (): void {
        Route::get('/analytics/products', [RetailApiController::class, 'productPerformance']);
        Route::get('/analytics/products/classifications', [RetailApiController::class, 'productClassifications']);
        Route::get('/analytics/products/{id}/profile', [RetailApiController::class, 'productProfile'])
            ->whereNumber('id');
        Route::post('/analytics/ai/forecast', [RetailApiController::class, 'aiForecast']);
        Route::post('/analytics/ai/anomalies', [RetailApiController::class, 'aiAnomalies']);
        Route::get('/analytics/products/{id}', [RetailApiController::class, 'productPerformance'])
            ->whereNumber('id');
        Route::get('/analytics/compare', [RetailApiController::class, 'compareProducts']);
    });
    Route::middleware('retail.permission:reports.view')
        ->post('/reports/assistant/ask', [RetailApiController::class, 'assistantAsk']);
    Route::middleware('retail.permission:reports.view')
        ->get('/risk/credit-supplier', [RetailApiController::class, 'creditAndSupplierRisk']);
    Route::middleware('retail.permission:reports.view')
        ->get('/risk/predictions', [RetailApiController::class, 'predictionHistory']);
    Route::middleware('retail.permission:reports.view')
        ->post('/risk/ml-assessment', [RetailApiController::class, 'mlRiskAssessment']);
    Route::middleware('retail.permission:reports.view')
        ->post('/risk/ml-explain', [RetailApiController::class, 'mlRiskExplain']);
    Route::middleware('retail.permission:reports.view')
        ->get('/risk/assessment-detailed', [RetailApiController::class, 'detailedRiskAssessment']);
    Route::middleware('retail.permission:reports.view')
        ->post('/analytics/profit-loss-forecast', [RetailApiController::class, 'profitLossForecast']);
    Route::middleware('retail.permission:reports.view')
        ->get('/data-quality/summary', [RetailApiController::class, 'dataQualitySummary']);
    Route::middleware('retail.permission:reports.view')
        ->post('/risk/what-if', [RetailApiController::class, 'whatIf']);
    Route::middleware('retail.permission:reports.view')
        ->get('/notifications', [RetailApiController::class, 'notifications']);
    Route::middleware('retail.permission:reports.view')->group(function (): void {
        Route::get('/reports/sales', [RetailReportController::class, 'sales']);
        Route::get('/reports/sales/top-products', [RetailReportController::class, 'topProducts']);
        Route::get('/reports/financial/summary', [RetailReportController::class, 'financialSummary']);
        Route::get('/reports/inventory', [RetailReportController::class, 'inventory']);
        Route::get('/reports/financial/statements', [RetailReportController::class, 'financialStatements']);
        Route::get('/reports/{type}/export', [RetailReportController::class, 'export'])
            ->whereIn('type', ['sales', 'inventory', 'expenses', 'risk', 'financial']);
        Route::get('/reports/customer-aging', [RetailReportController::class, 'customerAging']);
        Route::get('/reports/payment-reconciliation', [RetailReportController::class, 'paymentReconciliation']);
        Route::get('/reports/sales-by-product', [RetailReportController::class, 'salesByProduct']);
        Route::get('/reports/sales-by-customer', [RetailReportController::class, 'salesByCustomer']);
        Route::get('/notifications/unread-count', [RetailApiController::class, 'unreadNotificationCount']);
        Route::put('/notifications/{id}/read', [RetailApiController::class, 'markNotificationRead'])->whereNumber('id');
        Route::post('/notifications/read-all', [RetailApiController::class, 'markAllNotificationsRead']);
        Route::delete('/notifications/{id}', [RetailApiController::class, 'deleteNotification'])->whereNumber('id');
    });
    Route::middleware('retail.permission:reports.view')
        ->post('/market-data', [RetailApiController::class, 'marketData']);
    Route::middleware('retail.permission:reports.view')
        ->get('/market-data', [RetailApiController::class, 'marketDataList']);
    Route::middleware('retail.permission:reports.view')
        ->get('/reports/{type}/csv', [RetailApiController::class, 'csvReport'])
        ->whereIn('type', ['sales', 'inventory', 'expenses', 'risk']);

    Route::middleware('retail.permission:sales.view')->group(function (): void {
        Route::get('/quotations', [RetailDocumentController::class, 'quotations']);
        Route::get('/quotations/{id}', [RetailDocumentController::class, 'quotation'])->whereNumber('id');
    });
    Route::middleware('retail.permission:sales.create')
        ->post('/quotations', [RetailDocumentController::class, 'createQuotation']);
    Route::middleware('retail.permission:sales.update')->group(function (): void {
        Route::put('/quotations/{id}', [RetailDocumentController::class, 'updateQuotation'])->whereNumber('id');
        Route::post('/quotations/{id}/send', [RetailDocumentController::class, 'sendQuotation'])->whereNumber('id');
        Route::post('/quotations/{id}/accept', [RetailDocumentController::class, 'acceptQuotation'])->whereNumber('id');
        Route::post('/quotations/{id}/reject', [RetailDocumentController::class, 'rejectQuotation'])->whereNumber('id');
        Route::post('/quotations/{id}/convert', [RetailDocumentController::class, 'convertQuotation'])->whereNumber('id');
    });

    Route::middleware('retail.permission:invoices.view')->group(function (): void {
        Route::get('/invoices', [RetailDocumentController::class, 'invoices']);
        Route::get('/invoices/overdue', [RetailDocumentController::class, 'overdueInvoices']);
        Route::get('/invoices/{id}', [RetailDocumentController::class, 'invoice'])->whereNumber('id');
    });
    Route::middleware('retail.permission:invoices.create')
        ->post('/invoices', [RetailDocumentController::class, 'createInvoice']);
    Route::middleware('retail.permission:invoices.update')->group(function (): void {
        Route::put('/invoices/{id}', [RetailDocumentController::class, 'updateInvoice'])->whereNumber('id');
        Route::post('/invoices/{id}/send', [RetailDocumentController::class, 'sendInvoice'])->whereNumber('id');
    });
    Route::middleware('retail.permission:invoices.delete')
        ->delete('/invoices/{id}', [RetailDocumentController::class, 'deleteInvoice'])->whereNumber('id');

    Route::middleware('retail.permission:payments.view')->group(function (): void {
        Route::get('/payments', [RetailDocumentController::class, 'payments']);
        Route::get('/payments/{id}', [RetailDocumentController::class, 'payment'])->whereNumber('id');
    });
    Route::middleware('retail.permission:payments.create')
        ->post('/payments', [RetailDocumentController::class, 'createPayment']);

    Route::middleware('retail.permission:products.view')->group(function (): void {
        Route::get('/categories', [RetailApiController::class, 'categories']);
        Route::get('/products', [RetailApiController::class, 'products']);
    });
    Route::middleware('retail.permission:products.create')
        ->post('/categories', [RetailApiController::class, 'createCategory']);
    Route::middleware('retail.permission:products.update')
        ->put('/categories/{id}', [RetailApiController::class, 'updateCategory'])
        ->whereNumber('id');
    Route::middleware('retail.permission:products.delete')
        ->delete('/categories/{id}', [RetailApiController::class, 'archiveCategory'])
        ->whereNumber('id');

    Route::middleware('retail.permission:products.create')
        ->post('/products', [RetailApiController::class, 'createProduct']);
    Route::middleware('retail.permission:products.create')
        ->post('/products/import', [RetailApiController::class, 'importProducts']);
    Route::middleware('retail.permission:products.update')
        ->put('/products/{id}', [RetailApiController::class, 'updateProduct'])
        ->whereNumber('id');
    Route::middleware('retail.permission:products.delete')
        ->delete('/products/{id}', [RetailApiController::class, 'archiveProduct'])
        ->whereNumber('id');

    Route::middleware('retail.permission:inventory.update')
        ->post('/products/{id}/stock', [RetailApiController::class, 'updateStock'])
        ->whereNumber('id');

    Route::middleware('retail.permission:inventory.view')->group(function (): void {
        Route::get('/inventory', [RetailApiController::class, 'inventory']);
        Route::get('/inventory/low-stock', [RetailApiController::class, 'lowStockCount']);
        Route::get('/inventory/movements', [RetailApiController::class, 'inventoryMovements']);
        Route::get('/inventory/batches', [InventoryWorkflowController::class, 'batches']);
        Route::get('/inventory/alerts', [RetailApiController::class, 'inventoryAlerts']);
    });
    Route::middleware('retail.permission:inventory.update')->group(function (): void {
        Route::post('/inventory/adjust', [RetailApiController::class, 'adjustInventory']);
        Route::post('/inventory/stock-take', [RetailApiController::class, 'stockTake']);
        Route::post('/inventory/exception', [RetailApiController::class, 'recordInventoryException']);
        Route::post('/inventory/batches', [InventoryWorkflowController::class, 'createBatch']);
        Route::post('/inventory/transfers', [InventoryWorkflowController::class, 'createTransfer']);
        Route::post('/inventory/alerts', [RetailApiController::class, 'createInventoryAlert']);
        Route::put('/inventory/alerts/{id}/resolve', [RetailApiController::class, 'resolveInventoryAlert'])->whereNumber('id');
    });

    Route::middleware('retail.permission:sales.view')->group(function (): void {
        Route::get('/sales/catalog', [RetailApiController::class, 'salesCatalog']);
        Route::get('/sales', [RetailApiController::class, 'sales']);
    });
    Route::middleware('retail.permission:customers.view')
        ->get('/customers', [RetailApiController::class, 'customers']);
    Route::middleware('retail.permission:customers.view')
        ->get('/customers/{id}', [RetailApiController::class, 'customer'])
        ->whereNumber('id');
    Route::middleware('retail.permission:sales.create')->group(function (): void {
        Route::post('/customers', [RetailApiController::class, 'createCustomer']);
        Route::post('/customers/{id}/payments', [RetailApiController::class, 'recordCustomerPayment'])
            ->whereNumber('id');
    });
    Route::middleware('retail.permission:sales.create')
        ->put('/customers/{id}', [RetailApiController::class, 'updateCustomer'])
        ->whereNumber('id');
    Route::middleware('retail.permission:sales.create')
        ->delete('/customers/{id}', [RetailApiController::class, 'archiveCustomer'])
        ->whereNumber('id');
    Route::middleware('retail.permission:sales.create')
        ->post('/sales', [RetailApiController::class, 'createSale']);
    Route::middleware('retail.permission:sales.create')
        ->post('/sales/{id}/return', [RetailApiController::class, 'returnSale'])
        ->whereNumber('id');

    Route::middleware('retail.permission:purchase.read')
        ->get('/suppliers', [RetailApiController::class, 'suppliers']);
    Route::middleware('retail.permission:purchase.read')
        ->get('/suppliers/{id}', [RetailApiController::class, 'supplier'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.create')->group(function (): void {
        Route::post('/suppliers', [RetailApiController::class, 'createSupplier']);
        Route::post('/suppliers/{id}/payments', [RetailApiController::class, 'recordSupplierPayment'])
            ->whereNumber('id');
    });
    Route::middleware('retail.permission:purchase.update')
        ->put('/suppliers/{id}', [RetailApiController::class, 'updateSupplier'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.update')
        ->delete('/suppliers/{id}', [RetailApiController::class, 'archiveSupplier'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.read')
        ->get('/purchases', [RetailApiController::class, 'purchaseOrders']);
    Route::middleware('retail.permission:purchase.read')
        ->get('/purchases/requisitions', [PurchaseWorkflowController::class, 'requisitions']);
    Route::middleware('retail.permission:purchase.create')
        ->post('/purchases/requisitions', [PurchaseWorkflowController::class, 'createRequisition']);
    Route::middleware('retail.permission:purchase.approve')->group(function (): void {
        Route::post('/purchases/requisitions/{id}/approve', [PurchaseWorkflowController::class, 'decideRequisition'])
            ->whereNumber('id');
        Route::post('/purchases/requisitions/{id}/reject', [PurchaseWorkflowController::class, 'decideRequisition'])
            ->whereNumber('id');
    });
    Route::middleware('retail.permission:purchase.create')
        ->post('/purchases/requisitions/{id}/quotes', [PurchaseWorkflowController::class, 'createQuote'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.read')
        ->get('/purchases/requisitions/{id}/quotes/compare', [PurchaseWorkflowController::class, 'compareQuotes'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.create')
        ->post('/purchases', [RetailApiController::class, 'createPurchaseOrder']);
    Route::middleware('retail.permission:purchase.update')
        ->post('/purchases/{id}/send', [RetailApiController::class, 'sendPurchaseOrder'])
        ->whereNumber('id');
    Route::middleware('retail.permission:purchase.receive')
        ->post('/purchases/{id}/receive', [RetailApiController::class, 'receivePurchaseOrder'])
        ->whereNumber('id');

    Route::middleware('retail.permission:expenses.view')->group(function (): void {
        Route::get('/expenses/categories', [RetailApiController::class, 'expenseCategories']);
        Route::get('/expenses', [RetailApiController::class, 'expenses']);
        Route::get('/expenses/{id}', [RetailApiController::class, 'expense'])
            ->whereNumber('id');
    });
    Route::middleware('retail.permission:expenses.create')
        ->post('/expenses', [RetailApiController::class, 'createExpense']);
    Route::middleware('retail.permission:expenses.update')
        ->put('/expenses/{id}', [RetailApiController::class, 'updateExpense'])
        ->whereNumber('id');
    Route::middleware('retail.permission:expenses.approve')->group(function (): void {
        Route::post('/expenses/{id}/approve', [RetailApiController::class, 'approveExpense'])
            ->whereNumber('id');
        Route::post('/expenses/{id}/reject', [RetailApiController::class, 'rejectExpense'])
            ->whereNumber('id');
    });
    Route::middleware('retail.permission:expenses.delete')
        ->delete('/expenses/{id}', [RetailApiController::class, 'deleteExpense'])
        ->whereNumber('id');
});
