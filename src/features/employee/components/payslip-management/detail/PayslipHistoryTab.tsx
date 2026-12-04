/**
 * Tab "Lịch sử thanh toán" trong `PayslipDetailModal`: hiển thị danh sách các phiếu chi
 * thanh toán lương và tạm ứng lương gắn với phiếu lương hiện tại từ Sổ quỹ.
 */
import React from 'react';
import { Loader2 } from 'lucide-react';
import type { LedgerTransaction } from '../../../../cashbook/types/cashbook.types';
import { formatPayslipAmount } from './usePayslipDetail';

export interface PayslipHistoryTabProps {
  transactions: LedgerTransaction[];
  isLoading: boolean;
  errorMessage: string | null;
}

export const PayslipHistoryTab: React.FC<PayslipHistoryTabProps> = ({
  transactions,
  isLoading,
  errorMessage,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {isLoading ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '40px 0',
            gap: 8,
            color: '#64748B',
            fontSize: 13,
          }}
        >
          <Loader2 size={20} className="animate-spin" color="#0F766E" />
          <span>Đang tải lịch sử thanh toán...</span>
        </div>
      ) : errorMessage ? (
        <div
          style={{
            padding: '12px 14px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 8,
            color: '#991B1B',
            fontSize: 13,
          }}
        >
          {errorMessage}
        </div>
      ) : transactions.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '36px 16px',
            color: 'var(--text-muted, #4B5563)',
            fontSize: 13,
          }}
        >
          Chưa có giao dịch thanh toán hoặc tạm ứng nào cho phiếu lương này.
        </div>
      ) : (
        <div
          style={{
            overflowX: 'auto',
            border: '1px solid var(--border-subtle, #E5EDF8)',
            borderRadius: 8,
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr
                style={{
                  background: 'var(--blue-light, #F0FDFA)',
                  borderBottom: '1px solid var(--border-subtle, #E5EDF8)',
                  color: 'var(--text-muted, #4B5563)',
                }}
              >
                <th style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600 }}>Mã phiếu chi</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600 }}>Thời gian</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600 }}>Loại giao dịch</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600 }}>Nguồn quỹ</th>
                <th style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600 }}>Số tiền</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600 }}>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => {
                const dt = tx.createdAt ? new Date(tx.createdAt) : null;
                const timeDisplay =
                  dt && !Number.isNaN(dt.getTime())
                    ? `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
                    : '—';
                const isAdvance = tx.sourceType === 'SALARY_ADVANCE';
                return (
                  <tr
                    key={tx.id}
                    style={{
                      borderBottom: '1px solid var(--border-light, #EDF2F9)',
                      color: 'var(--text-main, #111827)',
                    }}
                  >
                    <td
                      style={{
                        padding: '9px 12px',
                        fontWeight: 600,
                        color: 'var(--blue-primary, #0F766E)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tx.transactionCode}
                    </td>
                    <td
                      style={{
                        padding: '9px 12px',
                        color: 'var(--text-muted, #4B5563)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {timeDisplay}
                    </td>
                    <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          fontWeight: 600,
                          color: isAdvance
                            ? 'var(--orange-accent, #FF9500)'
                            : 'var(--blue-primary, #0F766E)',
                        }}
                      >
                        {isAdvance ? 'Tạm ứng lương' : 'Thanh toán lương'}
                      </span>
                    </td>
                    <td style={{ padding: '9px 12px', color: 'var(--text-main, #111827)' }}>
                      {tx.accountName || '—'}
                    </td>
                    <td
                      style={{
                        padding: '9px 12px',
                        textAlign: 'right',
                        fontWeight: 600,
                        color: 'var(--text-main, #111827)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatPayslipAmount(tx.amount)} đ
                    </td>
                    <td style={{ padding: '9px 12px', color: 'var(--text-muted, #4B5563)' }}>
                      {tx.description || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
