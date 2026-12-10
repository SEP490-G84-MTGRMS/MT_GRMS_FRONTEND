/**
 * Sub-modal xác nhận Duyệt hoặc Từ chối phiếu yêu cầu ca làm việc,
 * được dùng bên trong `ApprovalRequestsModal`.
 */
import React from 'react';
import { X, Loader2, Check, AlertCircle } from 'lucide-react';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import '../../../css/components/ReviewActionConfirmModal.css';

export interface ReviewActionConfirmModalProps {
  isOpen: boolean;
  request: ScheduleApprovalRequestDto | null;
  isApproveAction: boolean;
  reviewNote: string;
  approvedMinutes: number;
  submitting: boolean;
  reviewError?: string | null;
  onChangeReviewNote: (value: string) => void;
  onChangeApprovedMinutes: (value: number) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

/**
 * Modal xác nhận Duyệt hoặc Từ chối phiếu yêu cầu ca làm việc, hỗ trợ nhập ghi chú phản hồi
 * và số phút OT phê duyệt (với đơn OT).
 */
export const ReviewActionConfirmModal: React.FC<ReviewActionConfirmModalProps> = ({
  isOpen,
  request,
  isApproveAction,
  reviewNote,
  approvedMinutes,
  submitting,
  reviewError,
  onChangeReviewNote,
  onChangeApprovedMinutes,
  onClose,
  onSubmit,
}) => {
  if (!isOpen || !request) return null;

  return (
    <div className="emp-modal-overlay racm-overlay">
      <div className="emp-modal-box racm-modal-box">
        {/* Header */}
        <div className="emp-modal-header racm-header">
          <h4
            className={`racm-title ${
              isApproveAction ? 'racm-title--approve' : 'racm-title--reject'
            }`}
          >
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

            <div className="racm-employee-brief">
              Nhân viên: <b>{request.employeeName}</b> ({request.employeeCode})
            </div>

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
              </div>
            )}

            {/* Ghi chú / Lý do phản hồi */}
            <div>
              <label className="racm-field-label">
                Ghi chú / Lý do {isApproveAction ? 'phản hồi' : 'từ chối'}
                {!isApproveAction && <span className="racm-required-star"> *</span>}
              </label>
              <textarea
                className="emp-form-input racm-note-textarea"
                rows={2}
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
