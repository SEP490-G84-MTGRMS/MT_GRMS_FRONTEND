/**
 * Thanh tiêu đề và bộ lọc cho trang Duyệt đơn yêu cầu (`ApprovalRequestsPage`):
 * tìm kiếm theo mã/tên/lý do, hiển thị chi nhánh đang chọn, lọc theo loại đơn & trạng thái,
 * nút Đặt lại bộ lọc và nút Làm mới.
 */
import React from 'react';
import { Search, RotateCw, Building2 } from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleApprovalStatus,
} from '../../../types/scheduleApprovalTypes';
import type { ActiveBranch } from '../../../hooks/useActiveBranch';

export interface ApprovalRequestsToolbarProps {
  isLoading: boolean;
  searchTerm: string;
  activeBranch: ActiveBranch | null;
  selectedType: string;
  selectedStatus: string;
  hasActiveFilters: boolean;
  onRefresh: () => void;
  onSearchChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onResetFilters: () => void;
}

export const ApprovalRequestsToolbar: React.FC<ApprovalRequestsToolbarProps> = ({
  isLoading,
  searchTerm,
  activeBranch,
  selectedType,
  selectedStatus,
  hasActiveFilters,
  onRefresh,
  onSearchChange,
  onTypeChange,
  onStatusChange,
  onResetFilters,
}) => {
  return (
    <>
      {/* Title bar */}
      <div
        style={{
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h2 className="emp-header-title" style={{ margin: 0 }}>
          <span>Duyệt đơn yêu cầu</span>
        </h2>

        <button
          type="button"
          onClick={onRefresh}
          className="emp-btn emp-btn-secondary"
          style={{ height: 38, padding: '0 14px', fontSize: 13, gap: 6 }}
          title="Tải lại dữ liệu"
        >
          <RotateCw size={15} className={isLoading ? 'animate-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filter bar */}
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
          {/* Ô tìm kiếm */}
          <div className="emp-search-box" style={{ width: 300, position: 'relative' }}>
            <span className="emp-search-icon">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Tìm theo mã NV, tên, lý do..."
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

          {/* Chi nhánh đồng bộ từ StoreOwnerLayout */}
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

          {/* Lọc Loại đơn */}
          <div style={{ minWidth: 170 }}>
            <select
              className="emp-form-select"
              style={{ height: 40, padding: '0 12px', fontSize: 13, background: '#F8FAFC' }}
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
            >
              <option value="ALL">Tất cả loại đơn</option>
              <option value={ScheduleRequestType.Overtime}>Làm thêm giờ (OT)</option>
              <option value={ScheduleRequestType.CheckInIncident}>Sự cố Check-in (Vào ca)</option>
              <option value={ScheduleRequestType.CheckOutIncident}>Sự cố Check-out (Ra ca)</option>
              <option value={ScheduleRequestType.ShiftSwap}>Đổi ca làm việc</option>
              <option value={ScheduleRequestType.LeaveRequest}>Xin nghỉ ca</option>
            </select>
          </div>

          {/* Lọc Trạng thái duyệt */}
          <div style={{ minWidth: 150 }}>
            <select
              className="emp-form-select"
              style={{ height: 40, padding: '0 12px', fontSize: 13, background: '#F8FAFC' }}
              value={selectedStatus}
              onChange={(e) => onStatusChange(e.target.value)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value={ScheduleApprovalStatus.Pending}>Chờ duyệt</option>
              <option value={ScheduleApprovalStatus.Approved}>Đã duyệt</option>
              <option value={ScheduleApprovalStatus.Rejected}>Đã từ chối</option>
            </select>
          </div>

          {/* Nút Đặt lại bộ lọc */}
          <button
            type="button"
            onClick={onResetFilters}
            disabled={!hasActiveFilters}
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
      </div>
    </>
  );
};
