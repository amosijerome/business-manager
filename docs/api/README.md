# BMOS API Documentation

This section covers the active Laravel retail API. The retained Node/Prisma API in `backend/` is not started by the root development scripts.

## Available Documentation

### ✅ Completed Modules

1. **[Authentication API](./AUTHENTICATION.md)** - User authentication, registration, password management
2. **[RBAC API](./RBAC.md)** - Role-based access control, permissions, user-role management
3. **[Customer & Supplier API](./CUSTOMER_SUPPLIER.md)** - CRM for managing customers and suppliers
4. **[Product & Category API](./PRODUCT_CATEGORY.md)** - Product catalog with categories, SKU, pricing, and stock management

### Implemented APIs with detailed documentation pending

- **Inventory Management** - Stock transfers, adjustments, batch tracking
- **Sales Management** - Live sales listing and point-of-sale checkout; returns and detailed API docs remain pending
- **Order Management** - Quotations, orders, tracking
- **Invoice Management** - Invoice and payment operations
- **Purchasing and Expense Management** - Purchase orders, partial receiving, weighted-average costing, expense tracking, and approval
- **HR Management** - Employee, attendance, and leave operations
- **Notifications** - Notification operations

## Dashboard Metrics

**Endpoint:** `GET /api/reports/dashboard`  
**Permission:** `reports.view`  
**Authentication:** Required

The authenticated user's business and assigned branch determine the scope; clients
do not pass a `businessId` or `branchId` query parameter.

The response includes:

- Business name and currency
- Active customer, supplier, product, and employee counts
- Pending order, overdue invoice, low-stock, and pending expense counts
- Today's and current month's completed sales totals and counts
- Outstanding invoice balance, overdue invoice balance, and pending expense amount
- The five latest sales and up to five products at or below reorder level

## Sales and Point of Sale

All sales endpoints require authentication. The API scopes records to the signed-in
user's business; users assigned to a branch are restricted to that branch.

- `GET /api/sales?page=1&limit=20&search=...&status=completed` lists sales and returns pagination metadata.
- `GET /api/sales/catalog?branchId=1` returns active branches, the business currency, and in-stock products for the selected branch. A branch-bound user is restricted to their assigned branch.
- `POST /api/sales` records a checkout. Send `branchId`, optional `customerId`, `items` containing `productId` and `quantity`, `paidAmount`, and `paymentMethod`. Business ownership and product prices are resolved by the API; the submitted business ID and item prices are not trusted. An outstanding balance requires a customer.

The checkout deducts branch stock and records stock movements in the same database
transaction as the sale. A sale fails if requested stock is unavailable.

## API Base URL

**Development:** `http://localhost:5001/api`
**Production:** Set the deployment's public API URL.

## Authentication

Protected endpoints require the opaque access token returned by login:

```
Authorization: Bearer <access-token>
```

Every request is scoped to the authenticated user's business and assigned branch. Client-supplied business IDs are not authoritative.

## Purchasing and weighted-average cost

- `GET /api/suppliers?page=1&limit=100&status=active` lists business-scoped suppliers.
- `GET /api/purchases?page=1&limit=20&status=sent` lists scoped purchase orders with items.
- `POST /api/purchases` records a supplier, expected date, optional `transportCost`, and product items (`productId`, `quantity`, `unitPrice`).
- `POST /api/purchases/{id}/send` moves a draft order to sent.
- `POST /api/purchases/{id}/receive` accepts `{ "items": [{ "itemId": 1, "receivedQty": 4 }] }`. Only quantities actually received should be submitted; the API supports partial receipts.

Receiving stock and updating purchase-line quantities, product stock, weighted-average cost, and stock movements are one transaction. Transport cost is allocated to each product in proportion to its order-line value. Products with existing stock but no recorded cost cannot be received into weighted-average costing until their opening cost is corrected.

## Operating expenses and net profit

- `GET /api/expenses/categories` lists business-scoped categories.
- `GET /api/expenses?page=1&limit=20&approvalStatus=approved` lists expenses.
- `POST /api/expenses` records a dated expense for an active business category and branch; new records are pending approval.
- `PUT /api/expenses/{id}` edits pending records only.
- `POST /api/expenses/{id}/approve` or `/reject` finalizes a pending record.
- `DELETE /api/expenses/{id}` removes pending or rejected records; approved records are retained.

Only approved expenses are included in estimated net profit. General shop expenses are not assigned to products.

## Risk analysis and forecast coverage

`GET /api/reports/risk-assessment?days=7|30|90` reports sales velocity, cost-covered gross profit, weighted-average current stock value, category-relative slow-stock signals, and advisory recommendations. Sale-line cost is snapshotted at checkout. Older lines without a snapshot are treated as unknown; a gross-profit or net-profit total is unavailable when relevant sales lack cost history.

The endpoint returns a four-week linear sales trend only when 12 completed weeks are available and at least 8 contain sales. Otherwise it returns the reason no forecast is shown. This is a transparent trend projection, not a validated machine-learning model. Product risk recommendations are advisory and do not automatically place orders.

The active API does not yet provide a sales-return/refund workflow; returned sales must not be interpreted as reconciled until that ledger path is implemented. The current report analyzes completed sales and approved expenses only.

## Standard Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error message",
  "errors": []
}
```

### Pagination Response
```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 100,
      "totalPages": 5
    }
  }
}
```

## HTTP Status Codes

- `200 OK` - Request succeeded
- `201 Created` - Resource created successfully
- `204 No Content` - Request succeeded with no content to return
- `400 Bad Request` - Invalid request data
- `401 Unauthorized` - Authentication required or failed
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `422 Unprocessable Entity` - Validation error
- `500 Internal Server Error` - Server error

## Rate Limiting

- Authentication endpoints: 5 requests per minute
- Other endpoints: 100 requests per minute

## Coming Soon

Detailed endpoint documentation will be added as modules are implemented.
