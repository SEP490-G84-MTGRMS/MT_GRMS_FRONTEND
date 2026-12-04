/**
 * Thanh tiêu đề, nút thao tác chính (Tải lại, Lịch sử giao ca, Phân ca) và thanh bộ lọc tuần
 * (tìm kiếm, badge chi nhánh, điều hướng tuần, Tuần này, Đặt lại bộ lọc, chuyển chế độ xem)
 * cho `WorkSchedulePage`.
 */
import React from 'react';
import { Search, Plus, RefreshCw, RotateCw, Building2, Clock } from 'lucide-react';
import type { ActiveBranch } from '../../../hooks/useActiveBranch';

interface WorkScheduleToolbarProps {
  isEmployeeRole: boolean;
  isLoading: boolean;
  viewMode: 'by_employee' | 'by_shift';
  searchEmployee: string;
  activeBranch: ActiveBranch | null;
  weekLabel: string;
  weekOffset: number;
  onRefresh: () => void;
  onNavigateShiftHistory: () => void;
  onOpenAddModal: () => void;
  onSearchChange: (value: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onCurrentWeek: () => void;
  onResetFilters: () => void;
  onViewModeChange: (mode: 'by_employee' | 'by_shift') => void;
}

export const WorkScheduleToolbar: React.FC<WorkScheduleToolbarProps> = ({
  isEmployeeRole,
  isLoading,
  viewMode,
  searchEmployee,
  activeBranch,
  weekLabel,
  weekOffset,
  onRefresh,
  onNavigateShiftHistory,
  onOpenAddModal,
  onSearchChange,
  onPrevWeek,
  onNextWeek,
  onCurrentWeek,
  onResetFilters,
  onViewModeChange,
}) => {
  const hasActiveFilters = (!isEmployeeRole && Boolean(searchEmployee.trim())) || weekOffset !== 0;

  return (
    <>
      {/* Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h2 className="emp-header-title" style={{ margin: 0 }}>
            <span>Lịch làm việc</span>
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} className={isLoading ? 'spin' : ''} />
            <span>Tải lại</span>
          </button>

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 12px',
                fontSize: 13,
                fontWeight: 600,
                color: '#0F766E',
                borderColor: '#99F6E4',
                backgroundColor: '#F0FDFA',
                cursor: 'pointer',
                borderRadius: 8,
                transition: 'all 0.15s ease',
              }}
              onClick={onNavigateShiftHistory}
              title="Xem nhật ký lịch sử ca bán hàng và bàn giao quầy thu ngân"
            >
              <Clock size={15} />
              <span>Lịch sử giao ca</span>
            </button>
          )}

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={onOpenAddModal}
            >
              <Plus size={16} />
              <span>Phân ca</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Week Navigator Bar */}
      <div className="emp-header-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {!isEmployeeRole && (
            <div className="emp-search-box" style={{ width: 280, position: 'relative' }}>
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder={
                  viewMode === 'by_employee' ? 'Tìm theo mã, tên NV...' : 'Tìm theo tên, mã ca...'
                }
                value={searchEmployee}
                onChange={(e) => onSearchChange(e.target.value)}
                style={{ paddingRight: searchEmployee ? 36 : 16 }}
              />
              {searchEmployee && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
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

          {!isEmployeeRole && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                height: 40,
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

          {/* Điều hướng tuần */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onPrevWeek}
              title="Tuần trước"
            >
              &lt;
            </button>
            <span className="emp-date-navigator-label">{weekLabel}</span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onNextWeek}
              title="Tuần sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onCurrentWeek}
            title="Quay về tuần hiện tại (Thứ Hai - Chủ Nhật)"
            style={{
              height: 36,
              padding: '0 12px',
              fontSize: 13,
              fontWeight: 500,
              color: weekOffset === 0 ? '#0F766E' : '#475569',
              borderColor: weekOffset === 0 ? '#0F766E' : '#CBD5E1',
              backgroundColor: weekOffset === 0 ? '#F0FDFA' : '#FFFFFF',
              boxShadow: weekOffset === 0 ? '0 0 0 1px rgba(15, 118, 110, 0.2)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Tuần này
          </button>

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
        </div>

        <div className="emp-header-actions">
          <select
            className="emp-filter-select"
            style={{ width: 180 }}
            value={viewMode}
            onChange={(e) => onViewModeChange(e.target.value as 'by_employee' | 'by_shift')}
          >
            <option value="by_employee">Xem theo nhân viên</option>
            <option value="by_shift">Xem theo ca</option>
          </select>
        </div>
      </div>
    </>
  );
};
