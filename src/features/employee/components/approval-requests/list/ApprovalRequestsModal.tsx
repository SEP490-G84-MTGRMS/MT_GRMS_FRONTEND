/**
 * Modal duyệt danh sách phiếu yêu cầu chờ xử lý (hoặc xem chi tiết 1 phiếu yêu cầu),
 * quản lý trực tiếp state tải đơn chờ duyệt, lọc theo loại đơn và xác nhận Duyệt / Từ chối.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Loader2 } from 'lucide-react';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
  type ReviewScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { scheduleApprovalApi } from '../../../api/scheduleApprovalApi';
import { validateReviewInput } from '../shared/approvalRequestMeta';
import { ReviewActionConfirmModal } from '../shared/ReviewActionConfirmModal';
import { ApprovalRequestCard } from './ApprovalRequestCard';

export interface ApprovalRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string;
  request?: ScheduleApprovalRequestDto | null;
  onSuccess?: () => void;
}

export const ApprovalRequestsModal: React.FC<ApprovalRequestsModalProps> = ({
  isOpen,
  onClose,
  branchId,
  request = null,
  onSuccess,
}) => {
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string>('ALL');

  // Review confirm modal state
  const [selectedRequest, setSelectedRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  const [isApproveAction, setIsApproveAction] = useState<boolean>(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [approvedMinutes, setApprovedMinutes] = useState<number>(60);
  const [isPaidLeave, setIsPaidLeave] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  /** Tải danh sách các phiếu yêu cầu đang ở trạng thái Pending theo chi nhánh */
  const fetchRequests = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const res = await scheduleApprovalApi.getPendingRequests(branchId);
      setRequests(res.items || []);
    } catch (err) {
      console.error('Lỗi khi tải danh sách đơn yêu cầu:', err);
      setErrorMessage('Không thể tải danh sách phiếu yêu cầu chờ duyệt.');
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    if (!isOpen) return;
    if (request) {
      setErrorMessage(null);
      setIsLoading(false);
      setRequests([request]);
      return;
    }
    fetchRequests();
  }, [isOpen, request, fetchRequests]);

  const filteredRequests = useMemo(() => {
    if (selectedType === 'ALL') return requests;
    return requests.filter((req) => req.requestType === selectedType);
  }, [requests, selectedType]);

  /** Đếm số phiếu chờ duyệt theo từng loại đơn để hiển thị trên thanh tab */
  const getCountByType = useCallback(
    (type: ScheduleRequestType) => requests.filter((r) => r.requestType === type).length,
    [requests]
  );

  /** Mở sub-modal xác nhận Duyệt hoặc Từ chối kèm giá trị mặc định cho ghi chú / phút OT / loại nghỉ */
  const handleOpenAction = useCallback((req: ScheduleApprovalRequestDto, approve: boolean) => {
    setSelectedRequest(req);
    setIsApproveAction(approve);
    setReviewNote(approve ? 'Đã duyệt yêu cầu' : 'Từ chối yêu cầu do không đủ điều kiện');
    setApprovedMinutes(req.requestedOvertimeMinutes || 60);
    setIsPaidLeave(req.isPaidLeave);
    setReviewError(null);
    setIsConfirmModalOpen(true);
  }, []);

  /** Validate và gửi kết quả duyệt/từ chối (`reviewRequest`), sau đó gọi `onSuccess` và tải lại danh sách */
  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setReviewError(null);

    const validationErr = validateReviewInput({
      isApprove: isApproveAction,
      requestType: selectedRequest.requestType,
      reviewNote,
      approvedMinutes,
    });
    if (validationErr) {
      setReviewError(validationErr.message);
      return;
    }

    try {
      setIsSubmitting(true);
      const payload: ReviewScheduleApprovalRequestDto = {
        isApproved: isApproveAction,
        reviewNote: reviewNote.trim(),
      };

      if (isApproveAction) {
        if (selectedRequest.requestType === ScheduleRequestType.Overtime) {
          payload.approvedOvertimeMinutes = approvedMinutes;
        } else if (selectedRequest.requestType === ScheduleRequestType.LeaveRequest) {
          payload.isPaidLeave = isPaidLeave;
        }
      }

      await scheduleApprovalApi.reviewRequest(selectedRequest.id, payload);
      setIsConfirmModalOpen(false);
      setSelectedRequest(null);
      setReviewError(null);

      onSuccess?.();
      if (request) {
        onClose();
      } else {
        fetchRequests();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Xử lý yêu cầu thất bại.';
      setReviewError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const tabs = [
    { key: 'ALL', label: `Tất cả (${requests.length})` },
    {
      key: ScheduleRequestType.LeaveRequest,
      label: `Nghỉ phép (${getCountByType(ScheduleRequestType.LeaveRequest)})`,
    },
    {
      key: ScheduleRequestType.ShiftSwap,
      label: `Đổi ca (${getCountByType(ScheduleRequestType.ShiftSwap)})`,
    },
    {
      key: ScheduleRequestType.CheckInIncident,
      label: `Sự cố công (${getCountByType(ScheduleRequestType.CheckInIncident)})`,
    },
    {
      key: ScheduleRequestType.Overtime,
      label: `Làm thêm OT (${getCountByType(ScheduleRequestType.Overtime)})`,
    },
  ];

  return (
    <div className="emp-modal-overlay" style={{ zIndex: 1050 }}>
      <div
        className="emp-modal-box"
        style={{
          maxWidth: 760,
          width: '92%',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          className="emp-modal-header"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#0F172A' }}>
              {request ? 'Chi tiết phiếu yêu cầu ca làm việc' : 'Duyệt phiếu yêu cầu ca làm việc'}
            </h3>
            {!request && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 9999,
                  background: '#FEF2F2',
                  color: '#DC2626',
                }}
              >
                {requests.length} chờ xử lý
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tabs Bar */}
        {!request && (
          <div
            style={{
              display: 'flex',
              borderBottom: '1px solid #E2E8F0',
              padding: '0 16px',
              background: '#F8FAFC',
              gap: 8,
              overflowX: 'auto',
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedType(tab.key)}
                style={{
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: selectedType === tab.key ? 600 : 500,
                  color: selectedType === tab.key ? '#0F766E' : '#64748B',
                  border: 'none',
                  background: 'transparent',
                  borderBottom:
                    selectedType === tab.key ? '2px solid #0F766E' : '2px solid transparent',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="emp-modal-body" style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
          {errorMessage && (
            <div
              style={{
                padding: '8px 12px',
                background: '#FEF2F2',
                border: '1px solid #FCA5A5',
                borderRadius: 8,
                color: '#DC2626',
                fontSize: 13,
                marginBottom: 12,
              }}
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                padding: '40px 0',
                gap: 8,
                color: '#64748B',
                fontSize: 13,
              }}
            >
              <Loader2 size={18} className="emp-spin" />
              <span>Đang tải danh sách phiếu chờ duyệt...</span>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94A3B8', fontSize: 13 }}>
              Không có yêu cầu nào chờ duyệt trong mục này.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredRequests.map((r) => (
                <ApprovalRequestCard key={r.id} request={r} onAction={handleOpenAction} />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="emp-modal-footer"
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            className="emp-btn emp-btn-ghost"
            onClick={onClose}
            style={{ fontSize: 13 }}
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Sub-modal xác nhận Duyệt / Từ chối */}
      <ReviewActionConfirmModal
        isOpen={isConfirmModalOpen}
        request={selectedRequest}
        isApproveAction={isApproveAction}
        reviewNote={reviewNote}
        approvedMinutes={approvedMinutes}
        isPaidLeave={isPaidLeave}
        submitting={isSubmitting}
        reviewError={reviewError}
        onChangeReviewNote={setReviewNote}
        onChangeApprovedMinutes={setApprovedMinutes}
        onChangeIsPaidLeave={setIsPaidLeave}
        onClose={() => setIsConfirmModalOpen(false)}
        onSubmit={handleConfirmReview}
      />
    </div>
  );
};

export default ApprovalRequestsModal;
