# Inventory Management API

Comprehensive API documentation for advanced inventory management in the Business Management Operating System (BMOS).

## Table of Contents

- [Overview](#overview)
- [Inventory Tracking](#inventory-tracking)
- [Stock Transfers](#stock-transfers)
- [Stock Adjustments](#stock-adjustments)
- [Stock Movements](#stock-movements)
- [Stock Take (Physical Count)](#stock-take-physical-count)
- [Inventory Valuation](#inventory-valuation)
- [Authentication](#authentication)
- [Error Handling](#error-handling)
- [Examples](#examples)

---

## Overview

The Inventory Management module provides advanced stock control features:

- ✅ Real-time inventory tracking per branch
- ✅ Stock transfers between branches
- ✅ Stock adjustments (ADD/SUBTRACT/SET)
- ✅ Bulk adjustments for efficiency
- ✅ Physical stock takes with discrepancy tracking
- ✅ Complete stock movement history
- ✅ Inventory valuation (cost vs selling value)
- ✅ Low stock and out of stock filtering
- ✅ Automatic audit trail
- ✅ User attribution for all changes

**Base URL:** `http://localhost:5000/api`

---

## Inventory Tracking

### Inventory Model

```typescript
{
  id: number;
  businessId: number;
  branchId: number;
  productId: number;
  quantity: number;
  lastUpdated: Date;
  // Computed fields
  isLowStock: boolean;
  isOutOfStock: boolean;
  stockValue: number;
}
```

---

### 1. Get All Inventory

Get paginated inventory list with advanced filtering.

**Endpoint:** `GET /api/inventory`

**Authentication:** Required (JWT)

**Authorization:** `inventory.view` permission

**Query Parameters:**

| Parameter    | Type    | Required | Description                                    |
|-------------|---------|----------|------------------------------------------------|
| page        | number  | No       | Page number (default: 1)                       |
| limit       | number  | No       | Items per page (default: 10, max: 100)         |
| search      | string  | No       | Search by SKU, name, or barcode                |
| businessId  | number  | No       | Filter by business ID                          |
| branchId    | number  | No       | Filter by branch ID                            |
| productId   | number  | No       | Filter by product ID                           |
| lowStock    | boolean | No       | Filter low stock items only                    |
| outOfStock  | boolean | No       | Filter out of stock items only                 |

**Response:**

```json
{
  "success": true,
  "message": "Inventory retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "branchId": 1,
        "productId": 1,
        "quantity": 25,
        "lastUpdated": "2026-09-01T10:00:00.000Z",
        "isLowStock": false,
        "isOutOfStock": false,
        "stockValue": 20000,
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "branch": {
          "id": 1,
          "name": "Main Branch",
          "code": "MAIN"
        },
        "product": {
          "id": 1,
          "sku": "PHONE-IP15PRO",
          "name": "iPhone 15 Pro",
          "barcode": "1234567890123",
          "unit": "Piece",
          "costPrice": 800,
          "sellingPrice": 1200,
          "lowStockThreshold": 10,
          "imageUrl": "https://example.com/iphone15pro.jpg",
          "status": "ACTIVE"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 150,
      "totalPages": 15
    }
  }
}
```

---

### 2. Get Inventory by Branch and Product

Get specific inventory record for a product at a branch.

**Endpoint:** `GET /api/inventory/branch/:branchId/product/:productId`

**Authentication:** Required (JWT)

**Authorization:** `inventory.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Inventory retrieved successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "productId": 1,
    "quantity": 25,
    "lastUpdated": "2026-09-01T10:00:00.000Z",
    "isLowStock": false,
    "isOutOfStock": false,
    "stockValue": 20000,
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN"
    },
    "product": {
      "id": 1,
      "sku": "PHONE-IP15PRO",
      "name": "iPhone 15 Pro",
      "barcode": "1234567890123",
      "unit": "Piece",
      "costPrice": 800,
      "sellingPrice": 1200,
      "lowStockThreshold": 10,
      "imageUrl": "https://example.com/iphone15pro.jpg",
      "status": "ACTIVE"
    }
  }
}
```

---

## Stock Transfers

### Transfer Stock Between Branches

Transfer stock from one branch to another within the same business.

**Endpoint:** `POST /api/inventory/transfer`

**Authentication:** Required (JWT)

**Authorization:** `inventory.transfer` permission

**Request Body:**

```json
{
  "businessId": 1,
  "productId": 1,
  "fromBranchId": 1,
  "toBranchId": 2,
  "quantity": 10,
  "notes": "Transferring stock to new branch location"
}
```

**Validation Rules:**
- Both branches must belong to the same business
- Product must exist in source branch
- Sufficient stock must be available in source branch
- Cannot transfer to the same branch
- Quantity must be positive

**Response:**

```json
{
  "success": true,
  "message": "Stock transferred successfully",
  "data": {
    "message": "Stock transferred successfully",
    "transfer": {
      "product": {
        "id": 1,
        "sku": "PHONE-IP15PRO",
        "name": "iPhone 15 Pro"
      },
      "fromBranch": {
        "id": 1,
        "name": "Main Branch",
        "newQuantity": 15
      },
      "toBranch": {
        "id": 2,
        "name": "Downtown Branch",
        "newQuantity": 10
      },
      "quantity": 10
    }
  }
}
```

**Automatic Actions:**
- Decrements stock from source branch
- Increments stock in destination branch
- Creates two stock movement records (OUT and IN)
- Records user who performed transfer
- Timestamps the transaction

---

## Stock Adjustments

### 1. Create Stock Adjustment

Adjust stock levels with ADD, SUBTRACT, or SET operations.

**Endpoint:** `POST /api/inventory/adjust`

**Authentication:** Required (JWT)

**Authorization:** `inventory.adjust` permission

**Request Body:**

```json
{
  "businessId": 1,
  "branchId": 1,
  "productId": 1,
  "adjustmentType": "ADD",
  "quantity": 20,
  "reason": "Received new shipment from supplier",
  "notes": "PO #12345"
}
```

**Adjustment Types:**

| Type     | Description                           | Example Use Case          |
|----------|---------------------------------------|---------------------------|
| ADD      | Add to current stock                  | Receiving shipment        |
| SUBTRACT | Subtract from current stock           | Damaged goods write-off   |
| SET      | Set stock to specific value           | Physical count correction |

**Validation Rules:**
- `adjustmentType`: Must be ADD, SUBTRACT, or SET
- `quantity`: Integer, can be negative for SUBTRACT in request
- `reason`: 3-500 characters, required for audit trail
- Cannot subtract more than available stock
- Cannot set negative stock

**Response:**

```json
{
  "success": true,
  "message": "Stock adjusted successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "productId": 1,
    "quantity": 45,
    "previousQuantity": 25,
    "lastUpdated": "2026-09-01T10:30:00.000Z",
    "isLowStock": false,
    "isOutOfStock": false,
    "product": {
      "id": 1,
      "sku": "PHONE-IP15PRO",
      "name": "iPhone 15 Pro"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch"
    }
  }
}
```

---

### 2. Bulk Stock Adjustment

Adjust multiple products in a single operation.

**Endpoint:** `POST /api/inventory/bulk-adjust`

**Authentication:** Required (JWT)

**Authorization:** `inventory.adjust` permission

**Request Body:**

```json
{
  "businessId": 1,
  "branchId": 1,
  "adjustments": [
    {
      "productId": 1,
      "adjustmentType": "ADD",
      "quantity": 20,
      "reason": "Received shipment"
    },
    {
      "productId": 2,
      "adjustmentType": "SUBTRACT",
      "quantity": 5,
      "reason": "Damaged units"
    },
    {
      "productId": 3,
      "adjustmentType": "SET",
      "quantity": 100,
      "reason": "Physical count correction"
    }
  ],
  "notes": "Monthly inventory reconciliation"
}
```

**Validation Rules:**
- Minimum 1 adjustment, maximum 100 per request
- Each adjustment validated independently
- Failed adjustments don't affect successful ones

**Response:**

```json
{
  "success": true,
  "message": "Bulk adjustment completed",
  "data": {
    "message": "Bulk adjustment completed: 3 successful, 0 failed",
    "results": [
      {
        "success": true,
        "productId": 1,
        "data": { /* adjustment result */ }
      },
      {
        "success": true,
        "productId": 2,
        "data": { /* adjustment result */ }
      },
      {
        "success": true,
        "productId": 3,
        "data": { /* adjustment result */ }
      }
    ],
    "errors": []
  }
}
```

---

## Stock Movements

### Get Stock Movement History

Get complete history of all stock movements with filtering.

**Endpoint:** `GET /api/inventory/movements`

**Authentication:** Required (JWT)

**Authorization:** `inventory.view` permission

**Query Parameters:**

| Parameter    | Type   | Required | Description                                    |
|-------------|--------|----------|------------------------------------------------|
| page        | number | No       | Page number (default: 1)                       |
| limit       | number | No       | Items per page (default: 10, max: 100)         |
| businessId  | number | No       | Filter by business ID                          |
| branchId    | number | No       | Filter by branch ID                            |
| productId   | number | No       | Filter by product ID                           |
| movementType| string | No       | Filter by type (in, out, adjustment, transfer, return, damage) |
| startDate   | string | No       | Filter from date (ISO 8601)                    |
| endDate     | string | No       | Filter to date (ISO 8601)                      |

**Response:**

```json
{
  "success": true,
  "message": "Stock movements retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "branchId": 1,
        "productId": 1,
        "movementType": "adjustment",
        "quantity": 20,
        "previousStock": 25,
        "newStock": 45,
        "referenceType": "ADJUSTMENT",
        "referenceId": null,
        "notes": "Received new shipment from supplier",
        "createdBy": 1,
        "createdAt": "2026-09-01T10:30:00.000Z",
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "branch": {
          "id": 1,
          "name": "Main Branch",
          "code": "MAIN"
        },
        "product": {
          "id": 1,
          "sku": "PHONE-IP15PRO",
          "name": "iPhone 15 Pro",
          "unit": "Piece"
        },
        "user": {
          "id": 1,
          "firstName": "Admin",
          "lastName": "User",
          "email": "admin@demo.com"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 500,
      "totalPages": 50
    }
  }
}
```

**Movement Types:**
- `in` - Stock received
- `out` - Stock issued/sold
- `adjustment` - Manual adjustment
- `transfer` - Transfer between branches
- `return` - Customer/supplier return
- `damage` - Damaged goods write-off

---

## Stock Take (Physical Count)

### Perform Physical Stock Count

Reconcile system stock with physical count.

**Endpoint:** `POST /api/inventory/stock-take`

**Authentication:** Required (JWT)

**Authorization:** `inventory.adjust` permission

**Request Body:**

```json
{
  "businessId": 1,
  "branchId": 1,
  "items": [
    {
      "productId": 1,
      "countedQuantity": 44
    },
    {
      "productId": 2,
      "countedQuantity": 30
    },
    {
      "productId": 3,
      "countedQuantity": 0
    }
  ],
  "notes": "Monthly physical inventory count - September 2026"
}
```

**How It Works:**
1. Verifies that the branch and every product belong to the authenticated user's business
2. Compares counted quantity with system quantity
3. Applies all discrepancies and synchronizes product totals in one database transaction
4. Creates stock movement and audit records for each discrepancy
5. Returns all submitted counts, including products with no discrepancy

**Response:**

```json
{
  "success": true,
  "message": "Stock take completed",
  "data": {
    "message": "Stock take completed",
    "branch": { "id": 1, "name": "Main Branch" },
    "totalItems": 3,
    "discrepancies": 2,
    "details": [
      {
        "productId": 1,
        "product": {
          "id": 1,
          "sku": "PHONE-IP15PRO",
          "name": "iPhone 15 Pro"
        },
        "systemQuantity": 45,
        "countedQuantity": 44,
        "difference": -1,
        "adjusted": true
      },
      {
        "productId": 2,
        "product": {
          "id": 2,
          "sku": "PHONE-XYZ",
          "name": "Product XYZ"
        },
        "systemQuantity": 30,
        "countedQuantity": 30,
        "difference": 0,
        "adjusted": false
      },
      {
        "productId": 3,
        "product": {
          "id": 3,
          "sku": "PROD-XYZ",
          "name": "Product XYZ"
        },
        "systemQuantity": 5,
        "countedQuantity": 0,
        "difference": -5,
        "adjusted": true
      }
    ]
  }
}
```

**Notes:**
- Submit between 1 and 100 products; each product may appear only once.
- If any product cannot be reconciled, the entire submission is rolled back.
- The Inventory page submits only the products on the current inventory page. Repeat the count on other pages to cover a larger catalog.
- Positive difference = excess stock found
- Negative difference = stock shortage
- Entries with no difference are returned with `adjusted: false` and do not create stock movements or audit entries.
- Each discrepancy creates an audit trail entry and a stock movement with reference type `STOCK_TAKE`.

---

## Inventory Valuation

### Get Inventory Value

Calculate total inventory value at cost and selling prices.

**Endpoint:** `GET /api/inventory/value`

**Authentication:** Required (JWT)

**Authorization:** `inventory.view` permission

**Query Parameters:**

| Parameter  | Type   | Required | Description                           |
|-----------|--------|----------|---------------------------------------|
| businessId | number | Yes      | Business ID                           |
| branchId  | number | No       | Specific branch (omit for all)        |

**Response:**

```json
{
  "success": true,
  "message": "Inventory value retrieved successfully",
  "data": {
    "totalCostValue": 250000.00,
    "totalSellingValue": 375000.00,
    "potentialProfit": 125000.00,
    "totalItems": 850,
    "totalProducts": 45
  }
}
```

**Field Descriptions:**
- `totalCostValue` - Sum of (cost price × quantity) for all items
- `totalSellingValue` - Sum of (selling price × quantity) for all items
- `potentialProfit` - Difference between selling and cost value
- `totalItems` - Total number of units in stock
- `totalProducts` - Number of unique products

---

## Authentication

All endpoints require authentication via JWT token.

**Headers:**

```
Authorization: Bearer <access_token>
```

---

## Error Handling

### Common Error Responses

**400 Bad Request - Insufficient Stock:**
```json
{
  "success": false,
  "message": "Insufficient stock. Available: 10, Requested: 20",
  "statusCode": 400
}
```

**400 Bad Request - Same Branch Transfer:**
```json
{
  "success": false,
  "message": "Cannot transfer to the same branch",
  "statusCode": 400
}
```

**404 Not Found:**
```json
{
  "success": false,
  "message": "Inventory record not found",
  "statusCode": 404
}
```

**401 Unauthorized:**
```json
{
  "success": false,
  "message": "No token provided",
  "statusCode": 401
}
```

**403 Forbidden:**
```json
{
  "success": false,
  "message": "Insufficient permissions",
  "statusCode": 403
}
```

---

## Examples

### Example 1: Transfer Stock Between Branches

```bash
# Login first
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.com",
    "password": "Password123!"
  }' | jq -r '.data.accessToken')

# Transfer stock
curl -X POST http://localhost:5000/api/inventory/transfer \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "productId": 1,
    "fromBranchId": 1,
    "toBranchId": 2,
    "quantity": 10,
    "notes": "Stocking new branch location"
  }'
```

### Example 2: Add Stock (Receiving Shipment)

```bash
curl -X POST http://localhost:5000/api/inventory/adjust \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "productId": 1,
    "adjustmentType": "ADD",
    "quantity": 50,
    "reason": "Received shipment from supplier SUP-001",
    "notes": "Purchase Order #PO-12345"
  }'
```

### Example 3: Write Off Damaged Stock

```bash
curl -X POST http://localhost:5000/api/inventory/adjust \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "productId": 1,
    "adjustmentType": "SUBTRACT",
    "quantity": 3,
    "reason": "Water damage during storage",
    "notes": "Incident report #IR-2026-001"
  }'
```

### Example 4: Perform Physical Stock Count

```bash
curl -X POST http://localhost:5000/api/inventory/stock-take \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "items": [
      {"productId": 1, "countedQuantity": 44},
      {"productId": 2, "countedQuantity": 30},
      {"productId": 3, "countedQuantity": 100},
      {"productId": 4, "countedQuantity": 0}
    ],
    "notes": "Monthly stock take - September 2026"
  }'
```

### Example 5: Bulk Stock Adjustment

```bash
curl -X POST http://localhost:5000/api/inventory/bulk-adjust \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "adjustments": [
      {
        "productId": 1,
        "adjustmentType": "ADD",
        "quantity": 20,
        "reason": "Received from supplier"
      },
      {
        "productId": 2,
        "adjustmentType": "SUBTRACT",
        "quantity": 5,
        "reason": "Damaged units"
      }
    ],
    "notes": "End of day reconciliation"
  }'
```

### Example 6: Get Low Stock Items

```bash
curl -X GET "http://localhost:5000/api/inventory?businessId=1&lowStock=true" \
  -H "Authorization: Bearer $TOKEN"
```

### Example 7: Get Stock Movement History

```bash
# Get all movements for a product
curl -X GET "http://localhost:5000/api/inventory/movements?productId=1&page=1&limit=50" \
  -H "Authorization: Bearer $TOKEN"

# Get movements by date range
curl -X GET "http://localhost:5000/api/inventory/movements?branchId=1&startDate=2026-09-01&endDate=2026-09-30" \
  -H "Authorization: Bearer $TOKEN"

# Get only transfers
curl -X GET "http://localhost:5000/api/inventory/movements?movementType=transfer" \
  -H "Authorization: Bearer $TOKEN"
```

### Example 8: Get Inventory Value

```bash
# Get value for entire business
curl -X GET "http://localhost:5000/api/inventory/value?businessId=1" \
  -H "Authorization: Bearer $TOKEN"

# Get value for specific branch
curl -X GET "http://localhost:5000/api/inventory/value?businessId=1&branchId=1" \
  -H "Authorization: Bearer $TOKEN"
```

---

## Permissions Required

### Inventory Endpoints
- `inventory.view` - View inventory and movements
- `inventory.transfer` - Transfer stock between branches
- `inventory.adjust` - Adjust stock levels, perform stock takes

### Default Role Access

| Role                | View | Transfer | Adjust |
|--------------------|------|----------|--------|
| super_admin        | ✅   | ✅       | ✅     |
| business_owner     | ✅   | ✅       | ✅     |
| business_manager   | ✅   | ✅       | ✅     |
| inventory_officer  | ✅   | ✅       | ✅     |
| sales_officer      | ✅   | ❌       | ❌     |
| accountant         | ✅   | ❌       | ❌     |
| Others             | ❌   | ❌       | ❌     |

---

## Notes

### Best Practices

1. **Stock Transfers:** Always provide clear notes for audit trail
2. **Adjustments:** Use specific reasons (not generic "adjustment")
3. **Stock Takes:** Perform regularly (monthly recommended)
4. **Bulk Operations:** Use for end-of-day reconciliations
5. **Movement History:** Review regularly for anomalies
6. **Low Stock Alerts:** Monitor and act promptly

### Business Rules

1. **Transfer Validation:** Both branches must belong to same business
2. **Sufficient Stock:** Cannot transfer/subtract more than available
3. **Negative Stock:** Not allowed under any circumstance
4. **Same Branch Transfer:** Prevented at validation level
5. **Audit Trail:** All movements tracked with user and timestamp
6. **Stock Take:** Automatically adjusts to physical count

### Workflow Recommendations

**Daily:**
- Monitor low stock items
- Review stock movements
- Process transfers

**Weekly:**
- Bulk adjustments if needed
- Review discrepancies
- Check inventory value

**Monthly:**
- Perform physical stock take
- Reconcile all discrepancies
- Generate inventory reports

---

**Version:** 1.0  
**Last Updated:** September 1, 2026  
**Module Status:** ✅ Complete
