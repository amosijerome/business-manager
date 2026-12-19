import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Starting database seeding...')

  // Create demo business
  const business = await prisma.business.create({
    data: {
      name: 'Demo Business Inc.',
      email: 'business@demo.com',
      phone: '+1234567890',
      address: '123 Business Street',
      city: 'New York',
      country: 'USA',
      currency: 'USD',
      timezone: 'America/New_York',
      status: 'active',
    },
  })
  console.log('✅ Created demo business')

  // Create main branch
  const branch = await prisma.branch.create({
    data: {
      businessId: business.id,
      name: 'Main Branch',
      code: 'MAIN-001',
      location: '123 Business Street, New York',
      phone: '+1234567890',
      status: 'active',
    },
  })
  console.log('✅ Created main branch')

  // Create roles
  const roles = await Promise.all([
    prisma.role.create({
      data: {
        name: 'super_admin',
        description: 'Super Administrator with full system access',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'business_owner',
        description: 'Business Owner with complete business management access',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'business_manager',
        description: 'Business Manager for daily operations',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'accountant',
        description: 'Accountant for financial management',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'sales_officer',
        description: 'Sales Officer for sales and customer management',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'inventory_officer',
        description: 'Inventory Officer for stock management',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'hr_officer',
        description: 'HR Officer for employee management',
        isSystem: true,
      },
    }),
    prisma.role.create({
      data: {
        name: 'employee',
        description: 'Regular employee with limited access',
        isSystem: true,
      },
    }),
  ])
  console.log('✅ Created 8 system roles')

  // Create permissions
  const permissionModules = [
    { module: 'users', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'roles', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'business', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'branches', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'customers', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'suppliers', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'products', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'categories', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'inventory', actions: ['view', 'update', 'adjust', 'transfer'] },
    { module: 'purchase', actions: ['view', 'create', 'read', 'update', 'delete', 'send', 'receive', 'cancel', 'approve'] },
    { module: 'sales', actions: ['view', 'create', 'update', 'delete', 'approve'] },
    { module: 'orders', actions: ['view', 'create', 'update', 'delete', 'approve'] },
    { module: 'quotations', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'invoices', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'payments', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'expenses', actions: ['view', 'create', 'update', 'delete', 'approve', 'manage'] },
    { module: 'financial', actions: ['view', 'manage', 'approve'] },
    { module: 'hr', actions: ['view', 'manage', 'attendance', 'leave', 'approve'] },
    { module: 'employees', actions: ['view', 'create', 'update', 'delete'] },
    { module: 'attendance', actions: ['view', 'create', 'update'] },
    { module: 'leave', actions: ['view', 'create', 'approve'] },
    { module: 'reports', actions: ['view', 'export'] },
    { module: 'dashboard', actions: ['view'] },
    { module: 'notifications', actions: ['view', 'generate'] },
    { module: 'settings', actions: ['view', 'update', 'reset', 'export', 'import'] },
    { module: 'audit', actions: ['view'] },
    { module: 'cameras', actions: ['view', 'manage'] },
  ]

  const permissions: any[] = []
  for (const { module, actions } of permissionModules) {
    for (const action of actions) {
      const permission = await prisma.permission.create({
        data: {
          module,
          action,
          description: `Permission to ${action} ${module}`,
        },
      })
      permissions.push(permission)
    }
  }
  console.log(`✅ Created ${permissions.length} permissions`)

  // Assign all permissions to super_admin role
  const superAdminRole = roles[0]
  for (const permission of permissions) {
    await prisma.rolePermission.create({
      data: {
        roleId: superAdminRole.id,
        permissionId: permission.id,
      },
    })
  }
  console.log('✅ Assigned all permissions to super_admin role')
  const businessOwnerRole = roles.find(({ name }) => name === 'business_owner')
  const ownerRestrictedPermissions = new Set([
    'business.create',
    'business.view',
    'business.update',
    'business.delete',
    'branches.view',
    'branches.create',
    'branches.update',
    'branches.delete',
    'roles.view',
    'roles.create',
    'roles.update',
    'roles.delete',
    'users.view',
    'users.update',
  ])
  const businessOwnerPermissions = permissions.filter(
    (permission) => !ownerRestrictedPermissions.has(`${permission.module}.${permission.action}`),
  )
  await prisma.rolePermission.createMany({
    data: businessOwnerPermissions.map((permission) => ({
      roleId: businessOwnerRole!.id,
      permissionId: permission.id,
    })),
    skipDuplicates: true,
  })
  console.log('✅ Assigned business permissions to business_owner role')

  const cameraPermissions = permissions.filter(({ module }) => module === 'cameras')
  const cameraManagerRoles = roles.filter(({ name }) => ['business_owner', 'business_manager'].includes(name))
  await prisma.rolePermission.createMany({
    data: cameraManagerRoles.flatMap((role) => cameraPermissions.map((permission) => ({
      roleId: role.id,
      permissionId: permission.id,
    }))),
  })
  console.log('✅ Assigned camera management permissions to business owners and managers')

  // Create demo users
  const hashedPassword = await bcrypt.hash('Password123!', 10)

  const adminUser = await prisma.user.create({
    data: {
      businessId: business.id,
      branchId: branch.id,
      username: 'admin',
      email: 'admin@demo.com',
      passwordHash: hashedPassword,
      fullName: 'System Administrator',
      phone: '+1234567890',
      status: 'active',
    },
  })

  await prisma.userRole.create({
    data: {
      userId: adminUser.id,
      roleId: superAdminRole.id,
    },
  })
  console.log('✅ Created admin user (admin@demo.com / Password123!)')

  const salesUser = await prisma.user.create({
    data: {
      businessId: business.id,
      branchId: branch.id,
      username: 'sales',
      email: 'sales@demo.com',
      passwordHash: hashedPassword,
      fullName: 'Sales Officer',
      phone: '+1234567891',
      status: 'active',
    },
  })

  await prisma.userRole.create({
    data: {
      userId: salesUser.id,
      roleId: roles[4].id, // sales_officer
    },
  })
  console.log('✅ Created sales user (sales@demo.com / Password123!)')

  // Create demo categories
  const categories = await Promise.all([
    prisma.category.create({
      data: {
        businessId: business.id,
        name: 'Electronics',
        description: 'Electronic devices and accessories',
        status: 'active',
      },
    }),
    prisma.category.create({
      data: {
        businessId: business.id,
        name: 'Clothing',
        description: 'Apparel and fashion items',
        status: 'active',
      },
    }),
    prisma.category.create({
      data: {
        businessId: business.id,
        name: 'Food & Beverages',
        description: 'Food and drink products',
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 3 product categories')

  // Create demo suppliers
  const suppliers = await Promise.all([
    prisma.supplier.create({
      data: {
        businessId: business.id,
        supplierCode: 'SUP-001',
        name: 'Tech Supplies Co.',
        contactPerson: 'John Smith',
        email: 'contact@techsupplies.com',
        phone: '+1234567892',
        address: '456 Supplier Ave',
        city: 'Los Angeles',
        country: 'USA',
        status: 'active',
      },
    }),
    prisma.supplier.create({
      data: {
        businessId: business.id,
        supplierCode: 'SUP-002',
        name: 'Fashion Wholesale Ltd.',
        contactPerson: 'Jane Doe',
        email: 'info@fashionwholesale.com',
        phone: '+1234567893',
        address: '789 Fashion Blvd',
        city: 'New York',
        country: 'USA',
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 2 suppliers')

  // Create demo customers
  const customers = await Promise.all([
    prisma.customer.create({
      data: {
        businessId: business.id,
        customerCode: 'CUST-001',
        fullName: 'Alice Johnson',
        companyName: 'Johnson Enterprises',
        email: 'alice@johnson.com',
        phone: '+1234567894',
        address: '321 Customer St',
        city: 'Boston',
        creditLimit: 5000,
        status: 'active',
      },
    }),
    prisma.customer.create({
      data: {
        businessId: business.id,
        customerCode: 'CUST-002',
        fullName: 'Bob Williams',
        email: 'bob@williams.com',
        phone: '+1234567895',
        address: '654 Client Ave',
        city: 'Chicago',
        creditLimit: 3000,
        status: 'active',
      },
    }),
    prisma.customer.create({
      data: {
        businessId: business.id,
        customerCode: 'CUST-003',
        fullName: 'Carol Davis',
        companyName: 'Davis Corp',
        email: 'carol@davis.com',
        phone: '+1234567896',
        address: '987 Buyer Rd',
        city: 'Miami',
        creditLimit: 10000,
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 3 customers')

  // Create demo products
  const products = await Promise.all([
    prisma.product.create({
      data: {
        businessId: business.id,
        categoryId: categories[0].id,
        productCode: 'PROD-001',
        name: 'Laptop Computer',
        sku: 'LAP-001',
        barcode: '1234567890123',
        description: 'High-performance laptop',
        costPrice: 800,
        sellingPrice: 1200,
        taxRate: 10,
        reorderLevel: 5,
        currentStock: 15,
        unit: 'PCS',
        supplierId: suppliers[0].id,
        status: 'active',
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        categoryId: categories[0].id,
        productCode: 'PROD-002',
        name: 'Wireless Mouse',
        sku: 'MOUSE-001',
        barcode: '1234567890124',
        description: 'Ergonomic wireless mouse',
        costPrice: 15,
        sellingPrice: 25,
        taxRate: 10,
        reorderLevel: 20,
        currentStock: 50,
        unit: 'PCS',
        supplierId: suppliers[0].id,
        status: 'active',
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        categoryId: categories[1].id,
        productCode: 'PROD-003',
        name: 'T-Shirt',
        sku: 'TSHIRT-001',
        barcode: '1234567890125',
        description: 'Cotton t-shirt',
        costPrice: 8,
        sellingPrice: 15,
        taxRate: 5,
        reorderLevel: 50,
        currentStock: 100,
        unit: 'PCS',
        supplierId: suppliers[1].id,
        status: 'active',
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        categoryId: categories[1].id,
        productCode: 'PROD-004',
        name: 'Jeans',
        sku: 'JEANS-001',
        barcode: '1234567890126',
        description: 'Blue denim jeans',
        costPrice: 25,
        sellingPrice: 45,
        taxRate: 5,
        reorderLevel: 30,
        currentStock: 60,
        unit: 'PCS',
        supplierId: suppliers[1].id,
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 4 products')

  // Create inventory records
  for (const product of products) {
    await prisma.inventory.create({
      data: {
        businessId: business.id,
        branchId: branch.id,
        productId: product.id,
        quantity: product.currentStock,
      },
    })
  }
  console.log('✅ Created inventory records')

  // Create expense categories
  const expenseCategories = await Promise.all([
    prisma.expenseCategory.create({
      data: {
        businessId: business.id,
        name: 'Rent',
        description: 'Office and facility rent',
        status: 'active',
      },
    }),
    prisma.expenseCategory.create({
      data: {
        businessId: business.id,
        name: 'Utilities',
        description: 'Electricity, water, internet',
        status: 'active',
      },
    }),
    prisma.expenseCategory.create({
      data: {
        businessId: business.id,
        name: 'Salaries',
        description: 'Employee salaries and wages',
        status: 'active',
      },
    }),
    prisma.expenseCategory.create({
      data: {
        businessId: business.id,
        name: 'Marketing',
        description: 'Advertising and promotional expenses',
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 4 expense categories')

  // Create departments
  const departments = await Promise.all([
    prisma.department.create({
      data: {
        businessId: business.id,
        name: 'Sales',
        description: 'Sales and customer service',
        status: 'active',
      },
    }),
    prisma.department.create({
      data: {
        businessId: business.id,
        name: 'Operations',
        description: 'Operations and logistics',
        status: 'active',
      },
    }),
    prisma.department.create({
      data: {
        businessId: business.id,
        name: 'Finance',
        description: 'Finance and accounting',
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 3 departments')

  // Create positions
  const positions = await Promise.all([
    prisma.position.create({
      data: {
        businessId: business.id,
        title: 'Sales Manager',
        departmentId: departments[0].id,
        status: 'active',
      },
    }),
    prisma.position.create({
      data: {
        businessId: business.id,
        title: 'Sales Representative',
        departmentId: departments[0].id,
        status: 'active',
      },
    }),
    prisma.position.create({
      data: {
        businessId: business.id,
        title: 'Accountant',
        departmentId: departments[2].id,
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 3 positions')

  // Create employees
  const employees = await Promise.all([
    prisma.employee.create({
      data: {
        businessId: business.id,
        branchId: branch.id,
        userId: salesUser.id,
        employeeCode: 'EMP-001',
        fullName: 'Sales Officer',
        email: 'sales@demo.com',
        phone: '+1234567891',
        departmentId: departments[0].id,
        positionId: positions[1].id,
        employmentDate: new Date('2024-01-01'),
        employmentType: 'full_time',
        salary: 50000,
        status: 'active',
      },
    }),
  ])
  console.log('✅ Created 1 employee')

  console.log('✅ Database seeding completed successfully!')
  console.log('\n📋 Login Credentials:')
  console.log('  Admin: admin@demo.com / Password123!')
  console.log('  Sales: sales@demo.com / Password123!')
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error('❌ Error during seeding:', e)
    await prisma.$disconnect()
    process.exit(1)
  })
