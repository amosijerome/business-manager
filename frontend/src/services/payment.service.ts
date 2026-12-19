import api from './api';
import type { ApiResponse } from '../types';

export type PaymentRecord = {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  amount: number | string;
  paymentMethod: string;
  status: 'pending' | 'successful' | 'failed' | 'cancelled';
  reference?: string | null;
  notes?: string | null;
  customer?: { id: number; fullName?: string; companyName?: string } | null;
  invoice?: { id: number; invoiceNumber?: string } | null;
};

export const paymentService = {
  async getAll(page = 1, limit = 10, status?: string, method?: string): Promise<{ data: PaymentRecord[]; pagination: { total: number; page: number; limit: number; pages: number; totalPages?: number } }> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });

    if (status && status !== 'all') params.set('status', status);
    if (method && method !== 'all') params.set('paymentMethod', method);

    const response = await api.get<ApiResponse<PaymentRecord[]>>(`/payments?${params}`);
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

  async getById(id: number): Promise<PaymentRecord> {
    const response = await api.get<ApiResponse<PaymentRecord>>(`/payments/${id}`);
    return response.data.data;
  },

  async create(data: {
    businessId: number;
    branchId: number;
    invoiceId?: number | null;
    customerId?: number | null;
    paymentDate?: string;
    amount: number;
    paymentMethod: string;
    reference?: string | null;
    notes?: string | null;
  }): Promise<PaymentRecord> {
    const response = await api.post<ApiResponse<PaymentRecord>>('/payments', data);
    return response.data.data;
  },
};
