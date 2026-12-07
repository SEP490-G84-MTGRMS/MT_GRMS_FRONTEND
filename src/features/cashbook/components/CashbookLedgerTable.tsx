import type { FC } from 'react';
import { ChevronLeft, ChevronRight, CornerUpLeft } from 'lucide-react';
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
 * Bảng danh sách chứng từ Sổ quỹ 6 cột + chân trang phân trang neo đáy (bấm trực tiếp vào dòng để xem chi tiết):
 * 1. Mã phiếu (gạch ngang khi phiếu gốc đã bị đảo sổ)
 * 2. Thời gian phát sinh
 * 3. Quỹ / tài khoản (lấy trực tiếp accountName do Backend trả về)
 * 4. Loại thu chi & diễn giải (tiền tố "↩ Đảo:" + viền cam bên trái cho bút toán đảo)
 * 5. Phân loại thuế HKD (Tính thuế / Không tính thuế)
 * 6. Giá trị thu/chi & tồn quỹ sau giao dịch (gạch ngang khi phiếu gốc đã bị đảo sổ)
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
            <col style={{ width: '17%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: '26%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '13%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="cb-align-left">Mã phiếu</th>
              <th className="cb-align-center">Thời gian</th>
              <th className="cb-align-left">Quỹ / tài khoản</th>
              <th className="cb-align-left">Loại thu chi &amp; diễn giải</th>
              <th className="cb-align-center">Phân loại thuế</th>
              <th className="cb-align-right">Giá trị</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="cb-empty-cell">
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

      {/* Chân trang phân trang: đổi trang chỉ gọi lại Luồng 2 (/cashbook/entries) */}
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
  const taxPillVariant = taxMeta.isCountedInTax
    ? 'cb-tax-pill--taxed'
    : 'cb-tax-pill--neutral';

  const rowClassName = [
    'cb-row--clickable',
    tx.isVoided ? 'cb-row--voided' : '',
    !tx.isVoided && tx.isCompensating ? 'cb-row--compensating' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <tr
      className={rowClassName}
      tabIndex={0}
      role="button"
      aria-label={`Xem chi tiết giao dịch ${tx.transactionCode}`}
      title={
        tx.isVoided
          ? 'Phiếu gốc đã được đảo sổ — bấm để xem chi tiết'
          : tx.isCompensating
          ? 'Bút toán đảo ngược chiều bù trừ cho phiếu gốc — bấm để xem chi tiết'
          : 'Bấm để xem chi tiết giao dịch'
      }
      onClick={() => onViewDetail(tx)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onViewDetail(tx);
        }
      }}
    >
      <td>
        <span className="cb-code-badge">{tx.transactionCode}</span>
      </td>

      <td className="cb-cell-time">{formatDateTimeShort(tx.createdAt)}</td>

      <td>
        <div className="cb-cell-primary">{tx.accountName}</div>
        {tx.referenceDocId && (
          <div className="cb-subtext">Chứng từ: {tx.referenceDocId}</div>
        )}
      </td>

      <td>
        <div className="cb-cell-category">
          {tx.isCompensating ? (
            <span className="cb-reversal-title">
              <CornerUpLeft size={13} aria-hidden="true" />
              <span>Đảo: {tx.category}</span>
            </span>
          ) : (
            tx.category
          )}
        </div>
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
    </tr>
  );
};
