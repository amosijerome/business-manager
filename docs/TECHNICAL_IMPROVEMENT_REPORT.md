# Retail Management System: Initial Technical Improvement Report

**Assessment date:** 14 December 2026  
**Scope:** Repository structure, active API, POS transaction path, retail risk analysis, and available build/test checks. This is an initial implementation assessment, not a full security audit or production readiness sign-off.

## Current state

- The working product is an existing React/TypeScript frontend and Laravel 12 API. The root scripts start and test `php-api/`; `backend/` contains a separate Express/Prisma codebase with additional legacy workflows.
- The Laravel API exposes POS sales, supplier and purchase-order workflows, actual/partial purchase receipt, operating-expense entry and approval, and product risk assessment. Returns/refunds, supplier payments, and a business-record-grounded assistant remain unimplemented.
- POS sales and stock movements are written in one database transaction. Credit/partial sales also update the business-scoped customer receivable in that transaction.
- Purchase receipts update branch and total stock, stock movements, received quantities, and weighted-average product cost in one transaction. Freight is apportioned by line value. New sales snapshot unit cost; historic lines without snapshots remain unknown.
- Risk assessment is transparent and rule-based. Estimated gross profit uses known sale-time cost snapshots; net profit subtracts approved expenses and is not reported as complete when relevant sales have unknown costs. A four-week linear trend is only returned with 12 complete weeks and at least 8 active weeks; it is advisory, not a validated ML forecast.
- Architecture documentation is inconsistent: the root README describes Laravel as active, while `docs/ARCHITECTURE.md` and `docs/MASTER_DEVELOPMENT_CHECKLIST.md` still describe Express/Prisma as the primary runtime.
- Feature tests cover credit-sale receivables and stock, purchase receiving and weighted-average cost with freight, expense approval, profit calculations, and cost-migration backfills. Live MySQL migration, production deployment, returns/refunds, and broader tenant/permission workflows remain unverified.
- Currency handling is not consistently localized: several frontend reports and initial/default values use USD, while TZS is selectable in settings.

## Prioritized improvement plan

| Priority | Improvement | Evidence / rationale | Phase |
|---|---|---|---|
| P0 | Keep POS receivables in sync with completed credit/partial sales | A sale already recorded its unpaid balance, but customer balance was not incremented in the active Laravel transaction. | 1 — implemented and feature-tested |
| P0 | Add transactional workflow regression tests | Tests now cover sale stock/receivable updates, purchase receipt, weighted-average cost, expenses, and profit; permission coverage, broader rollback cases, and production DB behavior still need verification. | 1–2 — in progress |
| P1 | Establish one canonical runtime and refresh architecture docs | Laravel is launched by root scripts; the architecture docs now identify it as the active retail runtime and label Express/Prisma and Node-specific deployment details as retained legacy material. | 2 — documentation established; implementation/deployment decisions remain |
| P1 | Complete operational API workflows | Procurement and expenses are now available in the active Laravel API; supplier payments, customer payment collection, returns/refunds, and a business-record-grounded assistant still need implementation and verification. | 2–3 |
| P1 | Continue financial accuracy and reconciliation | Weighted-average receipt costing and sale-time cost snapshots now support new transactions. Opening-stock cost cleanup, payment reconciliation, and returns/refunds are still required before treating reports as complete accounting. | 3 |
| P2 | Make currency and locale consistent and business-configurable | USD literals/defaults remain in frontend reporting despite the Tanzanian market requirement and configurable TZS support. Preserve each shop's chosen currency; avoid global relabeling of existing amounts. | 3 |
| P2 | Grow the risk engine from product rules into evidenced business risk history | Current analytics are product-level review prompts. Add dated, persistent risks with severity/evidence/status history and only introduce forecasting when data coverage is sufficient. | 4 |
| P2 | Validate offline and deployment recovery requirements | Limited-connectivity/offline transaction behavior, backup restoration, and production-like recovery/testing are not established by the current automated suite. | 5 |

## Implemented changes and verification

The active Laravel POS increments the selected customer's balance by the outstanding sale amount in the same transaction that records the sale and stock movements. Purchase receipt applies weighted-average costing with transport allocation and actual received quantities; the cost snapshot is recorded on new sale lines. Expense approval controls which expenses are included in estimated net profit. The risk endpoint returns cost-aware evidence and only exposes a trend projection when the documented history threshold is met. Targeted tests cover these workflows and cost-field/tenant-ID migration behavior.

These changes have not been verified against a live MySQL database or production deployment. Returns/refunds and supplier/customer payment reconciliation are not yet available; this is not a production-readiness sign-off.

## Phase gates

1. **Transaction correctness:** broaden tests for tenant/branch isolation, concurrent stock changes, and payment reconciliation.
2. **Operational completeness:** implement supplier/customer payment workflows and sales returns/refunds; verify authorization and audit behavior for each workflow.
3. **Financial accuracy and Tanzania readiness:** validate opening-stock costs and accounting reconciliation; complete configurable TZS/Kiswahili formatting, receipt, and tax settings.
4. **Decision support:** persist explainable risk-event history and recommendations; evaluate model coverage before introducing predictive claims.
5. **Reliability:** validate offline behavior, restore drills, monitoring, and production-scale performance before calling the platform production-ready.
