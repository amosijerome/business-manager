import api from './api';
import type { LoginCredentials, AuthResponse, ApiResponse, User } from '../types';

export const authService = {
  async requestPasswordReset(email: string): Promise<void> {
    await api.post<ApiResponse<null>>('/auth/forgot-password', { email });
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await api.post<ApiResponse<null>>('/auth/reset-password', { token, password });
  },

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/login', credentials, { timeout: 15000 });
    return response.data.data;
  },

  async registerCustomer(data: {
    businessId: number;
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    address?: string;
  }): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/storefront/register', data);
    return response.data.data;
  },

  async registerBusinessOwner(data: {
    businessName: string;
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    city?: string;
  }): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/storefront/register-business', data);
    return response.data.data;
  },

  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      localStorage.removeItem('subscription');
    }
  },

  async getCurrentUser(): Promise<User> {
    const response = await api.get<ApiResponse<User>>('/auth/me');
    return response.data.data;
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/change-password', { oldPassword, newPassword });
  },
};
