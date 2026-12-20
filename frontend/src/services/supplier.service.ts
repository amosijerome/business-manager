import api, { invalidateAnalyticsCache } from './api';
import type { ApiResponse, Supplier } from '../types';

interface SuppliersResponse {
  data: Supplier[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

export const supplierService = {
  async getAll(page = 1, limit = 10, search?: string, status?: string): Promise<SuppliersResponse> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
      ...(search && search.trim() && { search: search.trim() }),
      ...(status && status !== 'all' && { status }),
    });

    const response = await api.get<ApiResponse<Supplier[] | { data: Supplier[]; pagination?: SuppliersResponse['pagination'] }>>(`/suppliers?${params}`);
    const payload = response.data.data;

    return {
      data: Array.isArray(payload) ? payload : payload.data,
      pagination:
        response.data.pagination ||
        (!Array.isArray(payload) ? payload.pagination : undefined) ||
        response.data.meta?.pagination ||
        { total: 0, page: 1, limit: 10, pages: 1 },
    };
  },

  async getById(id: number): Promise<Supplier> {
    const response = await api.get<ApiResponse<Supplier>>(`/suppliers/${id}`);
    return response.data.data;
  },

  async create(data: Partial<Supplier>): Promise<Supplier> {
    const response = await api.post<ApiResponse<Supplier>>('/suppliers', data);
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async update(id: number, data: Partial<Supplier>): Promise<Supplier> {
    const response = await api.put<ApiResponse<Supplier>>(`/suppliers/${id}`, data);
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/suppliers/${id}`);
    invalidateAnalyticsCache();
  },
};
