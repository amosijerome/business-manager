# BMOS Master Development Checklist

> **Runtime correction (14 December 2026):** Root `npm run dev` starts the React frontend and Laravel 12 API (`php-api/`); root `npm run build` runs Laravel tests and the frontend build. `backend/` is a separately retained Express/Prisma application and is not the API started by the root scripts. Treat earlier Node/Prisma architecture claims below as historical until they are reconciled and tested against the active Laravel API.

## 1. Existing project structure analysis

The workspace contains a React frontend, a Laravel retail API, and a separate retained Node/Prisma application:

- Root package manifest orchestrates the React frontend and Laravel API.
- Frontend is built with React + TypeScript + Vite + Tailwind, with route-based screens and dashboard layouts.
- `php-api/` is the active retail API; it currently implements authentication, product/inventory reads and changes, POS sales, supplier purchase orders and receiving, approved operating expenses, and risk analysis.
- `backend/` contains independent Express/Prisma source and a separate schema; it is not automatically equivalent to the active API.
- The repository already includes:
  - authentication, permission middleware, and business/branch scoping in the Laravel API,
  - a broad frontend with some operational screens still depending on API capabilities that are not active,
  - legacy Node/Prisma modules and schema that need a deliberate migration or support decision.

Do not treat every visible screen or legacy schema model as an implemented, tested workflow. No production deployment or live database migration has been verified.

## 2. Recommended technology architecture

### Presentation layer
- React + TypeScript + Vite
- Tailwind-based design system
- Route-protected layouts and role-aware pages
- Reusable form, table, chart, and layout components

### Application layer
- Laravel 12 API in `php-api/`, with route middleware, request validation, and transactional controller workflows
- Tenant-aware business and branch scoping enforced server-side
- Business rules enforced on the server, not only in the UI
- Keep the Node/Prisma application separate until ownership and deployment are deliberately resolved

### Data layer
- Existing MySQL schema accessed by Laravel Query Builder/PDO
- Laravel migrations currently add/repair selected fields and must be tested against a schema copy before production
- `backend/prisma/schema.prisma` is not the active Laravel migration source
- Transactional operations are required for sales, inventory, accounting, and payment flows

### Security layer
- Hashed opaque bearer access and refresh tokens in the active Laravel API
- Permission-based authorization middleware
- Business scoping and branch restrictions
- Rate limiting and input validation
- Verify audit coverage for every new financial workflow

### Intelligence layer
- Rule-based risk assessment and a data-thresholded advisory trend in the active API
- Business assistant screen exists, but its Laravel data endpoint remains to be implemented
- Do not label statistical signals as validated machine-learning predictions

## 3. Database design proposal

The repository has two schema sources: the existing MySQL schema used by Laravel and the Prisma schema retained for the separate Node application. Neither should be assumed to fully represent the other. Reconcile all schema changes against a safe database copy before deployment. Domain families include:

### Core tenant and user entities
- Business
- BusinessModule
- Branch
- User
- Role
- Permission
- UserRole
- BusinessSetting

### Commercial operations
- Customer
- Supplier
- Product
- Category
- Inventory
- StockAdjustment
- Sale
- SaleItem
- Invoice
- Payment
- PurchaseOrder
- Expense
- FinancialAccount
- JournalEntry

### Human resources and operations
- Employee
- Department
- Attendance
- LeaveRequest
- Payroll
- Task
- Asset
- SupportTicket

### Reporting, notifications, and audit
- Notification
- AuditLog
- DashboardMetricSnapshot
- ReportDefinition

### Key relationships
- Each record is scoped by businessId
- Branch records are linked to a business and can be scoped to branchId
- Users belong to a business and may be assigned to a branch
- Sales, inventory, payments, and expenses must respect business and branch ownership
- Financial events should remain transactionally consistent

## 4. Core entity relationships

```text
Business
  ├── Branches
  ├── Users
  ├── Roles
  ├── Permissions
  ├── Customers
  ├── Suppliers
  ├── Products
  ├── Sales
  ├── Invoices
  ├── Expenses
  ├── Employees
  ├── Tasks
  └── AuditLogs
```

Additional relationships should enforce:
- one-to-many from business to branches, users, products, customers, suppliers, sales, invoices
- many-to-many from users to roles via user-role links
- many-to-many from roles to permissions via role-permission links
- aggregate financial records via journal entries tied to a business and optionally a branch
- inventory movements tied to products, business, branch, and actor user

## 5. Development folder structure

The existing structure is already close to the target model:

```text
backend/
  src/
    config/
    controllers/
    middleware/
    routes/
    services/
    validators/
    utils/
    types/
    repositories/
    tests/
  prisma/
    schema.prisma
    migrations/
frontend/
  src/
    components/
    hooks/
    pages/
    routes/
    services/
    store/
    types/
    utils/
```

This should continue as the canonical structure. No unnecessary duplication should be introduced.

## 6. Implementation roadmap

### Stage 1: Foundation (current status)
- [x] Project monorepo bootstrapping
- [x] React + TypeScript frontend foundation
- [x] Express + TypeScript backend foundation
- [x] Prisma schema and migration foundations
- [x] Authentication and RBAC
- [x] Business and branch management
- [x] Dashboard and reporting surface
- [x] Platform administration and subscription controls
- [x] Settings and business modules management

### Stage 2: Core Business Operations
- [ ] Expand role-specific workflow automation
- [ ] Complete customer and supplier lifecycle rules
- [ ] Harden sales and POS financial reconciliation
- [ ] Strengthen inventory stock-transfer and reconciliation rules
- [ ] Complete procure-to-pay flows
- [ ] Extend expense and budget validation

### Stage 3: Management and Control
- [ ] Formalize accounting journal and ledger workflows
- [ ] Add payroll, attendance, leave, HR workflows
- [ ] Finalize branch and task management logic
- [ ] Extend support ticketing and document management

### Stage 4: Intelligence and Automation
- [ ] Add AI assistant with verified business data only
- [ ] Add BI dashboards and forecasting
- [ ] Add workflow automation engine
- [ ] Add anomaly detection for discounts, refunds, and expenses

### Stage 5: Enterprise Expansion
- [ ] Add advanced integrations and export pipelines
- [ ] Optimize performance and scale patterns
- [ ] Add offline/mobile readiness planning
- [ ] Add deeper audit and compliance workflows

## 7. Identified dependencies and risks

### Dependencies
- MySQL-compatible database and Prisma migrations
- Shared tenant and branch context in every request
- Strong validation for financial calculations
- Permission-aware UI and server-side access checks

### Risks
- Duplicate business logic if UI and server rules diverge
- Tenant leaks caused by missing scoped queries
- Financial inconsistency from non-atomic sale/inventory/accounting flows
- Report drift when dashboard calculations differ from ledger totals
- UI modules becoming stale if business rules are not rechecked against backend inputs

## 8. Immediate implementation focus

The next priority is to keep the existing platform stable while moving the product toward the full enterprise scope in the master prompt.

### Recommended next tasks
1. Finalize account and ledger consistency checks for sales, invoices, and expenses.
2. Expand dashboard analytics into richer branch comparison and trend views.
3. Harden procurement and payment approvals.
4. Complete HR and task workflows for operational management.
5. Add AI assistant and automation hooks on top of the validated data model.

## 9. Current verification status

Verification must be based on a fresh run of the repository scripts:

- Run `npm run build:backend` for Laravel PHPUnit coverage
- Run `npm run build:frontend` for the frontend production build
- Run `npm run db:migrate` only against a safe database copy for migration verification
- Run MySQL recovery and tenant-isolation checks before production sign-off

## 10. Completion status summary

The BMOS workspace already includes a substantial portion of the Stage 1 and Stage 2 enterprise foundation. The remaining work is not a full greenfield build; it is a disciplined continuation of a live system toward the broader Business Management Operating System specification described in the master prompt.
