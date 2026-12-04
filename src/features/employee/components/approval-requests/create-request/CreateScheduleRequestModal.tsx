/**
 * Modal tạo mới hoặc chỉnh sửa phiếu yêu cầu ca làm việc (Nghỉ phép, Đổi ca, Sự cố Check-in/Check-out, Làm thêm OT).
 * Lắp ghép hook `useCreateScheduleRequest` cùng `RequestTypeFieldsSection` và `EvidenceUploadSection`.
 */
import React from 'react';
import { X, Loader2, Calendar, AlertTriangle } from 'lucide-react';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { NotificationModal } from '../../../../../components/common';
import {
  SCHEDULE_REQUEST_OPTIONS,
  formatDateVn,
  safeFormatTime,
} from '../shared/approvalRequestMeta';
import type { ScheduleSelectionItem } from './scheduleRequestValidators';
import { useCreateScheduleRequest } from './useCreateScheduleRequest';
import { RequestTypeFieldsSection } from './RequestTypeFieldsSection';
import { EvidenceUploadSection } from './EvidenceUploadSection';

export type { ScheduleSelectionItem };

export interface CreateScheduleRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedule?: ScheduleSelectionItem | null;
  initialType?: ScheduleRequestType;
  editRequest?: ScheduleApprovalRequestDto | null;
  onSuccess?: () => void;
}

export const CreateScheduleRequestModal: React.FC<CreateScheduleRequestModalProps> = ({
  isOpen,
  onClose,
  schedule = null,
  initialType = ScheduleRequestType.LeaveRequest,
  editRequest = null,
  onSuccess,
}) => {
  const vm = useCreateScheduleRequest({
    isOpen,
    schedule,
    initialType,
    editRequest,
    onSuccess,
  });

  if (!isOpen) return null;

  if (vm.createdNotification.isOpen) {
    return (
      <NotificationModal
        isOpen={vm.createdNotification.isOpen}
        onClose={() => {
          vm.setCreatedNotification({ isOpen: false, requestTypeLabel: '', shiftInfo: '' });
          onClose();
        }}
        type="success"
        title={editRequest ? 'Cập nhật phiếu yêu cầu thành công' : 'Gửi phiếu yêu cầu thành công'}
        message={
          <div>
            <p style={{ margin: '0 0 6px' }}>
              Yêu cầu <strong>{vm.createdNotification.requestTypeLabel}</strong>
              {vm.createdNotification.shiftInfo ? (
                <>
                  {' '}
                  cho ca <strong>{vm.createdNotification.shiftInfo}</strong>
                </>
              ) : null}{' '}
              {editRequest ? 'đã được cập nhật thành công.' : 'đã được gửi thành công.'}
            </p>
            <p style={{ margin: 0, color: '#64748B', fontSize: 13 }}>
              Phiếu đang ở trạng thái chờ Store Owner xem xét và phê duyệt.
            </p>
          </div>
        }
        confirmText="Đóng"
      />
    );
  }

  return (
    <div className="emp-modal-overlay" style={{ zIndex: 1100 }}>
      <div
        className="emp-modal-box"
        style={{
          width: '100%',
          maxWidth: 760,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#FFFFFF',
          borderRadius: 14,
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 20px',
            borderBottom: '1px solid #E2E8F0',
            background: '#FFFFFF',
          }}
        >
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0F172A' }}>
            {editRequest ? 'Chỉnh sửa phiếu yêu cầu ca làm việc' : 'Tạo phiếu yêu cầu ca làm việc'}
          </h3>
          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={vm.handleSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: '1 1 auto',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div
            ref={vm.modalBodyRef}
            className="emp-modal-body"
            style={{
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              overflowY: 'auto',
              flex: '1 1 auto',
            }}
          >
            {/* Thông báo lỗi */}
            {vm.errorMessage && (
              <div
                style={{
                  padding: '10px 14px',
                  background: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  borderRadius: 8,
                  color: '#DC2626',
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                <span>{vm.errorMessage}</span>
              </div>
            )}

            {/* Thông tin ca làm việc */}
            <div>
              <label
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#334155',
                  display: 'block',
                  marginBottom: 6,
                }}
              >
                Ca làm việc áp dụng <span style={{ color: '#EF4444' }}>*</span>
              </label>

              {schedule || (editRequest && vm.selectedSchedule) ? (
                <div
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 8,
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 13,
                    color: '#1E293B',
                  }}
                >
                  <Calendar size={16} color="#0F766E" />
                  <span>
                    <b>{(schedule || vm.selectedSchedule)!.shiftName}</b> (
                    {safeFormatTime((schedule || vm.selectedSchedule)!.plannedStartTime)} -{' '}
                    {safeFormatTime((schedule || vm.selectedSchedule)!.plannedEndTime)}) •{' '}
                    {formatDateVn((schedule || vm.selectedSchedule)!.workDate)}
                  </span>
                </div>
              ) : (
                <div>
                  {vm.loadingSchedules ? (
                    <div
                      style={{
                        fontSize: 13,
                        color: '#64748B',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 14px',
                        background: '#F8FAFC',
                        borderRadius: 8,
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Loader2 size={15} className="emp-spin-icon" />
                      <span>Đang tải danh sách ca làm việc...</span>
                    </div>
                  ) : vm.mySchedules.length === 0 ? (
                    <div
                      style={{
                        fontSize: 13,
                        color: '#DC2626',
                        background: '#FEF2F2',
                        border: '1px solid #FCA5A5',
                        padding: '10px 14px',
                        borderRadius: 8,
                      }}
                    >
                      Không có ca làm việc nào trong 3 tuần gần đây để gửi đơn.
                    </div>
                  ) : (
                    <select
                      className="emp-form-select"
                      value={vm.selectedSchedule?.id || ''}
                      onChange={(e) => vm.handleSelectScheduleChange(e.target.value)}
                      style={{ width: '100%', height: 40, fontSize: 13, background: '#FFFFFF' }}
                      required
                    >
                      {vm.mySchedules.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shiftName} ({safeFormatTime(s.plannedStartTime)} -{' '}
                          {safeFormatTime(s.plannedEndTime)}) • {formatDateVn(s.workDate)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {/* Chọn loại phiếu yêu cầu */}
            <div>
              <label
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#334155',
                  display: 'block',
                  marginBottom: 8,
                }}
              >
                Loại phiếu yêu cầu <span style={{ color: '#EF4444' }}>*</span>
              </label>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 8,
                }}
              >
                {SCHEDULE_REQUEST_OPTIONS.map((opt) => {
                  const isSelected = vm.requestType === opt.type;
                  const disabledReason = vm.checkOptionDisabledReason(opt.type);
                  const isDisabledOption = Boolean(disabledReason);
                  const Icon = opt.icon;
                  return (
                    <div
                      key={opt.type}
                      onClick={() => {
                        if (!isDisabledOption && !editRequest) {
                          vm.setRequestType(opt.type);
                          vm.setErrorMessage(null);
                        }
                      }}
                      title={disabledReason || opt.desc}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border:
                          isSelected && !isDisabledOption
                            ? '1.5px solid #0F766E'
                            : '1px solid #CBD5E1',
                        background:
                          isSelected && !isDisabledOption
                            ? '#F0FDFA'
                            : isDisabledOption
                              ? '#F8FAFC'
                              : '#FFFFFF',
                        cursor: isDisabledOption || editRequest ? 'not-allowed' : 'pointer',
                        opacity: isDisabledOption ? 0.55 : 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      <Icon
                        size={18}
                        color={isSelected && !isDisabledOption ? '#0F766E' : '#64748B'}
                        style={{ flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: isSelected && !isDisabledOption ? 700 : 600,
                            fontSize: 13,
                            color: isSelected && !isDisabledOption ? '#0F766E' : '#1E293B',
                          }}
                        >
                          {opt.title}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: disabledReason
                              ? '#DC2626'
                              : isSelected
                                ? '#0F766E'
                                : '#64748B',
                            marginTop: 1,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {disabledReason || opt.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Form đặc thù theo loại phiếu */}
            <RequestTypeFieldsSection
              requestType={vm.requestType}
              selectedSchedule={vm.selectedSchedule}
              leaveType={vm.leaveType}
              isPaidLeaveRequested={vm.isPaidLeaveRequested}
              checkInTime={vm.checkInTime}
              checkOutTime={vm.checkOutTime}
              overtimeMinutes={vm.overtimeMinutes}
              overtimeError={vm.overtimeError}
              onChangeLeaveType={vm.setLeaveType}
              onChangeIsPaidLeaveRequested={vm.setIsPaidLeaveRequested}
              onChangeCheckInTime={vm.setCheckInTime}
              onChangeCheckOutTime={vm.setCheckOutTime}
              onChangeOvertimeMinutes={vm.setOvertimeMinutes}
            />

            {/* Lý do */}
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                }}
              >
                <label
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#334155',
                    margin: 0,
                  }}
                >
                  Lý do giải trình <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <span style={{ fontSize: 11, color: vm.reason.length > 500 ? '#EF4444' : '#94A3B8' }}>
                  {vm.reason.length}/500
                </span>
              </div>
              <textarea
                className="emp-form-textarea"
                rows={3}
                maxLength={500}
                value={vm.reason}
                onChange={(e) => {
                  vm.setReason(e.target.value);
                  if (!vm.reasonTouched) vm.setReasonTouched(true);
                }}
                onBlur={() => vm.setReasonTouched(true)}
                placeholder="Nhập lý do gửi yêu cầu (tối thiểu 5 ký tự)..."
                style={{
                  width: '100%',
                  fontSize: 13,
                  minHeight: 80,
                  lineHeight: 1.5,
                  resize: 'vertical',
                  borderColor: vm.reasonTouched && vm.reasonError ? '#EF4444' : undefined,
                }}
                required
              />
              {vm.reasonTouched && vm.reasonError && (
                <div style={{ fontSize: 12, color: '#DC2626', marginTop: 4 }}>
                  • {vm.reasonError}
                </div>
              )}
            </div>

            {/* Tệp minh chứng */}
            <EvidenceUploadSection
              fileInputRef={vm.fileInputRef}
              evidenceImageUrls={vm.evidenceImageUrls}
              uploadingImage={vm.uploadingImage}
              uploadError={vm.uploadError}
              onFileChange={vm.handleFileChange}
              onRemoveImage={vm.handleRemoveImage}
            />
          </div>

          {/* Footer */}
          <div
            className="emp-modal-footer"
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '12px 20px',
              borderTop: '1px solid #E2E8F0',
              background: '#F8FAFC',
            }}
          >
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={vm.submitting || vm.uploadingImage}
              style={{ fontSize: 13, height: 36, padding: '0 16px' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary"
              disabled={
                vm.submitting ||
                vm.uploadingImage ||
                Boolean(vm.selectedOptionDisabledReason) ||
                (!vm.selectedSchedule && vm.mySchedules.length === 0)
              }
              style={{
                fontSize: 13,
                height: 36,
                padding: '0 18px',
                minWidth: 120,
              }}
            >
              {vm.submitting ? 'Đang lưu...' : editRequest ? 'Lưu thay đổi' : 'Gửi yêu cầu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateScheduleRequestModal;
