import { useState, useEffect, type FC, type KeyboardEvent } from 'react';
import { Search, RotateCcw, X } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '../../../components/common/SelectDropdown/SelectDropdown';
import type { DebtFilterStatus } from '../types/customer.types';

const DEBT_STATUS_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'DEBT', label: 'Có công nợ' },
  { value: 'NO_DEBT', label: 'Không có nợ' },
];

const SORT_ORDER_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'name_asc', label: 'Tên A - Z' },
  { value: 'name_desc', label: 'Tên Z - A' },
  { value: 'debt_desc', label: 'Công nợ giảm dần' },
  { value: 'debt_asc', label: 'Công nợ tăng dần' },
  { value: 'points_desc', label: 'Điểm tích lũy cao nhất' },
  { value: 'created_desc', label: 'Mới tạo gần đây' },
];

const TIME_RANGE_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'ALL', label: 'Tất cả thời gian' },
  { value: 'this_month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'this_year', label: 'Năm nay' },
];

export interface CustomerFilterBarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  selectedDebtStatus: DebtFilterStatus;
  onDebtStatusChange: (val: DebtFilterStatus) => void;
  sortOrder?: string;
  onSortOrderChange?: (sort: string) => void;
  timeRange?: string;
  onTimeRangeChange?: (range: string) => void;
  onSearchSubmit?: () => void;
  onResetFilters?: () => void;
}

export const CustomerFilterBar: FC<CustomerFilterBarProps> = ({
  searchTerm,
  onSearchChange,
  selectedDebtStatus,
  onDebtStatusChange,
  sortOrder = 'name_asc',
  onSortOrderChange,
  timeRange = 'ALL',
  onTimeRangeChange,
  onSearchSubmit,
  onResetFilters,
}) => {
  const [searchInput, setSearchInput] = useState(searchTerm);

  useEffect(() => {
    setSearchInput(searchTerm);
  }, [searchTerm]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSearchChange(searchInput);
      onSearchSubmit?.();
    }
  };

  const handleManualSearch = () => {
    onSearchChange(searchInput);
    onSearchSubmit?.();
  };

  const handleReset = () => {
    setSearchInput('');
    if (onResetFilters) {
      onResetFilters();
      return;
    }
    onSearchChange('');
    onDebtStatusChange('ALL');
    onSortOrderChange?.('name_asc');
    onTimeRangeChange?.('ALL');
  };

  const isFiltered =
    Boolean(searchTerm) ||
    selectedDebtStatus !== 'ALL' ||
    timeRange !== 'ALL' ||
    sortOrder !== 'name_asc';

  return (
    <div className="so-list-filter" style={{ marginBottom: 8 }}>
      {/* ── ROW 1: 3-column grid (Search, Debt Status, Sort) ── */}
      <div className="so-filter-grid-3">
        {/* Col 1: Search keyword (name, phone, code) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="so-list-filter-label" style={{ minWidth: 65 }}>Tìm kiếm:</span>
          <div style={{ position: 'relative', width: '100%', minWidth: 0 }}>
            <input
              type="text"
              className="so-list-filter-input"
              style={{ width: '100%', minWidth: 0, paddingLeft: 28, paddingRight: 24 }}
              placeholder="Tên, SĐT, mã KH..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94a3b8',
                pointerEvents: 'none',
              }}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  onSearchChange('');
                }}
                title="Xóa ô tìm kiếm"
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'inline-flex',
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Col 2: Debt status dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="so-list-filter-label" style={{ minWidth: 65 }}>Công nợ:</span>
          <div className={`crm-filter-select${selectedDebtStatus !== 'ALL' ? ' crm-filter-select--active' : ''}`}>
            <SelectDropdown
              ariaLabel="Lọc theo trạng thái công nợ"
              value={selectedDebtStatus}
              options={DEBT_STATUS_OPTIONS}
              onChange={(val) => onDebtStatusChange(val as DebtFilterStatus)}
              fullWidth
            />
          </div>
        </div>

        {/* Col 3: Sort order */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="so-list-filter-label" style={{ minWidth: 65 }}>Sắp xếp:</span>
          <div className={`crm-filter-select${sortOrder && sortOrder !== 'name_asc' ? ' crm-filter-select--active' : ''}`}>
            <SelectDropdown
              ariaLabel="Sắp xếp danh sách khách hàng"
              value={sortOrder}
              options={SORT_ORDER_OPTIONS}
              onChange={(val) => onSortOrderChange?.(val)}
              fullWidth
            />
          </div>
        </div>
      </div>

      {/* ── ROW 2: 3-column grid aligned with Row 1 ── */}
      <div className="so-filter-grid-3 so-filter-grid-row2">
        {/* Col 1: Created time range */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="so-list-filter-label" style={{ minWidth: 65 }}>Thời gian:</span>
          <div className={`crm-filter-select${timeRange && timeRange !== 'ALL' ? ' crm-filter-select--active' : ''}`}>
            <SelectDropdown
              ariaLabel="Khoảng thời gian tạo khách hàng"
              value={timeRange}
              options={TIME_RANGE_OPTIONS}
              onChange={(val) => onTimeRangeChange?.(val)}
              fullWidth
            />
          </div>
        </div>

        {/* Col 2: Indicator badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {isFiltered && (
            <span
              style={{
                fontSize: 11,
                color: '#0f766e',
                fontWeight: 700,
                backgroundColor: '#ccfbf1',
                padding: '3px 8px',
                borderRadius: 999,
                whiteSpace: 'nowrap',
              }}
            >
              Đang lọc
            </span>
          )}
        </div>

        {/* Col 3: Action buttons (icon-only) */}
        <div className="so-list-filter-actions" style={{ justifyContent: 'flex-end', width: '100%', gap: 6 }}>
          <button
            type="button"
            className="so-list-filter-search crm-filter-icon-btn"
            onClick={handleManualSearch}
            aria-label="Tìm kiếm"
            title="Tìm kiếm theo điều kiện đã nhập"
          >
            <Search size={15} />
          </button>
          <button
            type="button"
            className="so-list-filter-reset crm-filter-icon-btn"
            onClick={handleReset}
            aria-label="Đặt lại"
            title="Đặt lại toàn bộ bộ lọc"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomerFilterBar;

