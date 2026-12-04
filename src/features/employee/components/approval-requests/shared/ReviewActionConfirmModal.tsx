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
    <div
      className="emp-modal-overlay"
      style={{
        zIndex: 1200,
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        className="emp-modal-box"
        style={{
          maxWidth: showSummaryDetails ? 520 : 440,
          width: '92%',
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
            background: showSummaryDetails
              ? isApproveAction
                ? '#F0FDFA'
                : '#FEF2F2'
              : undefined,
          }}
        >
          <h4
            style={{
              margin: 0,
              fontSize: showSummaryDetails ? 16 : 15,
              fontWeight: 700,
              color: isApproveAction ? '#0F766E' : '#DC2626',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {showSummaryDetails &&
              (isApproveAction ? <CheckCircle2 size={18} /> : <XCircle size={18} />)}
            <span>
              {isApproveAction ? 'Xác nhận phê duyệt yêu cầu' : 'Từ chối yêu cầu'}
            </span>
          </h4>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94A3B8',
              display: 'flex',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate>
          <div
            className="emp-modal-body"
            style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            {reviewError && (
              <div
                role="alert"
                style={{
                  padding: '8px 12px',
                  background: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  borderRadius: 8,
                  color: '#DC2626',
                  fontSize: 12.5,
                }}
              >
                {reviewError}
              </div>
            )}

            {showSummaryDetails ? (
              <div
                style={{
                  background: '#F8FAFC',
                  borderRadius: 8,
                  padding: '12px 14px',
                  fontSize: 13,
                  lineHeight: 1.6,
                }}
              >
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
                  <div style={{ marginTop: 8 }}>
                    <strong>Ảnh minh chứng:</strong>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                      {request.evidenceImageUrls.map((url, idx) => (
                        <img
                          key={url}
                          src={url}
                          alt={`Minh chứng ${idx + 1}`}
                          style={{
                            width: 50,
                            height: 50,
                            borderRadius: 6,
                            objectFit: 'cover',
                            border: '1px solid #CBD5E1',
                            cursor: onOpenLightbox ? 'pointer' : 'default',
                          }}
                          onClick={() => onOpenLightbox?.(request.evidenceImageUrls!, idx)}
                          title="Bấm để xem phóng to"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: '#334155' }}>
                Nhân viên: <b>{request.employeeName}</b> ({request.employeeCode})
              </div>
            )}

            {/* Số phút OT phê duyệt */}
            {isApproveAction && request.requestType === ScheduleRequestType.Overtime && (
              <div>
                <label
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#334155',
                    display: 'block',
                    marginBottom: 4,
                  }}
                >
                  Số phút OT phê duyệt
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  step={15}
                  className="emp-form-input"
                  value={approvedMinutes}
                  onChange={(e) => onChangeApprovedMinutes(parseInt(e.target.value, 10) || 0)}
                  style={{ width: '100%', height: 36, fontSize: 13 }}
                />
                {showSummaryDetails && (
                  <span style={{ fontSize: 12, color: '#64748B', display: 'block', marginTop: 4 }}>
                    Yêu cầu ban đầu: {request.requestedOvertimeMinutes || 0} phút
                  </span>
                )}
              </div>
            )}

            {/* Tùy chọn nghỉ có hưởng lương */}
            {isApproveAction && request.requestType === ScheduleRequestType.LeaveRequest && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={isPaidLeave}
                  onChange={(e) => onChangeIsPaidLeave(e.target.checked)}
                  style={{ accentColor: '#0F766E', width: 15, height: 15 }}
                />
                <span style={{ fontWeight: showSummaryDetails ? 600 : 400 }}>
                  Tính là ngày nghỉ có hưởng lương
                </span>
              </label>
            )}

            {/* Ghi chú / Lý do phản hồi */}
            <div>
              <label
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#334155',
                  display: 'block',
                  marginBottom: 4,
                }}
              >
                Ghi chú / Lý do {isApproveAction ? 'phản hồi' : 'từ chối'}
                {!isApproveAction && <span style={{ color: '#DC2626' }}> *</span>}
              </label>
              <textarea
                className="emp-form-input"
                rows={showSummaryDetails ? 3 : 2}
                maxLength={500}
                value={reviewNote}
                onChange={(e) => onChangeReviewNote(e.target.value)}
                placeholder="Nhập ghi chú phản hồi cho nhân viên..."
                style={{ width: '100%', fontSize: 13, padding: 8, minHeight: 68 }}
              />
            </div>
          </div>

          <div
            className="emp-modal-footer"
            style={{
              padding: '12px 20px',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
            }}
          >
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={submitting}
              style={{ fontSize: 13 }}
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '6px 16px',
                borderRadius: 6,
                border: 'none',
                background: isApproveAction ? '#0F766E' : '#DC2626',
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                opacity: submitting ? 0.7 : 1,
              }}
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
