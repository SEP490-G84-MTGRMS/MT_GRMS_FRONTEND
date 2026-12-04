import type { FC } from 'react';
import { ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import type { LedgerTransaction } from '../types/cashbook.types';
import {
  formatDateTimeShort,
  formatVnd,
  resolveTaxTreatmentMeta,
} from '../utils/cashbookFormatters';
import { CashbookFilterSelect } from './CashbookFilterSelect';

interface CashbookLedgerTableProps {
  transactions: LedgerTransaction[];
  totalItems: number;
  pageIndex: number;
  pageSize: number;
  isLoading: boolean;
  onChangePageIndex: (nextPage: number) => void;
  onChangePageSize: (nextSize: number) => void;
  onViewDetail: (tx: LedgerTransaction) => void;
}

const PAGE_SIZE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '20', label: '20' },
  { value: '30', label: '30' },
  { value: '50', label: '50' },
];

/**
 * Bảng danh sách chứng từ Sổ quỹ 7 cột kèm chân trang phân trang neo đáy.
 */
export const CashbookLedgerTable: FC<CashbookLedgerTableProps> = ({
  transactions,
  totalItems,
  pageIndex,
  pageSize,
  isLoading,
  onChangePageIndex,
  onChangePageSize,
  onViewDetail,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = totalItems === 0 ? 0 : (pageIndex - 1) * pageSize + 1;
  const endItem = Math.min(pageIndex * pageSize, totalItems);

  return (
    <div className="po-branch-container cb-table-card">
      <div className="po-branch-table-wrapper cb-table-scroll">
        <table className="po-branch-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <colgroup>
            <col style={{ width: '14%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: 110 }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>Mã phiếu</th>
              <th style={{ textAlign: 'center' }}>Thời gian</th>
              <th style={{ textAlign: 'left' }}>Quỹ / tài khoản</th>
              <th style={{ textAlign: 'left' }}>Loại thu chi &amp; diễn giải</th>
              <th style={{ textAlign: 'center' }}>Phân loại thuế</th>
              <th style={{ textAlign: 'right' }}>Giá trị</th>
              <th style={{ textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#64748b', fontSize: 13 }}>
                  {isLoading
                    ? 'Đang tải danh sách phiếu thu chi...'
                    : 'Không có phiếu thu chi nào trong kỳ lọc.'}
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <CashbookLedgerRow key={tx.id} transaction={tx} onViewDetail={onViewDetail} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Chân trang phân trang đồng bộ */}
      <div className="cb-table-footer">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14, color: '#475569' }}>
          <span>
            Hiển thị <strong>{startItem}</strong> - <strong>{endItem}</strong> trên{' '}
            <strong>{totalItems}</strong> phiếu
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#64748b' }}>Bản ghi/trang:</span>
            <CashbookFilterSelect
              ariaLabel="Bản ghi mỗi trang"
              direction="up"
              compact
              minWidth={56}
              value={String(pageSize)}
              options={PAGE_SIZE_OPTIONS}
              onChange={(val) => onChangePageSize(Number(val))}
            />
          </div>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            disabled={pageIndex <= 1}
            onClick={() => onChangePageIndex(Math.max(1, pageIndex - 1))}
            style={{
              height: 28,
              padding: '0 8px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: pageIndex <= 1 ? 'not-allowed' : 'pointer',
              opacity: pageIndex <= 1 ? 0.5 : 1,
            }}
          >
            <ChevronLeft size={14} />
            <span>Trước</span>
          </button>
          <span style={{ fontWeight: 600, color: '#0f172a' }}>
            Trang {pageIndex} / {totalPages}
          </span>
          <button
            type="button"
            disabled={pageIndex >= totalPages}
            onClick={() => onChangePageIndex(Math.min(totalPages, pageIndex + 1))}
            style={{
              height: 28,
              padding: '0 8px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: pageIndex >= totalPages ? 'not-allowed' : 'pointer',
              opacity: pageIndex >= totalPages ? 0.5 : 1,
            }}
          >
            <span>Sau</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

interface CashbookLedgerRowProps {
  transaction: LedgerTransaction;
  onViewDetail: (tx: LedgerTransaction) => void;
}

const CashbookLedgerRow: FC<CashbookLedgerRowProps> = ({ transaction: tx, onViewDetail }) => {
  const isReceipt = tx.transactionType === 'RECEIPT';
  const taxMeta = resolveTaxTreatmentMeta(tx);

  return (
    <tr style={tx.isVoided ? { opacity: 0.55 } : undefined}>
      <td>
        <span
          style={{
            display: 'inline-block',
            fontFamily: 'monospace',
            fontSize: 12,
            fontWeight: 700,
            background: '#e0f2fe',
            color: '#0369a1',
            padding: '2px 7px',
            borderRadius: 4,
          }}
        >
          {tx.transactionCode}
        </span>
        <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
          {tx.isVoided ? 'Đã hủy' : tx.isAutomated ? 'Sinh tự động' : 'Lập thủ công'}
        </div>
      </td>

      <td style={{ textAlign: 'center', fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
        {formatDateTimeShort(tx.createdAt)}
      </td>

      <td>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>{tx.accountName}</div>
        {tx.referenceDocId && (
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            Chứng từ: {tx.referenceDocId}
          </div>
        )}
      </td>

      <td>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{tx.category}</div>
        <div
          title={tx.description}
          style={{
            fontSize: 11.5,
            color: '#64748b',
            marginTop: 2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: 320,
          }}
        >
          {tx.description}
        </div>
      </td>

      <td style={{ textAlign: 'center' }}>
        <span
          className="cb-tax-pill"
          style={{
            background: tx.isVoided ? '#fef2f2' : taxMeta.isCountedInTax ? '#ecfdf5' : '#f1f5f9',
            color: tx.isVoided ? '#b91c1c' : taxMeta.isCountedInTax ? '#047857' : '#64748b',
            border: `1px solid ${
              tx.isVoided ? '#fecaca' : taxMeta.isCountedInTax ? '#a7f3d0' : '#e2e8f0'
            }`,
          }}
        >
          {taxMeta.badgeLabel}
        </span>
      </td>

      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        <div
          style={{
            fontSize: 13.5,
            fontWeight: 700,
            color: isReceipt ? '#047857' : '#dc2626',
          }}
        >
          {isReceipt ? '+' : '−'}
          {formatVnd(Math.abs(tx.amount))}
        </div>
        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
          Tồn: {formatVnd(tx.balanceAfter)}
        </div>
      </td>

      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        <button
          type="button"
          className="po-branch-btn-view"
          aria-label="Xem chi tiết giao dịch"
          onClick={() => onViewDetail(tx)}
        >
          <Eye size={13} />
          <span>Chi tiết</span>
        </button>
      </td>
    </tr>
  );
};
