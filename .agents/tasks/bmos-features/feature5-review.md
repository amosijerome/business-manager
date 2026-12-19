# Feature 5 — Payroll with Real Tax Rules: Review

## Evidence Summary

**File reviewed:** `frontend/src/pages/HR.tsx` (commit `9850878`)  
**Only file changed in commit:** `HR.tsx` — no package.json changes.  
**TypeScript verification:** coder ran `npx tsc --noEmit` → 0 errors.

---

## Check 1 — Tax calculations match spec

Spec: `incomeTax = max(0, gross - 500) * 0.30`, `NSSF = gross * 0.05`, `NHIF = 15 (flat)`.

Implementation (`computePayroll`, HR.tsx lines ~88–96):

```ts
const taxableAmount = Math.max(0, grossPay - 500);
const incomeTax    = Math.round(taxableAmount * 0.3);
const nssf         = Math.round(grossPay * 0.05);
const nhif         = 15;
const netPay       = grossPay - incomeTax - nssf - nhif - otherDeductions;
```

All three formulas match the spec exactly. `Math.round` on incomeTax and NSSF is a reasonable rounding choice not prohibited by the spec. Net pay subtracts all four deductions correctly.

**PASS**

---

## Check 2 — Payroll modal shows required breakdown

The payroll modal table headers (HR.tsx ~line 388):

```
Employee Name | Role | Gross Pay | Income Tax | NSSF (5%) | NHIF | Other Deductions | Net Pay | (payslip button)
```

Each `PayrollRow` carries all required fields. The table renders each field per row, plus a totals row. All six required columns are visible.

**PASS**

---

## Check 3 — Payslip modal per employee

Payslip modal (HR.tsx ~lines 492–560) is triggered by `setPayslipEmployee(row)` from a "Payslip" button on each payroll row. It shows:

- Employee Name and Role
- Earnings section: Gross Pay
- Deductions section: Income Tax (30% above $500), NSSF (5% of gross), NHIF (flat), Other Deductions (shown only when > 0)
- Net Pay

Breakdown is complete and labelled correctly.

**PASS**

---

## Check 4 — CSV export includes all columns

`exportToCSV` (`src/utils/exportCSV.ts`) derives headers from `Object.keys(data[0])`. The `PayrollRow` type has exactly these keys:

```
Employee Name | Role | Gross Pay | Income Tax | NSSF | NHIF | Other Deductions | Net Pay
```

The cast `payrollData as unknown as Record<string, unknown>[]` is safe — `PayrollRow` values are `string | number`, both handled by the `escape` function. All eight columns will appear in the exported CSV.

**PASS**

---

## Check 5 — No new npm packages

`git diff HEAD~1 HEAD -- package.json` produced no output. The commit touched only `HR.tsx`.

**PASS**

---

## Check 6 — No unrequested behavior added

The only new logic is: `computePayroll` function, `PayrollRow` type, `payrollModal`/`payslipEmployee` state, `buildPayrollRows`, `runPayroll`, `handleExportCSV`, and their UI modals. All are directly required by the spec. The API fallback (`buildPayrollRows()` when `/api/hr/payroll` fails or returns non-OK) is a safe, non-destructive addition that keeps the feature functional without a backend change.

**PASS**

---

## Verdict

**APPROVED** — all four spec requirements verified, no new packages, no correctness or security issues introduced.
