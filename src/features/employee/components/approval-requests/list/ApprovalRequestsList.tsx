/**
 * Cụm component hiển thị, lọc, duyệt và xem lịch sử các phiếu yêu cầu ca làm việc (`approval-requests/list`):
 * - `ApprovalRequestCard`: Thẻ chi tiết một phiếu yêu cầu kèm nút Duyệt / Từ chối;
 * - `ApprovalRequestsToolbar`: Thanh tiêu đề và bộ lọc cho trang Duyệt đơn yêu cầu;
 * - `ApprovalRequestsTable`: Bảng danh sách phiếu yêu cầu có phân trang và banner lỗi;
 * - `ApprovalRequestsModal`: Modal duyệt nhanh danh sách đơn chờ xử lý hoặc xem chi tiết 1 đơn;
 * - `ScheduleRequestsHistoryModal`: Modal lịch sử phiếu yêu cầu của một ca làm việc (hỗ trợ sửa/xóa đơn Pending).
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  Loader2,
  Search,
  RotateCw,
  Building2,
  FileCheck2,
  AlertTriangle,
  Paperclip,
  CheckCircle2,
  XCircle,
  Clock,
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
import type { ActiveBranch } from '../../../types';
import { scheduleApprovalApi } from '../../../api/scheduleApprovalApi';
import {
  TablePagination,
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
import './ApprovalRequestsList.css';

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
  return (
    <div className="arl-card">
      {/* Phần đầu thẻ: thông tin nhân viên, ca làm và nút hành động duyệt/từ chối */}
      <div className="arl-card-head">
        <div>
          <div className="arl-card-meta-row">
            <span className="arl-card-emp-name">{r.employeeName}</span>
            <span className="arl-card-emp-code">({r.employeeCode})</span>
            <span className="arl-card-type-badge">
              {ScheduleRequestTypeLabels[r.requestType] || r.requestType}
            </span>
          </div>
          <div className="arl-card-shift-line">
            Ca: <b className="arl-card-shift-name">{r.shiftName}</b> (
            {safeFormatTime(r.plannedStartTime)} - {safeFormatTime(r.plannedEndTime)}) • Ngày:{' '}
            {r.workDate?.slice(0, 10)}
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
 * 2. ApprovalRequestsToolbar — Thanh tiêu đề và bộ lọc trang Duyệt đơn yêu cầu
 * ============================================================================ */

/**
 * Props đầu vào cho thanh tiêu đề và bộ lọc danh sách đơn yêu cầu.
 */
export interface ApprovalRequestsToolbarProps {
  /** Trạng thái đang tải dữ liệu để hiển thị hiệu ứng xoay trên nút Làm mới */
  isLoading: boolean;
  /** Từ khóa tìm kiếm hiện tại (mã NV, tên nhân viên, lý do) */
  searchTerm: string;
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
  /** Callback cập nhật từ khóa tìm kiếm */
  onSearchChange: (value: string) => void;
  /** Callback thay đổi bộ lọc loại đơn */
  onTypeChange: (value: string) => void;
  /** Callback thay đổi bộ lọc trạng thái duyệt */
  onStatusChange: (value: string) => void;
  /** Callback xóa toàn bộ bộ lọc và từ khóa tìm kiếm */
  onResetFilters: () => void;
}

/**
 * Thanh tiêu đề và bộ lọc cho trang Duyệt đơn yêu cầu (`ApprovalRequestsPage`):
 * gồm nút Làm mới, ô tìm kiếm theo mã/tên/lý do, chip hiển thị chi nhánh đang chọn,
 * bộ lọc loại đơn, bộ lọc trạng thái duyệt và nút Đặt lại bộ lọc.
 */
export const ApprovalRequestsToolbar: React.FC<ApprovalRequestsToolbarProps> = ({
  isLoading,
  searchTerm,
  activeBranch,
  selectedType,
  selectedStatus,
  hasActiveFilters,
  onRefresh,
  onSearchChange,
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
          <div className="emp-search-box arl-search-box">
            <span className="emp-search-icon">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Tìm theo mã NV, tên, lý do..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className={`arl-search-input ${searchTerm ? 'arl-search-input--has-value' : ''}`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="arl-search-clear-btn"
                title="Xóa tìm kiếm"
              >
                &times;
              </button>
            )}
          </div>

          {/* Chi nhánh đồng bộ từ StoreOwnerLayout */}
          <div
            className="arl-branch-chip"
            title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
          >
            <Building2 size={16} color="#0F766E" />
            <span>
              Chi nhánh:{' '}
              <strong className="arl-branch-chip-name">
                {activeBranch?.name || 'Tất cả chi nhánh'}
              </strong>
            </span>
          </div>

          {/* Lọc Loại đơn */}
          <div className="arl-select-type-wrap">
            <select
              className="emp-form-select arl-filter-select"
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
            >
              <option value="ALL">Tất cả loại đơn</option>
              <option value={ScheduleRequestType.Overtime}>Làm thêm giờ (OT)</option>
              <option value={ScheduleRequestType.CheckInIncident}>Sự cố Check-in (Vào ca)</option>
              <option value={ScheduleRequestType.CheckOutIncident}>Sự cố Check-out (Ra ca)</option>
              <option value={ScheduleRequestType.ShiftSwap}>Đổi ca làm việc</option>
              <option value={ScheduleRequestType.LeaveRequest}>Xin nghỉ ca</option>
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
 * 3. ApprovalRequestsTable — Bảng danh sách phiếu yêu cầu kèm phân trang
 * ============================================================================ */

/**
 * Props đầu vào cho bảng danh sách phiếu yêu cầu phê duyệt ca làm việc.
 */
export interface ApprovalRequestsTableProps {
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
  /** Callback duyệt (`true`) hoặc từ chối (`false`) trực tiếp trên dòng */
  onAction: (req: ScheduleApprovalRequestDto, approve: boolean) => void;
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
  return <span className={className}>● {meta.label}</span>;
};

/**
 * Bảng danh sách phiếu yêu cầu phê duyệt ca làm việc kèm banner lỗi có nút Thử lại,
 * trạng thái đang tải / rỗng, badge loại đơn & trạng thái dùng chung (`approvalRequestMeta.ts`),
 * thao tác duyệt nhanh và thanh phân trang `TablePagination`.
 */
export const ApprovalRequestsTable: React.FC<ApprovalRequestsTableProps> = ({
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
  onAction,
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
              <th>Người duyệt / Ghi chú</th>
              <th className="arl-col-actions">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="arl-state-cell">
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
                <td colSpan={9} className="arl-state-cell--empty">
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
                const isPending = req.status === ScheduleApprovalStatus.Pending;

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

                        {req.requestType === ScheduleRequestType.LeaveRequest && (
                          <div className="arl-cell-sub-note">
                            Loại nghỉ: {req.leaveType ? LeaveTypeLabels[req.leaveType] : 'Xin nghỉ'}
                            {req.isPaidLeave && ' (Có lương)'}
                          </div>
                        )}

                        {req.requestType === ScheduleRequestType.Overtime && (
                          <div className="arl-cell-sub-note">
                            Thời gian tăng ca:{' '}
                            <strong>{req.requestedOvertimeMinutes || 0} phút</strong>
                          </div>
                        )}

                        {req.requestType === ScheduleRequestType.CheckInIncident && (
                          <div className="arl-cell-sub-note">
                            {req.requestedCheckInTime && (
                              <span>
                                Vào đề xuất:{' '}
                                {new Date(req.requestedCheckInTime).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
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
                          {req.approvedBy && (
                            <div className="arl-cell-review-by">
                              {req.approvedBy}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="arl-cell-dash">—</span>
                      )}
                    </td>
                    <td className="arl-cell-actions" onClick={(e) => e.stopPropagation()}>
                      {isPending ? (
                        <div className="arl-inline-actions">
                          <button
                            type="button"
                            onClick={() => onAction(req, true)}
                            className="arl-inline-approve-btn"
                            title="Duyệt yêu cầu"
                          >
                            Duyệt
                          </button>
                          <span className="arl-inline-sep">|</span>
                          <button
                            type="button"
                            onClick={() => onAction(req, false)}
                            className="arl-inline-reject-btn"
                            title="Từ chối yêu cầu"
                          >
                            Từ chối
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (images.length > 0) onOpenLightbox(images, 0);
                          }}
                          className={`arl-inline-view-btn ${images.length > 0 ? 'arl-inline-view-btn--active' : ''}`}
                          disabled={images.length === 0}
                          title={images.length > 0 ? 'Xem ảnh minh chứng' : 'Đã xử lý'}
                        >
                          {images.length > 0 ? 'Xem ảnh' : '—'}
                        </button>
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

/* ============================================================================
 * 4. ApprovalRequestsModal — Modal duyệt nhanh phiếu chờ xử lý / xem 1 phiếu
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
 * 5. ScheduleRequestsHistoryModal — Modal lịch sử phiếu yêu cầu của một ca làm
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
