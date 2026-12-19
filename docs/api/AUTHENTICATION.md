# Authentication API Documentation

Base URL: `http://localhost:5000/api`

## Endpoints

### 1. Register User

Create a new user account.

**Endpoint:** `POST /api/auth/register`

**Access:** Public (should be restricted to admins in production)

**Request Body:**
```json
{
  "username": "johndoe",
  "email": "john@example.com",
  "password": "Password123!",
  "fullName": "John Doe",
  "phone": "+1234567890",
  "businessId": 1,
  "branchId": 1,
  "roleId": 5
}
```

**Required Fields:**
- `username` (string, 3-50 chars, alphanumeric + underscore only)
- `email` (string, valid email)
- `password` (string, min 8 chars, must contain uppercase, lowercase, and number)
- `fullName` (string, 2-100 chars)
- `businessId` (number, positive integer)
- `roleId` (number, positive integer)

**Optional Fields:**
- `phone` (string)
- `branchId` (number, positive integer)

**Success Response (201 Created):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": 1,
      "username": "johndoe",
      "email": "john@example.com",
      "fullName": "John Doe",
      "phone": "+1234567890",
      "businessId": 1,
      "branchId": 1,
      "status": "active",
      "roles": [
        {
          "id": 5,
          "name": "sales_officer",
          "description": "Sales Officer for sales and customer management"
        }
      ],
      "permissions": [
        "customers.view",
        "customers.create",
        "sales.view",
        "sales.create"
      ]
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
}
```

**Error Response (400 Bad Request):**
```json
{
  "success": false,
  "message": "Email already exists"
}
```

---

### 2. Login

Authenticate a user and receive access tokens.

**Endpoint:** `POST /api/auth/login`

**Access:** Public

**Rate Limit:** 5 requests per 15 minutes per IP

**Request Body:**
```json
{
  "email": "admin@demo.com",
  "password": "Password123!"
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": 1,
      "username": "admin",
      "email": "admin@demo.com",
      "fullName": "System Administrator",
      "businessId": 1,
      "branchId": 1,
      "status": "active",
      "roles": [
        {
          "id": 1,
          "name": "super_admin",
          "description": "Super Administrator with full system access"
        }
      ],
      "permissions": ["*"]
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
}
```

**Error Response (401 Unauthorized):**
```json
{
  "success": false,
  "message": "Invalid email or password"
}
```

---

### 3. Logout

Logout the current user.

**Endpoint:** `POST /api/auth/logout`

**Access:** Private (requires authentication)

**Headers:**
```
Authorization: Bearer <access_token>
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Logout successful",
  "data": null
}
```

---

### 4. Refresh Token

Get a new access token using a refresh token.

**Endpoint:** `POST /api/auth/refresh`

**Access:** Public

**Request Body:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Error Response (401 Unauthorized):**
```json
{
  "success": false,
  "message": "Invalid or expired refresh token"
}
```

---

### 5. Get Current User

Get the authenticated user's profile.

**Endpoint:** `GET /api/auth/me`

**Access:** Private (requires authentication)

**Headers:**
```
Authorization: Bearer <access_token>
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "User retrieved successfully",
  "data": {
    "id": 1,
    "username": "admin",
    "email": "admin@demo.com",
    "fullName": "System Administrator",
    "phone": "+1234567890",
    "businessId": 1,
    "branchId": 1,
    "status": "active",
    "lastLogin": "2024-08-25T10:30:00Z",
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-08-25T10:30:00Z",
    "business": {
      "id": 1,
      "name": "Demo Business Inc.",
      "currency": "USD"
    },
    "branch": {
      "id": 1,
      "name": "Main Branch",
      "code": "MAIN-001"
    },
    "roles": [
      {
        "id": 1,
        "name": "super_admin",
        "description": "Super Administrator with full system access"
      }
    ],
    "permissions": [
      "users.view",
      "users.create",
      "users.update",
      "users.delete",
      "sales.view",
      "sales.create"
    ]
  }
}
```

---

### 6. Change Password

Change the authenticated user's password.

**Endpoint:** `POST /api/auth/change-password`

**Access:** Private (requires authentication)

**Headers:**
```
Authorization: Bearer <access_token>
```

**Request Body:**
```json
{
  "currentPassword": "OldPassword123!",
  "newPassword": "NewPassword123!"
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Password changed successfully",
  "data": null
}
```

**Error Response (400 Bad Request):**
```json
{
  "success": false,
  "message": "Current password is incorrect"
}
```

---

### 7. Forgot Password

Request a password reset link (placeholder implementation).

**Endpoint:** `POST /api/auth/forgot-password`

**Access:** Public

**Rate Limit:** 5 requests per 15 minutes per IP

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "If the email exists, a password reset link has been sent",
  "data": null
}
```

**Note:** This endpoint always returns success for security reasons, even if the email doesn't exist.

---

### 8. Reset Password

Reset password using a reset token (placeholder implementation).

**Endpoint:** `POST /api/auth/reset-password`

**Access:** Public

**Request Body:**
```json
{
  "token": "reset_token_here",
  "password": "NewPassword123!"
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Password reset successful",
  "data": null
}
```

**Error Response (400 Bad Request):**
```json
{
  "success": false,
  "message": "Invalid or expired reset token"
}
```

---

## Authentication Flow

### Initial Login Flow
```
1. User sends credentials to POST /api/auth/login
2. Server validates credentials
3. Server generates access token (15min) and refresh token (7 days)
4. Server returns both tokens to client
5. Client stores tokens (localStorage or secure cookie)
6. Client includes access token in Authorization header for subsequent requests
```

### Token Refresh Flow
```
1. Access token expires (after 15 minutes)
2. Client receives 401 Unauthorized
3. Client sends refresh token to POST /api/auth/refresh
4. Server validates refresh token
5. Server generates new access token
6. Client uses new access token for requests
```

### Automatic Token Refresh (Frontend)
The frontend Axios interceptor automatically handles token refresh:
- Detects 401 errors
- Attempts to refresh using stored refresh token
- Retries original request with new token
- Redirects to login if refresh fails

---

## Error Codes

| Status Code | Description |
|-------------|-------------|
| 200 | Success |
| 201 | Created (registration success) |
| 400 | Bad Request (validation error) |
| 401 | Unauthorized (invalid credentials or token) |
| 403 | Forbidden (insufficient permissions) |
| 404 | Not Found |
| 422 | Unprocessable Entity (validation failed) |
| 429 | Too Many Requests (rate limit exceeded) |
| 500 | Internal Server Error |

---

## Security Notes

### Token Storage
- **Access Token:** Short-lived (15 minutes), stored in memory or localStorage
- **Refresh Token:** Long-lived (7 days), should be stored securely (httpOnly cookie in production)

### Password Requirements
- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number

### Rate Limiting
- Login endpoint: 5 requests per 15 minutes
- Forgot password: 5 requests per 15 minutes
- Other endpoints: 100 requests per minute

### Best Practices
1. Always use HTTPS in production
2. Store refresh tokens in httpOnly cookies (not localStorage)
3. Implement token rotation on refresh
4. Add token blacklist for logout
5. Implement account lockout after failed attempts
6. Use strong, unique JWT secrets (32+ characters)
7. Implement CSRF protection for cookie-based auth

---

## Demo Credentials

After running the seed script, you can use these credentials:

**Admin Account:**
- Email: `admin@demo.com`
- Password: `Password123!`
- Role: Super Administrator (full access)

**Sales Account:**
- Email: `sales@demo.com`
- Password: `Password123!`
- Role: Sales Officer (sales and customer management)

---

## cURL Examples

### Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@demo.com",
    "password": "Password123!"
  }'
```

### Get Current User
```bash
curl -X GET http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Refresh Token
```bash
curl -X POST http://localhost:5000/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "YOUR_REFRESH_TOKEN"
  }'
```

### Change Password
```bash
curl -X POST http://localhost:5000/api/auth/change-password \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "currentPassword": "Password123!",
    "newPassword": "NewPassword123!"
  }'
```

---

## Testing with Postman

1. Import the endpoints into Postman
2. Set environment variable for base URL: `http://localhost:5000/api`
3. Login to get access token
4. Set access token as environment variable
5. Use `{{accessToken}}` in Authorization header for protected routes

---

For more information, see the main [API Documentation](./README.md).
