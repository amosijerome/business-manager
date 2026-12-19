# BMOS Missing Features Report

**Generated:** Investigation of frontend pages, backend routes, and Prisma schema.

---

## Summary

BMOS has a solid foundation: POS, sales, inventory, invoicing, HR (basic), expenses, purchasing, a simple storefront, notifications, audit logs, RBAC, and an AI business assistant. However, compared to a market-ready business management system (ERP), **120+ features are missing or only partially implemented**. The most critical gaps are in POS depth, CRM, payroll accuracy, accounting completeness, e-commerce functionality, reporting breadth, multi-currency/tax handling, and system integrations. The Settings page (`Settings.tsx`) is entirely UI-only with no API persistence — a save does nothing. The HR payroll calculation (`HR.tsx:runPayroll`) uses a hard-coded 10% deduction with no tax rules, pay periods, or payslip generation.

---

## Evidence — What Currently Exists

| Module | Files Confirmed | Key Gaps Observed |
|---|---|---|
| POS | `POS.tsx`, `sale.routes.ts` | Cash/Card/MobileMoney only; no barcode scanner, no holds, no returns at POS |
| Inventory | `Inventory.tsx`, `inventory.routes.ts` | No multi-warehouse transfers, no serialized tracking, no expiry |
| Sales/CRM | `Sales.tsx`, `Customers.tsx` | No lead pipeline, no deals, no tasks/follow-ups |
| Invoicing | `Invoices.tsx`, `invoice.routes.ts` | Single line item only (form has one item row), no recurring invoices |
| Purchasing | `PurchaseOrders.tsx`, `purchase.routes.ts` | No goods receipt note, no supplier payments/aging |
| Accounting | `financial.routes.ts`, `Expenses.tsx` | No Chart of Accounts UI, no bank reconciliation, no double-entry ledger view |
| HR | `HR.tsx`, `hr.routes.ts` | No attendance UI, no leave management UI, no payslip PDF, no tax deduction rules |
| Reports | `Reports.tsx`, `reports.routes.ts` | No customer aging, no supplier aging, no HR reports, no custom date export |
| E-commerce | `CustomerShop.tsx`, `StoreOrders.tsx` | No product images in shop, no cart persistence, no promo codes |
| Notifications | `Notifications.tsx` | In-app only; no email dispatch, no SMS, no push |
| Security | `rbac.routes.ts`, `Settings.tsx` | 2FA toggle exists in UI only; no TOTP enrollment, no IP whitelist |
| Settings | `Settings.tsx` | Entire settings form is local React state; `save()` only sets a local flag — no API call |
| Cameras | `Cameras.tsx`, `camera.routes.ts` | ONVIF live view only; no motion detection, no recording schedules |
| AI Assistant | `BusinessAssistant.tsx` | Natural-language Q&A exists; no proactive alerts, no forecasting |

---

## Missing Features by Category

### 1. Point of Sale (POS)

1. **Barcode / QR scanner input** — Lets cashiers scan products instead of searching by name, dramatically speeding up checkout on physical items.
2. **Split payment** — Allows a customer to pay part in cash and part by mobile money or card in a single transaction, which is very common at retail counters.
3. **Hold / park a sale** — Saves the current cart so the cashier can serve another customer and return to the parked sale, preventing lost carts.
4. **POS returns and refunds** — Processes a product return directly at the till, issuing a refund or store credit, which is required for retail operations.
5. **Cashier session / cash drawer management** — Opens and closes a cashier shift, tracks float in and float out, and prevents unauthorized access to the till.
6. **Customer loyalty points at POS** — Automatically accumulates points when a customer makes a purchase and allows redemption at checkout, increasing repeat sales.
7. **Custom POS receipt logo and footer** — Prints the business logo and a custom thank-you message on receipts, reinforcing branding.
8. **Item-level discount at POS** — Applies a discount to a single cart line rather than only the whole cart, enabling item-specific promotions.
9. **Tax-inclusive / tax-exclusive toggle** — Shows whether the displayed price includes or excludes tax, required for VAT-compliant pricing.
10. **POS offline mode** — Allows the till to continue recording sales when the internet goes down, then syncs to the server when connectivity returns.
11. **Multiple POS terminals per branch** — Supports several simultaneous checkout points in one location, essential for supermarkets and larger stores.
12. **Gift card and voucher redemption** — Accepts gift cards or discount vouchers as a payment method at the POS, widening payment options.

---

### 2. Inventory & Warehouse

13. **Inter-branch stock transfer** — Moves stock from one branch to another with a formal request and confirmation workflow, so inventory levels stay accurate across locations.
14. **Serialized / IMEI tracking** — Tracks individual units by serial number (critical for electronics retailers) so each sold item can be traced.
15. **Batch / lot tracking with expiry dates** — Records which batch of a product was received and flags items nearing expiry, essential for food, pharma, and cosmetics businesses.
16. **Multiple units of measure** — Sells an item in pieces while buying it by the box or carton, with automatic unit conversion, reducing manual calculation errors.
17. **Product variants (size, color, weight)** — Manages a T-shirt in S/M/L/XL under one product record rather than creating separate products for each variant.
18. **Warehouse bin / shelf location tracking** — Records the exact shelf or bin where each product is stored, reducing picking time in warehouses.
19. **Reorder automation / automatic PO creation** — Triggers a draft purchase order when stock falls below the reorder level, so the business never runs out of fast-moving items.
20. **Goods received note (GRN)** — Records the actual quantities received against a purchase order, with discrepancy flagging, preventing silent stock shortfalls.
21. **Supplier return management** — Creates a return-to-supplier document when goods are faulty, updating stock and supplier balances accordingly.
22. **Dead stock / slow-moving alerts** — Flags products that have not sold in a configurable number of days so management can run promotions or liquidate.
23. **Product bundle / kit assembly** — Assembles a bundle from multiple components and deducts component stock when the bundle is sold, used in gift sets and assembled goods.
24. **FIFO / LIFO / Average cost valuation** — Calculates the correct cost of goods sold using a chosen valuation method, which affects both profitability and tax reporting.
25. **Stock reservation for open orders** — Reserves stock against a confirmed customer order so it cannot be sold to another customer before fulfilment.

---

### 3. Sales & CRM

26. **Lead and opportunity pipeline** — Tracks prospects through stages (new lead → qualified → proposal → closed), giving sales teams visibility into their pipeline.
27. **Sales tasks and follow-up reminders** — Schedules a call or meeting reminder on a customer record so sales staff do not miss follow-ups.
28. **Customer segmentation and tags** — Groups customers by size, industry, region, or buying behaviour to enable targeted campaigns.
29. **Customer loyalty / rewards programme** — Awards points or stamps for purchases and allows redemption, driving repeat business without manual tracking.
30. **Sales target setting per rep or branch** — Defines monthly or quarterly revenue targets and shows progress, motivating the sales team.
31. **Customer contact history** — Logs every call, email, and meeting against a customer record so anyone on the team can see the full relationship history.
32. **Customer portal / self-service login** — Gives customers a login where they can view their invoices, orders, and payments without calling the office.
33. **Automatic overdue follow-up emails** — Sends a polite reminder email when an invoice becomes overdue, reducing debtor days without manual work.
34. **Sales commission tracking** — Calculates how much commission each salesperson has earned on completed sales, feeding into payroll.
35. **Deal / quotation win-loss tracking** — Records whether a quotation was won or lost and captures the reason, informing future pricing and sales strategy.
36. **Customer birthday / anniversary alerts** — Notifies the sales team when a customer's birthday or business anniversary is approaching so they can send a greeting or offer.

---

### 4. Invoicing & Billing

37. **Multi-line invoice items** — The current invoice form (`Invoices.tsx`) has only one item row; a full invoicing system must support any number of line items per invoice.
38. **Recurring / subscription invoices** — Automatically generates an invoice on a schedule (weekly, monthly, annual), required for businesses with retainer clients.
39. **Invoice templates with branding** — Allows the business to upload its logo and choose a colour scheme for PDF invoices, projecting a professional image to customers.
40. **PDF download of invoices** — Generates a properly formatted PDF of any invoice that the user can download or attach to an email.
41. **Invoice payment link / online payment** — Embeds a payment link in an invoice email so the customer can pay by card or mobile money with one click.
42. **Credit notes** — Issues a formal credit note when goods are returned or an invoice is adjusted downward, maintaining a correct accounts receivable balance.
43. **Proforma invoice** — Creates a draft invoice sent before goods are shipped, used in import/export and B2B trade.
44. **Automatic payment reminders** — Sends reminder emails at configurable intervals (7 days before due, on due date, 7 days after) without manual follow-up.
45. **Deposit / advance payment invoices** — Records an upfront deposit against a future order and deducts it from the final invoice.
46. **Bulk invoice generation** — Creates invoices for multiple customers at once (e.g., all monthly subscription clients), saving significant manual work.
47. **Invoice ageing report** — Shows how long each outstanding invoice has been unpaid (0–30 days, 31–60, 61–90, 90+) so the finance team can prioritise collections.

---

### 5. Purchasing & Procurement

48. **Supplier payment recording and aging** — Records payments made to suppliers and shows how much is owed and for how long, preventing missed supplier deadlines.
49. **Purchase invoice matching (3-way match)** — Matches the supplier invoice against the purchase order and goods received note before approving payment, preventing overpayments.
50. **Supplier performance scoring** — Rates suppliers on delivery time, quality, and pricing based on historical orders, informing future procurement decisions.
51. **Contract management for suppliers** — Stores supplier contracts with expiry reminders so the business never accidentally lets a supply agreement lapse.
52. **Multi-level purchase approval workflow** — Routes purchase orders above certain values to a senior approver automatically, enforcing spending controls.
53. **Purchase budget tracking** — Compares actual purchase spending to the budget for each category, flagging overspending before it becomes a problem.
54. **Landed cost allocation** — Distributes freight, insurance, and customs duties across the purchased items to get the true unit cost, essential for importers.

---

### 6. Accounting & Finance

55. **Chart of Accounts management UI** — Lets the accountant create, edit, and organise accounts (assets, liabilities, equity, revenue, expenses) without touching the database.
56. **Bank account management** — Stores bank account details and shows real-time balances, enabling cash management.
57. **Bank reconciliation** — Matches bank statement transactions against the system ledger to catch discrepancies, the cornerstone of accurate bookkeeping.
58. **Double-entry journal ledger view** — Shows the full debit/credit ledger for any account, required for accountants to verify that books are balanced.
59. **Trial balance report** — Produces the trial balance that proves total debits equal total credits, the first step in preparing financial statements.
60. **Balance sheet report** — Generates a formatted balance sheet (assets vs liabilities + equity) at any date, required for loan applications and statutory filing.
61. **Accounts payable aging** — Shows how much is owed to each supplier and for how long, helping the finance team prioritise payments.
62. **Accounts receivable aging** — Shows how much each customer owes and for how long, driving the collections process.
63. **Tax filing report (VAT return)** — Summarises VAT collected and input VAT paid for a period in the format required by the tax authority.
64. **Budget creation and variance analysis** — Lets management enter a budget for each account and shows actuals vs budget monthly, essential for financial control.
65. **Foreign currency transactions** — Records sales and purchases in foreign currencies and calculates the gain or loss from exchange rate movements.
66. **Multi-currency support** — Converts all foreign-currency transactions to the base currency for reporting, required for businesses that trade internationally.
67. **Depreciation management** — Calculates and posts monthly depreciation for fixed assets automatically, so the P&L always reflects the true cost of using assets.
68. **Bank feed / import (CSV)** — Imports a bank statement CSV and auto-matches transactions, dramatically reducing manual data entry.

---

### 7. HR & Payroll

69. **Attendance recording UI** — The `Attendance` model exists in the schema but there is no frontend page to clock in/out or review attendance records.
70. **Leave management UI** — The `LeaveRequest` model exists in the schema but there is no frontend page to apply for, approve, or view leave balances.
71. **Tax and statutory deduction rules** — The payroll calculation hard-codes a 10% deduction with no support for income tax bands, NSSF/NHIF/PAYE rules, or configurable deduction types.
72. **Payslip PDF generation** — Produces a formatted payslip for each employee that can be emailed or printed, a legal requirement in most jurisdictions.
73. **Payroll history and payment recording** — Records that payroll was actually paid and on which date, linking to the bank or cash account for reconciliation.
74. **Employee document storage** — Attaches contract, ID, and certification files to an employee record, keeping HR paperwork accessible and organised.
75. **Employee onboarding checklist** — Tracks the steps required to onboard a new hire (contract signed, equipment issued, training completed), reducing HR admin errors.
76. **Performance appraisal management** — Records formal appraisals, scores, and goals for each employee, supporting promotion and compensation decisions.
77. **Training and certification tracking** — Logs training courses completed and certifications held, with reminders when certifications expire.
78. **Job posting and applicant tracking** — Posts vacancies and tracks candidates through the hiring pipeline, connecting recruitment to the employee record.
79. **Overtime and allowance management** — Adds overtime pay, housing allowance, transport allowance, and other variable pay components to the payroll run.
80. **Employee self-service portal** — Lets employees view their own payslips, apply for leave, and update personal details without involving HR for every request.

---

### 8. Reporting & Analytics

81. **Customer aging report** — Groups outstanding customer balances by how long they have been unpaid, the primary tool for the collections team.
82. **Supplier aging report** — Shows how much the business owes each supplier and for how long, enabling proactive payment management.
83. **Sales by salesperson report** — Breaks down revenue by the employee who made the sale, used to calculate commission and evaluate performance.
84. **Sales by customer report** — Ranks customers by revenue, showing who the most valuable accounts are so the team can prioritise them.
85. **Sales by product category report** — Shows which product categories drive the most revenue and profit, informing stocking and marketing decisions.
86. **Inventory valuation report** — Gives the total value of stock on hand at cost and at selling price, required for balance sheet preparation.
87. **Purchase order status report** — Lists all open purchase orders and their expected delivery dates so management can follow up with suppliers.
88. **HR headcount and turnover report** — Shows how many employees joined and left in a period, plus the turnover rate, flagging retention problems.
89. **Expense report by category and department** — Breaks down spending by category and department so budget holders can review their spend.
90. **Custom date range for all reports** — The current reports (`Reports.tsx`) support fixed periods (week/month/quarter/year) but do not allow an arbitrary start and end date for export.
91. **Report scheduling and email delivery** — Sends a configured report to specified email addresses on a schedule (daily, weekly, monthly) without manual action.
92. **Dashboard customisation** — Lets each user choose which KPI cards appear on their dashboard and in what order, improving relevance.
93. **Drill-down from dashboard KPIs** — Clicking a dashboard card (e.g., "Overdue invoices") shows the detailed list behind the number, not just the total.

---

### 9. E-commerce & Online Store

94. **Product images in the customer shop** — The `CustomerShop.tsx` page does not render product images; customers see items without visuals, hurting conversions.
95. **Shopping cart persistence** — The cart in `CustomerShop.tsx` is in-memory React state; it is lost on page refresh, causing order abandonment.
96. **Promo codes and discount engine** — Allows the business to create discount codes customers enter at checkout, running targeted promotions.
97. **Shipping method and fee configuration** — Lets the business define shipping options (standard, express) with their fees, so the correct amount is charged to the customer.
98. **Order tracking page for customers** — Shows the customer the current status (pending → confirmed → shipped → delivered) of each of their online orders.
99. **Product ratings and reviews** — Lets customers leave a star rating and written review on a product, building social proof and informing buying decisions.
100. **SEO-friendly product pages** — Generates clean URLs and meta tags for each product, so the store can be discovered through search engines.
101. **Abandoned cart recovery** — Detects when a customer added items but did not complete checkout and sends a reminder email to recover the sale.
102. **Multiple product images per item** — Allows uploading a gallery of images per product so customers can see it from multiple angles before buying.
103. **Store homepage customisation** — Lets the business owner set a banner, featured products, and announcements on the shop homepage without code changes.
104. **Customer address book** — Saves multiple delivery addresses per customer so returning buyers do not have to re-enter their address each time.

---

### 10. Communication & Notifications

105. **Email notification dispatch** — The notification service creates in-app records but there is no email sending; customers and staff never receive email alerts.
106. **SMS notifications** — Sends an SMS to the customer when their order status changes or when their invoice is due, reaching customers who do not check the app.
107. **Push notifications (PWA/mobile)** — Sends browser or mobile push notifications for critical events (low stock, overdue invoice) so staff are alerted even when not in the app.
108. **Email marketing / newsletter** — Lets the business send a promotional email to a customer segment, used for announcing new products or running campaigns.
109. **Internal messaging / chat between staff** — Provides a simple in-app messaging channel so staff can communicate about orders or issues without leaving the system.
110. **WhatsApp / Telegram integration** — Sends automated messages (invoice PDF, order confirmation) via WhatsApp or Telegram, which are the primary communication channels in many markets.
111. **Notification templates with custom branding** — Lets the business customise the content and design of automated emails (logo, colour, text), projecting a professional image.

---

### 11. Security & Access Control

112. **Two-factor authentication (TOTP) enrollment** — The 2FA toggle in `Settings.tsx` is a local React state switch that does nothing; there is no TOTP QR code generation or verification flow.
113. **IP address whitelist / restriction** — Allows the business owner to restrict system access to specific IP ranges, preventing login from unauthorised locations.
114. **Device / session management** — Shows the user all active login sessions (device, location, last active) and lets them revoke any session remotely.
115. **Password strength policy** — Enforces a minimum length, complexity, and expiry for passwords, reducing credential-compromise risk.
116. **Failed login attempt lockout** — Temporarily locks an account after a configurable number of failed login attempts, defending against brute-force attacks.
117. **Data export and GDPR/data-portability tools** — Lets a customer or employee request and download all data the system holds about them, required in many regulatory regimes.
118. **Field-level encryption for sensitive data** — Encrypts salary, bank account, and national ID fields at rest in the database, limiting exposure in a breach.

---

### 12. System Administration

119. **Settings persistence via API** — The entire `Settings.tsx` page writes only to React local state; clicking Save changes nothing in the database; this must be wired to the settings API.
120. **Multi-language (i18n) support** — The language selector in Settings exists only in the UI; no translations are loaded for any other language.
121. **Data import from CSV / Excel** — Lets the business owner bulk-import customers, products, or suppliers from a spreadsheet, critical during migration from another system.
122. **Automated database backup scheduling** — Lets the system admin configure automatic daily backups sent to cloud storage, preventing data loss.
123. **System health / uptime dashboard** — Shows API response times, error rates, and database connection status so the admin can spot problems before users do.
124. **Subscription and billing management** — The billing tab in Settings shows hardcoded plan information; there is no actual integration to track or change the subscription.
125. **Audit log export** — The audit log page exists (`AuditLogs.tsx`) but there is no export button; compliance teams need to export logs for audits.
126. **Custom fields on records** — Lets the business owner add extra fields to customers, products, or employees without developer involvement, accommodating unique business needs.
127. **Multi-tenant admin impersonation** — Lets the platform admin safely view and troubleshoot a business's data as that business's user, without storing or sharing credentials.

---

### 13. Mobile & Integrations

128. **Progressive Web App (PWA) install prompt** — Lets staff install BMOS on their phone's home screen for a near-native mobile experience, important in markets where phones are the primary device.
129. **Responsive POS for tablet** — The current POS layout is desktop-optimised; a tablet-friendly layout with larger touch targets enables use on a standard retail tablet.
130. **Accounting software export (QuickBooks, Xero, Sage)** — Exports journal entries in a format importable by popular accounting packages, required by businesses whose accountant uses a different tool.
131. **Payment gateway integration (Stripe, Flutterwave, M-Pesa)** — Processes card and mobile money payments online and at the POS via an API, enabling cashless transactions.
132. **REST API / webhook for third-party apps** — Exposes a documented public API so the business can connect BMOS to its own website, logistics partner, or other software.
133. **Shipping / logistics provider integration** — Connects to courier APIs (DHL, Sendy) to book shipments, generate waybills, and track deliveries from within BMOS.
134. **Google Maps / address autocomplete** — Autocompletes customer and supplier addresses using Google Maps, reducing data entry errors and enabling route planning.
135. **Barcode label printing** — Generates printable barcode labels for products directly from the product or inventory screen, used in retail and warehousing.

---

### 14. Industry-Specific Features

136. **Table / reservation management (F&B)** — Manages table layout, seat reservations, and table status for restaurants, linking each table to its open bill.
137. **Kitchen display system (F&B)** — Routes food orders from the POS directly to a kitchen screen, replacing paper tickets and reducing order errors.
138. **Recipe / bill of materials management (F&B / manufacturing)** — Defines the ingredients required to produce one unit of a finished product, automatically deducting ingredient stock when the item is sold or produced.
139. **Job card / work order management (services / repair)** — Tracks a repair or service job from intake through diagnosis, work, and delivery, with time and parts costed per job.
140. **Property management (real estate)** — Manages rental properties, tenants, lease agreements, and rent collection schedules.
141. **School fee management (education)** — Manages student enrolment, term fees, payment collection, and fee balance reports.
142. **Appointment / booking system (services)** — Lets customers book appointments (salon, clinic, consulting) online and shows staff schedules in a calendar view.
143. **Fuel / pump management (petrol stations)** — Tracks fuel dispensed per pump, shift totals, dip readings, and variance, the core metric for filling-station operators.

---

## Conclusions and Recommendations

### Critical fixes (break business operations today)
1. **Wire Settings to the API** — The save button does nothing; every settings change is lost on refresh. Connect the form to `PUT /settings` calls.
2. **Fix payroll deductions** — The 10% flat deduction is arbitrary and will generate incorrect payslips. Build configurable deduction types (tax band, NSSF, NHIF) before any real payroll is run.
3. **Multi-line invoice items** — An invoice with only one line item cannot represent most real-world sales. Extend the invoice form to support multiple line items.

### High-value additions (most impact for business owners)
4. **PDF generation for invoices and payslips** — Use a library like `@react-pdf/renderer` or a server-side PDF service; this single feature is asked for by virtually every business owner.
5. **Email dispatch for notifications and invoices** — Integrate SendGrid or similar; without email, the notification system has no reach beyond people currently logged in.
6. **Customer aging / AR report** — The most common request from finance teams; it is structurally achievable with the existing invoice and payment data.
7. **Barcode scanner input at POS** — A `keydown` listener for USB HID scanners requires under 20 lines of code and dramatically speeds up checkout.
8. **Goods Received Note (GRN)** — Without this, received stock cannot be formally confirmed, leaving inventory accuracy dependent on manual adjustments.

### Medium-term roadmap
- Attendance and leave management UI (schema models already exist).
- Bank reconciliation module.
- Inter-branch stock transfer.
- 2FA TOTP enrollment flow.
- Promo codes and product variants for the online store.
- Supplier aging / AP management.
