import api from './api';
import type { ApiResponse } from '../types';

export type ProductPerformancePeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface ProductPerformanceRow {
  productId: number;
  name: string;
  sku: string | null;
  categoryName: string | null;
  quantityPurchased: number;
  quantitySold: number;
  revenue: number;
  previousRevenue: number;
  revenueGrowthPercent: number | null;
  costOfGoodsSold: number | null;
  grossProfit: number | null;
  grossMarginPercent: number | null;
  netProfitContribution: number | null;
  currentStock: number;
  inventoryValue: number;
  inventoryTurnover: number | null;
  averageStockHoldingDays: number | null;
  fastMoving: boolean;
  slowMoving: boolean;
  capitalLocked: boolean;
  profitStatus: 'profit' | 'loss' | 'insufficient_cost_data';
  movementLabel: 'fast_moving' | 'slow_moving' | 'steady';
}

export interface ProductPerformanceResult {
  periodDays: number;
  generatedAt: string;
  summary: Record<string, unknown>;
  products: ProductPerformanceRow[];
  limitations: string[];
}

export interface ProductDemandForecast {
  available: boolean;
  reason: string | null;
  method: string | null;
  activeWeeks: number;
  trendPercent: number | null;
  history: Array<{ weekStart: string; sales: number; transactionCount: number }>;
  weeks: Array<{ weekStart: string; sales: number }>;
}

export interface ProductAnalyticalProfile {
  product: {
    id: number;
    name: string;
    unit: string;
    currentStock: number;
  };
  performance: ProductPerformanceRow;
  classification: {
    classification: 'high_performing' | 'stable_performing' | 'low_performing' | 'high_risk';
    reasons: string[];
    recommendation: string;
    confidence: 'insufficient' | 'limited' | 'moderate';
  };
  demandForecast: ProductDemandForecast;
  salesHistory: Array<Record<string, unknown>>;
  purchaseHistory: Array<Record<string, unknown>>;
  limitations: string[];
}

export const productPerformanceService = {
  async getAll(period: ProductPerformancePeriod): Promise<ProductPerformanceResult> {
    const response = await api.get<ApiResponse<ProductPerformanceResult>>(
      `/analytics/products?period=${period}`
    );
    return response.data.data;
  },

  async getClassifications(period: ProductPerformancePeriod) {
    const response = await api.get<ApiResponse<{
      periodDays: number;
      generatedAt: string;
      counts: Record<string, number>;
      products: Array<ProductPerformanceRow & {
        classification: 'high_performing' | 'stable_performing' | 'low_performing' | 'high_risk';
        classificationReasons: string[];
        recommendation: string;
        confidence: 'insufficient' | 'limited' | 'moderate';
      }>;
      method: string;
      limitations: string[];
    }>>(`/analytics/products/classifications?period=${period}`);
    return response.data.data;
  },

  async getProfile(productId: number, period: ProductPerformancePeriod): Promise<ProductAnalyticalProfile> {
    const response = await api.get<ApiResponse<ProductAnalyticalProfile>>(`/analytics/products/${productId}/profile?period=${period}`);
    return response.data.data;
  },
};
