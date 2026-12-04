import type { FC, KeyboardEvent } from 'react';
import { Search, Calendar, RotateCcw } from 'lucide-react';
import type { AccountingModeFilter } from '../types/cashbook.types';
import type { CashbookFundTab } from './CashbookFundCards';
import type { CashbookDraftFilter } from '../utils/cashbookFormatters';
import { CashbookFilterSelect } from './CashbookFilterSelect';

interface CashbookFilterBarProps {
  activeFund: CashbookFundTab;
  draftFilter: CashbookDraftFilter;
  onChangeSearch: (value: string) => void;
  onChangeFund: (fund: CashbookFundTab) => void;
  onChangeType: (type: 'ALL' | 'RECEIPT' | 'PAYMENT') => void;
  onChangeAccountingMode: (mode: AccountingModeFilter) => void;
  onChangeStartDate: (date: string) => void;
  onChangeEndDate: (date: string) => void;
  onApply: () => void;
  onReset: () => void;
}

const FUND_OPTIONS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'TILL', label: 'Két quầy' },
  { value: 'SAFE', label: 'Két sắt chi nhánh' },
  { value: 'BANK', label: 'Ngân hàng' },
];

const VOUCHER_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'RECEIPT', label: 'Phiếu thu' },
  { value: 'PAYMENT', label: 'Phiếu chi' },
];

const TAX_MODE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'INCLUDED', label: 'Tính vào thuế HKD' },
  { value: 'EXCLUDED', label: 'Không tính thuế / Nội bộ' },
  { value: 'REVIEW', label: 'Cần rà soát' },
];

/**
 * Thanh lọc 1 dòng cho Sổ quỹ thu chi:
 * tìm kiếm mã/diễn giải, chọn Quỹ, Loại phiếu, Phân loại thuế HKD và khoảng ngày.
 */
export const CashbookFilterBar: FC<CashbookFilterBarProps> = ({
  activeFund,
  draftFilter,
  onChangeSearch,
  onChangeFund,
  onChangeType,
  onChangeAccountingMode,
  onChangeStartDate,
  onChangeEndDate,
  onApply,
  onReset,
}) => {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') onApply();
  };

  return (
    <div className="po-unified-bar">
      <div className="po-ctrl-search" style={{ width: 195, flex: '0 0 195px' }}>
        <Search size={14} className="po-ctrl-search-icon" />
        <input
          type="text"
          className="po-ctrl-search-input"
          placeholder="Mã phiếu, diễn giải..."
          value={draftFilter.searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
          onKeyDown={handleKeyDown}
        />
      </div>

      <div className="po-bar-divider" />

      <div className="po-bar-group">
        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Quỹ:</span>
        <CashbookFilterSelect
          ariaLabel="Quỹ"
          minWidth={128}
          value={activeFund}
          options={FUND_OPTIONS}
          onChange={(val) => onChangeFund(val as CashbookFundTab)}
        />
      </div>

      <div className="po-bar-divider" />

      <div className="po-bar-group">
        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Loại:</span>
        <CashbookFilterSelect
          ariaLabel="Loại phiếu"
          minWidth={102}
          value={draftFilter.transactionType}
          options={VOUCHER_TYPE_OPTIONS}
          onChange={(val) => onChangeType(val as 'ALL' | 'RECEIPT' | 'PAYMENT')}
        />
      </div>

      <div className="po-bar-divider" />

      <div className="po-bar-group">
        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Thuế:</span>
        <CashbookFilterSelect
          ariaLabel="Phân loại thuế"
          minWidth={124}
          value={draftFilter.accountingMode}
          options={TAX_MODE_OPTIONS}
          onChange={(val) => onChangeAccountingMode(val as AccountingModeFilter)}
        />
      </div>

      <div className="po-bar-divider" />

      <div className="po-bar-group">
        <Calendar size={14} color="#64748b" />
        <input
          type="date"
          aria-label="Từ ngày"
          className="po-ctrl-date"
          style={{ width: 120 }}
          value={draftFilter.startDate}
          onChange={(e) => onChangeStartDate(e.target.value)}
        />
        <span style={{ color: '#94a3b8' }}>—</span>
        <input
          type="date"
          aria-label="Đến ngày"
          className="po-ctrl-date"
          style={{ width: 120 }}
          value={draftFilter.endDate}
          onChange={(e) => onChangeEndDate(e.target.value)}
        />
      </div>

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          className="po-btn po-btn-primary cb-filter-icon-btn"
          aria-label="Tìm kiếm"
          title="Tìm kiếm"
          onClick={onApply}
        >
          <Search size={14} />
        </button>
        <button
          type="button"
          className="po-btn po-btn-secondary cb-filter-icon-btn"
          aria-label="Đặt lại"
          title="Đặt lại"
          onClick={onReset}
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
};
