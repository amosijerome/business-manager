import api, { getCached } from './api';
import type { ApiResponse } from '../types';

export interface RetailProductRisk {
  productId: number;
  name: string;
  sku: string | null;
  categoryName: string | null;
  unit: string;
  currentStock: number;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  unitsSold: number;
  revenue: number;
  previousRevenue: number;
  averageDailySales: number;
  stockCoverDays: number | null;
  stockValueAtCost: number | null;
  estimatedGrossProfit: number | null;
  estimatedGrossMarginPercent: number | null;
  grossProfitPerUnit: number | null;
  grossProfitMethod: string;
  performance: 'good' | 'average' | 'poor';
  riskLevel: 'high' | 'medium' | 'low';
  riskReasons: string[];
  recommendation: string;
}

export interface RetailRiskAssessment {
  generatedAt: string;
  periodDays: number;
  business: { name: string; currency: string };
  salesForecast: {
    available: boolean;
    reason: string | null;
    method: string | null;
    activeWeeks: number;
    history: Array<{ weekStart: string; sales: number; transactionCount: number }>;
    trendPercent: number | null;
    weeks: Array<{ weekStart: string; sales: number }>;
  };
  summary: {
    activeProducts: number;
    productsNeedingAttention: number;
    highRiskProducts: number;
    lowStockProducts: number;
    slowMovingProducts: number;
    decliningProducts: number;
    salesRevenue: number;
    estimatedGrossProfit: number | null;
    operatingExpenses: number;
    estimatedNetProfit: number | null;
    stockValueAtCost: number | null;
    costPricedProducts: number;
  };
  overallRisk: {
    score: number;
    level: 'low' | 'moderate' | 'high' | 'critical';
    weights: Record<string, number>;
    contributions: Record<string, { score: number; weight: number; contribution: number }>;
    method: string;
  };
  categoryRisks: {
    financial: { score: number; level: string };
    inventory: { score: number; level: string };
    sales: { score: number; level: string };
    customerCredit: { riskScore: number; riskLevel: string; totalExposure: number; customers: unknown[] };
    supplier: { riskScore: number; riskLevel: string; suppliers: unknown[] };
  };
  products: RetailProductRisk[];
  limitations: string[];
}

export interface MLExplanationFeature {
  feature: string;
  shap_value: number;
  feature_value: number;
  abs_importance: number;
}

export interface MLExplanation {
  product_id: number;
  product_name?: string;
  risk_score: number;
  expected_value: number;
  method: string;
  features: MLExplanationFeature[];
}

export interface MLExplainResult {
  available: boolean;
  reason?: string;
  method: string;
  explanations: MLExplanation[];
}

export interface MLPrediction {
  product_id: number;
  risk_score: number;
  risk_level: string;
  ml_raw_score?: number;
  anomaly_detected: boolean;
  anomaly_score?: number;
  cluster_id?: number;
  center_distance?: number;
}

export interface MLAssessmentResult {
  available: boolean;
  reason?: string;
  method: string;
  model_comparison?: unknown;
  metrics?: unknown;
  predictions: MLPrediction[];
}

export const riskAssessmentService = {
  async getAssessment(days: 7 | 30 | 90 | 365): Promise<RetailRiskAssessment> {
    return getCached(`/reports/risk-assessment:${days}`, async () => {
      const response = await api.get<ApiResponse<RetailRiskAssessment>>(
        `/reports/risk-assessment?days=${days}`
      );
      return response.data.data;
    });
  },

  async getDetailedRisk(period: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly') {
    return getCached(`/risk/assessment-detailed:${period}`, async () => {
      const response = await api.get<ApiResponse<{
      generatedAt: string;
      periodDays: number;
      overallRisk: { riskScore: number; riskLevel: string; method: string; weights: Record<string, number> };
      categoryRisks: Record<string, { riskScore: number; riskLevel: string }>;
      products: Array<{
        productId: number;
        name: string;
        riskScore: number;
        riskLevel: string;
        factors: string[];
        recommendation: string;
        confidence: string;
      }>;
      limitations: string[];
      }>>(`/risk/assessment-detailed?period=${period}`);
      return response.data.data;
    });
  },

  async getMLAssessment(days: 7 | 30 | 90 | 365 = 30, method: 'random_forest' | 'xgboost' | 'ensemble' = 'ensemble') {
    return getCached(`/risk/ml-assessment:${days}:${method}`, async () => {
      const response = await api.post<ApiResponse<MLAssessmentResult>>('/risk/ml-assessment', { days, method });
      return response.data.data;
    }, 60000);
  },

  async getMLExplain(days: 7 | 30 | 90 | 365 = 30, method: 'random_forest' | 'xgboost' | 'ensemble' = 'ensemble') {
    return getCached(`/risk/ml-explain:${days}:${method}`, async () => {
      const response = await api.post<ApiResponse<MLExplainResult>>('/risk/ml-explain', { days, method });
      return response.data.data;
    }, 60000);
  },
};
