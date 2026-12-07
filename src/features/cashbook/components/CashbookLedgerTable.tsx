import type { FC } from 'react';
import { CornerUpLeft } from 'lucide-react';
import { TablePagination } from '../../../components/common';
import type { LedgerTransaction } from '../types/cashbook.types';
import {
  formatDateTimeShort,
  formatVnd,
  resolveTaxTreatmentMeta,
} from '../utils/cashbookFormatters';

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

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50];

/**
 * Bảng danh sách chứng từ Sổ quỹ 6 cột + chân trang phân trang dùng chung TablePagination:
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
  return (
    <div className="cb-table-card">
      <div className="cb-table-scroll">
        <table className="cb-table">
          <colgroup>
            <col style={{ width: '16%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '23%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
          </colgroup>
          <thead>
            <tr>
              <th className="cb-align-left">Mã phiếu</th>
              <th className="cb-align-center">Thời gian</th>
              <th className="cb-align-left">Quỹ / tài khoản</th>
              <th className="cb-align-left">Loại thu chi</th>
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

      {/* Chân trang phân trang dùng chung (đồng nhất với trang Khách hàng & toàn hệ thống) */}
      <TablePagination
        currentPage={pageIndex}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        itemLabel="phiếu"
        isLoading={isLoading}
        onPageChange={onChangePageIndex}
        onPageSizeChange={onChangePageSize}
      />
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
        <span className="cb-code-badge" title={tx.transactionCode}>
          {tx.transactionCode}
        </span>
      </td>

      <td className="cb-cell-time">{formatDateTimeShort(tx.createdAt)}</td>

      <td>
        <div className="cb-cell-primary">{tx.accountName}</div>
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
      </td>
    </tr>
  );
};
