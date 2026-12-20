import api, { invalidateAnalyticsCache } from './api';
import type { ApiResponse, PurchaseOrder } from '../types';

interface PurchaseOrdersResult {
  data: PurchaseOrder[];
  currency?: string;
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

type PurchaseOrderUpdate = Partial<
  Pick<PurchaseOrder, 'supplierId' | 'orderDate' | 'expectedDate' | 'transportCost' | 'notes' | 'status' | 'items'>
>;

export const purchaseService = {
  async getAll(page = 1, limit = 10, status?: string, search?: string): Promise<PurchaseOrdersResult> {
    const params = new URLSearchParams({
      page: page.toString(),
      limit: limit.toString(),
      ...(status && status !== 'all' && { status }),
      ...(search && search.trim() && { search: search.trim() }),
    });

    const response = await api.get<ApiResponse<PurchaseOrder[] | {
      data: PurchaseOrder[];
      pagination?: PurchaseOrdersResult['pagination'];
      currency?: string;
    }>>(`/purchases?${params}`);
    const payload = response.data.data;

    return {
      data: Array.isArray(payload) ? payload : payload.data,
      currency: Array.isArray(payload) ? undefined : payload.currency,
      pagination:
        response.data.pagination ||
        (!Array.isArray(payload) ? payload.pagination : undefined) ||
        response.data.meta?.pagination ||
        { total: 0, page: 1, limit: 10, pages: 1 },
    };
  },

  async getById(id: number): Promise<PurchaseOrder> {
    const response = await api.get<ApiResponse<PurchaseOrder>>(`/purchases/${id}`);
    return response.data.data;
  },

  async create(data: {
    supplierId: number;
    orderDate?: string;
    expectedDate?: string;
    transportCost?: number;
    notes?: string;
    items: Array<{ productId: number; quantity: number; unitPrice: number }>;
  }): Promise<PurchaseOrder> {
    const response = await api.post<ApiResponse<PurchaseOrder>>('/purchases', data);
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async update(id: number, data: PurchaseOrderUpdate): Promise<PurchaseOrder> {
    const response = await api.put<ApiResponse<PurchaseOrder>>(`/purchases/${id}`, data);
    return response.data.data;
  },

  async send(id: number): Promise<PurchaseOrder> {
    const response = await api.post<ApiResponse<PurchaseOrder>>(`/purchases/${id}/send`);
    return response.data.data;
  },

  async approve(id: number): Promise<PurchaseOrder> {
    return this.send(id);
  },

  async receive(id: number, items: Array<{ itemId: number; receivedQty: number }>): Promise<PurchaseOrder> {
    const response = await api.post<ApiResponse<PurchaseOrder>>(`/purchases/${id}/receive`, { items });
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async cancel(id: number, reason?: string): Promise<PurchaseOrder> {
    const response = await api.post<ApiResponse<PurchaseOrder>>(`/purchases/${id}/cancel`, { reason: reason ?? '' });
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/purchases/${id}`);
  },
};
