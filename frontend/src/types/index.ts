// User & Auth Types
export interface User {
  id: number;
  businessId: number;
  branchId?: number;
  currency?: string;
  username: string;
  email: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  status: 'active' | 'inactive' | 'suspended';
  roles?: Role[];
  permissions?: string[];
}

export type AuthUser = User & { permissions: string[] };

export interface Role {
  id: number;
  name: string;
  description?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface BusinessSubscriptionStatus {
  enabled: boolean;
  amount: number;
  currency: string;
  billingDay: number;
  mpesaNumber: string;
  mpesaName: string;
  lastPaidAt: string | null;
  nextDueDate: string | null;
  isActive: boolean;
  trialTransactionUsed?: boolean;
  trialTransactionAvailable?: boolean;
  paymentStatus?: 'active' | 'expired' | 'pending';
  paymentReference?: string | null;
  status: 'active' | 'trial' | 'expired' | 'pending';
  message: string;
}

export interface AuthResponse {
  user: AuthUser;
  subscription?: BusinessSubscriptionStatus;
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  pagination?: PaginationMeta;
  meta?: {
    pagination?: PaginationMeta;
  };
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
  totalPages?: number;
}

export interface Department {
  id: number;
  businessId: number;
  name: string;
  description?: string | null;
  headId?: number | null;
  status?: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    employees?: number;
    positions?: number;
  };
  employees?: Array<{ id: number; fullName: string; employeeCode?: string }>;
  positions?: Array<{ id: number; title: string }>;
}

export interface Position {
  id: number;
  businessId: number;
  title: string;
  departmentId?: number | null;
  description?: string | null;
  status?: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
  department?: { id: number; name: string } | null;
  _count?: {
    employees?: number;
  };
}

export interface Employee {
  id: number;
  businessId: number;
  branchId?: number | null;
  userId?: number | null;
  employeeCode: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  departmentId?: number | null;
  positionId?: number | null;
  employmentDate?: string | null;
  employmentType?: 'full_time' | 'part_time' | 'contract' | 'intern';
  salary?: number | string | null;
  status: 'active' | 'on_leave' | 'suspended' | 'terminated';
  createdAt?: string;
  updatedAt?: string;
  department?: { id: number; name: string } | null;
  position?: { id: number; title: string } | null;
  branch?: { id: number; name: string } | null;
}

// Dashboard Types
export interface DashboardMetrics {
  business: {
    name: string;
    currency: string;
  };
  counts: {
    customers: number;
    suppliers: number;
    products: number;
    employees: number;
    pendingOrders: number;
    overdueInvoices: number;
    lowStockProducts: number;
    pendingExpenses: number;
  };
  sales: {
    today: { amount: number; count: number };
    thisMonth: { amount: number; count: number };
  };
  finances: {
    outstandingInvoiceBalance: number;
    overdueInvoiceBalance: number;
    pendingExpensesAmount: number;
  };
  recentSales: Array<{
    id: number;
    saleNumber: string;
    saleDate: string;
    totalAmount: number;
    status: 'completed' | 'cancelled' | 'returned';
    paymentStatus: 'unpaid' | 'partial' | 'paid';
    customerName: string;
  }>;
  lowStockItems: Array<{
    id: number;
    name: string;
    productCode: string;
    currentStock: number;
    reorderLevel: number;
    unit: string;
  }>;
}

// Customer Types
export interface Customer {
  id: number;
  businessId: number;
  customerCode: string;
  fullName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  category?: string;
  creditLimit: number;
  balance: number;
  status: 'active' | 'inactive';
  userId?: number | null;
  portalPassword?: string;
  portalAccountCreated?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: number;
  businessId: number;
  supplierCode: string;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  balance: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItem {
  id?: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  totalPrice?: number;
  receivedQty?: number;
  product?: Product | null;
}

export interface PurchaseOrder {
  id: number;
  businessId: number;
  branchId: number;
  poNumber: string;
  supplierId: number;
  supplier?: Supplier | null;
  orderDate?: string;
  expectedDate?: string | null;
  totalAmount: number;
  transportCost?: number;
  status: 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';
  notes?: string | null;
  items: PurchaseOrderItem[];
  createdAt?: string;
  updatedAt?: string;
  user?: { id: number; fullName: string; email: string } | null;
}

// Product Types
export interface Product {
  id: number;
  businessId: number;
  categoryId?: number | null;
  productCode: string;
  name: string;
  sku?: string;
  barcode?: string;
  description?: string;
  costPrice: number;
  sellingPrice: number;
  taxRate: number;
  reorderLevel: number;
  currentStock: number;
  unit: string;
  supplierId?: number | null;
  image?: string | null;
  category?: { id: number; name: string } | null;
  status: 'active' | 'inactive' | 'discontinued';
  createdAt: string;
  updatedAt: string;
}

// Invoice Types
export interface Invoice {
  id: number;
  businessId: number;
  branchId?: number;
  invoiceNumber: string;
  customerId: number;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';
  notes?: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationItem {
  id: number;
  businessId: number;
  quotationId: number;
  productId: number;
  description?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  createdAt: string;
  product?: Product | null;
}

export interface Quotation {
  id: number;
  businessId: number;
  branchId: number;
  quoteNumber: string;
  customerId: number;
  quoteDate: string;
  validUntil: string;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
  notes?: string | null;
  createdBy?: number;
  customer?: Customer;
  items?: QuotationItem[];
  createdAt: string;
  updatedAt: string;
}

// Notification Types
export interface ExpenseCategory {
  id: number;
  businessId: number;
  name: string;
  description?: string | null;
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface Expense {
  id: number;
  businessId: number;
  branchId: number;
  categoryId: number;
  category?: ExpenseCategory | null;
  description: string;
  amount: number;
  expenseDate: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  paymentMethod?: string | null;
  receipt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: number; email: string } | null;
  approver?: { id: number; email: string } | null;
}

export interface Notification {
  id: number;
  userId?: number;
  type: string;
  title: string;
  message: string;
  data?: unknown;
  isRead: boolean;
  createdAt: string;
}

// Inventory Alert Types
export interface InventoryAlert {
  id: number;
  businessId: number;
  branchId?: number | null;
  productId?: number | null;
  alertType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  isResolved: boolean;
  resolvedAt?: string | null;
  resolvedBy?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInventoryAlertInput {
  productId?: number | null;
  branchId?: number | null;
  alertType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
}
