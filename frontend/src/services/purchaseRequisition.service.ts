import api from './api';
import type { ApiResponse, Product, Supplier } from '../types';

export type RequisitionStatus = 'pending' | 'approved' | 'rejected' | 'converted';

export interface PurchaseRequisition {
  id: number;
  requisitionNumber: string;
  status: RequisitionStatus;
  requiredDate?: string | null;
  notes?: string | null;
  createdAt: string;
  user?: { id: number; fullName: string; email: string } | null;
  approver?: { id: number; fullName: string; email: string } | null;
  items: Array<{ id: number; productId: number; quantity: number; notes?: string | null; product?: Product | null }>;
}

export interface SupplierQuote {
  id: number;
  quoteNumber: string;
  totalAmount: number | string;
  validUntil?: string | null;
  notes?: string | null;
  rank: number;
  supplier: Pick<Supplier, 'id' | 'name' | 'email'>;
  items: Array<{ productId: number; quantity: number; unitPrice: number | string; totalPrice: number | string; product?: Pick<Product, 'id' | 'name' | 'sku'> | null }>;
}

interface RequisitionListResult {
  data: PurchaseRequisition[];
  pagination: { total: number; page: number; limit: number; pages: number };
}

export const purchaseRequisitionService = {
  async getAll(page = 1, limit = 100, status?: RequisitionStatus, search?: string): Promise<RequisitionListResult> {
    const response = await api.get<ApiResponse<PurchaseRequisition[]>>('/purchases/requisitions', {
      params: { page, limit, ...(status ? { status } : {}), ...(search?.trim() ? { search: search.trim() } : {}) },
    });
    return {
      data: Array.isArray(response.data.data) ? response.data.data : [],
      pagination: response.data.pagination ?? { total: 0, page, limit, pages: 1 },
    };
  },

  async create(data: {
    requiredDate?: string;
    notes?: string;
    items: Array<{ productId: number; quantity: number; notes?: string }>;
  }): Promise<PurchaseRequisition> {
    const response = await api.post<ApiResponse<PurchaseRequisition>>('/purchases/requisitions', data);
    return response.data.data;
  },

  async approve(id: number, notes?: string): Promise<PurchaseRequisition> {
    const response = await api.post<ApiResponse<PurchaseRequisition>>(`/purchases/requisitions/${id}/approve`, { notes });
    return response.data.data;
  },

  async reject(id: number, reason: string): Promise<PurchaseRequisition> {
    const response = await api.post<ApiResponse<PurchaseRequisition>>(`/purchases/requisitions/${id}/reject`, { reason });
    return response.data.data;
  },

  async createQuote(id: number, data: {
    supplierId: number;
    validUntil?: string;
    notes?: string;
    items: Array<{ productId: number; quantity: number; unitPrice: number }>;
  }): Promise<SupplierQuote> {
    const response = await api.post<ApiResponse<SupplierQuote>>(`/purchases/requisitions/${id}/quotes`, data);
    return response.data.data;
  },

  async compareQuotes(id: number): Promise<{ rankings: SupplierQuote[]; bestQuote: SupplierQuote | null }> {
    const response = await api.get<ApiResponse<{ rankings: SupplierQuote[]; bestQuote: SupplierQuote | null }>>(`/purchases/requisitions/${id}/quotes/compare`);
    return response.data.data;
  },
};
