import api from './api';
import type { ApiResponse, BusinessSubscriptionStatus } from '../types';

export interface PendingSubscriptionPayment {
  business: { id: number; name: string; email: string | null; phone: string | null };
  reference: string;
  submittedAt: string;
}

export interface SettingItem {
  key: string;
  value: string;
  type: string;
  description?: string;
  updatedAt?: string;
}

export const settingsService = {
  async getAll(): Promise<Record<string, SettingItem[]>> {
    const response = await api.get<ApiResponse<Record<string, SettingItem[]>>>('/settings');
    return response.data.data;
  },

  async getCategories(): Promise<string[]> {
    const response = await api.get<ApiResponse<string[]>>('/settings/categories');
    return response.data.data;
  },

  async getSchema(): Promise<Record<string, { key: string; value: string; type: string; description?: string }>> {
    const response = await api.get<ApiResponse<Record<string, { key: string; value: string; type: string; description?: string }>>>('/settings/schema');
    return response.data.data;
  },

  async getByKey(key: string): Promise<SettingItem> {
    const response = await api.get<ApiResponse<SettingItem>>(`/settings/${key}`);
    return response.data.data;
  },

  async updateByKey(key: string, value: string): Promise<SettingItem> {
    const response = await api.put<ApiResponse<SettingItem>>(`/settings/${key}`, { value });
    return response.data.data;
  },

  async bulkUpdate(settings: Array<{ key: string; value: string }>): Promise<{ updated: number; failed: number; errors: Array<{ key: string; error: string }> }> {
    const response = await api.post<ApiResponse<{ updated: number; failed: number; errors: Array<{ key: string; error: string }> }>>('/settings/bulk', { settings });
    return response.data.data;
  },

  async submitSubscriptionPayment(reference: string): Promise<void> {
    await api.post('/settings/subscription/payments', { reference });
  },

  async getSubscriptionStatus(): Promise<BusinessSubscriptionStatus> {
    const response = await api.get<ApiResponse<BusinessSubscriptionStatus>>('/settings/subscription/status');
    return response.data.data;
  },

  async getPendingSubscriptionPayments(): Promise<PendingSubscriptionPayment[]> {
    const response = await api.get<ApiResponse<PendingSubscriptionPayment[]>>('/settings/subscription/payments/pending');
    return response.data.data;
  },

  async verifySubscriptionPayment(businessId: number, reference: string, approved: boolean): Promise<void> {
    await api.post(`/settings/subscription/businesses/${businessId}/payments/verify`, { reference, approved });
  },

  async reset(category?: string): Promise<{ message: string; count: number }> {
    const url = category ? `/settings/reset?category=${encodeURIComponent(category)}` : '/settings/reset';
    const response = await api.post<ApiResponse<{ message: string; count: number }>>(url);
    return response.data.data;
  },
};
