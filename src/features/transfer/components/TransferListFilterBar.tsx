import React from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '../../../components/common';

const TRANSFER_STATUS_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'Pending', label: 'Chờ xuất kho' },
  { value: 'InTransit', label: 'Đang chuyển' },
  { value: 'Completed', label: 'Hoàn tất' },
  { value: 'Completed_Discrepancy', label: 'Hoàn tất có chênh lệch' },
  { value: 'Returned', label: 'Đã hoàn trả kho nguồn' },
  { value: 'Cancelled', label: 'Đã hủy' },
];

const RECV_STATUS_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'all', label: 'Tất cả tình trạng nhận' },
  { value: 'match', label: 'Đủ hàng (Khớp số lượng)' },
  { value: 'mismatch', label: 'Có chênh lệch / hư hại' },
];

const TIME_RANGE_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'this_month', label: 'Tháng này' },
  { value: 'all', label: 'Tất cả thời gian' },
  { value: 'custom', label: 'Tùy chọn ngày' },
];

const DATE_FIELD_OPTIONS: readonly SelectDropdownOption[] = [
  { value: 'transfer', label: 'Ngày chuyển' },
  { value: 'receive', label: 'Ngày nhận' },
];

export interface TransferListFilterBarProps {
  searchInput: string;
  fromBranchId: string;
  toBranchId: string;
  statusDropdown: string;
  recvStatus: 'all' | 'match' | 'mismatch';
  timeRange: 'all' | 'this_month' | 'custom';
  customDate: string;
  dateField: 'transfer' | 'receive';
  fromBranchOptions: readonly SelectDropdownOption[];
  toBranchOptions: readonly SelectDropdownOption[];
  onSearchInputChange: (value: string) => void;
  onApplySearch: () => void;
  onFromBranchChange: (value: string) => void;
  onToBranchChange: (value: string) => void;
  onStatusDropdownChange: (value: string) => void;
  onRecvStatusChange: (value: 'all' | 'match' | 'mismatch') => void;
  onTimeRangeChange: (value: 'all' | 'this_month' | 'custom') => void;
  onCustomDateChange: (value: string) => void;
  onDateFieldChange: (value: 'transfer' | 'receive') => void;
  onResetFilters: () => void;
}

/**
 * Filter bar for TransferListPage (4x2 CSS grid using shared SelectDropdown controls).
 */
export const TransferListFilterBar: React.FC<TransferListFilterBarProps> = ({
  searchInput,
  fromBranchId,
  toBranchId,
  statusDropdown,
  recvStatus,
  timeRange,
  customDate,
  dateField,
  fromBranchOptions,
  toBranchOptions,
  onSearchInputChange,
  onApplySearch,
  onFromBranchChange,
  onToBranchChange,
  onStatusDropdownChange,
  onRecvStatusChange,
  onTimeRangeChange,
  onCustomDateChange,
  onDateFieldChange,
  onResetFilters,
}) => (
  <div className="so-list-filter" style={{ marginBottom: 8 }}>
    <div className="so-filter-grid-4">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 65 }}>
          Tìm kiếm:
        </label>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <input
            type="text"
            className="so-list-filter-input"
            style={{ width: '100%', paddingLeft: 28 }}
            placeholder="Mã phiếu, ghi chú..."
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onApplySearch();
            }}
          />
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#94a3b8',
            }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 60 }}>
          Kho gửi:
        </label>
        <div className={`transfer-filter-select${fromBranchId ? ' transfer-filter-select--active' : ''}`}>
          <SelectDropdown
            ariaLabel="Lọc theo kho gửi"
            value={fromBranchId}
            options={fromBranchOptions}
            onChange={onFromBranchChange}
            fullWidth
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 65 }}>
          Kho nhận:
        </label>
        <div className={`transfer-filter-select${toBranchId ? ' transfer-filter-select--active' : ''}`}>
          <SelectDropdown
            ariaLabel="Lọc theo kho nhận"
            value={toBranchId}
            options={toBranchOptions}
            onChange={onToBranchChange}
            fullWidth
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 68 }}>
          Trạng thái:
        </label>
        <div className={`transfer-filter-select${statusDropdown !== 'ALL' ? ' transfer-filter-select--active' : ''}`}>
          <SelectDropdown
            ariaLabel="Lọc theo trạng thái phiếu chuyển"
            value={statusDropdown}
            options={TRANSFER_STATUS_OPTIONS}
            onChange={onStatusDropdownChange}
            fullWidth
          />
        </div>
      </div>
    </div>

    <div className="so-filter-grid-4 so-filter-grid-row2">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 65 }}>
          Nhận hàng:
        </label>
        <div className={`transfer-filter-select${recvStatus !== 'all' ? ' transfer-filter-select--active' : ''}`}>
          <SelectDropdown
            ariaLabel="Lọc theo tình trạng nhận hàng"
            value={recvStatus}
            options={RECV_STATUS_OPTIONS}
            onChange={(val) => onRecvStatusChange(val as 'all' | 'match' | 'mismatch')}
            fullWidth
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 60 }}>
          Thời gian:
        </label>
        <div
          className={`transfer-filter-select${timeRange !== 'all' ? ' transfer-filter-select--active' : ''}`}
          style={timeRange === 'custom' ? { flex: '0 0 112px' } : undefined}
        >
          <SelectDropdown
            ariaLabel="Lọc theo khoảng thời gian"
            value={timeRange}
            options={TIME_RANGE_OPTIONS}
            onChange={(val) => onTimeRangeChange(val as 'all' | 'this_month' | 'custom')}
            fullWidth
          />
        </div>
        {timeRange === 'custom' && (
          <input
            type="date"
            className="so-list-filter-input"
            style={{ flex: 1, minWidth: 105 }}
            value={customDate}
            onChange={(e) => onCustomDateChange(e.target.value)}
          />
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <label className="so-list-filter-label" style={{ minWidth: 60 }}>
          Lọc theo:
        </label>
        <div className="transfer-filter-select">
          <SelectDropdown
            ariaLabel="Lọc theo loại ngày"
            value={dateField}
            options={DATE_FIELD_OPTIONS}
            onChange={(val) => onDateFieldChange(val as 'transfer' | 'receive')}
            fullWidth
          />
        </div>
      </div>

      <div
        className="so-list-filter-actions"
        style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', width: '100%' }}
      >
        <button
          type="button"
          className="so-list-filter-search transfer-filter-icon-btn"
          onClick={onApplySearch}
          aria-label="Tìm kiếm"
          title="Tìm kiếm theo tiêu chí đã chọn"
        >
          <Search size={15} />
        </button>
        <button
          type="button"
          className="so-list-filter-reset transfer-filter-icon-btn"
          onClick={onResetFilters}
          aria-label="Đặt lại"
          title="Xóa bộ lọc về mặc định"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  </div>
);
