import api, { invalidateAnalyticsCache } from './api';
import type { ApiResponse, Expense, ExpenseCategory } from '../types';

export type ExpenseRecord = Expense;

export interface ExpenseSummary {
  totalCount: number;
  totalAmount: number;
  approvedAmount: number;
  pendingAmount: number;
  rejectedAmount: number;
}

export const expenseService = {
  async getCategories(businessId: number): Promise<ExpenseCategory[]> {
    const response = await api.get<ApiResponse<ExpenseCategory[]>>(`/expenses/categories?businessId=${businessId}`);
    return response.data.data ?? [];
  },

  async getAll(page = 1, limit = 10, approvalStatus?: string, categoryId?: number, search?: string): Promise<{ data: ExpenseRecord[]; pagination: { total: number; page: number; limit: number; pages: number; totalPages?: number }; summary: ExpenseSummary }> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
    });

    if (approvalStatus && approvalStatus !== 'all') params.set('approvalStatus', approvalStatus);
    if (categoryId) params.set('categoryId', categoryId.toString());
    if (search?.trim()) params.set('search', search.trim());

    const response = await api.get<ApiResponse<ExpenseRecord[]> & { summary: ExpenseSummary }>(`/expenses?${params}`);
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
      summary: response.data.summary,
      pagination: {
        total: pagination.total ?? 0,
        page: pagination.page ?? page,
        limit: pagination.limit ?? limit,
        pages: pagination.pages ?? pagination.totalPages ?? 1,
        totalPages: pagination.totalPages ?? pagination.pages ?? 1,
      },
    };
  },

  async getById(id: number): Promise<ExpenseRecord> {
    const response = await api.get<ApiResponse<ExpenseRecord>>(`/expenses/${id}`);
    return response.data.data;
  },

  async create(data: {
    businessId: number;
    branchId: number;
    categoryId: number;
    description: string;
    amount: number;
    expenseDate?: string;
    paymentMethod?: string | null;
    receipt?: string | null;
    notes?: string | null;
  }): Promise<ExpenseRecord> {
    const response = await api.post<ApiResponse<ExpenseRecord>>('/expenses', data);
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async update(id: number, data: Partial<{
    categoryId: number;
    description: string;
    amount: number;
    expenseDate: string;
    paymentMethod: string | null;
    receipt: string | null;
    notes: string | null;
  }>): Promise<ExpenseRecord> {
    const response = await api.put<ApiResponse<ExpenseRecord>>(`/expenses/${id}`, data);
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async approve(id: number, notes?: string): Promise<ExpenseRecord> {
    const response = await api.post<ApiResponse<ExpenseRecord>>(`/expenses/${id}/approve`, { notes });
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async reject(id: number, reason: string): Promise<ExpenseRecord> {
    const response = await api.post<ApiResponse<ExpenseRecord>>(`/expenses/${id}/reject`, { reason });
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/expenses/${id}`);
    invalidateAnalyticsCache();
  },
};
