import api from './api';
import type { ApiResponse } from '../types';

export interface SalesReportData {
  dailyBreakdown?: Array<{ date?: string; month?: string; total?: number | string; count?: number | string }>;
  summary?: {
    total?: number | string;
    totalSales?: number | string;
  };
}

export interface FinancialSummary {
  revenue?: number | string;
  expenses?: number | string;
  profit?: number | string | null;
  profitMargin?: number | string | null;
  paymentsReceived?: number | string;
  outstandingInvoices?: number | string;
  taxableSales?: number | string;
  taxCollected?: number | string;
  currency?: string;
  missingCostUnits?: number | string;
}

export interface InventoryReportData {
  totalValue?: number | string;
  totalItems?: number | string;
  lowStockItems?: number | string;
  totalQuantity?: number | string;
}

export interface TopSellingProduct {
  product_id?: number;
  product_name: string;
  total_quantity: number | string;
  total_amount: number | string;
}

type ReportType = 'sales' | 'inventory' | 'expenses' | 'risk' | 'financial';

const buildParams = (params: Record<string, string | number | undefined>) => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  });

  return searchParams;
};

export const reportsService = {
  async getSalesReport(startDate?: string, endDate?: string, branchId?: number): Promise<{ data: SalesReportData }> {
    const params = buildParams({ startDate, endDate, branchId });
    const response = await api.get<ApiResponse<SalesReportData>>(`/reports/sales?${params}`);
    return { data: response.data.data };
  },

  async getTopSellingProducts(startDate?: string, endDate?: string, limit = 5): Promise<{ data: TopSellingProduct[] }> {
    const params = buildParams({ startDate, endDate, limit });
    const response = await api.get<ApiResponse<TopSellingProduct[]>>(`/reports/sales/top-products?${params}`);
    return { data: response.data.data };
  },

  async getFinancialSummary(startDate?: string, endDate?: string): Promise<{ data: FinancialSummary }> {
    const params = buildParams({ startDate, endDate });
    const response = await api.get<ApiResponse<FinancialSummary>>(`/reports/financial/summary?${params}`);
    return { data: response.data.data };
  },

  async getInventoryReport(branchId?: number): Promise<{ data: InventoryReportData }> {
    const params = buildParams({ branchId });
    const response = await api.get<ApiResponse<InventoryReportData>>(`/reports/inventory?${params}`);
    return { data: response.data.data };
  },

  async exportReport(type: ReportType, format: 'pdf' | 'excel', startDate?: string, endDate?: string): Promise<Blob> {
    const params = buildParams({ startDate, endDate, format });
    const response = await api.get(`/reports/${type}/export?${params}`, {
      responseType: 'blob',
    });
    return response.data;
  },
};
