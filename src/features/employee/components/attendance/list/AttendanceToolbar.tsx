/**
 * Thanh tiêu đề, banner trạng thái đã vào ca POS (dành cho nhân viên),
 * và thanh công cụ tìm kiếm / chi nhánh / điều hướng tuần / nút Duyệt chấm công của `AttendancePage`.
 */
import React from 'react';
import {
  Search,
  ClipboardCheck,
  RefreshCw,
  RotateCw,
  Building2,
  Camera,
  Store,
} from 'lucide-react';
import type { ScheduleResponse } from '../../../api/scheduleApi';
import type { ActiveBranch } from '../../../hooks/useActiveBranch';
import { formatAttendanceTime } from './attendancePageUtils';

export interface AttendanceToolbarProps {
  isStoreOwnerOrAdmin: boolean;
  isEmployeeRole: boolean;
  isLoading: boolean;
  activeBranch: ActiveBranch | null;
  searchEmployee: string;
  onSearchChange: (value: string) => void;
  weekLabel: string;
  weekOffset: number;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onCurrentWeek: () => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onOpenFaceId: () => void;
  onOpenApprovalModal: () => void;
  pendingAttendanceCount: number;
  activeCheckedInToday: ScheduleResponse | null;
  onGoToPos: () => void;
}

export const AttendanceToolbar: React.FC<AttendanceToolbarProps> = ({
  isStoreOwnerOrAdmin,
  isEmployeeRole,
  isLoading,
  activeBranch,
  searchEmployee,
  onSearchChange,
  weekLabel,
  weekOffset,
  onPrevWeek,
  onNextWeek,
  onCurrentWeek,
  onResetFilters,
  onRefresh,
  onOpenFaceId,
  onOpenApprovalModal,
  pendingAttendanceCount,
  activeCheckedInToday,
  onGoToPos,
}) => {
  const hasActiveFilters = (!isEmployeeRole && Boolean(searchEmployee.trim())) || weekOffset !== 0;

  return (
    <>
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 className="emp-header-title" style={{ margin: 0 }}>
            <span>Bảng chấm công</span>
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {!isStoreOwnerOrAdmin && (
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              onClick={onOpenFaceId}
              title="Chấm công AI FaceID"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#0F766E',
                borderColor: '#0F766E',
              }}
            >
              <Camera size={16} />
              <span>Chấm công AI FaceID</span>
            </button>
          )}
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={15} className={isLoading ? 'emp-spin' : ''} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {/* Banner trạng thái đã chấm công vào ca hôm nay -> nút vào POS */}
      {isEmployeeRole && activeCheckedInToday && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 10,
            backgroundColor: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#065F46',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
            <ClipboardCheck size={18} color="#059669" />
            <span>
              {`Đã chấm công vào ca hôm nay (${activeCheckedInToday.shiftName || 'Ca trực'}) lúc ${formatAttendanceTime(activeCheckedInToday.checkInTime) || '--:--'}.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToPos}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: '#0F766E',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Store size={15} />
            <span>Vào màn hình Bán hàng POS</span>
          </button>
        </div>
      )}

      {/* Toolbar & Filters */}
      <div className="emp-header-bar" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {!isEmployeeRole && (
            <div className="emp-search-box" style={{ width: 280, position: 'relative' }}>
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo mã, tên NV..."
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
            <span
              className="emp-date-navigator-label"
              onClick={onCurrentWeek}
              style={{ cursor: 'pointer' }}
              title="Nhấn để về tuần hiện tại"
            >
              {weekLabel}
            </span>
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

        <div className="emp-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary emp-approval-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={onOpenApprovalModal}
            >
              <ClipboardCheck size={15} />
              <span>Duyệt chấm công</span>
              {pendingAttendanceCount > 0 && (
                <span className="emp-pending-badge">{pendingAttendanceCount}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
};
