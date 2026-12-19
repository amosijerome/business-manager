# Task #16: HR Management Module - COMPLETED ✓

## Overview
Complete Human Resources Management system with employee records, departments, positions, attendance tracking, leave management, and approval workflows.

## Components Created

### 1. Validator (backend/src/validators/)
- **hr.validator.ts** - HR validation schemas
  - Department CRUD validation
  - Position CRUD validation  
  - Employee management validation
  - Attendance recording validation
  - Leave request and approval validation

### 2. Service (backend/src/services/)
- **hr.service.ts** - Complete HR management service
  
  **Departments:**
  - `getAllDepartments()` - List all departments with employee/position counts
  - `getDepartmentById()` - Department details with employees and positions
  - `createDepartment()` - Create new department
  - `updateDepartment()` - Update department details
  - `deleteDepartment()` - Delete (prevents if has employees)
  
  **Positions:**
  - `getAllPositions()` - List positions by business/department
  - `getPositionById()` - Position details with employees
  - `createPosition()` - Create new position
  - `updatePosition()` - Update position details
  - `deletePosition()` - Delete (prevents if has employees)
  
  **Employees:**
  - `generateEmployeeCode()` - Format: EMP-00001
  - `getAllEmployees()` - Paginated employee list with filters
  - `getEmployeeById()` - Full employee details
  - `createEmployee()` - Create employee with auto code generation
  - `updateEmployee()` - Update employee details
  - `deleteEmployee()` - Delete employee record
  
  **Attendance:**
  - `getAttendance()` - Get attendance records with filters
  - `recordAttendance()` - Record single attendance (upsert)
  - `bulkRecordAttendance()` - Record attendance for multiple employees
  
  **Leave Management:**
  - `getLeaveRequests()` - List leave requests with filters
  - `getLeaveRequestById()` - Leave request details
  - `createLeaveRequest()` - Submit leave request (auto-calculate days)
  - `approveLeaveRequest()` - Approve with approver tracking
  - `rejectLeaveRequest()` - Reject with reason

### 3. Controller (backend/src/controllers/)
- **hr.controller.ts** - HR HTTP handlers
  - Department management (5 endpoints)
  - Position management (5 endpoints)
  - Employee management (5 endpoints)
  - Attendance tracking (3 endpoints)
  - Leave management (5 endpoints)

### 4. Routes (backend/src/routes/)
- **hr.routes.ts** - HR API endpoints with auth/permissions

## Key Features

### Department Management
1. **Organizational Structure**: Create departments with descriptions
2. **Department Heads**: Optional head assignment
3. **Usage Tracking**: Count employees and positions per department
4. **Status Management**: Active/inactive departments
5. **Delete Protection**: Cannot delete departments with employees

### Position Management
1. **Job Titles**: Create positions/job titles
2. **Department Linking**: Link positions to departments
3. **Employee Count**: Track how many employees per position
4. **Status Control**: Active/inactive positions
5. **Delete Protection**: Cannot delete positions with employees

### Employee Management
1. **Auto Code Generation**: EMP-00001, EMP-00002, etc.
2. **Full Profile**: Name, email, phone, employment details
3. **Employment Types**: Full-time, Part-time, Contract, Intern
4. **Employee Status**: Active, On Leave, Suspended, Terminated
5. **Salary Tracking**: Optional salary field
6. **Multi-dimensional Assignment**:
   - Business
   - Branch (optional)
   - Department (optional)
   - Position (optional)
   - User account linkage (optional)
7. **Paginated Listing**: Filter by business, branch, department, status

### Attendance Tracking
1. **Daily Records**: Track attendance per employee per day
2. **Check-in/Check-out**: Optional time tracking
3. **Attendance Status**:
   - Present
   - Absent
   - Late
   - Half Day
   - Leave
4. **Upsert Logic**: Update if exists, create if not
5. **Bulk Recording**: Record attendance for multiple employees at once
6. **Date Range Queries**: Filter attendance by date range
7. **Notes**: Optional notes per attendance record

### Leave Management
1. **Leave Types**: Annual, Sick, Casual, Unpaid, Other
2. **Date Range**: Start date, end date with auto day calculation
3. **Approval Workflow**:
   - Submit → Pending
   - Approve (track approver + timestamp)
   - Reject (with reason)
4. **Status Tracking**: Pending, Approved, Rejected
5. **Approver History**: Track who approved/rejected and when
6. **Leave Balance**: Foundation for leave balance tracking (future enhancement)

## API Endpoints Added

### Departments (5 endpoints)
| Method | Endpoint | Description | Permission |
|--------|----------|-------------|------------|
| GET | /api/hr/departments | List all departments | hr.view |
| GET | /api/hr/departments/:id | Get department details | hr.view |
| POST | /api/hr/departments | Create department | hr.manage |
| PUT | /api/hr/departments/:id | Update department | hr.manage |
| DELETE | /api/hr/departments/:id | Delete department | hr.manage |

### Positions (5 endpoints)
| Method | Endpoint | Description | Permission |
|--------|----------|-------------|------------|
| GET | /api/hr/positions | List all positions | hr.view |
| GET | /api/hr/positions/:id | Get position details | hr.view |
| POST | /api/hr/positions | Create position | hr.manage |
| PUT | /api/hr/positions/:id | Update position | hr.manage |
| DELETE | /api/hr/positions/:id | Delete position | hr.manage |

### Employees (5 endpoints)
| Method | Endpoint | Description | Permission |
|--------|----------|-------------|------------|
| GET | /api/hr/employees | List all employees | hr.view |
| GET | /api/hr/employees/:id | Get employee details | hr.view |
| POST | /api/hr/employees | Create employee | hr.manage |
| PUT | /api/hr/employees/:id | Update employee | hr.manage |
| DELETE | /api/hr/employees/:id | Delete employee | hr.manage |

### Attendance (3 endpoints)
| Method | Endpoint | Description | Permission |
|--------|----------|-------------|------------|
| GET | /api/hr/attendance | Get attendance records | hr.view |
| POST | /api/hr/attendance | Record attendance | hr.attendance |
| POST | /api/hr/attendance/bulk | Bulk record attendance | hr.attendance |

### Leave Requests (5 endpoints)
| Method | Endpoint | Description | Permission |
|--------|----------|-------------|------------|
| GET | /api/hr/leave-requests | List leave requests | hr.view |
| GET | /api/hr/leave-requests/:id | Get leave request details | hr.view |
| POST | /api/hr/leave-requests | Submit leave request | hr.leave |
| POST | /api/hr/leave-requests/:id/approve | Approve leave | hr.approve |
| POST | /api/hr/leave-requests/:id/reject | Reject leave | hr.approve |

## Database Models Used

### Department
- businessId, name, description
- headId (optional department head)
- status (active/inactive)
- Relations: employees[], positions[]

### Position
- businessId, title
- departmentId (optional)
- description, status
- Relations: employees[]

### Employee
- businessId, branchId (optional), userId (optional)
- employeeCode (auto-generated, unique)
- fullName, email, phone
- departmentId, positionId
- employmentDate, employmentType, salary
- status (active/on_leave/suspended/terminated)
- Relations: attendance[], leaveRequests[]

### Attendance
- employeeId, date
- checkIn, checkOut (optional times)
- status (present/absent/late/half_day/leave)
- notes
- Unique constraint: (employeeId, date)

### LeaveRequest
- employeeId, leaveType
- startDate, endDate, days (auto-calculated)
- reason, status (pending/approved/rejected)
- approvedBy, approvedAt, notes
- Relations: employee, approver (User)

## Enums Used

- **EmploymentType**: full_time, part_time, contract, intern
- **EmployeeStatus**: active, on_leave, suspended, terminated
- **AttendanceStatus**: present, absent, late, half_day, leave
- **LeaveType**: annual, sick, casual, unpaid, other
- **ApprovalStatus**: pending, approved, rejected (reused from expense module)

## Integration Points

1. **Business & Branch**: All HR data scoped to business, employees can be assigned to branches
2. **User Accounts**: Employees can be linked to user accounts
3. **Approval Workflow**: Leave approvals tracked with user who approved
4. **Multi-tenant**: Complete business isolation
5. **Future Integration Ready**:
   - Payroll processing
   - Performance reviews
   - Training management
   - Leave balance tracking

## Permissions Required

- **hr.view** - View all HR data
- **hr.manage** - Manage departments, positions, employees
- **hr.attendance** - Record attendance
- **hr.leave** - Submit leave requests
- **hr.approve** - Approve/reject leave requests

## Files Created

1. backend/src/validators/hr.validator.ts
2. backend/src/services/hr.service.ts
3. backend/src/controllers/hr.controller.ts
4. backend/src/routes/hr.routes.ts

## Files Modified

1. backend/src/validators/index.ts
2. backend/src/services/index.ts
3. backend/src/controllers/index.ts
4. backend/src/routes/index.ts

## Testing Recommendations

### Departments & Positions
1. Create department
2. Create positions within department
3. Try deleting department with positions (should succeed)
4. Assign employees to department
5. Try deleting department with employees (should fail)

### Employees
1. Create employee - verify auto code generation
2. Assign to department and position
3. Update employee details
4. Change employee status to terminated
5. Link employee to user account

### Attendance
1. Record attendance for single employee
2. Update same employee same date (upsert test)
3. Bulk record attendance for multiple employees
4. Query attendance by employee
5. Query attendance by date range

### Leave Management
1. Submit leave request - verify days auto-calculated
2. Approve leave request - verify approver tracked
3. Reject leave request with reason
4. Try approving already approved leave (should fail)
5. Query employee's leave history

## Example Usage

### Create Department
```json
POST /api/hr/departments
{
  "businessId": 1,
  "name": "Information Technology",
  "description": "IT and software development",
  "headId": 5
}
```

### Create Employee
```json
POST /api/hr/employees
{
  "businessId": 1,
  "branchId": 1,
  "fullName": "John Doe",
  "email": "john.doe@company.com",
  "phone": "+1234567890",
  "departmentId": 3,
  "positionId": 8,
  "employmentDate": "2026-01-15",
  "employmentType": "full_time",
  "salary": 75000
}
```

### Record Attendance
```json
POST /api/hr/attendance
{
  "employeeId": 12,
  "date": "2026-09-01",
  "checkIn": "09:00",
  "checkOut": "17:30",
  "status": "present"
}
```

### Bulk Record Attendance
```json
POST /api/hr/attendance/bulk
{
  "date": "2026-09-01",
  "records": [
    { "employeeId": 1, "status": "present", "checkIn": "09:00" },
    { "employeeId": 2, "status": "present", "checkIn": "08:45" },
    { "employeeId": 3, "status": "late", "checkIn": "10:15" },
    { "employeeId": 4, "status": "absent" }
  ]
}
```

### Submit Leave Request
```json
POST /api/hr/leave-requests
{
  "employeeId": 12,
  "leaveType": "annual",
  "startDate": "2026-09-15",
  "endDate": "2026-09-19",
  "reason": "Family vacation"
}
```

### Approve Leave
```json
POST /api/hr/leave-requests/45/approve
{
  "notes": "Approved - sufficient leave balance"
}
```

## Completion Status

✅ HR validator created (departments, positions, employees, attendance, leave)
✅ HR service created with all features
✅ HR controller created
✅ HR routes configured with permissions
✅ All exports updated in index files
✅ Routes mounted in main router
✅ Build successful (HR module compiles without errors)

## Statistics

- **New Files**: 4 (validator, service, controller, routes)
- **Modified Files**: 4 (index files)
- **Database Models Used**: 5 (Department, Position, Employee, Attendance, LeaveRequest)
- **New API Endpoints**: 23 (5 depts + 5 positions + 5 employees + 3 attendance + 5 leave)
- **Total Endpoints Now**: 136 (previously 113)
- **New Permissions**: 5 (hr.view, hr.manage, hr.attendance, hr.leave, hr.approve)

## Business Value

1. **Complete HR System**: Manage entire employee lifecycle
2. **Organizational Structure**: Clear departments and positions hierarchy
3. **Attendance Tracking**: Monitor employee attendance with status
4. **Leave Management**: Streamlined leave request and approval process
5. **Multi-tenant**: Complete business and branch isolation
6. **Audit Trail**: Track who approved leaves and when
7. **Scalability**: Foundation for payroll, performance management
8. **Bulk Operations**: Efficient bulk attendance recording

## Next Tasks

Task #17: Reports & Analytics (Dashboard, Sales Reports, Financial Reports)
Task #18: Purchasing & Procurement (Purchase Orders, Vendor Management)
Task #19: Notifications & System Settings
Task #20: Frontend Development (React UI)
