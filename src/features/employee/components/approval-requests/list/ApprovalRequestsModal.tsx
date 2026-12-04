/**
 * Modal duyệt danh sách phiếu yêu cầu chờ xử lý (hoặc xem chi tiết 1 phiếu yêu cầu),
 * tái sử dụng hook `useApprovalRequests`, thẻ `ApprovalRequestCard` và `ReviewActionConfirmModal`.
 */
import React from 'react';
import { X, Loader2 } from 'lucide-react';
import {
  ScheduleRequestType,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { useApprovalRequests } from '../../../hooks/useApprovalRequests';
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
  const vm = useApprovalRequests({
    mode: 'pending',
    enabled: isOpen,
    branchIdOverride: branchId,
    singleRequest: request,
    onReviewed: () => {
      onSuccess?.();
      if (request) {
        onClose();
      }
    },
  });

  if (!isOpen) return null;

  const tabs = [
    { key: 'ALL', label: `Tất cả (${vm.requests.length})` },
    {
      key: ScheduleRequestType.LeaveRequest,
      label: `Nghỉ phép (${vm.getCountByType(ScheduleRequestType.LeaveRequest)})`,
    },
    {
      key: ScheduleRequestType.ShiftSwap,
      label: `Đổi ca (${vm.getCountByType(ScheduleRequestType.ShiftSwap)})`,
    },
    {
      key: ScheduleRequestType.CheckInIncident,
      label: `Sự cố công (${vm.getCountByType(ScheduleRequestType.CheckInIncident)})`,
    },
    {
      key: ScheduleRequestType.Overtime,
      label: `Làm thêm OT (${vm.getCountByType(ScheduleRequestType.Overtime)})`,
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
                {vm.requests.length} chờ xử lý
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
                onClick={() => vm.setSelectedType(tab.key)}
                style={{
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: vm.selectedType === tab.key ? 600 : 500,
                  color: vm.selectedType === tab.key ? '#0F766E' : '#64748B',
                  border: 'none',
                  background: 'transparent',
                  borderBottom:
                    vm.selectedType === tab.key ? '2px solid #0F766E' : '2px solid transparent',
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
          {vm.errorMessage && (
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
              {vm.errorMessage}
            </div>
          )}

          {vm.isLoading ? (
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
          ) : vm.filteredRequests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94A3B8', fontSize: 13 }}>
              Không có yêu cầu nào chờ duyệt trong mục này.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {vm.filteredRequests.map((r) => (
                <ApprovalRequestCard key={r.id} request={r} onAction={vm.handleOpenAction} />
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
        isOpen={vm.isConfirmModalOpen}
        request={vm.selectedRequest}
        isApproveAction={vm.isApproveAction}
        reviewNote={vm.reviewNote}
        approvedMinutes={vm.approvedMinutes}
        isPaidLeave={vm.isPaidLeave}
        submitting={vm.isSubmitting}
        reviewError={vm.reviewError}
        onChangeReviewNote={vm.setReviewNote}
        onChangeApprovedMinutes={vm.setApprovedMinutes}
        onChangeIsPaidLeave={vm.setIsPaidLeave}
        onClose={() => vm.setIsConfirmModalOpen(false)}
        onSubmit={vm.handleConfirmReview}
      />
    </div>
  );
};

export default ApprovalRequestsModal;
