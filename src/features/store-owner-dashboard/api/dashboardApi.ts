import { httpClient } from '../../../api/httpClient';

export type DashboardPeriod = 'today' | 'yesterday' | 'last7days' | 'thisMonth';

export interface DashboardScope {
  fromUtc: string;
  toUtc: string;
  asOfUtc: string;
  branchId: string | null;
  branchName: string;
}

export interface DashboardTrendPoint {
  date: string;
  revenue: number;
}

export interface DashboardTopProduct {
  productId: string;
  productName: string;
  quantitySold: number;
  revenue: number;
}

export interface DashboardExpenseLine {
  label: string;
  amount: number;
}

export interface StoreOwnerDashboardData {
  scope: DashboardScope;
  sales: {
    netRevenue: number;
    totalOrders: number;
    averageOrderValue: number;
    revenueGrowthPercent: number | null;
    trend: DashboardTrendPoint[];
    topProducts: DashboardTopProduct[];
  };
  finance: {
    grossSales: number;
    discountAmount: number;
    returnAmount: number;
    revenueDeductions: number;
    netRevenue: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    expenseBreakdown: DashboardExpenseLine[];
    otherIncome: number;
    netProfit: number;
    cashBalance: number;
    tillBalance: number;
    safeBalance: number;
    bankBalance: number;
    sharedBankBalance: number;
    totalFundBalance: number;
    cogsSource: string;
    cogsWarningNotice: string | null;
  };
  inventory: {
    lowStockCount: number;
    outOfStockCount: number;
    expiryWarningCount: number;
  };
}

/**
 * Fetches unified Store Owner Dashboard metrics (live fund balances, inventory summary, revenue trend, 8-line P&L, top products).
 */
export async function getStoreOwnerDashboard(
  period: DashboardPeriod,
  branchId: string | null,
  signal?: AbortSignal,
): Promise<StoreOwnerDashboardData> {
  const response = await httpClient.get<{ data: StoreOwnerDashboardData }>('/store-owner/dashboard', {
    params: { period, branchId: branchId || undefined },
    signal,
  });
  if (!response.data?.data) {
    throw new Error('Máy chủ chưa trả dữ liệu tổng quan.');
  }
  return response.data.data;
}
