# Feature 3 – Invoice PDF Download: Review

## Checklist Results

### (1) Download button on rows and in modal
**PASS.**  
- Table row actions (line ~314): `<button onClick={() => void downloadPdf(invoice)} …><Download /></button>` — present on every row.  
- Detail modal footer (line ~693): `<button onClick={() => void downloadPdf(selected)} …><Download /> Download PDF</button>` — present in the view-invoice modal.  

### (2) Authorization header used
**PASS.**  
`downloadPdf` reads `localStorage.getItem('accessToken')` — the same key the auth store writes on login — and sends `Authorization: Bearer <token>` to `/api/invoices/${invoice.id}/pdf`.

### (3) Blob download triggers correctly
**PASS.**  
The function checks `res.ok`, calls `res.blob()`, creates an object URL, sets `a.download = \`invoice-${invoice.invoiceNumber}.pdf\``, clicks the anchor, then immediately revokes the URL. This is the standard browser-download pattern; no memory leak from the revoke-after-click sequencing.

### (4) No new npm packages
**PASS.**  
`package.json` lists the same dependencies as before. The download uses native `fetch`, `URL.createObjectURL`, and a programmatic anchor — no new dependency was added.

## Findings

None. All four required behaviors are present and correctly implemented. No added behavior beyond what was requested was observed.
