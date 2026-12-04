/**
 * Thanh tiêu đề và bộ lọc của trang Bảng tính lương (`PayslipManagementPage`):
 * nút Tải lại, Khởi tạo bảng lương, tìm kiếm, chi nhánh đồng bộ, điều hướng kỳ tháng,
 * lọc trạng thái, Chi trả hàng loạt và dropdown Tính lại lương / Xuất Excel.
 */
import React from 'react';
import {
  Search,
  Plus,
  CreditCard,
  MoreHorizontal,
  Download,
  RefreshCw,
  RotateCw,
  Building2,
} from 'lucide-react';
import type { ActiveBranch } from '../../../hooks/useActiveBranch';

export interface PayslipToolbarProps {
  isOwnerOrAdmin: boolean;
  isLoading: boolean;
  isRecalculating: boolean;
  activeBranch: ActiveBranch | null;
  keyword: string;
  onKeywordChange: (value: string) => void;
  periodMonth: string;
  currentMonthIso: string;
  monthLabel: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  statusFilter: 'ALL' | 'UNPAID' | 'PAID';
  onStatusFilterChange: (value: 'ALL' | 'UNPAID' | 'PAID') => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onOpenCreate: () => void;
  selectedCount: number;
  onOpenBatchPay: () => void;
  showActionDropdown: boolean;
  onToggleActionDropdown: () => void;
  actionDropdownRef: React.RefObject<HTMLDivElement | null>;
  onRecalculateUnpaid: () => void;
  onExportExcel: () => void;
}

export const PayslipToolbar: React.FC<PayslipToolbarProps> = ({
  isOwnerOrAdmin,
  isLoading,
  isRecalculating,
  activeBranch,
  keyword,
  onKeywordChange,
  periodMonth,
  currentMonthIso,
  monthLabel,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  statusFilter,
  onStatusFilterChange,
  onResetFilters,
  onRefresh,
  onOpenCreate,
  selectedCount,
  onOpenBatchPay,
  showActionDropdown,
  onToggleActionDropdown,
  actionDropdownRef,
  onRecalculateUnpaid,
  onExportExcel,
}) => {
  const hasActiveFilters =
    Boolean(keyword.trim()) || statusFilter !== 'ALL' || periodMonth !== currentMonthIso;

  return (
    <>
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <h2 className="emp-header-title">
          <span>{isOwnerOrAdmin ? 'Bảng tính lương' : 'Phiếu lương của tôi'}</span>
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            <span>Tải lại</span>
          </button>

          {isOwnerOrAdmin && (
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={onOpenCreate}
            >
              <Plus size={16} />
              <span>Khởi tạo bảng lương</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & toolbar */}
      <div className="emp-header-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {isOwnerOrAdmin && (
            <div className="emp-search-box" style={{ width: 280, position: 'relative' }}>
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo mã, tên NV, ghi chú..."
                value={keyword}
                onChange={(e) => onKeywordChange(e.target.value)}
                style={{ paddingRight: keyword ? 36 : 16 }}
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => onKeywordChange('')}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    padding: 2,
                    fontSize: 18,
                    lineHeight: 1,
                  }}
                  title="Xóa tìm kiếm"
                >
                  ×
                </button>
              )}
            </div>
          )}

          {isOwnerOrAdmin && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                height: 36,
                padding: '0 14px',
                borderRadius: 8,
                background: '#F0FDFA',
                border: '1px solid #99F6E4',
                color: '#0F766E',
                fontSize: 13,
                fontWeight: 500,
              }}
              title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
            >
              <Building2 size={16} color="#0F766E" />
              <span>
                Chi nhánh:{' '}
                <strong style={{ fontWeight: 600 }}>
                  {activeBranch?.name || 'Tất cả chi nhánh'}
                </strong>
              </span>
            </div>
          )}

          {/* Điều hướng kỳ tháng */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onPrevMonth}
              title="Tháng trước"
            >
              &lt;
            </button>
            <span
              className="emp-date-navigator-label"
              onClick={onCurrentMonth}
              style={{ cursor: 'pointer' }}
              title="Nhấn để về tháng hiện tại"
            >
              {monthLabel}
            </span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onNextMonth}
              title="Tháng sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onCurrentMonth}
            title="Quay về tháng hiện tại"
            style={{
              height: 36,
              padding: '0 12px',
              fontSize: 13,
              fontWeight: 500,
              color: periodMonth === currentMonthIso ? '#0F766E' : '#475569',
              borderColor: periodMonth === currentMonthIso ? '#0F766E' : '#CBD5E1',
              backgroundColor: periodMonth === currentMonthIso ? '#F0FDFA' : '#FFFFFF',
              boxShadow:
                periodMonth === currentMonthIso ? '0 0 0 1px rgba(15, 118, 110, 0.2)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Tháng này
          </button>

          {isOwnerOrAdmin && (
            <select
              className="emp-filter-select"
              style={{ height: 36, fontSize: 13, width: 160 }}
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value as 'ALL' | 'UNPAID' | 'PAID')}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="UNPAID">Chưa thanh toán</option>
              <option value="PAID">Đã thanh toán</option>
            </select>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={onResetFilters}
              title="Xóa toàn bộ bộ lọc và từ khóa"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 12px',
                fontSize: 13,
                fontWeight: 500,
                color: hasActiveFilters ? '#EF4444' : '#94A3B8',
                background: hasActiveFilters ? '#FEE2E2' : '#F8FAFC',
                border: `1px solid ${hasActiveFilters ? '#FECACA' : '#E2E8F0'}`,
                borderRadius: 8,
                cursor: hasActiveFilters ? 'pointer' : 'not-allowed',
                transition: 'all 0.15s ease',
              }}
            >
              <RotateCw size={13} />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>

        {/* Nút hành động */}
        <div className="emp-header-actions">
          {isOwnerOrAdmin && selectedCount > 0 && (
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              onClick={onOpenBatchPay}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: '#0F766E',
              }}
            >
              <CreditCard size={15} />
              <span>Chi trả đã chọn ({selectedCount})</span>
            </button>
          )}

          <div ref={actionDropdownRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              style={{
                width: 40,
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onClick={onToggleActionDropdown}
            >
              <MoreHorizontal size={18} />
            </button>

            {showActionDropdown && (
              <div
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 0,
                  background: '#FFFFFF',
                  borderRadius: 12,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                  border: '1px solid #E2E8F0',
                  minWidth: 220,
                  zIndex: 1000,
                  overflow: 'hidden',
                }}
              >
                {isOwnerOrAdmin && (
                  <button
                    type="button"
                    style={{
                      width: '100%',
                      padding: '10px 16px',
                      textAlign: 'left',
                      background: 'transparent',
                      border: 'none',
                      fontSize: 13,
                      cursor: isRecalculating ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      color: '#0F766E',
                      fontWeight: 600,
                      borderBottom: '1px solid #F1F5F9',
                    }}
                    onClick={onRecalculateUnpaid}
                    disabled={isRecalculating}
                  >
                    <RefreshCw size={14} className={isRecalculating ? 'animate-spin' : ''} />
                    <span>
                      {isRecalculating ? 'Đang tính lại...' : `Tính lại lương kỳ ${monthLabel}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    fontSize: 13,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                  onClick={onExportExcel}
                >
                  <Download size={14} />
                  <span>Xuất file Excel</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
