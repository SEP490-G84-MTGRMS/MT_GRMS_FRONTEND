import type { StocktakeReasonType } from '../types/stocktake.types';

export interface StocktakeReasonOption {
  value: StocktakeReasonType;
  label: string;
}

export const STOCKTAKE_MANUAL_REASON_OPTIONS: StocktakeReasonOption[] = [
  { value: 'PERIODIC', label: 'Kiểm kê định kỳ' },
  { value: 'ANOMALY', label: 'Kiểm kê đột xuất / Hao hụt' },
  { value: 'OFF_POS_SALE', label: 'Cân bằng bán ngoài POS' },
  { value: 'INTERNAL_USE', label: 'Xuất dùng nội bộ' },
  { value: 'OWNER_REQUEST', label: 'Kiểm kê theo yêu cầu' },
];

export const STOCKTAKE_REASON_FILTER_OPTIONS: { value: '' | StocktakeReasonType; label: string }[] = [
  { value: '', label: 'Tất cả loại phiếu' },
  ...STOCKTAKE_MANUAL_REASON_OPTIONS,
  { value: 'CUSTOMER_RETURN', label: 'Hàng lỗi đổi/trả' },
];

export const getStocktakeReasonMeta = (reasonType?: string | null) => {
  const normalized = (reasonType || 'PERIODIC').trim().toUpperCase();
  switch (normalized) {
    case 'OFF_POS_SALE':
      return {
        label: 'Cân bằng bán ngoài POS',
        bg: '#f0f6ff',
        color: '#0052cc',
        border: '#dbe9fe',
      };
    case 'INTERNAL_USE':
      return {
        label: 'Xuất dùng nội bộ',
        bg: '#f8fafc',
        color: '#334155',
        border: '#cbd5e1',
      };
    case 'ANOMALY':
      return {
        label: 'Kiểm kê đột xuất / Hao hụt',
        bg: '#fff8eb',
        color: '#b45309',
        border: '#ffe8cc',
      };
    case 'OWNER_REQUEST':
      return {
        label: 'Kiểm kê theo yêu cầu',
        bg: '#f8fafc',
        color: '#475569',
        border: '#cbd5e1',
      };
    case 'CUSTOMER_RETURN':
      return {
        label: 'Hàng lỗi đổi/trả',
        bg: '#fff0f0',
        color: '#b91c1c',
        border: '#ffd6d6',
      };
    case 'PERIODIC':
    default:
      return {
        label: 'Kiểm kê định kỳ',
        bg: '#f1f5f9',
        color: '#334155',
        border: '#cbd5e1',
      };
  }
};
