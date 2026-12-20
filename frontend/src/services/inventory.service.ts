import api, { invalidateAnalyticsCache } from './api';
import type { ApiResponse, CreateInventoryAlertInput, InventoryAlert } from '../types';

export interface InventoryBranch {
  id: number;
  name: string;
  code: string;
  status: string;
}

export interface InventoryProduct {
  id: number;
  sku: string | null;
  name: string;
  unit: string;
  costPrice: number | string;
  sellingPrice: number | string;
  reorderLevel: number;
  image?: string | null;
}

export interface InventoryItem {
  id: number | null;
  businessId: number;
  branchId: number;
  productId: number;
  quantity: number;
  lastUpdated: string;
  branch: Pick<InventoryBranch, 'id' | 'name' | 'code'>;
  product: InventoryProduct;
  isLowStock: boolean;
  isOutOfStock: boolean;
  stockValue: number;
}

export interface InventoryMovement {
  id: number;
  movementType: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  notes?: string | null;
  createdAt: string;
  branch: Pick<InventoryBranch, 'id' | 'name' | 'code'>;
  product: Pick<InventoryProduct, 'id' | 'sku' | 'name' | 'unit'>;
  user?: { id: number; fullName: string; email: string } | null;
}

export interface StockTakeResult {
  branch: Pick<InventoryBranch, 'id' | 'name'>;
  totalItems: number;
  discrepancies: number;
  details: Array<{
    productId: number;
    product: Pick<InventoryProduct, 'id' | 'sku' | 'name'>;
    systemQuantity: number;
    countedQuantity: number;
    difference: number;
    adjusted: boolean;
  }>;
}

interface PageResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface InventoryQuery {
  page: number;
  limit: number;
  search?: string;
  branchId: number;
}

export const inventoryService = {
  async getBranches(businessId: number): Promise<InventoryBranch[]> {
    const response = await api.get<ApiResponse<InventoryBranch[]>>(`/businesses/${businessId}/branches`);
    if (!response.data.data) throw new Error('The branches API returned no data');
    return response.data.data;
  },

  async getAll(query: InventoryQuery): Promise<PageResult<InventoryItem>> {
    const response = await api.get<ApiResponse<PageResult<InventoryItem>>>('/inventory', {
      params: {
        page: query.page,
        limit: query.limit,
        branchId: query.branchId,
        ...(query.search ? { search: query.search } : {}),
      },
    });
    const result = response.data.data;
    if (!result) throw new Error('The inventory API returned no data');
    return {
      data: result.data,
      pagination: {
        page: result.pagination.page,
        limit: result.pagination.limit,
        total: result.pagination.total,
        totalPages: result.pagination.totalPages,
      },
    };
  },

  async getMovements(query: { page: number; limit: number; branchId: number }): Promise<PageResult<InventoryMovement>> {
    const response = await api.get<ApiResponse<PageResult<InventoryMovement>>>('/inventory/movements', {
      params: query,
    });
    const result = response.data.data;
    if (!result) throw new Error('The stock movements API returned no data');
    return result;
  },

  async adjustStock(data: {
    businessId: number;
    branchId: number;
    productId: number;
    adjustmentType: 'ADD' | 'SUBTRACT' | 'SET';
    quantity: number;
    reason: string;
  }): Promise<InventoryItem> {
    const response = await api.post<ApiResponse<InventoryItem>>('/inventory/adjust', data);
    if (!response.data.data) throw new Error('The stock adjustment API returned no data');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async submitStockTake(data: {
    businessId: number;
    branchId: number;
    items: Array<{ productId: number; countedQuantity: number }>;
    notes?: string;
  }): Promise<StockTakeResult> {
    const response = await api.post<ApiResponse<StockTakeResult>>('/inventory/stock-take', data);
    if (!response.data.data) throw new Error('The stock take API returned no result');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async getAlerts(params?: {
    page?: number;
    limit?: number;
    severity?: 'low' | 'medium' | 'high' | 'critical';
    isResolved?: boolean;
    alertType?: string;
  }): Promise<{ data: InventoryAlert[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.severity) searchParams.set('severity', params.severity);
    if (params?.isResolved !== undefined) searchParams.set('isResolved', String(params.isResolved));
    if (params?.alertType) searchParams.set('alertType', params.alertType);
    const response = await api.get<ApiResponse<{ data: InventoryAlert[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>>(`/inventory/alerts?${searchParams}`);
    const result = response.data.data;
    if (!result) throw new Error('The inventory alerts API returned no data');
    return result;
  },

  async createAlert(data: CreateInventoryAlertInput): Promise<InventoryAlert> {
    const response = await api.post<ApiResponse<InventoryAlert>>('/inventory/alerts', data);
    if (!response.data.data) throw new Error('The inventory alert creation API returned no data');
    invalidateAnalyticsCache();
    return response.data.data;
  },

  async resolveAlert(id: number): Promise<void> {
    await api.put<ApiResponse<null>>(`/inventory/alerts/${id}/resolve`);
    invalidateAnalyticsCache();
  },
};
