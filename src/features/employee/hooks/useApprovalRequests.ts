/**
 * Custom hook dùng chung cho cả `ApprovalRequestsPage` (`mode: 'all'`) và `ApprovalRequestsModal` (`mode: 'pending'`):
 * - Tái sử dụng `useActiveBranch()` để đồng bộ chi nhánh từ thanh điều hướng;
 * - Tải danh sách đơn, lọc từ khóa / loại đơn / trạng thái, phân trang;
 * - Xử lý luồng Duyệt / Từ chối đơn (`reviewRequest`), lightbox ảnh minh chứng và thông báo kết quả.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
  type ScheduleApprovalStatus,
  type ReviewScheduleApprovalRequestDto,
} from '../types/scheduleApprovalTypes';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useActiveBranch } from './useActiveBranch';
import { validateReviewInput } from '../components/approval-requests/shared/approvalRequestMeta';

export interface ApprovalNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface UseApprovalRequestsOptions {
  mode: 'all' | 'pending';
  enabled?: boolean;
  branchIdOverride?: string;
  singleRequest?: ScheduleApprovalRequestDto | null;
  onReviewed?: () => void;
}

export function useApprovalRequests({
  mode,
  enabled = true,
  branchIdOverride,
  singleRequest = null,
  onReviewed,
}: UseApprovalRequestsOptions) {
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const activeBranch = useActiveBranch(() => setPage(1));

  // Data & fetch state
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Review confirm modal state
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
    branchIdOverride !== undefined
      ? branchIdOverride
      : activeBranch && activeBranch.id !== 'ALL'
        ? activeBranch.id
        : undefined;

  const fetchRequests = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      if (mode === 'pending') {
        const res = await scheduleApprovalApi.getPendingRequests(effectiveBranchId);
        setRequests(res.items || []);
      } else {
        const typeParam = selectedType !== 'ALL' ? (selectedType as ScheduleRequestType) : undefined;
        const statusParam = selectedStatus !== 'ALL' ? (selectedStatus as ScheduleApprovalStatus) : undefined;
        const res = await scheduleApprovalApi.getAllRequests(
          effectiveBranchId,
          typeParam,
          statusParam
        );
        const list = (res as any)?.items || (res as any)?.Items || (Array.isArray(res) ? res : []);
        setRequests(list);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách đơn yêu cầu:', err);
      if (mode === 'pending') {
        setErrorMessage('Không thể tải danh sách phiếu yêu cầu chờ duyệt.');
      } else {
        const apiMsg = err?.response?.data?.message || err?.message;
        setErrorMessage(
          apiMsg
            ? `Lỗi: ${apiMsg}`
            : 'Không thể tải danh sách phiếu yêu cầu phê duyệt. Vui lòng thử lại!'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [mode, effectiveBranchId, selectedType, selectedStatus]);

  useEffect(() => {
    if (!enabled) return;
    if (singleRequest) {
      setErrorMessage(null);
      setIsLoading(false);
      setRequests([singleRequest]);
      return;
    }
    fetchRequests();
  }, [enabled, singleRequest, fetchRequests]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (mode === 'pending' && selectedType !== 'ALL' && req.requestType !== selectedType) {
        return false;
      }

      if (
        searchTerm.trim() &&
        !matchesAnyVietnameseSearch(
          [req.employeeName, req.employeeCode, req.reason, req.shiftName],
          searchTerm
        )
      ) {
        return false;
      }

      if (mode === 'all' && activeBranch && activeBranch.id !== 'ALL') {
        if (req.branchId && req.branchId !== activeBranch.id) return false;
      }

      return true;
    });
  }, [requests, mode, selectedType, searchTerm, activeBranch]);

  const totalItems = filteredRequests.length;
  const paginatedRequests = useMemo(
    () => filteredRequests.slice((page - 1) * pageSize, page * pageSize),
    [filteredRequests, page, pageSize]
  );

  const hasActiveFilters =
    Boolean(searchTerm) || selectedType !== 'ALL' || selectedStatus !== 'ALL';

  const handleResetFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedType('ALL');
    setSelectedStatus('ALL');
    setPage(1);
  }, []);

  const getCountByType = useCallback(
    (type: ScheduleRequestType) => requests.filter((r) => r.requestType === type).length,
    [requests]
  );

  const handleOpenAction = useCallback((req: ScheduleApprovalRequestDto, approve: boolean) => {
    setSelectedRequest(req);
    setIsApproveAction(approve);
    setReviewNote(approve ? 'Đã duyệt yêu cầu' : 'Từ chối yêu cầu do không đủ điều kiện');
    setApprovedMinutes(req.requestedOvertimeMinutes || 60);
    setIsPaidLeave(req.isPaidLeave);
    setReviewError(null);
    setIsConfirmModalOpen(true);
  }, []);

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
      if (mode === 'all') {
        setNotification({
          isOpen: true,
          type: 'error',
          title: validationErr.title,
          message: validationErr.message,
        });
      }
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

      if (mode === 'all') {
        setNotification({
          isOpen: true,
          type: 'success',
          title: isApproveAction ? 'Duyệt yêu cầu thành công' : 'Đã từ chối yêu cầu',
          message: `Phiếu yêu cầu của nhân viên "${selectedRequest.employeeName}" đã được cập nhật thành công.`,
        });
      }

      onReviewed?.();
      if (!singleRequest) {
        fetchRequests();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (mode === 'pending' ? 'Xử lý yêu cầu thất bại.' : 'Có lỗi xảy ra khi xử lý yêu cầu.');
      setReviewError(msg);
      if (mode === 'all') {
        setNotification({
          isOpen: true,
          type: 'error',
          title: 'Thao tác thất bại',
          message: msg,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenLightbox = useCallback((images: string[], index = 0) => {
    setPreviewImages(images);
    setActiveImageIndex(index);
    setIsPreviewOpen(true);
  }, []);

  return {
    activeBranch,
    requests,
    filteredRequests,
    paginatedRequests,
    totalItems,
    page,
    setPage,
    pageSize,
    setPageSize,
    isLoading,
    errorMessage,
    searchTerm,
    setSearchTerm,
    selectedType,
    setSelectedType,
    selectedStatus,
    setSelectedStatus,
    hasActiveFilters,
    handleResetFilters,
    getCountByType,
    fetchRequests,
    // Review confirm modal
    selectedRequest,
    isApproveAction,
    isConfirmModalOpen,
    setIsConfirmModalOpen,
    reviewNote,
    setReviewNote,
    approvedMinutes,
    setApprovedMinutes,
    isPaidLeave,
    setIsPaidLeave,
    isSubmitting,
    reviewError,
    handleOpenAction,
    handleConfirmReview,
    // Lightbox
    previewImages,
    activeImageIndex,
    setActiveImageIndex,
    isPreviewOpen,
    setIsPreviewOpen,
    handleOpenLightbox,
    // Notification
    notification,
    setNotification,
  };
}
