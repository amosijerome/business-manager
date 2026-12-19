import api, { clearApiCache, getCached } from './api';
import type { ApiResponse, Customer } from '../types';

interface CustomersResponse {
  data: Customer[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

export const customerService = {
  async getAll(page = 1, limit = 10, search?: string): Promise<CustomersResponse> {
    return getCached(`/customers:${page}:${limit}:${search ?? 'all'}`, async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        ...(search && { search }),
      });
      const response = await api.get<ApiResponse<Customer[] | { data: Customer[]; pagination?: CustomersResponse['pagination'] }>>(`/customers?${params}`);
      const payload = response.data.data;
      return {
        data: Array.isArray(payload) ? payload : payload.data,
        pagination: response.data.pagination || (!Array.isArray(payload) ? payload.pagination : undefined) ||
          response.data.meta?.pagination || { total: 0, page: 1, limit: 10, pages: 1 },
      };
    });
  },

  async getById(id: number): Promise<Customer> {
    const response = await api.get<ApiResponse<Customer>>(`/customers/${id}`);
    return response.data.data;
  },

  async create(data: Partial<Customer>): Promise<Customer> {
    const response = await api.post<ApiResponse<Customer>>('/customers', data);
    clearApiCache('/customers');
    return response.data.data;
  },

  async update(id: number, data: Partial<Customer>): Promise<Customer> {
    const response = await api.put<ApiResponse<Customer>>(`/customers/${id}`, data);
    clearApiCache('/customers');
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/customers/${id}`);
    clearApiCache('/customers');
  },
};
