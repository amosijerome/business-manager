# Customer & Supplier API Test Guide

Quick guide to test the newly implemented Customer and Supplier Management APIs.

## Prerequisites

1. Backend server running: `cd backend && npm run dev`
2. Database seeded with demo data: `npm run prisma:seed`
3. Demo credentials: `admin@demo.com` / `Password123!`

---

## Step 1: Get Access Token

```bash
# Login and get access token
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.com",
    "password": "Password123!"
  }'

# Save the accessToken from response
export TOKEN="<your_access_token_here>"
```

---

## Step 2: Test Customer Endpoints

### 2.1 Create Customer

```bash
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-TEST-001",
    "fullName": "Test Customer",
    "companyName": "Test Company Ltd",
    "email": "test.customer@example.com",
    "phone": "+1234567890",
    "address": "123 Test Street",
    "city": "Test City",
    "state": "Test State",
    "country": "Test Country",
    "postalCode": "12345",
    "taxNumber": "TAX-TEST-001",
    "category": "BUSINESS",
    "creditLimit": 100000,
    "notes": "Test customer for API verification",
    "status": "ACTIVE"
  }'
```

**Expected:** 201 Created with customer data

### 2.2 Get All Customers

```bash
curl -X GET "http://localhost:5000/api/customers?page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with paginated customer list

### 2.3 Search Customers

```bash
curl -X GET "http://localhost:5000/api/customers?search=test" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with filtered results

### 2.4 Filter by Category and Status

```bash
curl -X GET "http://localhost:5000/api/customers?category=BUSINESS&status=ACTIVE" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with filtered results

### 2.5 Get Customer by ID

```bash
# Replace {id} with actual customer ID from previous response
curl -X GET http://localhost:5000/api/customers/1 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with customer details including related counts

### 2.6 Get Customer Balance

```bash
curl -X GET http://localhost:5000/api/customers/1/balance \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with balance and available credit

### 2.7 Update Customer

```bash
curl -X PUT http://localhost:5000/api/customers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "fullName": "Test Customer Updated",
    "creditLimit": 150000,
    "notes": "Updated credit limit"
  }'
```

**Expected:** 200 OK with updated customer data

### 2.8 Delete Customer (should fail if has transactions)

```bash
curl -X DELETE http://localhost:5000/api/customers/1 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 400 Bad Request (if customer has transactions) or 200 OK (if no transactions)

---

## Step 3: Test Supplier Endpoints

### 3.1 Create Supplier

```bash
curl -X POST http://localhost:5000/api/suppliers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "supplierCode": "SUP-TEST-001",
    "name": "Test Supplier Inc",
    "contactPerson": "John Supplier",
    "email": "test.supplier@example.com",
    "phone": "+0987654321",
    "address": "456 Supplier Avenue",
    "city": "Supply City",
    "state": "Supply State",
    "country": "Supply Country",
    "postalCode": "54321",
    "taxNumber": "TAX-SUP-001",
    "website": "https://testsupplier.com",
    "paymentTerms": "Net 30 days",
    "notes": "Test supplier for API verification",
    "status": "ACTIVE"
  }'
```

**Expected:** 201 Created with supplier data

### 3.2 Get All Suppliers

```bash
curl -X GET "http://localhost:5000/api/suppliers?page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with paginated supplier list

### 3.3 Search Suppliers

```bash
curl -X GET "http://localhost:5000/api/suppliers?search=test" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with filtered results

### 3.4 Filter by Status

```bash
curl -X GET "http://localhost:5000/api/suppliers?status=ACTIVE" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with filtered results

### 3.5 Get Supplier by ID

```bash
curl -X GET http://localhost:5000/api/suppliers/1 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with supplier details including related counts

### 3.6 Get Supplier Balance

```bash
curl -X GET http://localhost:5000/api/suppliers/1/balance \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 200 OK with balance information

### 3.7 Update Supplier

```bash
curl -X PUT http://localhost:5000/api/suppliers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Test Supplier Inc Updated",
    "paymentTerms": "Net 45 days",
    "notes": "Updated payment terms"
  }'
```

**Expected:** 200 OK with updated supplier data

### 3.8 Delete Supplier (should fail if has transactions)

```bash
curl -X DELETE http://localhost:5000/api/suppliers/1 \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** 400 Bad Request (if supplier has products/orders) or 200 OK (if no records)

---

## Step 4: Test Validation

### 4.1 Invalid Customer Code Format

```bash
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "cust-lowercase",
    "fullName": "Test",
    "phone": "+1234567890",
    "category": "INDIVIDUAL",
    "status": "ACTIVE"
  }'
```

**Expected:** 400 Bad Request - "Customer code must be uppercase alphanumeric with hyphens"

### 4.2 Duplicate Customer Code

```bash
# Try to create customer with same code as existing one
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-TEST-001",
    "fullName": "Duplicate Test",
    "phone": "+1234567890",
    "category": "INDIVIDUAL",
    "status": "ACTIVE"
  }'
```

**Expected:** 409 Conflict - "Customer code already exists in this business"

### 4.3 Invalid Email Format

```bash
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-TEST-002",
    "fullName": "Test Customer",
    "email": "invalid-email",
    "phone": "+1234567890",
    "category": "INDIVIDUAL",
    "status": "ACTIVE"
  }'
```

**Expected:** 400 Bad Request - "Invalid email address"

### 4.4 Missing Required Fields

```bash
curl -X POST http://localhost:5000/api/customers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "businessId": 1,
    "branchId": 1,
    "customerCode": "CUST-TEST-003"
  }'
```

**Expected:** 400 Bad Request - Multiple validation errors for missing fields

---

## Step 5: Test Authorization

### 5.1 Without Token

```bash
curl -X GET http://localhost:5000/api/customers
```

**Expected:** 401 Unauthorized - "No token provided"

### 5.2 Invalid Token

```bash
curl -X GET http://localhost:5000/api/customers \
  -H "Authorization: Bearer invalid-token-here"
```

**Expected:** 401 Unauthorized - "Invalid token"

### 5.3 Insufficient Permissions (if testing with limited role)

```bash
# Login as employee (limited permissions)
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "employee@demo.com",
    "password": "Password123!"
  }'

# Try to access customers
curl -X GET http://localhost:5000/api/customers \
  -H "Authorization: Bearer <employee_token>"
```

**Expected:** 403 Forbidden - "Insufficient permissions"

---

## Step 6: Test Pagination

### 6.1 Default Pagination

```bash
curl -X GET http://localhost:5000/api/customers \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** Page 1 with 10 items (default)

### 6.2 Custom Pagination

```bash
curl -X GET "http://localhost:5000/api/customers?page=2&limit=5" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** Page 2 with 5 items

### 6.3 Large Limit

```bash
curl -X GET "http://localhost:5000/api/customers?limit=100" \
  -H "Authorization: Bearer $TOKEN"
```

**Expected:** Maximum 100 items per page

---

## Verification Checklist

- [ ] Customer creation works
- [ ] Supplier creation works
- [ ] Pagination works correctly
- [ ] Search functionality works
- [ ] Filtering by status/category works
- [ ] Balance endpoints return correct data
- [ ] Update operations work
- [ ] Delete operations protected correctly
- [ ] Code uniqueness validated
- [ ] Email uniqueness validated
- [ ] Invalid formats rejected
- [ ] Authentication required
- [ ] Authorization enforced
- [ ] Error messages clear and helpful

---

## Common Issues & Solutions

### Issue: "Business not found"
**Solution:** Make sure database is seeded and businessId=1 exists

### Issue: "Branch not found"
**Solution:** Make sure branchId=1 exists and belongs to businessId=1

### Issue: "Token expired"
**Solution:** Login again to get a fresh token

### Issue: "Connection refused"
**Solution:** Make sure backend server is running on port 5000

---

## Next Steps

After successful testing:
1. Test with Postman/Insomnia for better visualization
2. Test with frontend integration
3. Add automated unit tests
4. Add integration tests
5. Performance testing with large datasets

---

**Testing Date:** August 25, 2026  
**Module:** Customer & Supplier Management  
**Status:** Ready for Testing ✅
