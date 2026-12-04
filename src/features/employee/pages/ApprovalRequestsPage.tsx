/**
 * Trang Quản lý Duyệt đơn yêu cầu (`ApprovalRequestsPage`):
 * Lắp ghép hook `useApprovalRequests(mode: 'all')`, thanh công cụ `ApprovalRequestsToolbar`,
 * bảng danh sách `ApprovalRequestsTable`, modal chi tiết, sub-modal xác nhận duyệt/từ chối và lightbox ảnh minh chứng.
 */
import React, { useState } from 'react';
import type { ScheduleApprovalRequestDto } from '../types/scheduleApprovalTypes';
import { NotificationModal } from '../../../components/common';
import {
  ApprovalRequestsModal,
  ApprovalRequestsToolbar,
  ApprovalRequestsTable,
  ReviewActionConfirmModal,
  EvidenceLightboxModal,
} from '../components/approval-requests';
import { useApprovalRequests } from '../hooks/useApprovalRequests';
import '../employee.css';

export const ApprovalRequestsPage: React.FC = () => {
  const vm = useApprovalRequests({ mode: 'all' });
  const [detailRequest, setDetailRequest] = useState<ScheduleApprovalRequestDto | null>(null);

  return (
    <div className="emp-page-container">
      <ApprovalRequestsToolbar
        isLoading={vm.isLoading}
        searchTerm={vm.searchTerm}
        activeBranch={vm.activeBranch}
        selectedType={vm.selectedType}
        selectedStatus={vm.selectedStatus}
        hasActiveFilters={vm.hasActiveFilters}
        onRefresh={vm.fetchRequests}
        onSearchChange={(val) => {
          vm.setSearchTerm(val);
          vm.setPage(1);
        }}
        onTypeChange={(val) => {
          vm.setSelectedType(val);
          vm.setPage(1);
        }}
        onStatusChange={(val) => {
          vm.setSelectedStatus(val);
          vm.setPage(1);
        }}
        onResetFilters={vm.handleResetFilters}
      />

      <ApprovalRequestsTable
        isLoading={vm.isLoading}
        errorMessage={vm.errorMessage}
        paginatedRequests={vm.paginatedRequests}
        totalItems={vm.totalItems}
        page={vm.page}
        pageSize={vm.pageSize}
        hasActiveFilters={vm.hasActiveFilters}
        onRetry={vm.fetchRequests}
        onResetFilters={vm.handleResetFilters}
        onPageChange={vm.setPage}
        onPageSizeChange={(newSize) => {
          vm.setPageSize(newSize);
          vm.setPage(1);
        }}
        onRowClick={setDetailRequest}
        onAction={vm.handleOpenAction}
        onOpenLightbox={vm.handleOpenLightbox}
      />

      {/* Sub-modal chi tiết phiếu yêu cầu */}
      <ApprovalRequestsModal
        isOpen={Boolean(detailRequest)}
        onClose={() => setDetailRequest(null)}
        request={detailRequest}
        onSuccess={vm.fetchRequests}
      />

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
        showSummaryDetails
        onChangeReviewNote={vm.setReviewNote}
        onChangeApprovedMinutes={vm.setApprovedMinutes}
        onChangeIsPaidLeave={vm.setIsPaidLeave}
        onOpenLightbox={vm.handleOpenLightbox}
        onClose={() => vm.setIsConfirmModalOpen(false)}
        onSubmit={vm.handleConfirmReview}
      />

      {/* Lightbox xem ảnh minh chứng */}
      <EvidenceLightboxModal
        isOpen={vm.isPreviewOpen}
        images={vm.previewImages}
        activeIndex={vm.activeImageIndex}
        onSelectIndex={vm.setActiveImageIndex}
        onClose={() => vm.setIsPreviewOpen(false)}
      />

      {/* Thông báo kết quả */}
      {vm.notification && (
        <NotificationModal
          isOpen={vm.notification.isOpen}
          type={vm.notification.type}
          title={vm.notification.title}
          message={vm.notification.message}
          onClose={() => vm.setNotification(null)}
        />
      )}
    </div>
  );
};

export default ApprovalRequestsPage;
