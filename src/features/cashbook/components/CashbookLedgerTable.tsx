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
 * Bảng danh sách chứng từ Sổ quỹ 7 cột + chân trang phân trang neo đáy:
 * 1. Mã phiếu (kèm nguồn Tự động / Thủ công / Đã hủy)
 * 2. Thời gian phát sinh
 * 3. Quỹ / tài khoản (lấy trực tiếp accountName do Backend trả về)
 * 4. Loại thu chi & diễn giải
 * 5. Phân loại thuế HKD
 * 6. Giá trị thu/chi & tồn quỹ sau giao dịch
 * 7. Thao tác (xem chi tiết / in / hủy phiếu)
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
    <div className="cb-table-card">
      <div className="cb-table-scroll">
        <table className="cb-table">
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
              <th className="cb-align-left">Mã phiếu</th>
              <th className="cb-align-center">Thời gian</th>
              <th className="cb-align-left">Quỹ / tài khoản</th>
              <th className="cb-align-left">Loại thu chi &amp; diễn giải</th>
              <th className="cb-align-center">Phân loại thuế</th>
              <th className="cb-align-right">Giá trị</th>
              <th className="cb-align-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="cb-empty-cell">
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

      {/* Chân trang phân trang: đổi trang chỉ gọi lại Luồng 3 (/cashbook/entries) */}
      <div className="cb-table-footer">
        <div className="cb-pager-info">
          <span>
            Hiển thị <strong>{startItem}</strong> - <strong>{endItem}</strong> trên{' '}
            <strong>{totalItems}</strong> phiếu
          </span>
          <div className="cb-pager-size">
            <span className="cb-pager-size-label">Bản ghi/trang:</span>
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

        <div className="cb-pager-nav">
          <button
            type="button"
            className="cb-pager-btn"
            disabled={pageIndex <= 1}
            onClick={() => onChangePageIndex(Math.max(1, pageIndex - 1))}
          >
            <ChevronLeft size={14} />
            <span>Trước</span>
          </button>
          <span className="cb-pager-status">
            Trang {pageIndex} / {totalPages}
          </span>
          <button
            type="button"
            className="cb-pager-btn"
            disabled={pageIndex >= totalPages}
            onClick={() => onChangePageIndex(Math.min(totalPages, pageIndex + 1))}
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

/** Một hàng dữ liệu chứng từ trong bảng Sổ quỹ. */
const CashbookLedgerRow: FC<CashbookLedgerRowProps> = ({ transaction: tx, onViewDetail }) => {
  const isReceipt =
    tx.transactionType === 'RECEIPT' ||
    (tx.transactionType === 'ADJUSTMENT' && tx.amount >= 0);
  const taxMeta = resolveTaxTreatmentMeta(tx);
  const taxPillVariant = tx.isVoided
    ? 'cb-tax-pill--voided'
    : taxMeta.isCountedInTax
    ? 'cb-tax-pill--taxed'
    : 'cb-tax-pill--neutral';

  return (
    <tr className={tx.isVoided ? 'cb-row--voided' : undefined}>
      <td>
        <span className="cb-code-badge">{tx.transactionCode}</span>
        <div className="cb-subtext">
          {tx.isVoided ? 'Đã hủy' : tx.isAutomated ? 'Sinh tự động' : 'Lập thủ công'}
        </div>
      </td>

      <td className="cb-cell-time">{formatDateTimeShort(tx.createdAt)}</td>

      <td>
        <div className="cb-cell-primary">{tx.accountName}</div>
        {tx.referenceDocId && (
          <div className="cb-subtext">Chứng từ: {tx.referenceDocId}</div>
        )}
      </td>

      <td>
        <div className="cb-cell-category">{tx.category}</div>
        <div title={tx.description} className="cb-cell-desc">
          {tx.description}
        </div>
      </td>

      <td className="cb-align-center">
        <span className={`cb-tax-pill ${taxPillVariant}`}>{taxMeta.badgeLabel}</span>
      </td>

      <td className="cb-amount-cell">
        <div
          className={`cb-amount-value ${
            isReceipt ? 'cb-amount-value--receipt' : 'cb-amount-value--payment'
          }`}
        >
          {isReceipt ? '+' : '−'}
          {formatVnd(Math.abs(tx.amount))}
        </div>
        <div className="cb-subtext">Tồn: {formatVnd(tx.balanceAfter)}</div>
      </td>

      <td className="cb-cell-action">
        <button
          type="button"
          className="cb-btn--view"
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
