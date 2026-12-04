/**
 * Modal Chi tiết & Chấm công thủ công (`AttendanceDetailModal`).
 * - Vai trò Nhân viên (`isReadOnly = true`): hiển thị `StaffAttendanceDetailView`.
 * - Vai trò Chủ cửa hàng / Quản lý: cho phép đổi ca, chấm công 3 chế độ (`AttendanceModeSection`)
 *   và hủy kết quả chấm công có xác nhận lý do (`ConfirmModal`).
 */
import React from 'react';
import { Building2, Trash2, X, Loader2 } from 'lucide-react';
import type { AttendanceRecord } from '../../../types';
import type { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import { NotificationModal, ConfirmModal } from '../../../../../components/common';
import { getOwnerStatusMeta } from './attendanceDetailUtils';
import { useAttendanceDetail } from './useAttendanceDetail';
import { StaffAttendanceDetailView } from './StaffAttendanceDetailView';
import { AttendanceModeSection } from './AttendanceModeSection';

export interface AttendanceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  record: AttendanceRecord | null;
  onUpdateStatus?: (recordId: string, newStatus: AttendanceRecord['status']) => void;
  onSaved?: () => void;
  isReadOnly?: boolean;
  onRequestIncident?: (record: AttendanceRecord, type: ScheduleRequestType) => void;
}

interface OwnerAttendanceDetailContentProps {
  record: AttendanceRecord;
  onClose: () => void;
  onUpdateStatus?: (recordId: string, newStatus: AttendanceRecord['status']) => void;
  onSaved?: () => void;
}

const OwnerAttendanceDetailContent: React.FC<OwnerAttendanceDetailContentProps> = ({
  record,
  onClose,
  onUpdateStatus,
  onSaved,
}) => {
  const {
    availableShifts,
    selectedShiftId,
    isLoadingShifts,
    isSaving,
    isResetting,
    scheduleDetail,
    note,
    setNote,
    attendanceType,
    setAttendanceType,
    hasCheckIn,
    setHasCheckIn,
    checkInTime,
    setCheckInTime,
    hasCheckOut,
    setHasCheckOut,
    checkOutTime,
    setCheckOutTime,
    hasAttendanceData,
    isFaceIdAttendance,
    confirmResetOpen,
    setConfirmResetOpen,
    resetReason,
    setResetReason,
    resetReasonError,
    setResetReasonError,
    notification,
    setNotification,
    showInfoModal,
    handleSelectShift,
    handleSave,
    handleResetAttendance,
    handleConfirmResetAttendance,
  } = useAttendanceDetail({ record, onUpdateStatus, onSaved });

  const statusMeta = getOwnerStatusMeta(record, scheduleDetail);

  return (
    <div
      className="emp-modal-overlay"
      style={{ zIndex: 1100, padding: 16, boxSizing: 'border-box', overflow: 'hidden' }}
    >
      <div
        className="emp-modal-card"
        style={{
          width: '100%',
          maxWidth: 'min(920px, 100%)',
          height: 'auto',
          minHeight: 'min(620px, calc(100dvh - 32px))',
          maxHeight: 'calc(100dvh - 32px)',
          borderRadius: 16,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{
            background: '#F8FAFC',
            padding: '16px 20px',
            flexShrink: 0,
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0F172A' }}>
              Chấm công
            </h3>
            <div
              style={{
                fontSize: 13,
                color: '#64748B',
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
                overflowWrap: 'anywhere',
              }}
            >
              <span>
                <b>{record.employeeName}</b>
              </span>
              <span style={{ color: '#CBD5E1' }}>|</span>
              <span>{record.employeeCode}</span>
              <span style={{ color: '#CBD5E1' }}>|</span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  color: '#0F766E',
                  fontWeight: 600,
                }}
              >
                <Building2 size={13} style={{ flexShrink: 0 }} />
                {record.branchName || record.gpsLocation || 'Chi nhánh'}
              </span>
              <span style={{ color: '#CBD5E1' }}>|</span>
              <span style={{ color: statusMeta.color, fontWeight: 600 }}>{statusMeta.text}</span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            title="Đóng"
            style={{ flexShrink: 0 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div
          className="emp-modal-body"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          {/* Thông tin chung */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              paddingBottom: 16,
              borderBottom: '1px solid #E2E8F0',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
              <span style={{ width: 112, flexShrink: 0, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Thời gian
              </span>
              <span style={{ flex: '1 1 220px', minWidth: 0, fontSize: 13, color: '#334155' }}>
                Thứ {record.dayOfWeek ? record.dayOfWeek.replace('T', '') : '2'}, {record.dateStr}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
              <span style={{ width: 112, flexShrink: 0, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Chi nhánh
              </span>
              <span
                style={{
                  flex: '1 1 220px',
                  minWidth: 0,
                  fontSize: 13,
                  color: '#0F766E',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  overflowWrap: 'anywhere',
                }}
              >
                <Building2 size={15} style={{ flexShrink: 0 }} />
                {record.branchName || record.gpsLocation || 'Chi nhánh mặc định'}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
              <span style={{ width: 112, flexShrink: 0, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Ca làm việc
              </span>
              <div style={{ flex: '1 1 220px', minWidth: 0, maxWidth: 540 }}>
                <select
                  className="emp-form-select"
                  style={{ width: '100%', minWidth: 0, height: 36, fontSize: 13, boxSizing: 'border-box' }}
                  value={selectedShiftId}
                  onChange={(e) => handleSelectShift(e.target.value)}
                  disabled={isLoadingShifts}
                >
                  {isLoadingShifts ? (
                    <option value="">Đang tải ca làm việc từ chi nhánh...</option>
                  ) : availableShifts.length === 0 ? (
                    <option value="">{record.shiftName || 'Không có ca mẫu cấu hình'}</option>
                  ) : (
                    availableShifts.map((sc) => {
                      const timeStr = `${sc.startTime ? sc.startTime.substring(0, 5) : ''} - ${
                        sc.endTime ? sc.endTime.substring(0, 5) : ''
                      }`;
                      return (
                        <option key={sc.id} value={sc.id}>
                          {sc.shiftName} ({timeStr})
                          {sc.durationHours ? ` • ${sc.durationHours}h` : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '6px 12px' }}>
              <span
                style={{
                  width: 112,
                  flexShrink: 0,
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#0F172A',
                  paddingTop: 8,
                }}
              >
                Ghi chú
              </span>
              <div style={{ flex: '1 1 220px', minWidth: 0, maxWidth: 540 }}>
                <textarea
                  className="emp-form-textarea"
                  rows={3}
                  maxLength={255}
                  placeholder="Nhập ghi chú hoặc lý do điều chỉnh công (nếu có)..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  style={{
                    fontSize: 13,
                    minHeight: 68,
                    maxHeight: 120,
                    lineHeight: 1.5,
                    resize: 'vertical',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    width: '100%',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#0F766E';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(15, 118, 110, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = '#CBD5E1';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
              </div>
            </div>
          </div>

          <AttendanceModeSection
            attendanceType={attendanceType}
            durationHours={scheduleDetail?.durationHours ?? record.workHours ?? 0}
            hasCheckIn={hasCheckIn}
            checkInTime={checkInTime}
            hasCheckOut={hasCheckOut}
            checkOutTime={checkOutTime}
            onChangeType={setAttendanceType}
            onToggleCheckIn={setHasCheckIn}
            onChangeCheckInTime={setCheckInTime}
            onToggleCheckOut={setHasCheckOut}
            onChangeCheckOutTime={setCheckOutTime}
            onShowInfo={showInfoModal}
          />
        </div>

        {/* Footer */}
        <div
          className="emp-modal-footer"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 20px',
            background: '#F8FAFC',
            flexShrink: 0,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                color: '#DC2626',
                borderColor: '#FECACA',
                background: '#FEF2F2',
                opacity: !hasAttendanceData ? 0.45 : 1,
                cursor: !hasAttendanceData ? 'not-allowed' : 'pointer',
              }}
              onClick={handleResetAttendance}
              disabled={!hasAttendanceData || isSaving || isResetting}
              title={
                !hasAttendanceData
                  ? 'Ca làm việc chưa có dữ liệu chấm công để hủy'
                  : 'Hủy kết quả chấm công và đưa ca về trạng thái chờ vào ca'
              }
            >
              <Trash2 size={14} />
              <span>Hủy chấm công</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={isSaving || isResetting}
              style={{ fontSize: 13, minWidth: 90 }}
            >
              Bỏ qua
            </button>
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              onClick={handleSave}
              disabled={isSaving || isResetting}
              style={{
                fontSize: 13,
                minWidth: 90,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              {isSaving && <Loader2 size={14} className="emp-spin" />}
              <span>{isSaving ? 'Đang lưu...' : 'Lưu'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Confirm hủy chấm công */}
      <ConfirmModal
        isOpen={confirmResetOpen}
        onClose={() => !isResetting && setConfirmResetOpen(false)}
        onConfirm={handleConfirmResetAttendance}
        title="Hủy kết quả chấm công"
        message={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
            <p style={{ margin: 0 }}>
              Bạn có chắc chắn muốn hủy kết quả chấm công của nhân viên <b>{record.employeeName}</b>{' '}
              cho ca <b>{record.shiftName}</b> ({record.dateStr})?
            </p>
            <div
              style={{
                fontSize: 12.5,
                color: '#475569',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 6,
                padding: '8px 10px',
                lineHeight: 1.5,
              }}
            >
              Giờ vào/ra thực tế, dữ liệu FaceID, số phút đi muộn/về sớm/OT, và trạng thái nghỉ phép
              sẽ được đặt lại về trạng thái <b>Chờ vào ca</b> (vẫn giữ lịch phân ca).
            </div>
            <div>
              <label
                htmlFor="reset-attendance-reason"
                style={{
                  display: 'block',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#334155',
                  marginBottom: 4,
                }}
              >
                Lý do hủy chấm công{' '}
                {isFaceIdAttendance ? (
                  <span style={{ color: '#DC2626' }}>* (Bắt buộc với ca FaceID)</span>
                ) : (
                  <span style={{ color: '#64748B', fontWeight: 400 }}>(Không bắt buộc)</span>
                )}
              </label>
              <textarea
                id="reset-attendance-reason"
                rows={2}
                maxLength={255}
                value={resetReason}
                onChange={(e) => {
                  setResetReason(e.target.value);
                  if (resetReasonError) setResetReasonError('');
                }}
                placeholder={
                  isFaceIdAttendance
                    ? 'Nhập lý do hủy chấm công FaceID (VD: Chấm nhầm người, lỗi thiết bị POS...)'
                    : 'Nhập lý do hủy chấm công (nếu có)...'
                }
                disabled={isResetting}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  fontSize: 13,
                  borderRadius: 6,
                  border: resetReasonError ? '1px solid #DC2626' : '1px solid #CBD5E1',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                }}
              />
              {resetReasonError && (
                <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4 }}>
                  {resetReasonError}
                </div>
              )}
            </div>
          </div>
        }
        itemCode={record.employeeCode}
        confirmText="Đồng ý hủy"
        cancelText="Quay lại"
        loadingText="Đang hủy..."
        variant="danger"
        isLoading={isResetting}
      />

      <NotificationModal
        isOpen={notification.isOpen}
        onClose={() => {
          const shouldCloseParent = notification.closeParentOnDismiss;
          setNotification((prev) => ({ ...prev, isOpen: false, closeParentOnDismiss: false }));
          if (shouldCloseParent) onClose();
        }}
        type={notification.type}
        title={notification.title}
        message={notification.message}
        itemCode={record.employeeCode}
      />
    </div>
  );
};

export const AttendanceDetailModal: React.FC<AttendanceDetailModalProps> = ({
  isOpen,
  onClose,
  record,
  onUpdateStatus,
  onSaved,
  isReadOnly,
  onRequestIncident,
}) => {
  if (!isOpen || !record) return null;

  if (isReadOnly) {
    return (
      <StaffAttendanceDetailView
        record={record}
        onClose={onClose}
        onRequestIncident={onRequestIncident}
      />
    );
  }

  return (
    <OwnerAttendanceDetailContent
      record={record}
      onClose={onClose}
      onUpdateStatus={onUpdateStatus}
      onSaved={onSaved}
    />
  );
};

export default AttendanceDetailModal;
