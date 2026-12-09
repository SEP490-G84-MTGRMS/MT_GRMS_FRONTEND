export type PlanStatus = 'Active' | 'Inactive';
export type BackupFrequency = 'Daily' | 'Weekly' | 'Hourly';

export interface PlanQuotaConfig {
  maxBranches: number;      // -1: Không giới hạn (Unlimited)
  maxEmployees: number;     // -1: Không giới hạn (Unlimited)
  maxStorageGb: number;
  backupFrequency: BackupFrequency;
}

export interface PlanFeatureConfig {
  fefoExpiryAlert: boolean;       // Quản lý date FEFO 3 mức màu
  multiUnitConversion: boolean;   // Quy đổi đa đơn vị thùng/lon
  vietQrDynamic: boolean;         // VietQR động khớp tiền tự động
  debtZaloBook: boolean;          // Sổ nợ Zalo & Bán hàng nợ
  barcodeScanning: boolean;       // Quét mã vạch Barcode POS
  financialReporting: boolean;    // Báo cáo tài chính & Sổ quỹ chuyên sâu
  includeStaffManagement?: boolean;      // Miễn phí quản lý nhân viên trong gói
  allowStaffManagementAddon?: boolean;   // Cho phép mua thêm tiện ích quản lý nhân viên
  staffAddonMonthlyPrice?: number;       // Giá mua thêm tiện ích nhân viên / tháng
  allowBranchAddon?: boolean;            // Cho phép mua thêm chi nhánh
  branchAddonMonthlyPrice?: number;      // Giá mua thêm chi nhánh / tháng
}

export interface PlanTenantSummary {
  id: string;
  name: string;
  subdomain: string;
  activeBranches: number;
  activeEmployees: number;
  joinedDate: string;
  expiryDate?: string | null;
  status?: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;                   // PLAN_STARTER, PLAN_BASIC, PLAN_ADVANCED, PLAN_ENTERPRISE
  name: string;
  description: string;
  monthlyPrice: number;           // VNĐ / tháng
  yearlyPrice: number;            // VNĐ / năm
  status: PlanStatus;
  activeTenantCount: number;
  quotas: PlanQuotaConfig;
  features: PlanFeatureConfig;
  tenants?: PlanTenantSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanFilterState {
  keyword: string;
  status: 'all' | PlanStatus;
}
