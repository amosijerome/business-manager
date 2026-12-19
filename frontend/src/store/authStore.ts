import { create } from 'zustand';
import { isAxiosError } from 'axios';
import type { User, BusinessSubscriptionStatus } from '../types';
import { authService } from '../services/auth.service';

interface AuthState {
  user: User | null;
  subscription: BusinessSubscriptionStatus | null;
  isAuthenticated: boolean;
  isInitialized: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<User>;
  registerCustomer: (data: { businessId: number; fullName: string; email: string; password: string; phone?: string; address?: string }) => Promise<User>;
  registerBusinessOwner: (data: { businessName: string; fullName: string; email: string; password: string; phone?: string; city?: string }) => Promise<User>;
  logout: () => Promise<void>;
  clearError: () => void;
  initializeAuth: () => Promise<void>;
  hasActiveSubscription: () => boolean;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  subscription: null,
  isAuthenticated: false,
  isInitialized: false,
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const data = await authService.login({ email, password });
      
      localStorage.setItem('accessToken', data.tokens.accessToken);
      localStorage.setItem('refreshToken', data.tokens.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      if (data.subscription) {
        localStorage.setItem('subscription', JSON.stringify(data.subscription));
      }
      
      set({ 
        user: data.user, 
        subscription: data.subscription ?? null,
        isAuthenticated: true, 
        isLoading: false,
        error: null
      });
      return data.user;
    } catch (error: unknown) {
      const errorMessage = isAxiosError(error)
        ? error.response?.data?.message || 'Cannot connect to the BMOS API. Start the backend and database, then try again.'
        : 'Login failed. Please try again.';
      set({ 
        error: errorMessage, 
        isLoading: false,
        isAuthenticated: false,
        user: null,
        subscription: null
      });
      throw error;
    }
  },

  registerCustomer: async (registration) => {
    set({ isLoading: true, error: null });
    try {
      const data = await authService.registerCustomer(registration);
      localStorage.setItem('accessToken', data.tokens.accessToken);
      localStorage.setItem('refreshToken', data.tokens.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      if (data.subscription) localStorage.setItem('subscription', JSON.stringify(data.subscription));
      set({
        user: data.user,
        subscription: data.subscription ?? null,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
      return data.user;
    } catch (error: unknown) {
      const errorMessage = isAxiosError(error)
        ? error.response?.data?.message || 'Unable to create your account. Please try again.'
        : 'Account creation failed. Please try again.';
      set({ error: errorMessage, isLoading: false, isAuthenticated: false, user: null, subscription: null });
      throw error;
    }
  },

  registerBusinessOwner: async (registration) => {
    set({ isLoading: true, error: null });
    try {
      const data = await authService.registerBusinessOwner(registration);
      localStorage.setItem('accessToken', data.tokens.accessToken);
      localStorage.setItem('refreshToken', data.tokens.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      if (data.subscription) localStorage.setItem('subscription', JSON.stringify(data.subscription));
      set({
        user: data.user,
        subscription: data.subscription ?? null,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
      return data.user;
    } catch (error: unknown) {
      const errorMessage = isAxiosError(error)
        ? error.response?.data?.message || 'Unable to create your business account. Please try again.'
        : 'Business account creation failed. Please try again.';
      set({ error: errorMessage, isLoading: false, isAuthenticated: false, user: null, subscription: null });
      throw error;
    }
  },

  logout: async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      set({ 
        user: null, 
        subscription: null,
        isAuthenticated: false,
        error: null
      });
      localStorage.removeItem('subscription');
    }
  },

  clearError: () => set({ error: null }),

  initializeAuth: async () => {
    const accessToken = localStorage.getItem('accessToken');
    if (!accessToken) {
      set({ user: null, subscription: null, isAuthenticated: false, isInitialized: true });
      return;
    }
    try {
      const user = await authService.getCurrentUser();
      const subscriptionStr = localStorage.getItem('subscription');
      const subscription = subscriptionStr ? JSON.parse(subscriptionStr) : null;
      localStorage.setItem('user', JSON.stringify(user));
      set({ user, subscription, isAuthenticated: true, isInitialized: true, error: null });
    } catch {
      await authService.logout();
      set({ user: null, subscription: null, isAuthenticated: false, isInitialized: true, error: null });
    }
  },

  hasActiveSubscription: () => {
    const currentState = localStorage.getItem('subscription');
    if (!currentState) return true;
    try {
      const subscription = JSON.parse(currentState) as BusinessSubscriptionStatus;
      return subscription.enabled === false || subscription.isActive;
    } catch {
      localStorage.removeItem('subscription');
      return true;
    }
  },
}));
