/**
 * Thanh công cụ và bộ lọc cho trang Cấu hình ca làm việc (`ShiftConfigPage`).
 * Gồm: ô tìm kiếm, badge chi nhánh đồng bộ từ topbar, bộ lọc trạng thái,
 * nút Đặt lại bộ lọc, nút Thêm ca làm việc và nút Cài đặt chấm công.
 */
import React from 'react';
import { Search, Plus, RotateCw, Building2, Sliders } from 'lucide-react';
import type { ActiveBranch } from '../../../hooks/useActiveBranch';
import type { ShiftStatusFilter } from '../../../hooks/useShiftConfigList';

interface ShiftConfigToolbarProps {
  searchTerm: string;
  activeBranch: ActiveBranch | null;
  filterStatus: ShiftStatusFilter;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (status: ShiftStatusFilter) => void;
  onResetFilters: () => void;
  onOpenCreate: () => void;
  onOpenAttendanceConfig: () => void;
}

export const ShiftConfigToolbar: React.FC<ShiftConfigToolbarProps> = ({
  searchTerm,
  activeBranch,
  filterStatus,
  onSearchChange,
  onStatusFilterChange,
  onResetFilters,
  onOpenCreate,
  onOpenAttendanceConfig,
}) => {
  const hasActiveFilters = Boolean(searchTerm.trim()) || filterStatus !== 'all';

  return (
    <div
      style={{
        background: '#FFFFFF',
        borderRadius: 12,
        border: '1px solid #E2E8F0',
        padding: '12px 16px',
        marginBottom: 16,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
        {/* 1. Tìm kiếm */}
        <div className="emp-search-box" style={{ width: 280, position: 'relative' }}>
          <span className="emp-search-icon">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="Tìm theo ca làm việc..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{ paddingRight: searchTerm ? 36 : 16 }}
          />
          {searchTerm && (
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
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title="Xóa tìm kiếm"
            >
              &times;
            </button>
          )}
        </div>

        {/* 2. Chi nhánh đang áp dụng từ StoreOwnerLayout */}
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

        {/* 3. Lọc trạng thái */}
        <div style={{ minWidth: 150 }}>
          <select
            className="emp-form-select"
            style={{ height: 40, padding: '0 12px', fontSize: 13, background: '#F8FAFC' }}
            value={filterStatus}
            onChange={(e) => onStatusFilterChange(e.target.value as ShiftStatusFilter)}
          >
            <option value="all">Tất cả hoạt động</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>
        </div>

        {/* 4. Nút Đặt lại bộ lọc */}
        <button
          type="button"
          disabled={!hasActiveFilters}
          onClick={onResetFilters}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 40,
            padding: '0 14px',
            fontSize: 13,
            fontWeight: 500,
            color: hasActiveFilters ? '#EF4444' : '#94A3B8',
            background: hasActiveFilters ? '#FEE2E2' : '#F8FAFC',
            border: `1px solid ${hasActiveFilters ? '#FECACA' : '#E2E8F0'}`,
            borderRadius: 8,
            cursor: hasActiveFilters ? 'pointer' : 'not-allowed',
            transition: 'all 0.15s ease',
          }}
          title="Xóa toàn bộ bộ lọc và từ khóa"
        >
          <RotateCw size={13} />
          <span>Đặt lại bộ lọc</span>
        </button>
      </div>

      {/* Nút Thao tác */}
      <div className="emp-header-actions">
        <button
          type="button"
          className="emp-btn emp-btn-primary"
          onClick={onOpenCreate}
          style={{
            background: 'var(--blue-primary, #0F766E)',
            borderColor: 'var(--blue-primary, #0F766E)',
          }}
        >
          <Plus size={16} />
          <span>Thêm ca làm việc</span>
        </button>
        <button
          type="button"
          className="emp-btn emp-btn-secondary"
          onClick={onOpenAttendanceConfig}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <Sliders size={16} />
          <span>Cài đặt chấm công</span>
        </button>
      </div>
    </div>
  );
};
