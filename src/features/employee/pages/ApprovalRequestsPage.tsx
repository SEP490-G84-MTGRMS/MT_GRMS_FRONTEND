/**
 * Trang Quản lý Duyệt đơn yêu cầu (`ApprovalRequestsPage`):
 * Đồng bộ chi nhánh, tải danh sách toàn bộ đơn yêu cầu, lọc từ khóa / loại đơn / trạng thái,
 * phân trang, duyệt / từ chối đơn và xem ảnh minh chứng.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { ActiveBranch } from '../types';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
  type ScheduleApprovalStatus,
  type ReviewScheduleApprovalRequestDto,
} from '../types/scheduleApprovalTypes';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { validateReviewInput } from '../components/approval-requests/shared/approvalRequestMeta';
import { NotificationModal } from '../../../components/common';
import {
  ApprovalRequestsModal,
  ApprovalRequestsToolbar,
  ApprovalRequestsTable,
  ReviewActionConfirmModal,
  EvidenceLightboxModal,
} from '../components/approval-requests';
import '../employee.css';

const ACTIVE_BRANCH_STORAGE_KEY = 'mtgrms_active_branch';

/** Đọc và parse thông tin chi nhánh đang chọn từ localStorage */
function readStoredActiveBranch(): ActiveBranch | null {
  try {
    const stored = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // ignore
  }
  return null;
}

export interface ApprovalNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export const ApprovalRequestsPage: React.FC = () => {
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [activeBranch, setActiveBranch] = useState<ActiveBranch | null>(readStoredActiveBranch);

  // Đồng bộ chi nhánh đang chọn từ StoreOwnerLayout
  useEffect(() => {
    const handleBranchChanged = (e: Event) => {
      const customEvent = e as CustomEvent<ActiveBranch>;
      if (customEvent.detail) {
        setActiveBranch(customEvent.detail);
        setPage(1);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === ACTIVE_BRANCH_STORAGE_KEY && e.newValue) {
        try {
          setActiveBranch(JSON.parse(e.newValue));
          setPage(1);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('mtgrms:branch-changed', handleBranchChanged);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('mtgrms:branch-changed', handleBranchChanged);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Data & fetch state
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Detail modal & Review confirm modal state
  const [detailRequest, setDetailRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  const [isApproveAction, setIsApproveAction] = useState<boolean>(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [approvedMinutes, setApprovedMinutes] = useState<number>(60);
  const [isPaidLeave, setIsPaidLeave] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Lightbox state
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);

  // Notification state
  const [notification, setNotification] = useState<ApprovalNotificationState | null>(null);

  const effectiveBranchId =
    activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

  /** Tải toàn bộ danh sách phiếu yêu cầu theo chi nhánh, loại đơn và trạng thái từ Backend */
  const fetchRequests = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const typeParam = selectedType !== 'ALL' ? (selectedType as ScheduleRequestType) : undefined;
      const statusParam =
        selectedStatus !== 'ALL' ? (selectedStatus as ScheduleApprovalStatus) : undefined;
      const res = await scheduleApprovalApi.getAllRequests(
        effectiveBranchId,
        typeParam,
        statusParam
      );
      const list = (res as any)?.items || (res as any)?.Items || (Array.isArray(res) ? res : []);
      setRequests(list);
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách đơn yêu cầu:', err);
      const apiMsg = err?.response?.data?.message || err?.message;
      setErrorMessage(
        apiMsg
          ? `Lỗi: ${apiMsg}`
          : 'Không thể tải danh sách phiếu yêu cầu phê duyệt. Vui lòng thử lại!'
      );
    } finally {
      setIsLoading(false);
    }
  }, [effectiveBranchId, selectedType, selectedStatus]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (
        searchTerm.trim() &&
        !matchesAnyVietnameseSearch(
          [req.employeeName, req.employeeCode, req.reason, req.shiftName],
          searchTerm
        )
      ) {
        return false;
      }

      if (activeBranch && activeBranch.id !== 'ALL') {
        if (req.branchId && req.branchId !== activeBranch.id) return false;
      }

      return true;
    });
  }, [requests, searchTerm, activeBranch]);

  const totalItems = filteredRequests.length;
  const paginatedRequests = useMemo(
    () => filteredRequests.slice((page - 1) * pageSize, page * pageSize),
    [filteredRequests, page, pageSize]
  );

  const hasActiveFilters =
    Boolean(searchTerm) || selectedType !== 'ALL' || selectedStatus !== 'ALL';

  /** Đặt lại bộ lọc tìm kiếm, loại đơn, trạng thái và đưa phân trang về trang 1 */
  const handleResetFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedType('ALL');
    setSelectedStatus('ALL');
    setPage(1);
  }, []);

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

  /**
   * Validate dữ liệu duyệt/từ chối và gọi `POST /api/schedule-approval-requests/{id}/review`,
   * sau đó hiển thị thông báo kết quả và tải lại danh sách đơn.
   */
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
      setNotification({
        isOpen: true,
        type: 'error',
        title: validationErr.title,
        message: validationErr.message,
      });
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

      setNotification({
        isOpen: true,
        type: 'success',
        title: isApproveAction ? 'Duyệt yêu cầu thành công' : 'Đã từ chối yêu cầu',
        message: `Phiếu yêu cầu của nhân viên "${selectedRequest.employeeName}" đã được cập nhật thành công.`,
      });

      fetchRequests();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Có lỗi xảy ra khi xử lý yêu cầu.';
      setReviewError(msg);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Thao tác thất bại',
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Mở Lightbox phóng to danh sách ảnh minh chứng tại vị trí ảnh được chọn */
  const handleOpenLightbox = useCallback((images: string[], index = 0) => {
    setPreviewImages(images);
    setActiveImageIndex(index);
    setIsPreviewOpen(true);
  }, []);

  return (
    <div className="emp-page-container">
      <ApprovalRequestsToolbar
        isLoading={isLoading}
        searchTerm={searchTerm}
        activeBranch={activeBranch}
        selectedType={selectedType}
        selectedStatus={selectedStatus}
        hasActiveFilters={hasActiveFilters}
        onRefresh={fetchRequests}
        onSearchChange={(val) => {
          setSearchTerm(val);
          setPage(1);
        }}
        onTypeChange={(val) => {
          setSelectedType(val);
          setPage(1);
        }}
        onStatusChange={(val) => {
          setSelectedStatus(val);
          setPage(1);
        }}
        onResetFilters={handleResetFilters}
      />

      <ApprovalRequestsTable
        isLoading={isLoading}
        errorMessage={errorMessage}
        paginatedRequests={paginatedRequests}
        totalItems={totalItems}
        page={page}
        pageSize={pageSize}
        hasActiveFilters={hasActiveFilters}
        onRetry={fetchRequests}
        onResetFilters={handleResetFilters}
        onPageChange={setPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize);
          setPage(1);
        }}
        onRowClick={setDetailRequest}
        onAction={handleOpenAction}
        onOpenLightbox={handleOpenLightbox}
      />

      {/* Sub-modal chi tiết phiếu yêu cầu */}
      <ApprovalRequestsModal
        isOpen={Boolean(detailRequest)}
        onClose={() => setDetailRequest(null)}
        request={detailRequest}
        onSuccess={fetchRequests}
      />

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
        showSummaryDetails
        onChangeReviewNote={setReviewNote}
        onChangeApprovedMinutes={setApprovedMinutes}
        onChangeIsPaidLeave={setIsPaidLeave}
        onOpenLightbox={handleOpenLightbox}
        onClose={() => setIsConfirmModalOpen(false)}
        onSubmit={handleConfirmReview}
      />

      {/* Lightbox xem ảnh minh chứng */}
      <EvidenceLightboxModal
        isOpen={isPreviewOpen}
        images={previewImages}
        activeIndex={activeImageIndex}
        onSelectIndex={setActiveImageIndex}
        onClose={() => setIsPreviewOpen(false)}
      />

      {/* Thông báo kết quả */}
      {notification && (
        <NotificationModal
          isOpen={notification.isOpen}
          type={notification.type}
          title={notification.title}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}
    </div>
  );
};

export default ApprovalRequestsPage;
