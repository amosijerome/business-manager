import api from './api';
import type { ApiResponse, Quotation } from '../types';

interface QuotationsResponse {
  data: Quotation[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    totalPages?: number;
  };
}

interface QuotationConversionResult {
  id: number;
  orderNumber: string;
  customerId: number;
  totalAmount: number | string;
  orderStatus: string;
  paymentStatus: string;
}

export const quotationService = {
  async getAll(page = 1, limit = 10, status?: string, search?: string): Promise<QuotationsResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status && status !== 'all') params.set('status', status);
    if (search) params.set('search', search);

    const response = await api.get<ApiResponse<Quotation[]>>(`/quotations?${params}`);
    const payload = response.data.data;
    const pagination = response.data.pagination || response.data.meta?.pagination || {
      total: Array.isArray(payload) ? payload.length : 0,
      page,
      limit,
      pages: 1,
      totalPages: 1,
    };

    return {
      data: Array.isArray(payload) ? payload : [],
      pagination: {
        total: pagination.total ?? 0,
        page: pagination.page ?? page,
        limit: pagination.limit ?? limit,
        pages: pagination.pages ?? pagination.totalPages ?? 1,
        totalPages: pagination.totalPages ?? pagination.pages ?? 1,
      },
    };
  },

  async getById(id: number): Promise<Quotation> {
    const response = await api.get<ApiResponse<Quotation>>(`/quotations/${id}`);
    return response.data.data;
  },

  async create(data: {
    businessId: number;
    branchId: number;
    customerId: number;
    quoteDate: string;
    validUntil: string;
    items: Array<{ productId: number; description?: string | null; quantity: number; unitPrice: number; totalPrice: number }>;
    discountPercent?: number;
    discountAmount?: number;
    taxAmount?: number;
    notes?: string | null;
  }): Promise<Quotation> {
    const response = await api.post<ApiResponse<Quotation>>('/quotations', data);
    return response.data.data;
  },

  async update(id: number, data: Partial<Pick<Quotation, 'validUntil' | 'discountAmount' | 'taxAmount' | 'status' | 'notes'>>): Promise<Quotation> {
    const response = await api.put<ApiResponse<Quotation>>(`/quotations/${id}`, data);
    return response.data.data;
  },

  async send(id: number): Promise<Quotation> {
    const response = await api.post<ApiResponse<Quotation>>(`/quotations/${id}/send`);
    return response.data.data;
  },

  async accept(id: number): Promise<Quotation> {
    const response = await api.post<ApiResponse<Quotation>>(`/quotations/${id}/accept`);
    return response.data.data;
  },

  async reject(id: number, reason: string): Promise<{ message: string }> {
    const response = await api.post<ApiResponse<{ message: string }>>(`/quotations/${id}/reject`, { reason });
    return response.data.data;
  },

  async convertToOrder(id: number, expectedDate?: string | null): Promise<QuotationConversionResult> {
    const response = await api.post<ApiResponse<QuotationConversionResult>>(`/quotations/${id}/convert`, { expectedDate: expectedDate || null });
    return response.data.data;
  },
};
