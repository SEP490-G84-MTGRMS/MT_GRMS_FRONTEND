/**
 * Danh mục Loại thu / Loại chi chuẩn KiotViet cho Phiếu thu và Phiếu chi Sổ quỹ.
 * Mỗi loại có cờ mặc định xác định có tính vào doanh thu / chi phí được trừ khi tính thuế HKD hay không.
 */

export interface VoucherKindOption {
  code: string;
  label: string;
  /** Mặc định có tính vào chi phí được trừ / doanh thu tính thuế */
  defaultTaxIncluded: boolean;
  isDefault?: boolean;
  isCustom?: boolean;
}

export const DEFAULT_PAYMENT_KINDS: VoucherKindOption[] = [
  {
    code: 'UTILITY_ELECTRIC',
    label: 'Chi phí điện',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'UTILITY_WATER',
    label: 'Chi phí nước',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'RENT_EXPENSE',
    label: 'Chi phí thuê kho bãi, mặt bằng kinh doanh',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'TELECOM_INTERNET',
    label: 'Chi phí viễn thông / Internet',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'OUTSOURCED_SERVICE',
    label: 'Chi phí dịch vụ mua ngoài',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'OTHER_PAYMENT',
    label: 'Chi phí khác',
    defaultTaxIncluded: false,
    isDefault: true,
  },
  {
    code: 'OWNER_DRAW',
    label: 'Rút vốn chủ',
    defaultTaxIncluded: false,
    isDefault: true,
  },
];

export const DEFAULT_RECEIPT_KINDS: VoucherKindOption[] = [
  {
    code: 'OFF_POS_SALE',
    label: 'Thu bán hàng ngoài POS',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'OWNER_DEPOSIT',
    label: 'Chủ nạp thêm vốn',
    defaultTaxIncluded: false,
    isDefault: true,
  },
  {
    code: 'OTHER_INCOME',
    label: 'Thu nhập khác',
    defaultTaxIncluded: true,
    isDefault: true,
  },
  {
    code: 'BANK_INTEREST',
    label: 'Thu lãi tiền gửi ngân hàng',
    defaultTaxIncluded: false,
    isDefault: true,
  },
  {
    code: 'INTERNAL_REIMBURSEMENT',
    label: 'Hoàn ứng nội bộ',
    defaultTaxIncluded: false,
    isDefault: true,
  },
];

export const COUNTERPARTY_TYPE_OPTIONS = [
  { value: 'SUPPLIER', label: 'Nhà cung cấp / Đơn vị dịch vụ' },
  { value: 'CUSTOMER', label: 'Khách hàng' },
  { value: 'EMPLOYEE', label: 'Nhân viên' },
  { value: 'INTERNAL', label: 'Nội bộ / Chủ cửa hàng' },
  { value: 'OTHER', label: 'Khác' },
] as const;
