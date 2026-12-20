import api, { clearApiCache, getCached, invalidateAnalyticsCache } from './api';
import type { ApiResponse, Product } from '../types';

interface ProductsResult {
  data: Product[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface Category {
  id: number;
  name: string;
  status: string;
}

export interface ProductInput {
  categoryId: number | null;
  productCode: string;
  name: string;
  sku: string | null;
  description?: string;
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  currentStock?: number;
  unit: string;
  status: Product['status'];
}

export const productService = {
  async getAll(page = 1, limit = 100, search?: string): Promise<ProductsResult> {
    return getCached(`/products:${page}:${limit}:${search ?? 'all'}`, async () => {
      const response = await api.get<ApiResponse<ProductsResult>>('/products', {
        params: { page, limit, ...(search ? { search } : {}) },
      });
      if (!response.data.data) throw new Error('The products API returned no data');
      return response.data.data;
    });
  },

  async getCategories(businessId: number): Promise<Category[]> {
    return getCached(`/categories:${businessId}`, async () => {
      const response = await api.get<ApiResponse<{ data: Category[] }>>('/categories', {
        params: { businessId, limit: 100 },
      });
      return response.data.data?.data ?? [];
    }, 30000);
  },

  async create(data: ProductInput): Promise<Product> {
    const response = await api.post<ApiResponse<Product>>('/products', data);
    if (!response.data.data) throw new Error('The products API returned no product');
    clearApiCache('/products');
    clearApiCache('/categories');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async update(id: number, data: Omit<ProductInput, 'currentStock'>): Promise<Product> {
    const response = await api.put<ApiResponse<Product>>(`/products/${id}`, data);
    if (!response.data.data) throw new Error('The products API returned no product');
    clearApiCache('/products');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async updateStock(
    id: number,
    data: { quantity: number; type: 'ADD' | 'SUBTRACT'; reason: string },
  ): Promise<Product> {
    const response = await api.post<ApiResponse<Product>>(`/products/${id}/stock`, data);
    if (!response.data.data) throw new Error('The stock API returned no product');
    clearApiCache('/products');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async uploadImage(id: number, file: File): Promise<Product> {
    const body = new FormData();
    body.append('image', file);
    const response = await api.post<ApiResponse<Product>>(`/products/${id}/image`, body, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!response.data.data) throw new Error('The image API returned no product');
    return response.data.data;
  },

  async removeImage(id: number): Promise<Product> {
    const response = await api.delete<ApiResponse<Product>>(`/products/${id}/image`);
    if (!response.data.data) throw new Error('The image API returned no product');
    return response.data.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/products/${id}`);
    clearApiCache('/products');
    invalidateAnalyticsCache();
  },

  resolveImage(image?: string | null): string | undefined {
    if (!image) return undefined;
    if (/^https?:\/\//i.test(image)) return image;
    return new URL(image, api.defaults.baseURL).toString();
  },
};
