# BMOS Project Structure Summary

Generated for workflow step: bmos-build setup

---

## Backend Entry File

`c:\Users\JEYTECH\Documents\business manager\backend\src\app.ts`

The app is bootstrapped via `createApp()` exported from `app.ts`, started in `server.ts`.
Routes are mounted at `${config.apiPrefix}/v1` and `${config.apiPrefix}` (i.e. `/api/v1` and `/api`).

---

## Route Files (23 total, in `backend/src/routes/`)

| File | 
|------|
| audit.routes.ts |
| auth.routes.ts |
| business.routes.ts |
| camera.routes.ts |
| category.routes.ts |
| customer.routes.ts |
| expense.routes.ts |
| financial.routes.ts |
| hr.routes.ts |
| index.ts |
| inventory.routes.ts |
| invoice.routes.ts |
| notification.routes.ts |
| payment.routes.ts |
| platform.routes.ts |
| product.routes.ts |
| purchase.routes.ts |
| quotation.routes.ts |
| rbac.routes.ts |
| reports.routes.ts |
| sale.routes.ts |
| settings.routes.ts |
| storefront.routes.ts |
| supplier.routes.ts |

---

## Frontend Page Files (in `frontend/src/pages/`)

Top-level `.tsx` files:
- AuditLogs.tsx
- BusinessAssistant.tsx
- Cameras.tsx
- Customers.tsx
- CustomerShop.tsx
- Dashboard.tsx
- Expenses.tsx
- HR.tsx
- Inventory.tsx
- Invoices.tsx
- Login.tsx
- Notifications.tsx
- PasswordRecovery.tsx
- Payments.tsx
- PlatformAdmin.tsx
- PlatformLogin.tsx
- Products.tsx
- PurchaseOrders.tsx
- Quotations.tsx
- Reports.tsx
- Sales.tsx
- Settings.tsx
- StoreOrders.tsx
- Subscriptions.tsx
- Suppliers.tsx

Sub-directories with pages:
- pages/auth/LoginPage.tsx
- pages/dashboard/DashboardPage.tsx
- pages/business/
- pages/customers/
- pages/employees/
- pages/finance/
- pages/inventory/
- pages/reports/
- pages/sales/
- pages/settings/
- pages/suppliers/

---

## App.tsx Router Structure (imports and routes)

```tsx
import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { ProtectedRoute } from './components/ProtectedRoute';
import { DashboardLayout } from './components/DashboardLayout';
import { Login } from './pages/Login';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordRecovery';
import { Dashboard } from './pages/Dashboard';
import { BusinessAssistant } from './pages/BusinessAssistant';
import { Cameras } from './pages/Cameras';
import { Customers } from './pages/Customers';
import { Products } from './pages/Products';
import { Sales } from './pages/Sales';
import { Quotations } from './pages/Quotations';
import { Invoices } from './pages/Invoices';
import { Payments } from './pages/Payments';
import { Expenses } from './pages/Expenses';
import { HR } from './pages/HR';
import { Reports } from './pages/Reports';
import { PurchaseOrders } from './pages/PurchaseOrders';
import { Suppliers } from './pages/Suppliers';
import { Inventory } from './pages/Inventory';
import { Settings } from './pages/Settings';
import { Subscriptions } from './pages/Subscriptions';
import { Notifications } from './pages/Notifications';
import { AuditLogs } from './pages/AuditLogs';
import { CustomerShop } from './pages/CustomerShop';
import { StoreOrders } from './pages/StoreOrders';
import { PlatformAdmin } from './pages/PlatformAdmin';
import { PlatformLogin } from './pages/PlatformLogin';

// Routes:
<Route path="/login" element={<Login />} />
<Route path="/forgot-password" element={<ForgotPasswordPage />} />
<Route path="/reset-password" element={<ResetPasswordPage />} />
<Route path="/platform-admin/login" element={<PlatformLogin />} />
<Route path="/platform-admin" element={...} />
<Route path="/" element={<Navigate to="/login" replace />} />
<Route path="/shop" element={<ProtectedRoute><CustomerShop /></ProtectedRoute>} />
<Route path="/store-orders" element={<ProtectedRoute><StoreOrders /></ProtectedRoute>} />
<Route path="/dashboard" element={<ProtectedRoute><DashboardLayout><Dashboard /></DashboardLayout></ProtectedRoute>} />
<Route path="/assistant" element={<ProtectedRoute><DashboardLayout><BusinessAssistant /></DashboardLayout></ProtectedRoute>} />
<Route path="/cameras" element={<ProtectedRoute><DashboardLayout><Cameras /></DashboardLayout></ProtectedRoute>} />
<Route path="/customers" element={<ProtectedRoute><DashboardLayout><Customers /></DashboardLayout></ProtectedRoute>} />
<Route path="/products" element={<ProtectedRoute><DashboardLayout><Products /></DashboardLayout></ProtectedRoute>} />
<Route path="/sales" element={<ProtectedRoute><DashboardLayout><Sales /></DashboardLayout></ProtectedRoute>} />
<Route path="/quotations" element={<ProtectedRoute><DashboardLayout><Quotations /></DashboardLayout></ProtectedRoute>} />
<Route path="/invoices" element={<ProtectedRoute><DashboardLayout><Invoices /></DashboardLayout></ProtectedRoute>} />
<Route path="/payments" element={<ProtectedRoute><DashboardLayout><Payments /></DashboardLayout></ProtectedRoute>} />
<Route path="/expenses" element={<ProtectedRoute><DashboardLayout><Expenses /></DashboardLayout></ProtectedRoute>} />
<Route path="/hr" element={<ProtectedRoute><DashboardLayout><HR /></DashboardLayout></ProtectedRoute>} />
<Route path="/reports" element={<ProtectedRoute><DashboardLayout><Reports /></DashboardLayout></ProtectedRoute>} />
<Route path="/purchases" element={<ProtectedRoute><DashboardLayout><PurchaseOrders /></DashboardLayout></ProtectedRoute>} />
<Route path="/suppliers" element={<ProtectedRoute><DashboardLayout><Suppliers /></DashboardLayout></ProtectedRoute>} />
<Route path="/inventory" element={<ProtectedRoute><DashboardLayout><Inventory /></DashboardLayout></ProtectedRoute>} />
<Route path="/subscriptions" element={<ProtectedRoute><DashboardLayout><Subscriptions /></DashboardLayout></ProtectedRoute>} />
<Route path="/settings" element={<ProtectedRoute><DashboardLayout><Settings /></DashboardLayout></ProtectedRoute>} />
<Route path="/audit-logs" element={<ProtectedRoute><DashboardLayout><AuditLogs /></DashboardLayout></ProtectedRoute>} />
<Route path="/notifications" element={<ProtectedRoute><DashboardLayout><Notifications /></DashboardLayout></ProtectedRoute>} />
<Route path="*" element={<Navigate to="/login" replace />} />
```

---

## Prisma Schema Models (57 models)

| Model |
|-------|
| User |
| PlatformAdmin |
| PlatformPermission |
| PlatformAdminPermission |
| PasswordResetToken |
| Role |
| Permission |
| UserRole |
| RolePermission |
| Business |
| Branch |
| Customer |
| Supplier |
| Category |
| Product |
| Inventory |
| StockMovement |
| PurchaseOrder |
| PurchaseRequisition |
| PurchaseRequisitionItem |
| SupplierQuote |
| SupplierQuoteItem |
| PurchaseOrderItem |
| Sale |
| SaleItem |
| Order |
| OrderItem |
| Quotation |
| QuotationItem |
| Invoice |
| InvoiceItem |
| Payment |
| ExpenseCategory |
| Expense |
| Account |
| JournalEntry |
| Department |
| Position |
| Employee |
| Attendance |
| LeaveRequest |
| Asset |
| SupportTicket |
| Project |
| Task |
| Notification |
| AuditLog |
| SystemSetting |
| BusinessAssistantReportSchedule |
| BusinessCamera |
| BusinessCameraRecording |
| PlatformModule |
| PlatformBusinessModule |
| PlatformSubscriptionPlan |
| PlatformSubscription |
| PlatformSetting |
| PlatformIntegration |
| PlatformSecurityIncident |
| PlatformAuditLog |

---

## OPENAI_API_KEY in .env

**NOT present.** The `.env` file does not contain `OPENAI_API_KEY`. It contains:
- `NODE_ENV`, `PORT`, `API_PREFIX`
- `DATABASE_URL` (MySQL, localhost:3306, db: `bmos`)
- `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`
- `CORS_ORIGIN`
- `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`
- `MAX_FILE_SIZE`, `UPLOAD_DIR`
- SMTP email settings
- `APP_NAME=BMOS`, `APP_URL`

**To use AI features, `OPENAI_API_KEY` must be added to `.env`.**

---

## PDF Generation Dependencies

**None found.** The backend `package.json` dependencies do not include any PDF libraries (pdfkit, puppeteer, jspdf, html-pdf, etc.) or spreadsheet libraries (xlsx, csv).

Current backend dependencies:
- @prisma/client, bcrypt, compression, cookie-parser, cors, dotenv
- express, express-rate-limit, helmet, jsonwebtoken
- morgan, multer, nodemailer, zod

**To generate PDF reports, a library such as `pdfkit` or `puppeteer` will need to be installed.**

---

## Notes

- Database: MySQL via Prisma ORM
- Backend: Express + TypeScript, entry `app.ts`, started via `server.ts`
- Frontend: React + TypeScript + Vite, router in `App.tsx`
- Auth: JWT with refresh tokens, cookie-based
- The system already has an extensive feature set covering sales, inventory, purchasing, finance, HR, cameras, notifications, audit logs, and a platform admin layer.
