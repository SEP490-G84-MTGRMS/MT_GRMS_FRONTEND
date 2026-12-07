/**
 * Cụm modal & thẻ chi tiết phiếu yêu cầu ca làm việc (`approval-requests/modals`):
 * - `ApprovalRequestCard`: Thẻ chi tiết một phiếu yêu cầu kèm nút Duyệt / Từ chối;
 * - `ApprovalRequestsModal`: Modal duyệt nhanh danh sách đơn chờ xử lý hoặc xem chi tiết 1 đơn;
 * - `ScheduleRequestsHistoryModal`: Modal lịch sử phiếu yêu cầu của một ca làm việc (hỗ trợ sửa/xóa đơn Pending).
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Loader2,
  Paperclip,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Send,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  ScheduleApprovalStatus,
  LeaveTypeLabels,
  type ScheduleApprovalRequestDto,
  type ReviewScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { scheduleApprovalApi } from '../../../api/scheduleApprovalApi';
import {
  ConfirmModal,
  NotificationModal,
  type NotificationType,
} from '../../../../../components/common';
import {
  formatDateTimeUtcToLocal,
  getApprovalStatusMeta,
  safeFormatTime,
  validateReviewInput,
} from '../shared/approvalRequestMeta';
import { ReviewActionConfirmModal } from '../shared/ReviewActionConfirmModal';
import { CreateScheduleRequestModal } from '../create-request/CreateScheduleRequestModal';
import '../../../css/components/ApprovalRequestsModal.css';

/* ============================================================================
 * 1. ApprovalRequestCard — Thẻ hiển thị chi tiết một phiếu yêu cầu ca làm việc
 * ============================================================================ */

/**
 * Props đầu vào cho thẻ chi tiết một phiếu yêu cầu phê duyệt ca làm việc.
 */
export interface ApprovalRequestCardProps {
  /** Dữ liệu phiếu yêu cầu cần hiển thị */
  request: ScheduleApprovalRequestDto;
  /** Callback kích hoạt hành động Duyệt (`true`) hoặc Từ chối (`false`) đối với phiếu đang Pending */
  onAction: (req: ScheduleApprovalRequestDto, approve: boolean) => void;
}

/**
 * Thẻ hiển thị đầy đủ thông tin một phiếu yêu cầu ca làm việc:
 * nhân viên, mã nhân viên, loại đơn, thông tin ca làm, lý do, thông số đặc thù theo loại đơn,
 * phản hồi duyệt (nếu có), ảnh minh chứng thu nhỏ và cụm nút Duyệt / Từ chối khi đơn đang Pending.
 */
export const ApprovalRequestCard: React.FC<ApprovalRequestCardProps> = ({
  request: r,
  onAction,
}) => {
  const formattedWorkDate = (() => {
    const raw = r.workDate?.slice(0, 10) || '';
    const parts = raw.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : raw;
  })();

  return (
    <div className="arl-card">
      {/* Phần đầu thẻ: thông tin nhân viên, ca làm và nút hành động duyệt/từ chối */}
      <div className="arl-card-head">
        <div className="arl-card-head-info">
          <div className="arl-card-meta-row">
            <span className="arl-card-emp-name">{r.employeeName}</span>
            <span className="arl-card-emp-code">({r.employeeCode})</span>
            <span className="arl-card-type-badge">
              {ScheduleRequestTypeLabels[r.requestType] || r.requestType}
            </span>
          </div>
          <div className="arl-card-shift-meta">
            <span className="arl-card-meta-chip">
              <Clock size={12} className="arl-card-meta-icon" />
              <span className="arl-card-meta-label">Ca:</span>
              <strong className="arl-card-meta-value">
                {r.shiftName} ({safeFormatTime(r.plannedStartTime)} - {safeFormatTime(r.plannedEndTime)})
              </strong>
            </span>
            {formattedWorkDate && (
              <span className="arl-card-meta-chip">
                <Calendar size={12} className="arl-card-meta-icon" />
                <span className="arl-card-meta-label">Ngày:</span>
                <strong className="arl-card-meta-value">{formattedWorkDate}</strong>
              </span>
            )}
            {r.createdAt && (
              <span className="arl-card-meta-chip">
                <Send size={12} className="arl-card-meta-icon" />
                <span className="arl-card-meta-label">Gửi lúc:</span>
                <strong className="arl-card-meta-value">{formatDateTimeUtcToLocal(r.createdAt)}</strong>
              </span>
            )}
          </div>
        </div>

        {r.status === ScheduleApprovalStatus.Pending && (
          <div className="arl-card-actions">
            <button
              type="button"
              onClick={() => onAction(r, false)}
              className="arl-card-reject-btn"
            >
              Từ chối
            </button>
            <button
              type="button"
              onClick={() => onAction(r, true)}
              className="arl-card-approve-btn"
            >
              Duyệt
            </button>
          </div>
        )}
      </div>

      {/* Chi tiết nội dung yêu cầu, thông số theo loại đơn, phản hồi duyệt và ảnh minh chứng */}
      <div className="arl-card-body">
        <div>
          <span className="arl-card-reason-label">Lý do: </span>
          {r.reason}
        </div>

        {r.requestType === ScheduleRequestType.LeaveRequest && (
          <div className="arl-card-leave-row">
            <span className="arl-card-reason-label">Loại nghỉ: </span>
            {r.leaveType ? LeaveTypeLabels[r.leaveType] : 'Xin nghỉ'}
            {r.isPaidLeave ? ' (Có lương)' : ' (Không lương)'}
          </div>
        )}

        {r.requestType === ScheduleRequestType.Overtime && (
          <div className="arl-card-ot-row">
            Số phút đề xuất OT: <b>{r.requestedOvertimeMinutes} phút</b>
            {r.approvedOvertimeMinutes !== null && r.approvedOvertimeMinutes !== undefined && (
              <span className="arl-card-ot-approved">
                (Đã duyệt: {r.approvedOvertimeMinutes} phút)
              </span>
            )}
          </div>
        )}

        {r.requestType === ScheduleRequestType.CheckInIncident && (
          <div className="arl-card-incident-row">
            Giờ có mặt thực tế: <b>{r.requestedCheckInTime?.slice(11, 16) || 'N/A'}</b> - Ra:{' '}
            <b>{r.requestedCheckOutTime?.slice(11, 16) || 'N/A'}</b>
          </div>
        )}

        {r.requestType === ScheduleRequestType.CheckOutIncident && (
          <div className="arl-card-incident-row">
            Giờ ra thực tế đề xuất: <b>{r.requestedCheckOutTime?.slice(11, 16) || 'N/A'}</b>
          </div>
        )}

        {r.reviewNote && (
          <div className="arl-card-review-box">
            <span className="arl-card-review-label">Phản hồi duyệt: </span>
            {r.reviewNote}
          </div>
        )}

        {r.evidenceImageUrls && r.evidenceImageUrls.length > 0 && (
          <div className="arl-card-evidence-wrap">
            <span className="arl-card-evidence-label">
              Ảnh minh chứng ({r.evidenceImageUrls.length}):
            </span>
            <div className="arl-evidence-grid">
              {r.evidenceImageUrls.map((url, i) => (
                <a
                  key={i}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Bấm để xem ảnh lớn"
                  className="arl-evidence-link"
                >
                  <img
                    src={url}
                    alt={`Ảnh ${i + 1}`}
                    className="arl-evidence-thumb"
                  />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. ApprovalRequestsModal — Modal duyệt nhanh phiếu chờ xử lý / xem 1 phiếu
 * ============================================================================ */

/**
 * Props đầu vào cho modal duyệt nhanh danh sách phiếu chờ xử lý hoặc xem chi tiết 1 phiếu.
 */
export interface ApprovalRequestsModalProps {
  /** Trạng thái đóng/mở của modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Mã chi nhánh dùng để lọc đơn chờ duyệt khi không truyền `request` cụ thể */
  branchId?: string;
  /** Phiếu yêu cầu đơn lẻ muốn xem chi tiết & xử lý (nếu có sẽ bỏ qua tải danh sách) */
  request?: ScheduleApprovalRequestDto | null;
  /** Callback chạy sau khi duyệt hoặc từ chối thành công */
  onSuccess?: () => void;
}

/**
 * Modal duyệt danh sách phiếu yêu cầu chờ xử lý (hoặc xem chi tiết 1 phiếu yêu cầu),
 * quản lý trực tiếp state tải đơn chờ duyệt, thanh tab lọc theo loại đơn
 * và sub-modal `ReviewActionConfirmModal` để xác nhận Duyệt / Từ chối.
 */
export const ApprovalRequestsModal: React.FC<ApprovalRequestsModalProps> = ({
  isOpen,
  onClose,
  branchId,
  request = null,
  onSuccess,
}) => {
  /** Danh sách các phiếu yêu cầu đang hiển thị trong modal */
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  /** Trạng thái đang tải danh sách phiếu chờ duyệt */
  const [isLoading, setIsLoading] = useState<boolean>(false);
  /** Thông báo lỗi khi tải danh sách phiếu */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Tab loại đơn đang được chọn (`'ALL'` hoặc giá trị `ScheduleRequestType`) */
  const [selectedType, setSelectedType] = useState<string>('ALL');

  /** State phục vụ sub-modal xác nhận Duyệt / Từ chối */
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

  /**
   * Effect nạp dữ liệu khi modal mở:
   * hiển thị trực tiếp `request` đơn lẻ nếu được truyền vào, ngược lại gọi API tải đơn Pending.
   */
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

  /** Danh sách phiếu sau khi lọc theo tab loại đơn đang chọn */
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

  /** Cấu hình danh sách các tab lọc nhanh theo loại đơn chờ duyệt */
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
    <div className="emp-modal-overlay arl-modal-overlay">
      <div className="emp-modal-box arl-modal-box">
        {/* Tiêu đề modal, badge tổng số đơn chờ xử lý và nút đóng */}
        <div className="emp-modal-header arl-modal-header">
          <div className="arl-modal-title-row">
            <h3 className="arl-modal-title">
              {request ? 'Chi tiết phiếu yêu cầu ca làm việc' : 'Duyệt phiếu yêu cầu ca làm việc'}
            </h3>
            {!request && (
              <span className="arl-pending-count-badge">
                {requests.length} chờ xử lý
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="arl-modal-x-btn"
          >
            <X size={20} />
          </button>
        </div>

        {/* Thanh tab lọc nhanh theo loại đơn (chỉ hiển thị ở chế độ xem danh sách) */}
        {!request && (
          <div className="arl-tabs-bar">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedType(tab.key)}
                className={`arl-tab-btn ${selectedType === tab.key ? 'arl-tab-btn--active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Vùng nội dung chính hiển thị lỗi, trạng thái tải hoặc danh sách thẻ đơn */}
        <div className="emp-modal-body arl-modal-body">
          {errorMessage && (
            <div className="arl-modal-error-box">
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <div className="arl-modal-loading-state">
              <Loader2 size={18} className="emp-spin" />
              <span>Đang tải danh sách phiếu chờ duyệt...</span>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="arl-modal-empty-state">
              Không có yêu cầu nào chờ duyệt trong mục này.
            </div>
          ) : (
            <div className="arl-card-stack">
              {filteredRequests.map((r) => (
                <ApprovalRequestCard key={r.id} request={r} onAction={handleOpenAction} />
              ))}
            </div>
          )}
        </div>

        {/* Chân modal chứa nút Đóng */}
        <div className="emp-modal-footer arl-modal-footer">
          <button
            type="button"
            className="emp-btn emp-btn-ghost arl-modal-close-text-btn"
            onClick={onClose}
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

/* ============================================================================
 * 3. ScheduleRequestsHistoryModal — Modal lịch sử phiếu yêu cầu của một ca làm
 * ============================================================================ */

/**
 * Props đầu vào cho modal xem lịch sử phiếu yêu cầu của một ca làm việc.
 */
export interface ScheduleRequestsHistoryModalProps {
  /** Trạng thái đóng/mở của modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Mã ca làm việc cần tải lịch sử phiếu yêu cầu */
  scheduleId: string | null;
  /** Tiêu đề phụ mô tả ca làm việc hiển thị dưới tiêu đề modal */
  shiftTitle?: string;
  /** Callback thông báo dữ liệu thay đổi (sau khi sửa hoặc xóa đơn Pending) */
  onChanged?: () => void;
}

/**
 * Render badge trạng thái kèm biểu tượng (Đã duyệt / Từ chối / Chờ duyệt)
 * cho từng mục trong modal lịch sử phiếu yêu cầu của ca làm việc.
 */
const renderHistoryStatusBadge = (status: ScheduleApprovalStatus) => {
  const meta = getApprovalStatusMeta(status);
  const icon =
    status === ScheduleApprovalStatus.Approved ? (
      <CheckCircle2 size={12} />
    ) : status === ScheduleApprovalStatus.Rejected ? (
      <XCircle size={12} />
    ) : status === ScheduleApprovalStatus.Pending ? (
      <Clock size={12} />
    ) : null;

  const badgeModifier =
    status === ScheduleApprovalStatus.Pending
      ? 'arl-history-badge--pending'
      : status === ScheduleApprovalStatus.Approved
        ? 'arl-history-badge--approved'
        : status === ScheduleApprovalStatus.Rejected
          ? 'arl-history-badge--rejected'
          : '';

  return (
    <span className={`arl-history-badge ${badgeModifier}`}>
      {icon} {meta.label}
    </span>
  );
};

/**
 * Modal xem lịch sử các phiếu yêu cầu đã gửi của một ca làm việc,
 * hỗ trợ chỉnh sửa / xóa phiếu đang ở trạng thái Chờ duyệt (`Pending`)
 * và tái sử dụng metadata badge trạng thái + định dạng thời gian từ `approvalRequestMeta.ts`.
 */
export const ScheduleRequestsHistoryModal: React.FC<ScheduleRequestsHistoryModalProps> = ({
  isOpen,
  onClose,
  scheduleId,
  shiftTitle,
  onChanged,
}) => {
  /** Danh sách lịch sử phiếu yêu cầu của ca làm việc */
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  /** Trạng thái đang tải lịch sử phiếu */
  const [loading, setLoading] = useState<boolean>(false);
  /** Phiếu Pending đang mở ở modal chỉnh sửa */
  const [editingRequest, setEditingRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  /** Phiếu Pending đang chờ xác nhận xóa */
  const [deleteTarget, setDeleteTarget] = useState<ScheduleApprovalRequestDto | null>(null);
  /** Trạng thái đang gọi API xóa phiếu */
  const [deleting, setDeleting] = useState<boolean>(false);
  /** Trạng thái modal thông báo kết quả sau khi xóa phiếu */
  const [notification, setNotification] = useState<{
    isOpen: boolean;
    type: NotificationType;
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
  });

  /** Tải toàn bộ lịch sử đơn yêu cầu gắn với `scheduleId` hiện tại */
  const fetchRequests = useCallback(() => {
    if (!scheduleId) return;
    setLoading(true);
    scheduleApprovalApi
      .getRequestsByScheduleId(scheduleId)
      .then((res) => setRequests(res || []))
      .catch(() => setRequests([]))
      .finally(() => setLoading(false));
  }, [scheduleId]);

  /** Effect tự động tải lại lịch sử mỗi khi modal mở hoặc `scheduleId` thay đổi */
  useEffect(() => {
    if (isOpen && scheduleId) {
      fetchRequests();
    }
  }, [isOpen, scheduleId, fetchRequests]);

  /** Xác nhận hủy/xóa một đơn đang ở trạng thái Pending (`DELETE /api/schedule-approval-requests/{id}`) */
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await scheduleApprovalApi.deleteRequest(deleteTarget.id);
      setDeleteTarget(null);
      fetchRequests();
      onChanged?.();
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Xóa phiếu yêu cầu thành công',
        message: 'Phiếu yêu cầu đang chờ duyệt đã được xóa khỏi hệ thống.',
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể xóa phiếu yêu cầu. Vui lòng thử lại sau.';
      setDeleteTarget(null);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Xóa phiếu yêu cầu thất bại',
        message: msg,
      });
    } finally {
      setDeleting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="emp-modal-overlay arl-history-overlay">
      <div className="emp-modal-box arl-history-box">
        {/* Tiêu đề modal lịch sử và nút đóng */}
        <div className="emp-modal-header arl-history-header">
          <div>
            <h3 className="arl-modal-title">
              Lịch sử phiếu yêu cầu ca làm việc
            </h3>
            {shiftTitle && (
              <p className="arl-history-subtitle">{shiftTitle}</p>
            )}
          </div>
          <button type="button" className="emp-modal-close-btn" onClick={onClose} title="Đóng">
            <X size={18} />
          </button>
        </div>

        {/* Nội dung danh sách lịch sử phiếu yêu cầu của ca */}
        <div className="emp-modal-body arl-modal-body">
          {loading ? (
            <div className="arl-modal-loading-state">
              <Loader2 size={16} className="emp-spin-icon" />
              <span>Đang tải lịch sử...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="arl-modal-empty-state">
              Chưa có yêu cầu nào được gửi cho ca làm việc này.
            </div>
          ) : (
            <div className="arl-history-list">
              {requests.map((r) => (
                <div key={r.id} className="arl-history-item">
                  <div className="arl-history-item-head">
                    <div className="arl-history-item-left">
                      <span className="arl-history-item-type">
                        {ScheduleRequestTypeLabels[r.requestType] || r.requestType}
                      </span>
                      {renderHistoryStatusBadge(r.status)}
                    </div>
                    <div className="arl-history-item-right">
                      <span className="arl-history-created-at">
                        {formatDateTimeUtcToLocal(r.createdAt)}
                      </span>
                      {r.status === ScheduleApprovalStatus.Pending && (
                        <div className="arl-history-item-actions">
                          <button
                            type="button"
                            onClick={() => setEditingRequest(r)}
                            title="Chỉnh sửa phiếu yêu cầu"
                            className="arl-history-edit-btn"
                          >
                            <Pencil size={12} />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            title="Xóa phiếu yêu cầu"
                            className="arl-history-delete-btn"
                          >
                            <Trash2 size={12} />
                            Xóa
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="arl-history-reason">
                    <span className="arl-history-reason-label">Lý do: </span>
                    {r.reason}
                  </div>

                  {r.requestedOvertimeMinutes && (
                    <div className="arl-history-ot">
                      <span className="arl-history-reason-label">Làm thêm đề xuất: </span>
                      <b>{r.requestedOvertimeMinutes} phút</b>
                      {r.approvedOvertimeMinutes !== null &&
                        r.approvedOvertimeMinutes !== undefined && (
                          <span className="arl-history-ot-approved">
                            (Được duyệt: {r.approvedOvertimeMinutes} phút)
                          </span>
                        )}
                    </div>
                  )}

                  {r.evidenceImageUrls && r.evidenceImageUrls.length > 0 && (
                    <div className="arl-history-evidence-wrap">
                      <div className="arl-history-evidence-header">
                        <Paperclip size={12} color="#0F766E" />
                        <span>Ảnh minh chứng ({r.evidenceImageUrls.length}):</span>
                      </div>
                      <div className="arl-evidence-grid">
                        {r.evidenceImageUrls.map((url, i) => (
                          <a
                            key={i}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            title="Bấm để xem ảnh phóng to"
                            className="arl-evidence-link"
                          >
                            <img
                              src={url}
                              alt={`Minh chứng ${i + 1}`}
                              className="arl-evidence-thumb"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {r.reviewNote && (
                    <div className="arl-history-review-box">
                      <span className="arl-card-review-label">Quản lý phản hồi: </span>
                      {r.reviewNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chân modal chứa nút Đóng */}
        <div className="emp-modal-footer arl-history-footer">
          <button
            type="button"
            className="emp-btn emp-btn-secondary arl-history-close-btn"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Modal chỉnh sửa phiếu yêu cầu (chỉ khi Pending) */}
      <CreateScheduleRequestModal
        isOpen={Boolean(editingRequest)}
        onClose={() => setEditingRequest(null)}
        editRequest={editingRequest}
        onSuccess={() => {
          fetchRequests();
          onChanged?.();
        }}
      />

      {/* Modal xác nhận xóa phiếu yêu cầu */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        title="Xác nhận xóa phiếu yêu cầu"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa phiếu "${ScheduleRequestTypeLabels[deleteTarget.requestType] || deleteTarget.requestType}" đang chờ duyệt này không?`
            : ''
        }
        confirmText="Xóa phiếu"
        cancelText="Hủy"
        isLoading={deleting}
      />

      {/* Modal thông báo kết quả */}
      <NotificationModal
        isOpen={notification.isOpen}
        onClose={() => setNotification((prev) => ({ ...prev, isOpen: false }))}
        type={notification.type}
        title={notification.title}
        message={notification.message}
      />
    </div>
  );
};
