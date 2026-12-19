import api from './api';
import type { ApiResponse, Invoice } from '../types';

export interface OverdueInvoice extends Invoice {
  daysOverdue: number;
}

interface InvoicesResponse {
  data: Invoice[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    totalPages?: number;
  };
}

export const invoiceService = {
  async getAll(page = 1, limit = 10, status?: string, search?: string): Promise<InvoicesResponse> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });

    if (status && status !== 'all') params.set('status', status);
    if (search) params.set('search', search);

    const response = await api.get<ApiResponse<Invoice[]>>(`/invoices?${params}`);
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

  async getOverdue(): Promise<OverdueInvoice[]> {
    const response = await api.get<ApiResponse<OverdueInvoice[]>>('/invoices/overdue');
    return Array.isArray(response.data.data) ? response.data.data : [];
  },

  async getById(id: number): Promise<Invoice> {
    const response = await api.get<ApiResponse<Invoice>>(`/invoices/${id}`);
    return response.data.data;
  },

  async create(data: Partial<Invoice> & {
    businessId: number;
    branchId: number;
    customerId: number;
    invoiceDate?: string;
    dueDate: string;
    items: Array<{
      productId?: number | null;
      description: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }>;
    discountAmount?: number;
    taxAmount?: number;
    notes?: string | null;
  }): Promise<Invoice> {
    const response = await api.post<ApiResponse<Invoice>>('/invoices', data);
    return response.data.data;
  },

  async update(id: number, data: Partial<Pick<Invoice, 'dueDate' | 'discountAmount' | 'taxAmount' | 'status' | 'notes'>>): Promise<Invoice> {
    const response = await api.put<ApiResponse<Invoice>>(`/invoices/${id}`, data);
    return response.data.data;
  },

  async send(id: number): Promise<Invoice> {
    const response = await api.post<ApiResponse<Invoice>>(`/invoices/${id}/send`);
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/invoices/${id}`);
  },
};
