import React from 'react';
import { FileText } from 'lucide-react';
import type { TransferItem } from '../types';
import { formatDateVN } from '../utils/transferDate';

interface TransferDetailItemsTableProps {
  items: TransferItem[];
  showReconciliationColumns: boolean;
  isOwner: boolean;
}

const formatVnd = (amount: number): string => `${amount.toLocaleString('vi-VN')} đ`;

/**
 * Renders the itemized product table inside TransferDetailModal with Unit (ĐVT)
 * and optional reconciliation/financial columns.
 */
export const TransferDetailItemsTable: React.FC<TransferDetailItemsTableProps> = ({
  items,
  showReconciliationColumns,
  isOwner,
}) => {
  const tableColSpan = (showReconciliationColumns ? 7 : 4) + (isOwner ? 2 : 0);

  return (
    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, flexShrink: 0 }}>
      <table className="transfer-table">
        <thead>
          <tr>
            <th style={{ width: 110 }}>Mã hàng</th>
            <th>Tên hàng</th>
            <th style={{ width: 70, textAlign: 'center' }}>ĐVT</th>
            <th style={{ width: 85, textAlign: 'center' }}>SL gửi</th>
            {showReconciliationColumns && (
              <>
                <th style={{ width: 95, textAlign: 'center' }}>SL nhận đạt</th>
                <th style={{ width: 95, textAlign: 'center' }}>Chênh lệch</th>
                <th style={{ minWidth: 150 }}>Lý do chênh lệch</th>
              </>
            )}
            {isOwner && <th style={{ width: 120, textAlign: 'right' }}>Giá vốn chuyển</th>}
            {isOwner && <th style={{ width: 130, textAlign: 'right' }}>Thành tiền</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const recvQty = it.receivedQty ?? 0;
            const shortage = Math.max(0, Number((it.sentQty - recvQty).toFixed(3)));
            const lineHasIssue = showReconciliationColumns && shortage > 0;
            return (
              <tr key={it.id} style={lineHasIssue ? { backgroundColor: '#fffbeb' } : undefined}>
                <td>
                  <span className="transfer-link">{it.productCode}</span>
                </td>
                <td>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{it.productName}</div>
                  {it.batchNumber && (
                    <div style={{ fontSize: 11.5, color: '#0284c7', marginTop: 2 }}>
                      Lô: {it.batchNumber} &bull; HSD: {formatDateVN(it.expiryDate)}
                    </div>
                  )}
                </td>
                <td style={{ textAlign: 'center', fontWeight: 600, color: '#334155' }}>
                  {it.unitName || '—'}
                </td>
                <td style={{ textAlign: 'center', fontWeight: 700, fontSize: 13.5 }}>
                  {it.sentQty}
                </td>
                {showReconciliationColumns && (
                  <>
                    <td style={{ textAlign: 'center', fontWeight: 700, color: '#15803d' }}>
                      {recvQty}
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700, color: shortage > 0 ? '#c2410c' : '#64748b' }}>
                      {shortage > 0 ? `-${shortage}` : '0'}
                    </td>
                    <td style={{ fontSize: 12.5, color: it.note ? '#9a3412' : '#94a3b8' }}>
                      {it.note || '—'}
                    </td>
                  </>
                )}
                {isOwner && (
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {formatVnd(it.unitPrice)}
                  </td>
                )}
                {isOwner && (
                  <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f766e', whiteSpace: 'nowrap' }}>
                    {formatVnd(it.amount)}
                  </td>
                )}
              </tr>
            );
          })}

          {items.length === 0 && (
            <tr>
              <td colSpan={tableColSpan} style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
                <FileText size={26} style={{ margin: '0 auto 6px auto', opacity: 0.4 }} />
                Không tìm thấy hàng hóa phù hợp.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
