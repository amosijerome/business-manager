import api from './api';
import type { ApiResponse, Notification } from '../types';

interface NotificationListResponse {
  data: Notification[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

export const notificationService = {
  async getAll(page = 1, limit = 20, filters?: { isRead?: boolean; type?: string }): Promise<NotificationListResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });

    if (filters?.isRead !== undefined) params.set('isRead', String(filters.isRead));
    if (filters?.type) params.set('type', filters.type);

    const response = await api.get<ApiResponse<Notification[]>>(`/notifications?${params}`);
    return {
      data: Array.isArray(response.data.data) ? response.data.data : [],
      pagination: response.data.pagination || response.data.meta?.pagination,
    };
  },

  async getUnreadCount(): Promise<number> {
    const response = await api.get<ApiResponse<{ count: number }>>('/notifications/unread-count');
    return response.data.data.count;
  },

  async markAsRead(id: number): Promise<Notification> {
    const response = await api.put<ApiResponse<Notification>>(`/notifications/${id}/read`);
    return response.data.data;
  },

  async markAllAsRead(): Promise<{ count: number }> {
    const response = await api.post<ApiResponse<{ count: number }>>('/notifications/read-all', {});
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/notifications/${id}`);
  },
};
