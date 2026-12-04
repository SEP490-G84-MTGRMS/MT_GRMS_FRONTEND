/**
 * Trang Quản lý Bảng tính lương & Phiếu lương (`PayslipManagementPage`):
 * Lắp ghép hook `usePayslipManagement`, thanh công cụ `PayslipToolbar`, bảng `PayslipTable`
 * cùng các modal: Khởi tạo bảng lương, Chi tiết phiếu lương, Thanh toán / Tạm ứng, Xác nhận và Thông báo.
 */
import React from 'react';
import { ConfirmModal, NotificationModal } from '../../../components/common';
import {
  CreatePayslipModal,
  PayslipDetailModal,
  PayslipPaymentModal,
  PayslipToolbar,
  PayslipTable,
} from '../components/payslip-management';
import { usePayslipManagement } from '../hooks/usePayslipManagement';
import '../employee.css';

export const PayslipManagementPage: React.FC = () => {
  const vm = usePayslipManagement();

  return (
    <div className="emp-page-container">
      <PayslipToolbar
        isOwnerOrAdmin={vm.isOwnerOrAdmin}
        isLoading={vm.isLoading}
        isRecalculating={vm.isRecalculating}
        activeBranch={vm.activeBranch}
        keyword={vm.keyword}
        onKeywordChange={vm.setKeyword}
        periodMonth={vm.periodMonth}
        currentMonthIso={vm.currentMonthIso}
        monthLabel={vm.monthLabel}
        onPrevMonth={vm.handlePrevMonth}
        onNextMonth={vm.handleNextMonth}
        onCurrentMonth={vm.handleCurrentMonth}
        statusFilter={vm.statusFilter}
        onStatusFilterChange={vm.setStatusFilter}
        onResetFilters={vm.handleResetFilters}
        onRefresh={vm.fetchPayslips}
        onOpenCreate={() => vm.setIsCreateOpen(true)}
        selectedCount={vm.selectedIds.length}
        onOpenBatchPay={vm.handleOpenBatchPayModal}
        showActionDropdown={vm.showActionDropdown}
        onToggleActionDropdown={() => vm.setShowActionDropdown((prev) => !prev)}
        actionDropdownRef={vm.actionDropdownRef}
        onRecalculateUnpaid={vm.handleRecalculateUnpaid}
        onExportExcel={vm.handleExportExcel}
      />

      <PayslipTable
        isOwnerOrAdmin={vm.isOwnerOrAdmin}
        isLoading={vm.isLoading}
        errorMessage={vm.errorMessage}
        payslips={vm.filteredPayslips}
        selectedIds={vm.selectedIds}
        periodMonth={vm.periodMonth}
        currentMonthIso={vm.currentMonthIso}
        monthLabel={vm.monthLabel}
        onRetry={vm.fetchPayslips}
        onSelectAll={vm.handleSelectAll}
        onToggleRow={vm.handleToggleRow}
        onViewDetail={vm.setViewingPayslipId}
        onPayRow={vm.setPayingPayslip}
        onResetToCurrentMonth={vm.handleCurrentMonth}
        onOpenCreate={() => vm.setIsCreateOpen(true)}
      />

      {/* Modal Khởi tạo bảng lương */}
      <CreatePayslipModal
        isOpen={vm.isCreateOpen}
        onClose={() => vm.setIsCreateOpen(false)}
        branches={vm.branches}
        initialPeriodMonth={vm.periodMonth}
        onCalculationSuccess={(count) => {
          vm.setIsCreateOpen(false);
          vm.showNotification(
            'success',
            'Khởi tạo bảng lương thành công',
            `Đã tính toán và khởi tạo thành công ${count} phiếu lương cho kỳ ${vm.periodMonth}!`
          );
          vm.fetchPayslips();
        }}
      />

      {/* Modal Chi tiết phiếu lương */}
      <PayslipDetailModal
        isOpen={!!vm.viewingPayslipId}
        onClose={() => vm.setViewingPayslipId(null)}
        payslipId={vm.viewingPayslipId}
        canManage={vm.isOwnerOrAdmin}
        onAdvance={(p) => {
          vm.setViewingPayslipId(null);
          vm.setAdvancingPayslip(p);
        }}
        onPayNow={(p) => {
          vm.setViewingPayslipId(null);
          vm.setPayingPayslip(p);
        }}
      />

      {/* Modal Thanh toán / Tạm ứng phiếu lương */}
      <PayslipPaymentModal
        isOpen={!!vm.advancingPayslip || !!vm.payingPayslip || !!vm.batchPayingPayslips}
        onClose={() => {
          vm.setAdvancingPayslip(null);
          vm.setPayingPayslip(null);
          vm.setBatchPayingPayslips(null);
        }}
        mode={vm.advancingPayslip ? 'advance' : 'pay'}
        payslip={vm.advancingPayslip || vm.payingPayslip}
        batchPayslips={vm.advancingPayslip ? null : vm.batchPayingPayslips}
        onPaymentSuccess={(completedMode) => {
          vm.setAdvancingPayslip(null);
          vm.setPayingPayslip(null);
          vm.setBatchPayingPayslips(null);
          if (completedMode === 'advance') {
            vm.showNotification(
              'success',
              'Tạm ứng lương thành công',
              'Đã ghi nhận khoản tạm ứng, cập nhật khấu trừ và tự động tạo phiếu chi Sổ quỹ.'
            );
          } else {
            vm.setSelectedIds([]);
            vm.showNotification(
              'success',
              'Thanh toán thành công',
              'Đã ghi nhận thanh toán lương và tự động hạch toán phiếu chi tương ứng vào Sổ quỹ.'
            );
          }
          vm.fetchPayslips();
        }}
      />

      <ConfirmModal
        isOpen={vm.confirmModal.isOpen}
        onClose={() => vm.setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={vm.confirmModal.onConfirm}
        title={vm.confirmModal.title}
        message={vm.confirmModal.message}
        confirmText={vm.confirmModal.confirmText}
        cancelText={vm.confirmModal.cancelText}
        variant={vm.confirmModal.variant}
        isLoading={vm.confirmModal.isLoading}
      />

      <NotificationModal
        isOpen={vm.notification.isOpen}
        onClose={() => vm.setNotification((prev) => ({ ...prev, isOpen: false }))}
        type={vm.notification.type}
        title={vm.notification.title}
        message={vm.notification.message}
      />
    </div>
  );
};

export default PayslipManagementPage;
