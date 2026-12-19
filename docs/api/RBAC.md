# RBAC (Role-Based Access Control) API Documentation

Base URL: `http://localhost:5000/api`

## Overview

The RBAC system provides comprehensive role and permission management capabilities. It allows administrators to:
- Create and manage roles
- Define and assign permissions
- Assign roles to users
- View user permissions

## Authentication

All RBAC endpoints require authentication. Include the access token in the Authorization header:

```
Authorization: Bearer <access_token>
```

## Permissions Required

Different endpoints require different permissions:

- **roles.view** - View roles and permissions
- **roles.create** - Create new roles and permissions
- **roles.update** - Update roles and assign permissions
- **roles.delete** - Delete roles and permissions
- **users.view** - View user roles and permissions
- **users.update** - Assign/remove roles from users

---

## Role Management

### 1. Get All Roles

Get a list of all roles with their permissions and user count.

**Endpoint:** `GET /api/rbac/roles`

**Permission:** `roles.view`

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Roles retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "super_admin",
      "description": "Super Administrator with full system access",
      "isSystem": true,
      "createdAt": "2024-01-01T00:00:00Z",
      "rolePermissions": [
        {
          "id": 1,
          "permission": {
            "id": 1,
            "module": "users",
            "action": "view",
            "description": "Permission to view users"
          }
        }
      ],
      "_count": {
        "userRoles": 1
      }
    }
  ]
}
```

---

### 2. Get Role by ID

Get detailed information about a specific role.

**Endpoint:** `GET /api/rbac/roles/:id`

**Permission:** `roles.view`

**Parameters:**
- `id` (URL parameter) - Role ID

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Role retrieved successfully",
  "data": {
    "id": 1,
    "name": "super_admin",
    "description": "Super Administrator with full system access",
    "isSystem": true,
    "createdAt": "2024-01-01T00:00:00Z",
    "rolePermissions": [...],
    "_count": {
      "userRoles": 1
    }
  }
}
```

---

### 3. Create Role

Create a new custom role.

**Endpoint:** `POST /api/rbac/roles`

**Permission:** `roles.create`

**Request Body:**
```json
{
  "name": "custom_manager",
  "description": "Custom manager role with specific permissions"
}
```

**Validation Rules:**
- `name`: Required, 3-50 characters, lowercase with underscores only, must be unique
- `description`: Optional

**Success Response (201 Created):**
```json
{
  "success": true,
  "message": "Role created successfully",
  "data": {
    "id": 9,
    "name": "custom_manager",
    "description": "Custom manager role with specific permissions",
    "isSystem": false,
    "createdAt": "2024-08-25T10:30:00Z",
    "rolePermissions": []
  }
}
```

---

### 4. Update Role

Update an existing non-system role.

**Endpoint:** `PUT /api/rbac/roles/:id`

**Permission:** `roles.update`

**Parameters:**
- `id` (URL parameter) - Role ID

**Request Body:**
```json
{
  "name": "updated_role_name",
  "description": "Updated description"
}
```

**Note:** System roles (isSystem: true) cannot be updated.

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Role updated successfully",
  "data": {
    "id": 9,
    "name": "updated_role_name",
    "description": "Updated description",
    "isSystem": false
  }
}
```

---

### 5. Delete Role

Delete a non-system role that has no users assigned.

**Endpoint:** `DELETE /api/rbac/roles/:id`

**Permission:** `roles.delete`

**Parameters:**
- `id` (URL parameter) - Role ID

**Note:** 
- System roles cannot be deleted
- Roles assigned to users cannot be deleted

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Role deleted successfully",
  "data": null
}
```

---

## Permission Management

### 6. Get All Permissions

Get a list of all permissions in the system.

**Endpoint:** `GET /api/rbac/permissions`

**Permission:** `roles.view`

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Permissions retrieved successfully",
  "data": [
    {
      "id": 1,
      "module": "users",
      "action": "view",
      "description": "Permission to view users",
      "createdAt": "2024-01-01T00:00:00Z"
    },
    {
      "id": 2,
      "module": "users",
      "action": "create",
      "description": "Permission to create users",
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

---

### 7. Get Permissions Grouped by Module

Get permissions organized by module for easier management.

**Endpoint:** `GET /api/rbac/permissions/grouped`

**Permission:** `roles.view`

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Permissions retrieved successfully",
  "data": {
    "users": [
      {
        "id": 1,
        "module": "users",
        "action": "view",
        "description": "Permission to view users"
      },
      {
        "id": 2,
        "module": "users",
        "action": "create",
        "description": "Permission to create users"
      }
    ],
    "sales": [
      {
        "id": 10,
        "module": "sales",
        "action": "view",
        "description": "Permission to view sales"
      }
    ]
  }
}
```

---

### 8. Create Permission

Create a new permission for a module and action.

**Endpoint:** `POST /api/rbac/permissions`

**Permission:** `roles.create`

**Request Body:**
```json
{
  "module": "reports",
  "action": "generate",
  "description": "Permission to generate reports"
}
```

**Validation Rules:**
- `module`: Required, 2-50 characters
- `action`: Required, 2-50 characters
- `description`: Optional
- Combination of module+action must be unique

**Success Response (201 Created):**
```json
{
  "success": true,
  "message": "Permission created successfully",
  "data": {
    "id": 100,
    "module": "reports",
    "action": "generate",
    "description": "Permission to generate reports",
    "createdAt": "2024-08-25T10:30:00Z"
  }
}
```

---

### 9. Delete Permission

Delete a permission from the system.

**Endpoint:** `DELETE /api/rbac/permissions/:id`

**Permission:** `roles.delete`

**Parameters:**
- `id` (URL parameter) - Permission ID

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Permission deleted successfully",
  "data": null
}
```

---

## Role-Permission Assignment

### 10. Assign Permissions to Role

Assign or update permissions for a role. This replaces all existing permissions.

**Endpoint:** `POST /api/rbac/roles/:roleId/permissions`

**Permission:** `roles.update`

**Parameters:**
- `roleId` (URL parameter) - Role ID

**Request Body:**
```json
{
  "permissionIds": [1, 2, 5, 10, 15]
}
```

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Permissions assigned successfully",
  "data": {
    "id": 9,
    "name": "custom_manager",
    "description": "Custom manager role",
    "rolePermissions": [
      {
        "id": 1,
        "permission": {
          "id": 1,
          "module": "users",
          "action": "view"
        }
      }
    ]
  }
}
```

---

### 11. Get Role Permissions

Get all permissions assigned to a specific role.

**Endpoint:** `GET /api/rbac/roles/:roleId/permissions`

**Permission:** `roles.view`

**Parameters:**
- `roleId` (URL parameter) - Role ID

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Role permissions retrieved successfully",
  "data": [
    {
      "id": 1,
      "module": "users",
      "action": "view",
      "description": "Permission to view users"
    },
    {
      "id": 2,
      "module": "users",
      "action": "create",
      "description": "Permission to create users"
    }
  ]
}
```

---

## User-Role Assignment

### 12. Assign Role to User

Assign a role to a user.

**Endpoint:** `POST /api/rbac/users/:userId/roles`

**Permission:** `users.update`

**Parameters:**
- `userId` (URL parameter) - User ID

**Request Body:**
```json
{
  "roleId": 5
}
```

**Success Response (201 Created):**
```json
{
  "success": true,
  "message": "Role assigned to user successfully",
  "data": {
    "id": 10,
    "userId": 2,
    "roleId": 5,
    "assignedBy": 1,
    "assignedAt": "2024-08-25T10:30:00Z",
    "role": {
      "id": 5,
      "name": "sales_officer",
      "description": "Sales Officer for sales and customer management"
    }
  }
}
```

---

### 13. Remove Role from User

Remove a role from a user.

**Endpoint:** `DELETE /api/rbac/users/:userId/roles/:roleId`

**Permission:** `users.update`

**Parameters:**
- `userId` (URL parameter) - User ID
- `roleId` (URL parameter) - Role ID

**Note:** Cannot remove the last role from a user.

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "Role removed from user successfully",
  "data": null
}
```

---

### 14. Get User Roles

Get all roles assigned to a user.

**Endpoint:** `GET /api/rbac/users/:userId/roles`

**Permission:** `users.view`

**Parameters:**
- `userId` (URL parameter) - User ID

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "User roles retrieved successfully",
  "data": [
    {
      "id": 5,
      "name": "sales_officer",
      "description": "Sales Officer for sales and customer management",
      "isSystem": true,
      "rolePermissions": [...]
    }
  ]
}
```

---

### 15. Get User Permissions

Get all effective permissions for a user (from all assigned roles).

**Endpoint:** `GET /api/rbac/users/:userId/permissions`

**Permission:** `users.view`

**Parameters:**
- `userId` (URL parameter) - User ID

**Success Response (200 OK):**
```json
{
  "success": true,
  "message": "User permissions retrieved successfully",
  "data": [
    {
      "id": 1,
      "module": "customers",
      "action": "view",
      "description": "Permission to view customers"
    },
    {
      "id": 2,
      "module": "customers",
      "action": "create",
      "description": "Permission to create customers"
    },
    {
      "id": 10,
      "module": "sales",
      "action": "view",
      "description": "Permission to view sales"
    }
  ]
}
```

---

## System Roles

The system includes 8 predefined roles:

| Role | Name | Description |
|------|------|-------------|
| 1 | super_admin | Full system access |
| 2 | business_owner | Complete business management |
| 3 | business_manager | Daily operations management |
| 4 | accountant | Financial management |
| 5 | sales_officer | Sales and customer management |
| 6 | inventory_officer | Stock and supplier management |
| 7 | hr_officer | Employee management |
| 8 | employee | Limited access based on assignments |

**Note:** System roles cannot be modified or deleted.

---

## Permission Modules

Permissions are organized by module:

- **users** - User management
- **roles** - Role and permission management
- **business** - Business settings
- **branches** - Branch management
- **customers** - Customer management
- **suppliers** - Supplier management
- **products** - Product management
- **categories** - Category management
- **inventory** - Inventory management
- **sales** - Sales management
- **orders** - Order management
- **quotations** - Quotation management
- **invoices** - Invoice management
- **payments** - Payment management
- **expenses** - Expense management
- **employees** - Employee management
- **attendance** - Attendance management
- **leave** - Leave management
- **reports** - Reporting
- **dashboard** - Dashboard access

Common actions: `view`, `create`, `update`, `delete`, `approve`, `export`

---

## Error Codes

| Status Code | Description |
|-------------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request (validation error or business rule violation) |
| 401 | Unauthorized (not authenticated) |
| 403 | Forbidden (insufficient permissions) |
| 404 | Not Found |
| 500 | Internal Server Error |

---

## Common Error Scenarios

### Insufficient Permissions
```json
{
  "success": false,
  "message": "Forbidden - Insufficient permissions"
}
```

### System Role Protection
```json
{
  "success": false,
  "message": "Cannot update system role"
}
```

### Role Assigned to Users
```json
{
  "success": false,
  "message": "Cannot delete role that is assigned to users"
}
```

### Last Role Protection
```json
{
  "success": false,
  "message": "Cannot remove the last role from user"
}
```

---

## cURL Examples

### Get All Roles
```bash
curl -X GET http://localhost:5000/api/rbac/roles \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Create Role
```bash
curl -X POST http://localhost:5000/api/rbac/roles \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "custom_role",
    "description": "Custom role description"
  }'
```

### Assign Permissions to Role
```bash
curl -X POST http://localhost:5000/api/rbac/roles/9/permissions \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "permissionIds": [1, 2, 5, 10]
  }'
```

### Assign Role to User
```bash
curl -X POST http://localhost:5000/api/rbac/users/2/roles \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "roleId": 5
  }'
```

### Get User Permissions
```bash
curl -X GET http://localhost:5000/api/rbac/users/2/permissions \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## Best Practices

1. **Principle of Least Privilege** - Assign only necessary permissions
2. **Role Hierarchy** - Create roles that reflect your organizational structure
3. **Permission Granularity** - Use module.action format for fine-grained control
4. **Audit Trail** - Track who assigns roles and permissions (assignedBy field)
5. **Testing** - Test permission changes in development before production
6. **Documentation** - Document custom roles and their intended use
7. **Regular Review** - Periodically review and update role assignments

---

For more information, see:
- [Authentication API Documentation](./AUTHENTICATION.md)
- [Main API Documentation](./README.md)
