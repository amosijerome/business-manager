# Product & Category Management API

Comprehensive API documentation for managing products and categories in the Business Management Operating System (BMOS).

## Table of Contents

- [Overview](#overview)
- [Category Management](#category-management)
- [Product Management](#product-management)
- [Stock Management](#stock-management)
- [Authentication](#authentication)
- [Error Handling](#error-handling)
- [Examples](#examples)

---

## Overview

The Product and Category Management modules provide complete inventory catalog functionality. Both modules support:

- ✅ Full CRUD operations
- ✅ Hierarchical categories
- ✅ SKU and barcode management
- ✅ Multi-pricing (cost, selling, wholesale, minimum)
- ✅ Stock tracking with low stock alerts
- ✅ Supplier assignment
- ✅ Search and filtering
- ✅ Pagination
- ✅ Permission-based access control

**Base URL:** `http://localhost:5000/api`

---

## Category Management

### Category Model

```typescript
{
  id: number;
  businessId: number;
  name: string;
  code: string;                // Unique per business, uppercase alphanumeric with hyphens
  description?: string | null;
  parentId?: number | null;    // For hierarchical categories
  imageUrl?: string | null;
  sortOrder: number;           // For custom ordering
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 1. Get All Categories

Get a paginated list of categories with optional filtering.

**Endpoint:** `GET /api/categories`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Query Parameters:**

| Parameter    | Type   | Required | Description                                    |
|-------------|--------|----------|------------------------------------------------|
| page        | number | No       | Page number (default: 1)                       |
| limit       | number | No       | Items per page (default: 10, max: 100)         |
| search      | string | No       | Search by code, name, or description           |
| businessId  | number | No       | Filter by business ID                          |
| parentId    | number | No       | Filter by parent category (null for root)      |
| status      | string | No       | Filter by status (ACTIVE, INACTIVE)            |

**Response:**

```json
{
  "success": true,
  "message": "Categories retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "name": "Electronics",
        "code": "ELEC",
        "description": "Electronic devices and accessories",
        "parentId": null,
        "imageUrl": "https://example.com/electronics.jpg",
        "sortOrder": 1,
        "status": "ACTIVE",
        "createdAt": "2026-08-25T10:00:00.000Z",
        "updatedAt": "2026-08-25T10:00:00.000Z",
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "parent": null,
        "_count": {
          "products": 45,
          "children": 3
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 25,
      "totalPages": 3
    }
  }
}
```

---

### 2. Get Category by ID

Get detailed information about a specific category.

**Endpoint:** `GET /api/categories/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Category retrieved successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "name": "Electronics",
    "code": "ELEC",
    "description": "Electronic devices and accessories",
    "parentId": null,
    "imageUrl": "https://example.com/electronics.jpg",
    "sortOrder": 1,
    "status": "ACTIVE",
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "parent": null,
    "children": [
      {
        "id": 2,
        "name": "Smartphones",
        "code": "ELEC-PHONE",
        "status": "ACTIVE"
      },
      {
        "id": 3,
        "name": "Laptops",
        "code": "ELEC-LAPTOP",
        "status": "ACTIVE"
      }
    ],
    "_count": {
      "products": 45,
      "children": 3
    }
  }
}
```

---

### 3. Get Category Tree

Get hierarchical category tree structure.

**Endpoint:** `GET /api/categories/tree`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Query Parameters:**

| Parameter   | Type   | Required | Description       |
|------------|--------|----------|-------------------|
| businessId | number | Yes      | Business ID       |

**Response:**

```json
{
  "success": true,
  "message": "Category tree retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "Electronics",
      "code": "ELEC",
      "parentId": null,
      "sortOrder": 1,
      "status": "ACTIVE",
      "_count": {
        "products": 45
      },
      "children": [
        {
          "id": 2,
          "name": "Smartphones",
          "code": "ELEC-PHONE",
          "parentId": 1,
          "sortOrder": 1,
          "status": "ACTIVE",
          "_count": {
            "products": 20
          },
          "children": []
        }
      ]
    }
  ]
}
```

---

### 4. Create Category

Create a new category.

**Endpoint:** `POST /api/categories`

**Authentication:** Required (JWT)

**Authorization:** `products.create` permission

**Request Body:**

```json
{
  "businessId": 1,
  "name": "Electronics",
  "code": "ELEC",
  "description": "Electronic devices and accessories",
  "parentId": null,
  "imageUrl": "https://example.com/electronics.jpg",
  "sortOrder": 1,
  "status": "ACTIVE"
}
```

**Validation Rules:**

- `code`: 2-50 chars, uppercase alphanumeric with hyphens, unique per business
- `name`: 2-100 chars, required
- `description`: Max 500 chars
- `parentId`: Must be valid category in same business
- `imageUrl`: Valid URL format
- `sortOrder`: Non-negative integer, default 0

**Response:** 201 Created with category data

---

### 5. Update Category

Update an existing category.

**Endpoint:** `PUT /api/categories/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.update` permission

**Request Body:** (all fields optional)

```json
{
  "name": "Electronics Updated",
  "description": "Updated description",
  "status": "ACTIVE"
}
```

**Notes:**
- Prevents circular references in hierarchy
- Cannot set category as its own parent
- Code uniqueness validated if changed

**Response:** 200 OK with updated category data

---

### 6. Delete Category

Delete a category (only if no products or subcategories exist).

**Endpoint:** `DELETE /api/categories/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.delete` permission

**Response:**

```json
{
  "success": true,
  "message": "Category deleted successfully",
  "data": {
    "message": "Category deleted successfully"
  }
}
```

**Error Response (if has products or children):**

```json
{
  "success": false,
  "message": "Cannot delete category with existing products. Move or delete products first.",
  "statusCode": 400
}
```

---

## Product Management

### Product Model

```typescript
{
  id: number;
  businessId: number;
  categoryId: number;
  supplierId?: number | null;
  name: string;
  sku: string;                 // Unique per business, uppercase alphanumeric with hyphens
  barcode?: string | null;     // Unique per business
  description?: string | null;
  type: 'GOODS' | 'SERVICE';
  unit: string;                // Piece, Box, Kg, etc.
  costPrice: number;           // Purchase price
  sellingPrice: number;        // Standard selling price
  wholesalePrice?: number | null;
  minimumPrice?: number | null;
  taxRate: number;             // Percentage (0-100)
  stockQuantity: number;       // Current stock
  lowStockThreshold?: number | null;
  imageUrl?: string | null;
  weight?: number | null;
  dimensions?: string | null;
  notes?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 1. Get All Products

Get a paginated list of products with filtering.

**Endpoint:** `GET /api/products`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Query Parameters:**

| Parameter    | Type    | Required | Description                                    |
|-------------|---------|----------|------------------------------------------------|
| page        | number  | No       | Page number (default: 1)                       |
| limit       | number  | No       | Items per page (default: 10, max: 100)         |
| search      | string  | No       | Search by SKU, name, barcode, or description   |
| businessId  | number  | No       | Filter by business ID                          |
| categoryId  | number  | No       | Filter by category ID                          |
| supplierId  | number  | No       | Filter by supplier ID                          |
| type        | string  | No       | Filter by type (GOODS, SERVICE)                |
| status      | string  | No       | Filter by status (ACTIVE, INACTIVE, etc.)      |
| lowStock    | boolean | No       | Filter low stock products only                 |

**Response:**

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "categoryId": 2,
        "supplierId": 1,
        "name": "iPhone 15 Pro",
        "sku": "PHONE-IP15PRO",
        "barcode": "1234567890123",
        "description": "Latest iPhone model",
        "type": "GOODS",
        "unit": "Piece",
        "costPrice": 800,
        "sellingPrice": 1200,
        "wholesalePrice": 1100,
        "minimumPrice": 1000,
        "taxRate": 15,
        "stockQuantity": 25,
        "lowStockThreshold": 10,
        "imageUrl": "https://example.com/iphone15pro.jpg",
        "weight": 0.221,
        "dimensions": "159.9 x 76.7 x 8.25 mm",
        "notes": "Premium smartphone",
        "status": "ACTIVE",
        "isLowStock": false,
        "isOutOfStock": false,
        "createdAt": "2026-08-25T10:00:00.000Z",
        "updatedAt": "2026-08-25T10:00:00.000Z",
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "category": {
          "id": 2,
          "name": "Smartphones",
          "code": "ELEC-PHONE"
        },
        "supplier": {
          "id": 1,
          "supplierCode": "SUP-001",
          "name": "Global Supplies Inc"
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

### 2. Get Product by ID

Get detailed information about a specific product.

**Endpoint:** `GET /api/products/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Product retrieved successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "categoryId": 2,
    "supplierId": 1,
    "name": "iPhone 15 Pro",
    "sku": "PHONE-IP15PRO",
    "barcode": "1234567890123",
    "description": "Latest iPhone model",
    "type": "GOODS",
    "unit": "Piece",
    "costPrice": 800,
    "sellingPrice": 1200,
    "wholesalePrice": 1100,
    "minimumPrice": 1000,
    "taxRate": 15,
    "stockQuantity": 25,
    "lowStockThreshold": 10,
    "imageUrl": "https://example.com/iphone15pro.jpg",
    "weight": 0.221,
    "dimensions": "159.9 x 76.7 x 8.25 mm",
    "notes": "Premium smartphone",
    "status": "ACTIVE",
    "isLowStock": false,
    "isOutOfStock": false,
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "category": {
      "id": 2,
      "name": "Smartphones",
      "code": "ELEC-PHONE"
    },
    "supplier": {
      "id": 1,
      "supplierCode": "SUP-001",
      "name": "Global Supplies Inc",
      "email": "jane@globalsupplies.com",
      "phone": "+1234567890"
    },
    "_count": {
      "saleItems": 45,
      "purchaseItems": 12,
      "inventoryMovements": 25
    }
  }
}
```

---

### 3. Create Product

Create a new product.

**Endpoint:** `POST /api/products`

**Authentication:** Required (JWT)

**Authorization:** `products.create` permission

**Request Body:**

```json
{
  "businessId": 1,
  "categoryId": 2,
  "supplierId": 1,
  "name": "iPhone 15 Pro",
  "sku": "PHONE-IP15PRO",
  "barcode": "1234567890123",
  "description": "Latest iPhone model",
  "type": "GOODS",
  "unit": "Piece",
  "costPrice": 800,
  "sellingPrice": 1200,
  "wholesalePrice": 1100,
  "minimumPrice": 1000,
  "taxRate": 15,
  "stockQuantity": 25,
  "lowStockThreshold": 10,
  "imageUrl": "https://example.com/iphone15pro.jpg",
  "weight": 0.221,
  "dimensions": "159.9 x 76.7 x 8.25 mm",
  "notes": "Premium smartphone",
  "status": "ACTIVE"
}
```

**Validation Rules:**

- `sku`: 2-100 chars, uppercase alphanumeric with hyphens, unique per business
- `name`: 2-200 chars, required
- `barcode`: Max 100 chars, unique per business
- `type`: GOODS or SERVICE
- `unit`: Max 50 chars, default "Piece"
- `costPrice`: Non-negative, default 0
- `sellingPrice`: Non-negative, required
- `taxRate`: 0-100, default 0
- `stockQuantity`: Non-negative integer, default 0
- `minimumPrice`: Cannot be greater than selling price

**Response:** 201 Created with product data

---

### 4. Update Product

Update an existing product.

**Endpoint:** `PUT /api/products/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.update` permission

**Request Body:** (all fields optional)

```json
{
  "name": "iPhone 15 Pro Max",
  "sellingPrice": 1400,
  "stockQuantity": 30,
  "status": "ACTIVE"
}
```

**Notes:**
- SKU and barcode uniqueness validated if changed
- Supplier/category must belong to same business
- Price validation enforced (minimum ≤ selling)
- Stock quantity NOT directly updatable (use stock update endpoint)

**Response:** 200 OK with updated product data

---

### 5. Delete Product

Delete a product (only if no transactions exist).

**Endpoint:** `DELETE /api/products/:id`

**Authentication:** Required (JWT)

**Authorization:** `products.delete` permission

**Response:**

```json
{
  "success": true,
  "message": "Product deleted successfully",
  "data": {
    "message": "Product deleted successfully"
  }
}
```

**Error Response (if has transactions):**

```json
{
  "success": false,
  "message": "Cannot delete product with existing sales, purchases, or inventory movements. Set status to DISCONTINUED instead.",
  "statusCode": 400
}
```

---

## Stock Management

### 1. Update Product Stock

Adjust product stock quantity with inventory tracking.

**Endpoint:** `POST /api/products/:id/stock`

**Authentication:** Required (JWT)

**Authorization:** `inventory.update` permission

**Request Body:**

```json
{
  "quantity": 10,
  "type": "ADD",
  "reason": "New stock received from supplier"
}
```

**Stock Update Types:**

| Type     | Description                           |
|----------|---------------------------------------|
| ADD      | Add to current stock                  |
| SUBTRACT | Subtract from current stock           |
| SET      | Set stock to specific value           |

**Validation Rules:**

- `quantity`: Integer, required
- `type`: Must be ADD, SUBTRACT, or SET
- `reason`: 3-200 chars, required for audit trail
- Cannot subtract more than available stock
- Cannot set negative stock

**Response:**

```json
{
  "success": true,
  "message": "Product stock updated successfully",
  "data": {
    "id": 1,
    "name": "iPhone 15 Pro",
    "sku": "PHONE-IP15PRO",
    "stockQuantity": 35,
    "previousQuantity": 25,
    "lowStockThreshold": 10,
    "isLowStock": false,
    "isOutOfStock": false,
    "category": {
      "id": 2,
      "name": "Smartphones"
    }
  }
}
```

**Notes:**
- Automatically creates inventory movement record
- Tracks previous and new quantities
- Returns low stock and out of stock flags

---

### 2. Get Low Stock Products

Get all products below their low stock threshold.

**Endpoint:** `GET /api/products/low-stock`

**Authentication:** Required (JWT)

**Authorization:** `products.view` permission

**Query Parameters:**

| Parameter  | Type   | Required | Description  |
|-----------|--------|----------|--------------|
| businessId | number | Yes      | Business ID  |

**Response:**

```json
{
  "success": true,
  "message": "Low stock products retrieved successfully",
  "data": [
    {
      "id": 5,
      "name": "Product ABC",
      "sku": "PROD-ABC",
      "stockQuantity": 5,
      "lowStockThreshold": 10,
      "isLowStock": true,
      "isOutOfStock": false,
      "stockDeficit": 5,
      "sellingPrice": 150,
      "categoryId": 3
    }
  ]
}
```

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

**400 Bad Request - Validation Error:**
```json
{
  "success": false,
  "message": "Validation error",
  "errors": [
    {
      "field": "sku",
      "message": "SKU must be uppercase alphanumeric with hyphens"
    }
  ],
  "statusCode": 400
}
```

**404 Not Found:**
```json
{
  "success": false,
  "message": "Product not found",
  "statusCode": 404
}
```

**409 Conflict:**
```json
{
  "success": false,
  "message": "SKU already exists in this business",
  "statusCode": 409
}
```

---

## Examples

### Example 1: Create Category Hierarchy

```bash
# Create parent category
curl -X POST http://localhost:5000/api/categories \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "name": "Electronics",
    "code": "ELEC",
    "description": "Electronic devices",
    "sortOrder": 1,
    "status": "ACTIVE"
  }'

# Create subcategory
curl -X POST http://localhost:5000/api/categories \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "name": "Smartphones",
    "code": "ELEC-PHONE",
    "parentId": 1,
    "sortOrder": 1,
    "status": "ACTIVE"
  }'
```

### Example 2: Create Product

```bash
curl -X POST http://localhost:5000/api/products \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessId": 1,
    "categoryId": 2,
    "supplierId": 1,
    "name": "iPhone 15 Pro",
    "sku": "PHONE-IP15PRO",
    "barcode": "1234567890123",
    "type": "GOODS",
    "unit": "Piece",
    "costPrice": 800,
    "sellingPrice": 1200,
    "wholesalePrice": 1100,
    "taxRate": 15,
    "stockQuantity": 25,
    "lowStockThreshold": 10,
    "status": "ACTIVE"
  }'
```

### Example 3: Update Stock

```bash
# Add stock
curl -X POST http://localhost:5000/api/products/1/stock \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 20,
    "type": "ADD",
    "reason": "New stock received from supplier"
  }'

# Subtract stock (e.g., after sale)
curl -X POST http://localhost:5000/api/products/1/stock \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 5,
    "type": "SUBTRACT",
    "reason": "Sold to customer"
  }'
```

### Example 4: Search Products

```bash
# Search by name/SKU
curl -X GET "http://localhost:5000/api/products?search=iphone" \
  -H "Authorization: Bearer $TOKEN"

# Filter by category and status
curl -X GET "http://localhost:5000/api/products?categoryId=2&status=ACTIVE" \
  -H "Authorization: Bearer $TOKEN"

# Get low stock products
curl -X GET "http://localhost:5000/api/products?lowStock=true" \
  -H "Authorization: Bearer $TOKEN"
```

### Example 5: Get Category Tree

```bash
curl -X GET "http://localhost:5000/api/categories/tree?businessId=1" \
  -H "Authorization: Bearer $TOKEN"
```

---

## Permissions Required

### Category Endpoints
- `products.view` - View categories
- `products.create` - Create categories
- `products.update` - Update categories
- `products.delete` - Delete categories

### Product Endpoints
- `products.view` - View products
- `products.create` - Create products
- `products.update` - Update products
- `products.delete` - Delete products
- `inventory.update` - Update stock

### Default Role Access

| Role                | Category Permissions | Product Permissions | Stock Permissions |
|--------------------|---------------------|---------------------|-------------------|
| super_admin        | All                 | All                 | All               |
| business_owner     | All                 | All                 | All               |
| business_manager   | All                 | All                 | All               |
| inventory_officer  | All                 | All                 | All               |
| sales_officer      | View                | View                | View              |
| accountant         | View                | View                | View              |
| Others             | None                | None                | None              |

---

## Notes

### Best Practices

1. **SKU Format:** Use consistent naming (e.g., CATEGORY-TYPE-MODEL)
2. **Category Hierarchy:** Keep depth reasonable (max 3-4 levels)
3. **Stock Updates:** Always provide clear reasons for audit trail
4. **Pricing:** Ensure cost < minimum ≤ wholesale < selling
5. **Low Stock Threshold:** Set based on lead time and demand
6. **Images:** Use CDN URLs for better performance

### Business Rules

1. **SKU:** Must be unique within each business
2. **Barcode:** Must be unique within each business (if provided)
3. **Category Hierarchy:** No circular references allowed
4. **Stock:** Cannot go negative
5. **Deletion:** Only allowed if no transactions exist
6. **Price Validation:** Minimum price cannot exceed selling price

---

**Version:** 1.0  
**Last Updated:** September 1, 2026  
**Module Status:** ✅ Complete
