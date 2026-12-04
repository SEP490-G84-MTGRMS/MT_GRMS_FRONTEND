/**
 * Bảng danh sách phiếu yêu cầu phê duyệt ca làm việc kèm banner lỗi, trạng thái loading/rỗng,
 * badge loại đơn & trạng thái dùng chung (`approvalRequestMeta.ts`) và thanh phân trang `TablePagination`.
 */
import React from 'react';
import { RotateCw, FileCheck2, AlertTriangle, Paperclip, Loader2 } from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  ScheduleApprovalStatus,
  LeaveTypeLabels,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { TablePagination } from '../../../../../components/common';
import { getApprovalStatusMeta, safeFormatTime } from '../shared/approvalRequestMeta';

export interface ApprovalRequestsTableProps {
  isLoading: boolean;
  errorMessage: string | null;
  paginatedRequests: ScheduleApprovalRequestDto[];
  totalItems: number;
  page: number;
  pageSize: number;
  hasActiveFilters: boolean;
  onRetry: () => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onRowClick: (req: ScheduleApprovalRequestDto) => void;
  onAction: (req: ScheduleApprovalRequestDto, approve: boolean) => void;
  onOpenLightbox: (images: string[], index?: number) => void;
}

const renderStatusPill = (status: ScheduleApprovalStatus) => {
  const meta = getApprovalStatusMeta(status);
  const className = meta.pillClass ? `emp-status-pill ${meta.pillClass}` : 'emp-status-pill';
  return <span className={className}>● {meta.label}</span>;
};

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
      {errorMessage && (
        <div
          style={{
            margin: '0 0 16px',
            padding: '12px 16px',
            backgroundColor: '#FEE2E2',
            border: '1px solid #FCA5A5',
            color: '#B91C1C',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: '#FFFFFF',
              border: '1px solid #F87171',
              color: '#B91C1C',
              borderRadius: 6,
              padding: '4px 10px',
              fontSize: 12,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <RotateCw size={12} />
            Thử lại
          </button>
        </div>
      )}

      <div className="emp-table-container" style={{ width: '100%' }}>
        <table className="emp-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Mã NV</th>
              <th>Nhân viên</th>
              <th>Chi nhánh</th>
              <th>Ngày & Ca làm</th>
              <th>Loại đơn</th>
              <th>Nội dung / Chi tiết</th>
              <th style={{ width: 120 }}>Trạng thái</th>
              <th>Người duyệt / Ghi chú</th>
              <th style={{ width: 140, textAlign: 'center' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '40px 0' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <Loader2 size={28} className="animate-spin text-teal-600" />
                    <span style={{ color: '#64748B', fontSize: 13 }}>
                      Đang tải danh sách đơn yêu cầu...
                    </span>
                  </div>
                </td>
              </tr>
            ) : paginatedRequests.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '48px 0' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <FileCheck2 size={40} color="#94A3B8" />
                    <span style={{ color: '#64748B', fontSize: 14, fontWeight: 500 }}>
                      Không tìm thấy đơn yêu cầu nào phù hợp
                    </span>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#0F766E',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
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
                    style={{ cursor: 'pointer' }}
                    title="Bấm để xem chi tiết đơn"
                  >
                    <td style={{ fontWeight: 600, color: '#0F766E' }}>
                      {req.employeeCode || '—'}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#1E293B' }}>{req.employeeName}</div>
                    </td>
                    <td>
                      <span style={{ fontSize: 13, color: '#475569' }}>{req.branchName || '—'}</span>
                    </td>
                    <td>
                      <div style={{ fontSize: 13, fontWeight: 500, color: '#1E293B' }}>
                        {new Date(req.workDate).toLocaleDateString('vi-VN')}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {req.shiftName} ({safeFormatTime(req.plannedStartTime)} -{' '}
                        {safeFormatTime(req.plannedEndTime)})
                      </div>
                    </td>
                    <td>
                      <span style={{ fontSize: 13, fontWeight: 500, color: '#1E293B' }}>
                        {ScheduleRequestTypeLabels[req.requestType] || req.requestType}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: 13, color: '#1E293B', maxWidth: 300 }}>
                        <div>{req.reason}</div>

                        {req.requestType === ScheduleRequestType.LeaveRequest && (
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                            Loại nghỉ: {req.leaveType ? LeaveTypeLabels[req.leaveType] : 'Xin nghỉ'}
                            {req.isPaidLeave && ' (Có lương)'}
                          </div>
                        )}

                        {req.requestType === ScheduleRequestType.Overtime && (
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                            Thời gian tăng ca: <strong>{req.requestedOvertimeMinutes || 0} phút</strong>
                          </div>
                        )}

                        {req.requestType === ScheduleRequestType.CheckInIncident && (
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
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
                          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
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
                          <div style={{ marginTop: 4 }}>
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLightbox(images, 0);
                              }}
                              style={{
                                color: '#0F766E',
                                cursor: 'pointer',
                                fontSize: 12,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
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
                        <div style={{ fontSize: 13, color: '#1E293B', maxWidth: 200 }}>
                          <div>{req.reviewNote}</div>
                          {req.approvedBy && (
                            <div style={{ color: '#64748B', fontSize: 12, marginTop: 2 }}>
                              {req.approvedBy}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: 13, color: '#94A3B8' }}>—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                      {isPending ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <button
                            type="button"
                            onClick={() => onAction(req, true)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#0F766E',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                            title="Duyệt yêu cầu"
                          >
                            Duyệt
                          </button>
                          <span style={{ color: '#CBD5E1' }}>|</span>
                          <button
                            type="button"
                            onClick={() => onAction(req, false)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#EF4444',
                              fontWeight: 500,
                              cursor: 'pointer',
                              padding: 0,
                            }}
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
                          style={{
                            background: 'none',
                            border: 'none',
                            color: images.length > 0 ? '#0F766E' : '#94A3B8',
                            fontSize: 13,
                            cursor: images.length > 0 ? 'pointer' : 'default',
                            padding: 0,
                          }}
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
