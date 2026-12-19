import api, { clearApiCache, getCached } from './api';
import type { ApiResponse } from '../types';

export interface SaleItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface SaleRecord {
  id: number;
  saleNumber: string;
  saleDate: string;
  subtotal: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  balance: number | string;
  status: 'completed' | 'cancelled' | 'returned';
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  paymentMethod?: string | null;
  customer?: { id: number; fullName: string } | null;
  _count?: { items: number };
}

export interface SaleProduct {
  id: number;
  productCode: string;
  name: string;
  sellingPrice: number;
  unit: string;
  quantity: number;
}

export interface SaleBranch {
  id: number;
  name: string;
  code: string;
}

export interface SaleCatalog {
  currency: string;
  branches: SaleBranch[];
  products: SaleProduct[];
}

export interface CreateSaleData {
  branchId: number;
  customerId?: number;
  items: SaleItem[];
  discountPercent?: number;
  discountAmount?: number;
  taxAmount?: number;
  paymentMethod: string;
  paidAmount: number;
  notes?: string;
}

export const saleService = {
  async getAll(page = 1, limit = 20, search?: string, status?: string): Promise<{ data: SaleRecord[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    const key = `/sales:${page}:${limit}:${search ?? 'all'}:${status ?? 'all'}`;
    return getCached(key, async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.set('search', search);
      if (status && status !== 'all') params.set('status', status);
      const response = await api.get<ApiResponse<SaleRecord[]>>(`/sales?${params}`);
      const pagination = response.data.pagination || response.data.meta?.pagination;
      return {
        data: response.data.data,
        pagination: {
          total: pagination?.total ?? response.data.data.length,
          page: pagination?.page ?? page,
          limit: pagination?.limit ?? limit,
          totalPages: pagination?.totalPages ?? pagination?.pages ?? 1,
        },
      };
    });
  },

  async getCatalog(branchId?: number): Promise<SaleCatalog> {
    const params = branchId ? `?branchId=${branchId}` : '';
    const response = await api.get<ApiResponse<SaleCatalog>>(`/sales/catalog${params}`);
    return response.data.data;
  },

  async create(data: CreateSaleData): Promise<SaleRecord> {
    const response = await api.post<ApiResponse<SaleRecord>>('/sales', data);
    clearApiCache('/sales');
    clearApiCache('/dashboard');
    clearApiCache('/reports/risk-assessment');
    clearApiCache('/analytics');
    return response.data.data;
  },
  async getById(id: number): Promise<SaleRecord> {
    const response = await api.get<ApiResponse<SaleRecord>>(`/sales/${id}`);
    return response.data.data;
  },
};
