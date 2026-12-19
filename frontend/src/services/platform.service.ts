import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5001/api';

export const platformApi = axios.create({
  baseURL: `${API_URL}/platform`,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

platformApi.interceptors.request.use((request) => {
  const token = localStorage.getItem('platformAccessToken');
  if (token) request.headers.Authorization = `Bearer ${token}`;
  return request;
});

platformApi.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 &&
      !window.location.pathname.endsWith('/platform-admin/login')) {
      localStorage.removeItem('platformAccessToken');
      window.location.assign('/platform-admin/login');
    }
    return Promise.reject(error);
  }
);

export interface PlatformAdminIdentity {
  id: number;
  email: string;
  fullName: string;
  permissions: string[];
}

export interface PlatformBusiness {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  _count: { users: number; branches: number; products: number; sales: number; orders: number };
}

export interface PlatformModule {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  _count: { businessModules: number };
}

export interface PlatformPlan {
  id: number;
  code: string;
  name: string;
  description: string | null;
  price: number | string;
  currency: string;
  billingInterval: string;
  modules: string[];
  limits: Record<string, number> | null;
  isActive: boolean;
  _count: { subscriptions: number };
}

export interface PlatformSubscription {
  id: number;
  status: string;
  startsAt: string;
  endsAt: string | null;
  nextBillingAt: string | null;
  provider: string | null;
  externalSubscriptionId: string | null;
  business: { id: number; name: string; status: string };
  plan: { id: number; code: string; name: string; price: number | string; currency: string; billingInterval: string };
}

export interface PlatformOverview {
  metrics: Record<string, number>;
  performance: {
    uptimeSeconds: number;
    databaseLatencyMs: number;
    memoryUsageBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    cpuUserMicros: number;
    cpuSystemMicros: number;
    nodeVersion: string;
    environment: string;
  };
  recentBusinesses: Array<{ id: number; name: string; status: string; createdAt: string }>;
  sampledAt: string;
}

export interface PlatformIncident {
  id: number;
  severity: string;
  category: string;
  summary: string;
  details: string | null;
  status: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface PlatformAuditEntry {
  id: string;
  source: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actor: string;
  business: string | null;
  createdAt: string;
  details: unknown;
}

export async function platformRequest<T>(method: 'get' | 'post' | 'put' | 'patch', path: string, data?: unknown): Promise<T> {
  const response = await platformApi.request<{ data: T }>({ method, url: path, data });
  return response.data.data;
}

export function getPlatformError(error: unknown): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || 'The platform request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The platform request failed. Please try again.';
}
