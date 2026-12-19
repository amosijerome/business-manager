export const PLATFORM_PERMISSIONS = [
  { key: 'dashboard.view', description: 'View platform overview and performance' },
  { key: 'usage.view', description: 'View aggregated platform usage metrics' },
  { key: 'performance.view', description: 'Monitor API runtime and database response' },
  { key: 'businesses.manage', description: 'Register, update, activate, and deactivate businesses' },
  { key: 'modules.manage', description: 'Configure platform modules' },
  { key: 'plans.manage', description: 'Create and manage subscription plans' },
  { key: 'permissions.manage', description: 'Manage platform-wide permissions' },
  { key: 'subscriptions.manage', description: 'Manage business payment subscriptions' },
  { key: 'audit.view', description: 'View platform-wide audit logs' },
  { key: 'settings.manage', description: 'Manage platform-wide configuration' },
  { key: 'integrations.manage', description: 'Manage platform integrations' },
  { key: 'security.manage', description: 'Monitor and manage security incidents' },
  { key: 'platform_admins.manage', description: 'Create platform administrators and assign permissions' },
] as const

export const PLATFORM_MODULES = [
  { key: 'dashboard', name: 'Dashboard', description: 'Business overview and analytics' },
  { key: 'customers', name: 'Customers', description: 'Customer profiles and relationship management' },
  { key: 'products', name: 'Products', description: 'Product catalog and pricing' },
  { key: 'inventory', name: 'Inventory', description: 'Stock balances, adjustments, and counts' },
  { key: 'sales', name: 'Sales', description: 'Sales, orders, and quotations' },
  { key: 'purchases', name: 'Purchases', description: 'Purchase orders and suppliers' },
  { key: 'finance', name: 'Finance', description: 'Payments, expenses, and accounting' },
  { key: 'hr', name: 'Human Resources', description: 'Employees, attendance, and leave' },
  { key: 'reports', name: 'Reports', description: 'Business reports and exports' },
  { key: 'storefront', name: 'Online Store', description: 'Customer storefront and online orders' },
] as const
