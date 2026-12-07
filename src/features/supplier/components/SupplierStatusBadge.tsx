import type { FC } from 'react';
import type { SupplierStatus } from '../types/supplier.types';

/** Hiển thị nhãn hoạt động hoặc ngừng giao dịch theo trạng thái NCC. */
export const SupplierStatusBadge: FC<{ status: SupplierStatus }> = ({ status }) => {
  const isActive = status === 'Active';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '3px 10px',
        borderRadius: 6,
        fontSize: '12px',
        fontWeight: 600,
        backgroundColor: isActive ? '#f0fdf4' : '#f8fafc',
        color: isActive ? '#15803d' : '#64748b',
        border: isActive ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
        whiteSpace: 'nowrap',
      }}
    >
      {isActive ? 'Hoạt động' : 'Tạm ngưng'}
    </span>
  );
};
