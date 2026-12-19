import api from './api';
import type { ApiResponse } from '../types';

export interface StoreProduct {
  id: number;
  name: string;
  productCode: string;
  sku: string | null;
  description: string | null;
  sellingPrice: number | string;
  taxRate: number | string;
  currentStock: number;
  unit: string;
  image: string | null;
  category: { id: number; name: string } | null;
}

export interface StoreSummary {
  id: number;
  name: string;
  logo: string | null;
  city: string | null;
  branchId: number;
}

export interface StoreOrderItem {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number | string;
  totalPrice: number | string;
  product: { id: number; name: string; image: string | null; unit: string };
}

export interface StorePayment {
  id: number;
  amount: number | string;
  reference: string | null;
  status: 'pending' | 'successful' | 'failed' | 'refunded' | 'cancelled';
  paymentDate: string;
}

export interface StoreOrder {
  id: number;
  orderNumber: string;
  orderDate: string;
  subtotal: number | string;
  taxAmount: number | string;
  totalAmount: number | string;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  orderStatus: 'draft' | 'pending' | 'confirmed' | 'processing' | 'shipped' | 'completed' | 'cancelled' | 'returned';
  paymentRequestedAt: string | null;
  paymentInstructions: string | null;
  shippingAddress: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  notes: string | null;
  customer?: { id: number; fullName: string; email: string | null; phone: string | null };
  items: StoreOrderItem[];
  payments: StorePayment[];
  business?: { name: string; phone: string | null; email: string | null; address: string | null };
}

export const storefrontService = {
  async getStores(): Promise<StoreSummary[]> {
    const response = await api.get<ApiResponse<StoreSummary[]>>('/storefront/stores');
    return response.data.data;
  },

  async getCatalog(): Promise<StoreProduct[]> {
    const response = await api.get<ApiResponse<StoreProduct[]>>('/storefront/catalog');
    return response.data.data;
  },

  async getCustomerOrders(): Promise<StoreOrder[]> {
    const response = await api.get<ApiResponse<StoreOrder[]>>('/storefront/orders');
    return response.data.data;
  },

  async createOrder(data: {
    items: Array<{ productId: number; quantity: number }>;
    shippingAddress: string;
    notes?: string;
  }): Promise<StoreOrder> {
    const response = await api.post<ApiResponse<StoreOrder>>('/storefront/orders', data);
    return response.data.data;
  },

  async submitPayment(orderId: number, reference: string): Promise<StorePayment> {
    const response = await api.post<ApiResponse<StorePayment>>(`/storefront/orders/${orderId}/payment`, { reference });
    return response.data.data;
  },

  async getSellerOrders(): Promise<StoreOrder[]> {
    const response = await api.get<ApiResponse<StoreOrder[]>>('/storefront/seller/orders');
    return response.data.data;
  },

  async requestPayment(orderId: number, paymentInstructions: string): Promise<void> {
    await api.post(`/storefront/seller/orders/${orderId}/request-payment`, { paymentInstructions });
  },

  async verifyPayment(orderId: number, paymentId: number, approved: boolean): Promise<void> {
    await api.post(`/storefront/seller/orders/${orderId}/payments/${paymentId}/verify`, { approved });
  },

  async markDelivered(orderId: number): Promise<void> {
    await api.post(`/storefront/seller/orders/${orderId}/deliver`);
  },

  async markShipped(orderId: number): Promise<void> {
    await api.post(`/storefront/seller/orders/${orderId}/ship`);
  },

  async cancelOrder(orderId: number): Promise<void> {
    await api.post(`/storefront/seller/orders/${orderId}/cancel`);
  },
};
