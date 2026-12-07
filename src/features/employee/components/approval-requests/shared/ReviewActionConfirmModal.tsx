/**
 * Sub-modal xác nhận Duyệt hoặc Từ chối phiếu yêu cầu ca làm việc,
 * dùng chung giữa `ApprovalRequestsPage` và `ApprovalRequestsModal` để tránh trùng lặp UI & validate.
 */
import React from 'react';
import { X, CheckCircle2, XCircle, Loader2, Check, AlertCircle } from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import '../../../css/components/ReviewActionConfirmModal.css';

export interface ReviewActionConfirmModalProps {
  isOpen: boolean;
  request: ScheduleApprovalRequestDto | null;
  isApproveAction: boolean;
  reviewNote: string;
  approvedMinutes: number;
  isPaidLeave: boolean;
  submitting: boolean;
  reviewError?: string | null;
  showSummaryDetails?: boolean;
  onChangeReviewNote: (value: string) => void;
  onChangeApprovedMinutes: (value: number) => void;
  onChangeIsPaidLeave: (value: boolean) => void;
  onOpenLightbox?: (images: string[], index: number) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

/**
 * Modal xác nhận Duyệt hoặc Từ chối phiếu yêu cầu ca làm việc, hỗ trợ nhập ghi chú phản hồi,
 * số phút OT phê duyệt (với đơn OT) và tùy chọn nghỉ hưởng lương (với đơn nghỉ phép).
 */
export const ReviewActionConfirmModal: React.FC<ReviewActionConfirmModalProps> = ({
  isOpen,
  request,
  isApproveAction,
  reviewNote,
  approvedMinutes,
  isPaidLeave,
  submitting,
  reviewError,
  showSummaryDetails = false,
  onChangeReviewNote,
  onChangeApprovedMinutes,
  onChangeIsPaidLeave,
  onOpenLightbox,
  onClose,
  onSubmit,
}) => {
  if (!isOpen || !request) return null;

  return (
    <div className="emp-modal-overlay racm-overlay">
      <div
        className={`emp-modal-box racm-modal-box${showSummaryDetails ? ' racm-modal-box--wide' : ''}`}
      >
        {/* Header */}
        <div
          className={`emp-modal-header racm-header${
            showSummaryDetails
              ? isApproveAction
                ? ' racm-header--approve'
                : ' racm-header--reject'
              : ''
          }`}
        >
          <h4
            className={`racm-title ${
              isApproveAction ? 'racm-title--approve' : 'racm-title--reject'
            }${showSummaryDetails ? ' racm-title--lg' : ''}`}
          >
            {showSummaryDetails &&
              (isApproveAction ? <CheckCircle2 size={18} /> : <XCircle size={18} />)}
            <span>
              {isApproveAction ? 'Xác nhận phê duyệt yêu cầu' : 'Từ chối yêu cầu'}
            </span>
          </h4>
          <button
            type="button"
            className="racm-close-btn"
            onClick={onClose}
            disabled={submitting}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate>
          <div className="emp-modal-body racm-body">
            {reviewError && (
              <div role="alert" className="racm-error-alert">
                {reviewError}
              </div>
            )}

            {showSummaryDetails ? (
              <div className="racm-summary-card">
                <div>
                  <strong>Nhân viên:</strong> {request.employeeName} ({request.employeeCode})
                </div>
                <div>
                  <strong>Loại đơn:</strong> {ScheduleRequestTypeLabels[request.requestType]}
                </div>
                <div>
                  <strong>Ngày làm việc:</strong>{' '}
                  {new Date(request.workDate).toLocaleDateString('vi-VN')} ({request.shiftName})
                </div>
                <div>
                  <strong>Lý do gửi:</strong> {request.reason}
                </div>
                {request.evidenceImageUrls && request.evidenceImageUrls.length > 0 && (
                  <div className="racm-evidence-section">
                    <strong>Ảnh minh chứng:</strong>
                    <div className="racm-evidence-grid">
                      {request.evidenceImageUrls.map((url, idx) => (
                        <img
                          key={url}
                          src={url}
                          alt={`Minh chứng ${idx + 1}`}
                          className={`racm-evidence-thumb${
                            onOpenLightbox ? ' racm-evidence-thumb--clickable' : ''
                          }`}
                          onClick={() => onOpenLightbox?.(request.evidenceImageUrls!, idx)}
                          title="Bấm để xem phóng to"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="racm-employee-brief">
                Nhân viên: <b>{request.employeeName}</b> ({request.employeeCode})
              </div>
            )}

            {/* Số phút OT phê duyệt */}
            {isApproveAction && request.requestType === ScheduleRequestType.Overtime && (
              <div>
                <label className="racm-field-label">
                  Số phút OT phê duyệt
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  step={15}
                  className="emp-form-input racm-ot-input"
                  value={approvedMinutes}
                  onChange={(e) => onChangeApprovedMinutes(parseInt(e.target.value, 10) || 0)}
                />
                {showSummaryDetails && (
                  <span className="racm-ot-hint">
                    Yêu cầu ban đầu: {request.requestedOvertimeMinutes || 0} phút
                  </span>
                )}
              </div>
            )}

            {/* Tùy chọn nghỉ có hưởng lương */}
            {isApproveAction && request.requestType === ScheduleRequestType.LeaveRequest && (
              <label className="racm-checkbox-label">
                <input
                  type="checkbox"
                  checked={isPaidLeave}
                  onChange={(e) => onChangeIsPaidLeave(e.target.checked)}
                  className="racm-checkbox-input"
                />
                <span
                  className={`racm-checkbox-text${
                    showSummaryDetails ? ' racm-checkbox-text--bold' : ''
                  }`}
                >
                  Tính là ngày nghỉ có hưởng lương
                </span>
              </label>
            )}

            {/* Ghi chú / Lý do phản hồi */}
            <div>
              <label className="racm-field-label">
                Ghi chú / Lý do {isApproveAction ? 'phản hồi' : 'từ chối'}
                {!isApproveAction && <span className="racm-required-star"> *</span>}
              </label>
              <textarea
                className="emp-form-input racm-note-textarea"
                rows={showSummaryDetails ? 3 : 2}
                maxLength={500}
                value={reviewNote}
                onChange={(e) => onChangeReviewNote(e.target.value)}
                placeholder="Nhập ghi chú phản hồi cho nhân viên..."
              />
            </div>
          </div>

          <div className="emp-modal-footer racm-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary racm-cancel-btn"
              onClick={onClose}
              disabled={submitting}
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`racm-submit-btn ${
                isApproveAction ? 'racm-submit-btn--approve' : 'racm-submit-btn--reject'
              }${submitting ? ' racm-submit-btn--submitting' : ''}`}
            >
              {submitting ? (
                <Loader2 size={14} className="emp-spin" />
              ) : isApproveAction ? (
                <Check size={14} />
              ) : (
                <AlertCircle size={14} />
              )}
              <span>
                {submitting
                  ? 'Đang xử lý...'
                  : isApproveAction
                    ? 'Xác nhận duyệt'
                    : 'Xác nhận từ chối'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
