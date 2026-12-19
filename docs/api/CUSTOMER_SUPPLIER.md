# Customer & Supplier Management API

Comprehensive API documentation for managing customers and suppliers in the Business Management Operating System (BMOS).

## Table of Contents

- [Overview](#overview)
- [Customer Management](#customer-management)
- [Supplier Management](#supplier-management)
- [Authentication](#authentication)
- [Error Handling](#error-handling)
- [Examples](#examples)

---

## Overview

The Customer and Supplier Management modules provide complete CRM functionality for managing business relationships. Both modules support:

- ✅ Full CRUD operations
- ✅ Search and filtering
- ✅ Pagination
- ✅ Balance tracking
- ✅ Credit limit management (customers)
- ✅ Multi-business and multi-branch support
- ✅ Permission-based access control

**Base URL:** `http://localhost:5000/api`

---

## Customer Management

### Customer Model

```typescript
{
  id: number;
  businessId: number;
  branchId: number;
  customerCode: string;        // Unique per business, uppercase alphanumeric with hyphens
  fullName: string;
  companyName?: string | null;
  email?: string | null;       // Unique per business
  phone: string;
  alternatePhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  taxNumber?: string | null;
  category: 'INDIVIDUAL' | 'BUSINESS' | 'GOVERNMENT' | 'OTHER';
  creditLimit: number;         // Default: 0
  balance: number;             // Current outstanding balance
  notes?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 1. Get All Customers

Get a paginated list of customers with optional filtering.

**Endpoint:** `GET /api/customers`

**Authentication:** Required (JWT)

**Authorization:** `customers.view` permission

**Query Parameters:**

| Parameter    | Type   | Required | Description                                      |
|-------------|--------|----------|--------------------------------------------------|
| page        | number | No       | Page number (default: 1)                         |
| limit       | number | No       | Items per page (default: 10, max: 100)           |
| search      | string | No       | Search by code, name, company, email, or phone   |
| businessId  | number | No       | Filter by business ID                            |
| branchId    | number | No       | Filter by branch ID                              |
| category    | string | No       | Filter by category (INDIVIDUAL, BUSINESS, etc.)  |
| status      | string | No       | Filter by status (ACTIVE, INACTIVE, SUSPENDED)   |

**Response:**

```json
{
  "success": true,
  "message": "Customers retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "branchId": 1,
        "customerCode": "CUST-001",
        "fullName": "John Doe",
        "companyName": "Acme Corp",
        "email": "john@acme.com",
        "phone": "+1234567890",
        "alternatePhone": null,
        "address": "123 Main St",
        "city": "New York",
        "state": "NY",
        "country": "USA",
        "postalCode": "10001",
        "taxNumber": "TAX123456",
        "category": "BUSINESS",
        "creditLimit": 50000,
        "balance": 12500,
        "notes": "VIP customer",
        "status": "ACTIVE",
        "createdAt": "2026-08-25T10:00:00.000Z",
        "updatedAt": "2026-08-25T10:00:00.000Z",
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "branch": {
          "id": 1,
          "name": "Main Branch",
          "code": "MAIN"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 45,
      "totalPages": 5
    }
  }
}
```

---

### 2. Get Customer by ID

Get detailed information about a specific customer.

**Endpoint:** `GET /api/customers/:id`

**Authentication:** Required (JWT)

**Authorization:** `customers.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Customer retrieved successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-001",
    "fullName": "John Doe",
    "companyName": "Acme Corp",
    "email": "john@acme.com",
    "phone": "+1234567890",
    "alternatePhone": null,
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "postalCode": "10001",
    "taxNumber": "TAX123456",
    "category": "BUSINESS",
    "creditLimit": 50000,
    "balance": 12500,
    "notes": "VIP customer",
    "status": "ACTIVE",
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN"
    },
    "_count": {
      "sales": 15,
      "invoices": 20,
      "payments": 18
    }
  }
}
```

---

### 3. Create Customer

Create a new customer.

**Endpoint:** `POST /api/customers`

**Authentication:** Required (JWT)

**Authorization:** `customers.create` permission

**Request Body:**

```json
{
  "businessId": 1,
  "branchId": 1,
  "customerCode": "CUST-001",
  "fullName": "John Doe",
  "companyName": "Acme Corp",
  "email": "john@acme.com",
  "phone": "+1234567890",
  "alternatePhone": "+0987654321",
  "address": "123 Main St",
  "city": "New York",
  "state": "NY",
  "country": "USA",
  "postalCode": "10001",
  "taxNumber": "TAX123456",
  "category": "BUSINESS",
  "creditLimit": 50000,
  "notes": "VIP customer",
  "status": "ACTIVE"
}
```

**Validation Rules:**

- `customerCode`: 2-50 chars, uppercase alphanumeric with hyphens, unique per business
- `fullName`: 2-200 chars, required
- `email`: Valid email format, max 100 chars, unique per business
- `phone`: 6-20 chars, required
- `creditLimit`: Non-negative number, default 0
- `balance`: Automatically initialized to 0

**Response:**

```json
{
  "success": true,
  "message": "Customer created successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-001",
    "fullName": "John Doe",
    "companyName": "Acme Corp",
    "email": "john@acme.com",
    "phone": "+1234567890",
    "alternatePhone": "+0987654321",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "postalCode": "10001",
    "taxNumber": "TAX123456",
    "category": "BUSINESS",
    "creditLimit": 50000,
    "balance": 0,
    "notes": "VIP customer",
    "status": "ACTIVE",
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN"
    }
  }
}
```

---

### 4. Update Customer

Update an existing customer's information.

**Endpoint:** `PUT /api/customers/:id`

**Authentication:** Required (JWT)

**Authorization:** `customers.update` permission

**Request Body:** (all fields optional)

```json
{
  "fullName": "John Doe Updated",
  "email": "john.updated@acme.com",
  "creditLimit": 75000,
  "status": "ACTIVE"
}
```

**Response:** Same as Create Customer

**Notes:**
- All fields are optional
- Code and email uniqueness is validated if changed
- Balance is not directly updatable (managed by transactions)

---

### 5. Delete Customer

Delete a customer (only if no related records exist).

**Endpoint:** `DELETE /api/customers/:id`

**Authentication:** Required (JWT)

**Authorization:** `customers.delete` permission

**Response:**

```json
{
  "success": true,
  "message": "Customer deleted successfully",
  "data": {
    "message": "Customer deleted successfully"
  }
}
```

**Error Response (if has related records):**

```json
{
  "success": false,
  "message": "Cannot delete customer with existing sales, invoices, or payments. Set status to INACTIVE instead.",
  "statusCode": 400
}
```

---

### 6. Get Customer Balance

Get customer's current balance and available credit.

**Endpoint:** `GET /api/customers/:id/balance`

**Authentication:** Required (JWT)

**Authorization:** `customers.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Customer balance retrieved successfully",
  "data": {
    "id": 1,
    "customerCode": "CUST-001",
    "fullName": "John Doe",
    "balance": 12500,
    "creditLimit": 50000,
    "availableCredit": 37500
  }
}
```

---

## Supplier Management

### Supplier Model

```typescript
{
  id: number;
  businessId: number;
  branchId: number;
  supplierCode: string;        // Unique per business, uppercase alphanumeric with hyphens
  name: string;
  contactPerson?: string | null;
  email?: string | null;       // Unique per business
  phone: string;
  alternatePhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  taxNumber?: string | null;
  website?: string | null;
  paymentTerms?: string | null;
  balance: number;             // Current outstanding balance
  notes?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: Date;
  updatedAt: Date;
}
```

---

### 1. Get All Suppliers

Get a paginated list of suppliers with optional filtering.

**Endpoint:** `GET /api/suppliers`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.view` permission

**Query Parameters:**

| Parameter    | Type   | Required | Description                                     |
|-------------|--------|----------|-------------------------------------------------|
| page        | number | No       | Page number (default: 1)                        |
| limit       | number | No       | Items per page (default: 10, max: 100)          |
| search      | string | No       | Search by code, name, contact, email, or phone  |
| businessId  | number | No       | Filter by business ID                           |
| branchId    | number | No       | Filter by branch ID                             |
| status      | string | No       | Filter by status (ACTIVE, INACTIVE, SUSPENDED)  |

**Response:**

```json
{
  "success": true,
  "message": "Suppliers retrieved successfully",
  "data": {
    "data": [
      {
        "id": 1,
        "businessId": 1,
        "branchId": 1,
        "supplierCode": "SUP-001",
        "name": "Global Supplies Inc",
        "contactPerson": "Jane Smith",
        "email": "jane@globalsupplies.com",
        "phone": "+1234567890",
        "alternatePhone": null,
        "address": "456 Supply Ave",
        "city": "Los Angeles",
        "state": "CA",
        "country": "USA",
        "postalCode": "90001",
        "taxNumber": "TAX789012",
        "website": "https://globalsupplies.com",
        "paymentTerms": "Net 30",
        "balance": 25000,
        "notes": "Preferred supplier",
        "status": "ACTIVE",
        "createdAt": "2026-08-25T10:00:00.000Z",
        "updatedAt": "2026-08-25T10:00:00.000Z",
        "business": {
          "id": 1,
          "name": "My Business"
        },
        "branch": {
          "id": 1,
          "name": "Main Branch",
          "code": "MAIN"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 32,
      "totalPages": 4
    }
  }
}
```

---

### 2. Get Supplier by ID

Get detailed information about a specific supplier.

**Endpoint:** `GET /api/suppliers/:id`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Supplier retrieved successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "supplierCode": "SUP-001",
    "name": "Global Supplies Inc",
    "contactPerson": "Jane Smith",
    "email": "jane@globalsupplies.com",
    "phone": "+1234567890",
    "alternatePhone": null,
    "address": "456 Supply Ave",
    "city": "Los Angeles",
    "state": "CA",
    "country": "USA",
    "postalCode": "90001",
    "taxNumber": "TAX789012",
    "website": "https://globalsupplies.com",
    "paymentTerms": "Net 30",
    "balance": 25000,
    "notes": "Preferred supplier",
    "status": "ACTIVE",
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN"
    },
    "_count": {
      "products": 45,
      "purchases": 12,
      "purchaseOrders": 8,
      "payments": 10
    }
  }
}
```

---

### 3. Create Supplier

Create a new supplier.

**Endpoint:** `POST /api/suppliers`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.create` permission

**Request Body:**

```json
{
  "businessId": 1,
  "branchId": 1,
  "supplierCode": "SUP-001",
  "name": "Global Supplies Inc",
  "contactPerson": "Jane Smith",
  "email": "jane@globalsupplies.com",
  "phone": "+1234567890",
  "alternatePhone": "+0987654321",
  "address": "456 Supply Ave",
  "city": "Los Angeles",
  "state": "CA",
  "country": "USA",
  "postalCode": "90001",
  "taxNumber": "TAX789012",
  "website": "https://globalsupplies.com",
  "paymentTerms": "Net 30",
  "notes": "Preferred supplier",
  "status": "ACTIVE"
}
```

**Validation Rules:**

- `supplierCode`: 2-50 chars, uppercase alphanumeric with hyphens, unique per business
- `name`: 2-200 chars, required
- `email`: Valid email format, max 100 chars, unique per business
- `phone`: 6-20 chars, required
- `website`: Valid URL format if provided
- `balance`: Automatically initialized to 0

**Response:**

```json
{
  "success": true,
  "message": "Supplier created successfully",
  "data": {
    "id": 1,
    "businessId": 1,
    "branchId": 1,
    "supplierCode": "SUP-001",
    "name": "Global Supplies Inc",
    "contactPerson": "Jane Smith",
    "email": "jane@globalsupplies.com",
    "phone": "+1234567890",
    "alternatePhone": "+0987654321",
    "address": "456 Supply Ave",
    "city": "Los Angeles",
    "state": "CA",
    "country": "USA",
    "postalCode": "90001",
    "taxNumber": "TAX789012",
    "website": "https://globalsupplies.com",
    "paymentTerms": "Net 30",
    "balance": 0,
    "notes": "Preferred supplier",
    "status": "ACTIVE",
    "createdAt": "2026-08-25T10:00:00.000Z",
    "updatedAt": "2026-08-25T10:00:00.000Z",
    "business": {
      "id": 1,
      "name": "My Business"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN"
    }
  }
}
```

---

### 4. Update Supplier

Update an existing supplier's information.

**Endpoint:** `PUT /api/suppliers/:id`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.update` permission

**Request Body:** (all fields optional)

```json
{
  "name": "Global Supplies Inc Updated",
  "email": "jane.updated@globalsupplies.com",
  "paymentTerms": "Net 45",
  "status": "ACTIVE"
}
```

**Response:** Same as Create Supplier

**Notes:**
- All fields are optional
- Code and email uniqueness is validated if changed
- Balance is not directly updatable (managed by transactions)

---

### 5. Delete Supplier

Delete a supplier (only if no related records exist).

**Endpoint:** `DELETE /api/suppliers/:id`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.delete` permission

**Response:**

```json
{
  "success": true,
  "message": "Supplier deleted successfully",
  "data": {
    "message": "Supplier deleted successfully"
  }
}
```

**Error Response (if has related records):**

```json
{
  "success": false,
  "message": "Cannot delete supplier with existing products, purchases, purchase orders, or payments. Set status to INACTIVE instead.",
  "statusCode": 400
}
```

---

### 6. Get Supplier Balance

Get supplier's current balance.

**Endpoint:** `GET /api/suppliers/:id/balance`

**Authentication:** Required (JWT)

**Authorization:** `suppliers.view` permission

**Response:**

```json
{
  "success": true,
  "message": "Supplier balance retrieved successfully",
  "data": {
    "id": 1,
    "supplierCode": "SUP-001",
    "name": "Global Supplies Inc",
    "balance": 25000
  }
}
```

---

## Authentication

All endpoints require authentication via JWT token.

**Headers:**

```
Authorization: Bearer <access_token>
```

**Getting Access Token:**

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.com",
    "password": "Password123!"
  }'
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
      "field": "customerCode",
      "message": "Customer code must be uppercase alphanumeric with hyphens"
    }
  ],
  "statusCode": 400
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

**404 Not Found:**
```json
{
  "success": false,
  "message": "Customer not found",
  "statusCode": 404
}
```

**409 Conflict:**
```json
{
  "success": false,
  "message": "Customer code already exists in this business",
  "statusCode": 409
}
```

---

## Examples

### Example 1: Create Customer with cURL

```bash
# Login first to get token
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.com",
    "password": "Password123!"
  }' | jq -r '.data.accessToken')

# Create customer
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-001",
    "fullName": "John Doe",
    "companyName": "Acme Corp",
    "email": "john@acme.com",
    "phone": "+1234567890",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "category": "BUSINESS",
    "creditLimit": 50000,
    "status": "ACTIVE"
  }'
```

### Example 2: Search Customers

```bash
# Search for customers with "john" in any field
curl -X GET "http://localhost:5000/api/customers?search=john&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

### Example 3: Filter Active Business Customers

```bash
# Get active business customers
curl -X GET "http://localhost:5000/api/customers?category=BUSINESS&status=ACTIVE" \
  -H "Authorization: Bearer $TOKEN"
```

### Example 4: Create Supplier with JavaScript

```javascript
const axios = require('axios');

async function createSupplier() {
  // Login
  const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
    email: 'admin@demo.com',
    password: 'Password123!'
  });
  
  const token = loginRes.data.data.accessToken;
  
  // Create supplier
  const supplierRes = await axios.post(
    'http://localhost:5000/api/suppliers',
    {
      businessId: 1,
      branchId: 1,
      supplierCode: 'SUP-001',
      name: 'Global Supplies Inc',
      contactPerson: 'Jane Smith',
      email: 'jane@globalsupplies.com',
      phone: '+1234567890',
      website: 'https://globalsupplies.com',
      paymentTerms: 'Net 30',
      status: 'ACTIVE'
    },
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
  
  console.log('Supplier created:', supplierRes.data);
}

createSupplier();
```

### Example 5: Check Customer Balance

```bash
# Get customer balance and available credit
curl -X GET http://localhost:5000/api/customers/1/balance \
  -H "Authorization: Bearer $TOKEN"
```

---

## Permissions Required

### Customer Endpoints
- `customers.view` - View customers
- `customers.create` - Create customers
- `customers.update` - Update customers
- `customers.delete` - Delete customers

### Supplier Endpoints
- `suppliers.view` - View suppliers
- `suppliers.create` - Create suppliers
- `suppliers.update` - Update suppliers
- `suppliers.delete` - Delete suppliers

### Default Role Access

| Role                | Customer Permissions | Supplier Permissions |
|--------------------|---------------------|---------------------|
| super_admin        | All                 | All                 |
| business_owner     | All                 | All                 |
| business_manager   | All                 | All                 |
| accountant         | View                | View                |
| sales_officer      | All                 | View                |
| inventory_officer  | View                | All                 |
| hr_officer         | None                | None                |
| employee           | None                | None                |

---

## Notes

### Best Practices

1. **Code Format:** Always use uppercase codes (e.g., "CUST-001", "SUP-ABC")
2. **Email Uniqueness:** Emails are unique per business, not globally
3. **Soft Delete:** Use INACTIVE status instead of deleting if records exist
4. **Balance Management:** Balances are managed automatically by transactions
5. **Search Performance:** Use specific filters for better performance
6. **Pagination:** Always use pagination for list endpoints

### Business Rules

1. **Customer Code:** Must be unique within each business
2. **Email:** Must be unique within each business (if provided)
3. **Balance:** Automatically tracked, not manually editable
4. **Credit Limit:** Can be 0 for cash-only customers
5. **Deletion:** Only allowed if no related transactions exist
6. **Branch Assignment:** Branch must belong to the specified business

---

**Version:** 1.0  
**Last Updated:** August 25, 2026  
**Module Status:** ✅ Complete
