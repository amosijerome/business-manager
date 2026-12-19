# BMOS Database Schema

## Entity Relationship Overview

```
BUSINESS (1) ─────< (M) BRANCHES
    │                       │
    │                       ├──< USERS
    │                       ├──< EMPLOYEES
    │                       ├──< SALES
    │                       └──< INVENTORY
    │
    ├──< CUSTOMERS
    ├──< SUPPLIERS
    └──< PRODUCTS
            │
            └──< STOCK_MOVEMENTS
```

## Core Tables

### 1. Authentication & Authorization

#### users
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NULL FOREIGN KEY
username        VARCHAR(50) UNIQUE NOT NULL
email           VARCHAR(100) UNIQUE NOT NULL
password_hash   VARCHAR(255) NOT NULL
full_name       VARCHAR(100) NOT NULL
phone           VARCHAR(20)
status          ENUM('active', 'inactive', 'suspended') DEFAULT 'active'
last_login      DATETIME
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### roles
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
name            VARCHAR(50) UNIQUE NOT NULL
description     TEXT
is_system       BOOLEAN DEFAULT FALSE
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

System roles:
- super_admin
- business_owner
- business_manager
- accountant
- sales_officer
- inventory_officer
- hr_officer
- employee

#### permissions
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
module          VARCHAR(50) NOT NULL
action          VARCHAR(50) NOT NULL
description     TEXT
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

UNIQUE(module, action)
```

Example permissions:
- sales.create, sales.view, sales.update, sales.delete, sales.approve
- inventory.view, inventory.update, inventory.adjust
- finance.view, finance.create, finance.approve
- reports.view, reports.export

#### user_roles
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
user_id         INT NOT NULL FOREIGN KEY
role_id         INT NOT NULL FOREIGN KEY
assigned_by     INT FOREIGN KEY
assigned_at     DATETIME DEFAULT CURRENT_TIMESTAMP

UNIQUE(user_id, role_id)
```

#### role_permissions
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
role_id         INT NOT NULL FOREIGN KEY
permission_id   INT NOT NULL FOREIGN KEY
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

UNIQUE(role_id, permission_id)
```

---

### 2. Business Management

#### businesses
```sql
id                  INT PRIMARY KEY AUTO_INCREMENT
name                VARCHAR(200) NOT NULL
logo                VARCHAR(255)
registration_number VARCHAR(100)
tax_number          VARCHAR(100)
email               VARCHAR(100)
phone               VARCHAR(20)
address             TEXT
city                VARCHAR(100)
country             VARCHAR(100)
currency            VARCHAR(10) DEFAULT 'USD'
timezone            VARCHAR(50) DEFAULT 'UTC'
financial_year_start DATE
status              ENUM('active', 'inactive', 'suspended') DEFAULT 'active'
created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### branches
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
name            VARCHAR(200) NOT NULL
code            VARCHAR(50) UNIQUE NOT NULL
location        TEXT
phone           VARCHAR(20)
email           VARCHAR(100)
manager_id      INT FOREIGN KEY (users)
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

---

### 3. Customer & Supplier Management

#### customers
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
customer_code   VARCHAR(50) UNIQUE NOT NULL
full_name       VARCHAR(100) NOT NULL
company_name    VARCHAR(200)
email           VARCHAR(100)
phone           VARCHAR(20)
address         TEXT
city            VARCHAR(100)
category        VARCHAR(50)
credit_limit    DECIMAL(15,2) DEFAULT 0
balance         DECIMAL(15,2) DEFAULT 0
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### suppliers
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
supplier_code   VARCHAR(50) UNIQUE NOT NULL
name            VARCHAR(200) NOT NULL
contact_person  VARCHAR(100)
email           VARCHAR(100)
phone           VARCHAR(20)
address         TEXT
city            VARCHAR(100)
country         VARCHAR(100)
balance         DECIMAL(15,2) DEFAULT 0
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

---

### 4. Product & Inventory Management

#### categories
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
name            VARCHAR(100) NOT NULL
description     TEXT
parent_id       INT NULL FOREIGN KEY (self-reference)
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### products
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
category_id     INT FOREIGN KEY
product_code    VARCHAR(50) UNIQUE NOT NULL
name            VARCHAR(200) NOT NULL
sku             VARCHAR(100) UNIQUE
barcode         VARCHAR(100) UNIQUE
description     TEXT
cost_price      DECIMAL(15,2) NOT NULL
selling_price   DECIMAL(15,2) NOT NULL
tax_rate        DECIMAL(5,2) DEFAULT 0
reorder_level   INT DEFAULT 0
current_stock   INT DEFAULT 0
unit            VARCHAR(50) DEFAULT 'PCS'
supplier_id     INT FOREIGN KEY
image           VARCHAR(255)
status          ENUM('active', 'inactive', 'discontinued') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### inventory
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
quantity        INT NOT NULL DEFAULT 0
last_updated    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

UNIQUE(branch_id, product_id)
```

#### stock_movements
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
movement_type   ENUM('in', 'out', 'adjustment', 'transfer', 'return', 'damage') NOT NULL
quantity        INT NOT NULL
previous_stock  INT NOT NULL
new_stock       INT NOT NULL
reference_type  VARCHAR(50)
reference_id    INT
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

INDEX(product_id, created_at)
```

#### purchase_orders
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
po_number       VARCHAR(50) UNIQUE NOT NULL
supplier_id     INT NOT NULL FOREIGN KEY
order_date      DATE NOT NULL
expected_date   DATE
total_amount    DECIMAL(15,2) NOT NULL
status          ENUM('draft', 'sent', 'partial', 'received', 'cancelled') DEFAULT 'draft'
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### purchase_order_items
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
purchase_order_id INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
quantity        INT NOT NULL
unit_price      DECIMAL(15,2) NOT NULL
total_price     DECIMAL(15,2) NOT NULL
received_qty    INT DEFAULT 0
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

---

### 5. Sales Management

#### sales
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
sale_number     VARCHAR(50) UNIQUE NOT NULL
customer_id     INT FOREIGN KEY
sale_date       DATETIME NOT NULL
subtotal        DECIMAL(15,2) NOT NULL
discount_percent DECIMAL(5,2) DEFAULT 0
discount_amount DECIMAL(15,2) DEFAULT 0
tax_amount      DECIMAL(15,2) DEFAULT 0
total_amount    DECIMAL(15,2) NOT NULL
paid_amount     DECIMAL(15,2) DEFAULT 0
balance         DECIMAL(15,2) DEFAULT 0
payment_status  ENUM('unpaid', 'partial', 'paid') DEFAULT 'unpaid'
payment_method  VARCHAR(50)
notes           TEXT
status          ENUM('completed', 'cancelled', 'returned') DEFAULT 'completed'
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(sale_date)
INDEX(customer_id)
```

#### sale_items
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
sale_id         INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
quantity        INT NOT NULL
unit_price      DECIMAL(15,2) NOT NULL
total_price     DECIMAL(15,2) NOT NULL
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

#### orders
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
order_number    VARCHAR(50) UNIQUE NOT NULL
customer_id     INT NOT NULL FOREIGN KEY
order_date      DATETIME NOT NULL
expected_date   DATE
subtotal        DECIMAL(15,2) NOT NULL
discount_percent DECIMAL(5,2) DEFAULT 0
discount_amount DECIMAL(15,2) DEFAULT 0
tax_amount      DECIMAL(15,2) DEFAULT 0
total_amount    DECIMAL(15,2) NOT NULL
payment_status  ENUM('unpaid', 'partial', 'paid') DEFAULT 'unpaid'
order_status    ENUM('draft', 'pending', 'confirmed', 'processing', 'completed', 'cancelled', 'returned') DEFAULT 'draft'
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(order_date)
INDEX(customer_id)
```

#### order_items
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
order_id        INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
quantity        INT NOT NULL
unit_price      DECIMAL(15,2) NOT NULL
total_price     DECIMAL(15,2) NOT NULL
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

#### quotations
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
quote_number    VARCHAR(50) UNIQUE NOT NULL
customer_id     INT NOT NULL FOREIGN KEY
quote_date      DATE NOT NULL
valid_until     DATE NOT NULL
subtotal        DECIMAL(15,2) NOT NULL
discount_percent DECIMAL(5,2) DEFAULT 0
discount_amount DECIMAL(15,2) DEFAULT 0
tax_amount      DECIMAL(15,2) DEFAULT 0
total_amount    DECIMAL(15,2) NOT NULL
status          ENUM('draft', 'sent', 'accepted', 'rejected', 'expired', 'converted') DEFAULT 'draft'
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### quotation_items
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
quotation_id    INT NOT NULL FOREIGN KEY
product_id      INT NOT NULL FOREIGN KEY
description     TEXT
quantity        INT NOT NULL
unit_price      DECIMAL(15,2) NOT NULL
total_price     DECIMAL(15,2) NOT NULL
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

---

### 6. Financial Management

#### invoices
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
invoice_number  VARCHAR(50) UNIQUE NOT NULL
customer_id     INT NOT NULL FOREIGN KEY
order_id        INT FOREIGN KEY
sale_id         INT FOREIGN KEY
invoice_date    DATE NOT NULL
due_date        DATE NOT NULL
subtotal        DECIMAL(15,2) NOT NULL
discount_amount DECIMAL(15,2) DEFAULT 0
tax_amount      DECIMAL(15,2) DEFAULT 0
total_amount    DECIMAL(15,2) NOT NULL
paid_amount     DECIMAL(15,2) DEFAULT 0
balance         DECIMAL(15,2) DEFAULT 0
status          ENUM('draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled') DEFAULT 'draft'
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(invoice_date)
INDEX(due_date)
INDEX(customer_id)
```

#### invoice_items
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
invoice_id      INT NOT NULL FOREIGN KEY
product_id      INT FOREIGN KEY
description     TEXT NOT NULL
quantity        INT NOT NULL
unit_price      DECIMAL(15,2) NOT NULL
total_price     DECIMAL(15,2) NOT NULL
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

#### payments
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
payment_number  VARCHAR(50) UNIQUE NOT NULL
invoice_id      INT FOREIGN KEY
customer_id     INT FOREIGN KEY
payment_date    DATETIME NOT NULL
amount          DECIMAL(15,2) NOT NULL
payment_method  ENUM('cash', 'bank', 'mobile_money', 'card', 'other') NOT NULL
reference       VARCHAR(100)
status          ENUM('pending', 'successful', 'failed', 'refunded', 'cancelled') DEFAULT 'pending'
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(payment_date)
```

#### expense_categories
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
name            VARCHAR(100) NOT NULL
description     TEXT
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
```

#### expenses
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT NOT NULL FOREIGN KEY
expense_number  VARCHAR(50) UNIQUE NOT NULL
category_id     INT NOT NULL FOREIGN KEY
description     TEXT NOT NULL
amount          DECIMAL(15,2) NOT NULL
expense_date    DATE NOT NULL
payment_method  VARCHAR(50)
receipt         VARCHAR(255)
approval_status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending'
approved_by     INT FOREIGN KEY (users)
approved_at     DATETIME
notes           TEXT
created_by      INT FOREIGN KEY (users)
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(expense_date)
INDEX(category_id)
```

---

### 7. Human Resources

#### departments
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
name            VARCHAR(100) NOT NULL
description     TEXT
head_id         INT FOREIGN KEY (employees)
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### positions
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
title           VARCHAR(100) NOT NULL
department_id   INT FOREIGN KEY
description     TEXT
status          ENUM('active', 'inactive') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### employees
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT NOT NULL FOREIGN KEY
branch_id       INT FOREIGN KEY
user_id         INT FOREIGN KEY
employee_code   VARCHAR(50) UNIQUE NOT NULL
full_name       VARCHAR(100) NOT NULL
email           VARCHAR(100)
phone           VARCHAR(20)
department_id   INT FOREIGN KEY
position_id     INT FOREIGN KEY
employment_date DATE NOT NULL
employment_type ENUM('full_time', 'part_time', 'contract', 'intern') DEFAULT 'full_time'
salary          DECIMAL(15,2)
status          ENUM('active', 'on_leave', 'suspended', 'terminated') DEFAULT 'active'
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
```

#### attendance
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
employee_id     INT NOT NULL FOREIGN KEY
date            DATE NOT NULL
check_in        TIME
check_out       TIME
status          ENUM('present', 'absent', 'late', 'half_day', 'leave') NOT NULL
notes           TEXT
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

UNIQUE(employee_id, date)
INDEX(date)
```

#### leave_requests
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
employee_id     INT NOT NULL FOREIGN KEY
leave_type      ENUM('annual', 'sick', 'casual', 'unpaid', 'other') NOT NULL
start_date      DATE NOT NULL
end_date        DATE NOT NULL
days            INT NOT NULL
reason          TEXT NOT NULL
status          ENUM('pending', 'approved', 'rejected') DEFAULT 'pending'
approved_by     INT FOREIGN KEY (users)
approved_at     DATETIME
notes           TEXT
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

INDEX(employee_id)
INDEX(start_date)
```

---

### 8. Notifications & System

#### notifications
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
user_id         INT FOREIGN KEY
type            VARCHAR(50) NOT NULL
title           VARCHAR(200) NOT NULL
message         TEXT NOT NULL
data            JSON
is_read         BOOLEAN DEFAULT FALSE
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

INDEX(user_id, is_read)
INDEX(created_at)
```

#### audit_logs
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
user_id         INT FOREIGN KEY
business_id     INT FOREIGN KEY
module          VARCHAR(50) NOT NULL
action          VARCHAR(50) NOT NULL
resource_type   VARCHAR(50)
resource_id     INT
old_values      JSON
new_values      JSON
ip_address      VARCHAR(45)
user_agent      TEXT
created_at      DATETIME DEFAULT CURRENT_TIMESTAMP

INDEX(user_id)
INDEX(business_id)
INDEX(module)
INDEX(created_at)
```

#### system_settings
```sql
id              INT PRIMARY KEY AUTO_INCREMENT
business_id     INT FOREIGN KEY
key             VARCHAR(100) NOT NULL
value           TEXT
type            VARCHAR(50) DEFAULT 'string'
description     TEXT
updated_by      INT FOREIGN KEY (users)
updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP

UNIQUE(business_id, key)
```

---

## Indexes Summary

Key indexes for performance:
- Foreign keys (automatic indexes)
- Date fields used in filtering (sale_date, invoice_date, expense_date, etc.)
- Status fields used in queries
- Unique constraints (codes, emails, etc.)
- Composite indexes for common query patterns

## Data Integrity Rules

1. All foreign keys have ON DELETE RESTRICT or CASCADE based on business rules
2. Soft delete for critical records (sales, invoices, customers)
3. Timestamps on all tables
4. Status fields for record lifecycle management
5. Unique constraints for business identifiers

---

This schema provides a comprehensive foundation for the BMOS system with proper relationships, constraints, and indexes for optimal performance.
