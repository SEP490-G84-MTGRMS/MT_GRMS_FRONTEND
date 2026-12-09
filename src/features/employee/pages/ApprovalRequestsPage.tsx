/**
 * Trang Quản lý Duyệt đơn yêu cầu (`ApprovalRequestsPage`):
 * Đồng bộ chi nhánh, tải danh sách toàn bộ đơn yêu cầu, lọc từ khóa / loại đơn / trạng thái,
 * phân trang, duyệt / từ chối đơn và xem ảnh minh chứng.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Loader2,
  Search,
  RotateCw,
  FileCheck2,
  AlertTriangle,
  Paperclip,
} from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  ScheduleApprovalStatus,
  type ScheduleApprovalRequestDto,
  type ReviewScheduleApprovalRequestDto,
} from '../types/scheduleApprovalTypes';
import type { ActiveBranch } from '../types';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import {
  getApprovalStatusMeta,
  safeFormatTime,
  validateReviewInput,
} from '../components/approval-requests/shared/approvalRequestMeta';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import { NotificationModal, TablePagination } from '../../../components/common';
import {
  ApprovalRequestsModal,
  ReviewActionConfirmModal,
  EvidenceLightboxModal,
} from '../components/approval-requests';
import '../css/employee.css';
import '../css/pages/ApprovalRequestsPage.css';

export interface ApprovalNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

/* ============================================================================
 * ApprovalRequestsToolbar — Thanh tiêu đề và bộ lọc trang Duyệt đơn yêu cầu
 * ============================================================================ */

interface ApprovalRequestsToolbarProps {
  /** Trạng thái đang tải dữ liệu để hiển thị hiệu ứng xoay trên nút Làm mới */
  isLoading: boolean;
  /** Từ khóa tìm kiếm đang nhập (mã NV, tên nhân viên, lý do) */
  searchInput: string;
  /** Chi nhánh đang được chọn đồng bộ từ layout tổng */
  activeBranch: ActiveBranch | null;
  /** Loại đơn đang lọc (`'ALL'` hoặc giá trị `ScheduleRequestType`) */
  selectedType: string;
  /** Trạng thái duyệt đang lọc (`'ALL'` hoặc giá trị `ScheduleApprovalStatus`) */
  selectedStatus: string;
  /** Cờ xác định có bộ lọc hoặc từ khóa đang được áp dụng hay không */
  hasActiveFilters: boolean;
  /** Callback tải lại danh sách đơn yêu cầu */
  onRefresh: () => void;
  /** Callback cập nhật ô nhập từ khóa tìm kiếm */
  onSearchInputChange: (value: string) => void;
  /** Callback áp dụng từ khóa tìm kiếm khi nhấn Enter hoặc bấm Tìm kiếm */
  onSearchSubmit: (e: React.FormEvent) => void;
  /** Callback xóa nhanh từ khóa tìm kiếm */
  onSearchClear: () => void;
  /** Callback thay đổi bộ lọc loại đơn */
  onTypeChange: (value: string) => void;
  /** Callback thay đổi bộ lọc trạng thái duyệt */
  onStatusChange: (value: string) => void;
  /** Callback xóa toàn bộ bộ lọc và từ khóa tìm kiếm */
  onResetFilters: () => void;
}

/** Thanh tiêu đề và bộ lọc (từ khóa, loại đơn, trạng thái, đặt lại) của trang Duyệt đơn yêu cầu. */
const ApprovalRequestsToolbar: React.FC<ApprovalRequestsToolbarProps> = ({
  isLoading,
  searchInput,
  selectedType,
  selectedStatus,
  hasActiveFilters,
  onRefresh,
  onSearchInputChange,
  onSearchSubmit,
  onSearchClear,
  onTypeChange,
  onStatusChange,
  onResetFilters,
}) => {
  return (
    <>
      {/* Thanh tiêu đề trang và nút Làm mới */}
      <div className="arl-topbar">
        <h2 className="emp-header-title arl-header-title">
          <span>Duyệt đơn yêu cầu</span>
        </h2>

        <button
          type="button"
          onClick={onRefresh}
          className="emp-btn emp-btn-secondary arl-refresh-btn"
          title="Tải lại dữ liệu"
        >
          <RotateCw size={15} className={isLoading ? 'animate-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Thanh bộ lọc tìm kiếm, chi nhánh, loại đơn và trạng thái */}
      <div className="arl-filter-bar">
        <div className="arl-filter-group">
          {/* Ô tìm kiếm */}
          <form onSubmit={onSearchSubmit} className="emp-search-form">
            <div className="emp-search-box arl-search-box">
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo mã NV, tên, lý do..."
                value={searchInput}
                onChange={(e) => onSearchInputChange(e.target.value)}
                className={`arl-search-input ${searchInput ? 'arl-search-input--has-value' : ''}`}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={onSearchClear}
                  className="arl-search-clear-btn"
                  title="Xóa tìm kiếm"
                >
                  &times;
                </button>
              )}
            </div>
            <button type="submit" className="emp-btn emp-btn-secondary emp-search-submit-btn">
              <Search size={14} />
              <span>Tìm kiếm</span>
            </button>
          </form>

          {/* Lọc Loại đơn */}
          <div className="arl-select-type-wrap">
            <select
              className="emp-form-select arl-filter-select"
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
            >
              <option value="ALL">Tất cả loại đơn</option>
              <option value={ScheduleRequestType.Overtime}>Làm thêm giờ (OT)</option>
              <option value={ScheduleRequestType.CheckInIncident}>Yêu cầu Check-in (Vào ca)</option>
              <option value={ScheduleRequestType.CheckOutIncident}>Yêu cầu Check-out (Ra ca)</option>
            </select>
          </div>

          {/* Lọc Trạng thái duyệt */}
          <div className="arl-select-status-wrap">
            <select
              className="emp-form-select arl-filter-select"
              value={selectedStatus}
              onChange={(e) => onStatusChange(e.target.value)}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value={ScheduleApprovalStatus.Pending}>Chờ duyệt</option>
              <option value={ScheduleApprovalStatus.Approved}>Đã duyệt</option>
              <option value={ScheduleApprovalStatus.Rejected}>Đã từ chối</option>
              <option value={ScheduleApprovalStatus.Cancelled}>Đã hủy</option>
            </select>
          </div>

          {/* Nút Đặt lại bộ lọc */}
          <button
            type="button"
            onClick={onResetFilters}
            disabled={!hasActiveFilters}
            className={`arl-reset-btn ${hasActiveFilters ? 'arl-reset-btn--active' : ''}`}
            title="Xóa toàn bộ bộ lọc và từ khóa"
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>
    </>
  );
};

/* ============================================================================
 * ApprovalRequestsTable — Bảng danh sách phiếu yêu cầu kèm phân trang
 * ============================================================================ */

interface ApprovalRequestsTableProps {
  /** Trạng thái đang tải dữ liệu bảng */
  isLoading: boolean;
  /** Thông báo lỗi tải danh sách (nếu có) */
  errorMessage: string | null;
  /** Danh sách phiếu yêu cầu thuộc trang hiện tại */
  paginatedRequests: ScheduleApprovalRequestDto[];
  /** Tổng số phiếu khớp điều kiện lọc để tính phân trang */
  totalItems: number;
  /** Trang hiện tại (bắt đầu từ 1) */
  page: number;
  /** Số bản ghi mỗi trang */
  pageSize: number;
  /** Cờ cho biết đang bật bộ lọc để hiển thị nút xóa nhanh khi rỗng */
  hasActiveFilters: boolean;
  /** Callback thử tải lại dữ liệu khi có lỗi */
  onRetry: () => void;
  /** Callback đặt lại toàn bộ bộ lọc */
  onResetFilters: () => void;
  /** Callback chuyển trang */
  onPageChange: (page: number) => void;
  /** Callback thay đổi số dòng hiển thị trên mỗi trang */
  onPageSizeChange: (pageSize: number) => void;
  /** Callback khi nhấn vào một dòng để mở chi tiết phiếu */
  onRowClick: (req: ScheduleApprovalRequestDto) => void;
  /** Callback duyệt (`true`) hoặc từ chối (`false`) (tùy chọn) */
  onAction?: (req: ScheduleApprovalRequestDto, approve: boolean) => void;
  /** Callback mở lightbox xem ảnh minh chứng của phiếu */
  onOpenLightbox: (images: string[], index?: number) => void;
}

/**
 * Render nhãn trạng thái dạng pill cho cột Trạng thái trong bảng danh sách phiếu yêu cầu,
 * lấy cấu hình màu sắc & nhãn hiển thị từ `getApprovalStatusMeta`.
 */
const renderStatusPill = (status: ScheduleApprovalStatus) => {
  const meta = getApprovalStatusMeta(status);
  const className = meta.pillClass ? `emp-status-pill ${meta.pillClass}` : 'emp-status-pill';
  return <span className={className}>{meta.label}</span>;
};

/** Bảng hiển thị danh sách phiếu yêu cầu kèm trạng thái tải/rỗng/lỗi, xem minh chứng và phân trang. */
const ApprovalRequestsTable: React.FC<ApprovalRequestsTableProps> = ({
  isLoading,
  errorMessage,
  paginatedRequests,
  totalItems,
  page,
  pageSize,
  hasActiveFilters,
  onRetry,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
  onRowClick,
  onOpenLightbox,
}) => {
  return (
    <>
      {/* Banner thông báo lỗi tải dữ liệu kèm nút Thử lại */}
      {errorMessage && (
        <div className="arl-error-banner">
          <div className="arl-error-banner-left">
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={onRetry} className="arl-retry-btn">
            <RotateCw size={12} />
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng dữ liệu chính và chân trang phân trang */}
      <div className="emp-table-container arl-table-container">
        <table className="emp-table">
          <thead>
            <tr>
              <th className="arl-col-code">Mã NV</th>
              <th>Nhân viên</th>
              <th>Chi nhánh</th>
              <th>Ngày & Ca làm</th>
              <th>Loại đơn</th>
              <th>Nội dung / Chi tiết</th>
              <th className="arl-col-status">Trạng thái</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={8} className="arl-state-cell">
                  <div className="arl-state-box">
                    <Loader2 size={28} className="animate-spin text-teal-600" />
                    <span className="arl-loading-text">
                      Đang tải danh sách đơn yêu cầu...
                    </span>
                  </div>
                </td>
              </tr>
            ) : paginatedRequests.length === 0 ? (
              <tr>
                <td colSpan={8} className="arl-state-cell--empty">
                  <div className="arl-state-box arl-state-box--empty">
                    <FileCheck2 size={40} color="#94A3B8" />
                    <span className="arl-empty-text">
                      Không tìm thấy đơn yêu cầu nào phù hợp
                    </span>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="arl-empty-reset-btn"
                      >
                        Xóa bộ lọc để xem tất cả
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedRequests.map((req) => {
                const images =
                  req.evidenceImageUrls && req.evidenceImageUrls.length > 0
                    ? req.evidenceImageUrls
                    : [];

                return (
                  <tr
                    key={req.id}
                    onClick={() => onRowClick(req)}
                    className="arl-table-row"
                    title="Bấm để xem chi tiết đơn"
                  >
                    <td className="arl-cell-emp-code">
                      {req.employeeCode || '—'}
                    </td>
                    <td>
                      <div className="arl-cell-emp-name">{req.employeeName}</div>
                    </td>
                    <td>
                      <span className="arl-cell-branch">
                        {req.branchName || '—'}
                      </span>
                    </td>
                    <td>
                      <div className="arl-cell-date">
                        {new Date(req.workDate).toLocaleDateString('vi-VN')}
                      </div>
                      <div className="arl-cell-shift-sub">
                        {req.shiftName} ({safeFormatTime(req.plannedStartTime)} -{' '}
                        {safeFormatTime(req.plannedEndTime)})
                      </div>
                    </td>
                    <td>
                      <span className="arl-cell-type">
                        {ScheduleRequestTypeLabels[req.requestType] || req.requestType}
                      </span>
                    </td>
                    <td>
                      <div className="arl-cell-detail-box">
                        <div>{req.reason}</div>

                        {req.requestType === ScheduleRequestType.Overtime && (
                          <div className="arl-cell-sub-note">
                            Thời gian tăng ca:{' '}
                            <strong>{req.requestedOvertimeMinutes || 0} phút</strong>
                          </div>
                        )}

                        {req.requestType === ScheduleRequestType.CheckOutIncident && (
                          <div className="arl-cell-sub-note">
                            {req.requestedCheckOutTime && (
                              <span>
                                Ra đề xuất:{' '}
                                {new Date(req.requestedCheckOutTime).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                        )}

                        {images.length > 0 && (
                          <div className="arl-cell-evidence-row">
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLightbox(images, 0);
                              }}
                              className="arl-cell-evidence-trigger"
                              title="Xem ảnh minh chứng đính kèm"
                            >
                              <Paperclip size={12} />
                              <span>Minh chứng ({images.length} tệp)</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td>{renderStatusPill(req.status)}</td>
                    <td>
                      {req.reviewNote ? (
                        <div className="arl-cell-review-box">
                          <div>{req.reviewNote}</div>
                        </div>
                      ) : (
                        <span className="arl-cell-dash">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        <div className="emp-table-footer">
          <TablePagination
            currentPage={page}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </div>
      </div>
    </>
  );
};

/** Component trang Quản lý Duyệt đơn yêu cầu, điều phối lọc dữ liệu, duyệt/từ chối phiếu và các modal chi tiết. */
export const ApprovalRequestsPage: React.FC = () => {
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  useEffect(() => {
    setPage(1);
  }, [activeBranch?.id]);

  // Data & fetch state
  const [requests, setRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Detail modal & Review confirm modal state
  const [detailRequest, setDetailRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<ScheduleApprovalRequestDto | null>(null);
  const [isApproveAction, setIsApproveAction] = useState<boolean>(true);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [approvedMinutes, setApprovedMinutes] = useState<number>(60);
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
        appliedSearch.trim() &&
        !matchesAnyVietnameseSearch(
          [req.employeeName, req.employeeCode, req.reason, req.shiftName],
          appliedSearch
        )
      ) {
        return false;
      }

      if (activeBranch && activeBranch.id !== 'ALL') {
        if (req.branchId && req.branchId !== activeBranch.id) return false;
      }

      return true;
    });
  }, [requests, appliedSearch, activeBranch]);

  const totalItems = filteredRequests.length;
  const paginatedRequests = useMemo(
    () => filteredRequests.slice((page - 1) * pageSize, page * pageSize),
    [filteredRequests, page, pageSize]
  );

  const hasActiveFilters =
    Boolean(searchInput.trim() || appliedSearch.trim()) ||
    selectedType !== 'ALL' ||
    selectedStatus !== 'ALL';

  /** Áp dụng từ khóa tìm kiếm khi nhấn Enter hoặc bấm Tìm kiếm */
  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setAppliedSearch(searchInput.trim());
      setPage(1);
    },
    [searchInput]
  );

  /** Xóa nhanh từ khóa tìm kiếm và đưa phân trang về trang 1 */
  const handleSearchClear = useCallback(() => {
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
  }, []);

  /** Đặt lại bộ lọc tìm kiếm, loại đơn, trạng thái và đưa phân trang về trang 1 */
  const handleResetFilters = useCallback(() => {
    setSearchInput('');
    setAppliedSearch('');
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

      if (isApproveAction && selectedRequest.requestType === ScheduleRequestType.Overtime) {
        payload.approvedOvertimeMinutes = approvedMinutes;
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
        searchInput={searchInput}
        activeBranch={activeBranch}
        selectedType={selectedType}
        selectedStatus={selectedStatus}
        hasActiveFilters={hasActiveFilters}
        onRefresh={fetchRequests}
        onSearchInputChange={setSearchInput}
        onSearchSubmit={handleSearchSubmit}
        onSearchClear={handleSearchClear}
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
        submitting={isSubmitting}
        reviewError={reviewError}
        showSummaryDetails
        onChangeReviewNote={setReviewNote}
        onChangeApprovedMinutes={setApprovedMinutes}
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
