# Feature 2 – Multi-line Invoice Items: Code Review

**File reviewed:** `frontend/src/pages/Invoices.tsx`  
**Supporting file:** `frontend/src/services/invoice.service.ts`

---

## Evidence summary

### (1) Line items can be added and removed

`addLineItem` (line ~133) appends a fresh `createDefaultLineItem()` object to `form.lineItems` via a `setForm` updater. `removeLineItem` (line ~140) filters the item at the given index out. The remove button is `disabled` when `form.lineItems.length === 1`, preventing an empty items array — consistent with the validation guard in `submitInvoice` that rejects `form.lineItems.length === 0`. Both buttons are rendered in the modal. ✅

### (2) Line total auto-calculates

Each row renders `{formatCurrency(item.quantity * item.unitPrice)}` in the Total column directly from live state. `updateLineItem` enforces `quantity >= 1` via `Math.max(1, Number(value) || 1)` and coerces `unitPrice` to a number. The cell re-renders on every keystroke through React's controlled input pattern. ✅

### (3) Subtotal, tax, and grand total shown

`lineSubtotal` is a `useMemo` over `form.lineItems`. `grandTotal` is computed as `lineSubtotal - discountAmount + taxAmount`. The totals block in the modal shows all four rows: Subtotal, Discount, Tax, Grand total, all using `formatCurrency`. ✅

### (4) Items array sent to API

`submitInvoice` maps `form.lineItems` to `{ description, quantity, unitPrice, totalPrice }` objects and passes them as `items` to `invoiceService.create`. The service's `create` method types `items` as a required array and POSTs the whole payload to `/api/invoices`. ✅

### (5) No new npm packages

`frontend/package.json` shows no additions beyond the pre-existing set (axios, lucide-react, react, react-router-dom, tailwind-merge, date-fns, clsx, zod, zustand). Icons used (`Plus`, `Trash2`) were already in the lucide-react import. ✅

### (6) Existing patterns followed

- Controlled inputs with `setForm` updaters mirror the patterns in `Customers.tsx` and other pages.
- `useMemo` for derived totals, `useCallback` for data-fetch functions, `isAxiosError` for error handling, and `formatCurrency`/`formatDate` utilities are all used consistently with the rest of the codebase.
- Modal uses the same overlay/card structure as other pages.
- Tailwind classes and color tokens match the project's conventions.
✅

---

## Blockers

None.

---

**Verdict: APPROVED**
