/**
 * Trang Bảng chấm công (`AttendancePage`):
 * Lắp ghép thanh công cụ (`AttendanceToolbar`), bảng ma trận ca × 7 ngày (`AttendanceTable`),
 * và các modal chi tiết chấm công, duyệt yêu cầu, tạo yêu cầu, lịch sử và chấm công FaceID.
 */
import React from 'react';
import {
  AttendanceDetailModal,
  FaceIdAttendanceModal,
  AttendanceToolbar,
  AttendanceTable,
} from '../components/attendance';
import { ApprovalRequestsModal } from '../components/approval-requests/ApprovalRequestsModal';
import { CreateScheduleRequestModal } from '../components/approval-requests/CreateScheduleRequestModal';
import { ScheduleRequestsHistoryModal } from '../components/approval-requests/ScheduleRequestsHistoryModal';
import { NotificationModal } from '../../../components/common';
import { useAttendancePage } from '../hooks/useAttendancePage';
import '../employee.css';

export const AttendancePage: React.FC = () => {
  const vm = useAttendancePage();

  return (
    <div className="emp-page-container">
      <AttendanceToolbar
        isStoreOwnerOrAdmin={vm.isStoreOwnerOrAdmin}
        isEmployeeRole={vm.isEmployeeRole}
        isLoading={vm.isLoading}
        activeBranch={vm.activeBranch}
        searchEmployee={vm.searchEmployee}
        onSearchChange={vm.setSearchEmployee}
        weekLabel={vm.weekData.label}
        weekOffset={vm.weekOffset}
        onPrevWeek={vm.handlePrevWeek}
        onNextWeek={vm.handleNextWeek}
        onCurrentWeek={vm.handleCurrentWeek}
        onResetFilters={vm.handleResetFilters}
        onRefresh={vm.fetchAttendanceData}
        onOpenFaceId={vm.handleOpenFaceId}
        onOpenApprovalModal={() => vm.setShowApprovalModal(true)}
        pendingAttendanceCount={vm.pendingAttendanceCount}
        activeCheckedInToday={vm.activeCheckedInToday}
        onGoToPos={vm.handleGoToPos}
      />

      <AttendanceTable
        isStoreOwnerOrAdmin={vm.isStoreOwnerOrAdmin}
        isEmployeeRole={vm.isEmployeeRole}
        isLoading={vm.isLoading}
        errorMessage={vm.errorMessage}
        searchEmployee={vm.searchEmployee}
        weekLabel={vm.weekData.label}
        daysHeader={vm.weekData.days}
        shifts={vm.shifts}
        filteredRecords={vm.filteredRecords}
        openMenuScheduleId={vm.openMenuScheduleId}
        menuPosition={vm.menuPosition}
        onToggleMenu={(scheduleId, position) => {
          if (!position) {
            vm.closeContextMenu();
          } else {
            vm.setMenuPosition(position);
            vm.setOpenMenuScheduleId(scheduleId);
          }
        }}
        onClearSearch={() => vm.setSearchEmployee('')}
        onRetry={vm.fetchAttendanceData}
        onOpenDetail={vm.handleOpenDetail}
        onOpenCreateRequest={vm.handleOpenCreateRequest}
        onOpenHistory={vm.handleOpenHistory}
      />

      {/* Modal chi tiết chấm công */}
      <AttendanceDetailModal
        isOpen={!!vm.selectedRecord}
        onClose={() => vm.setSelectedRecord(null)}
        record={vm.selectedRecord}
        onUpdateStatus={vm.handleUpdateRecordStatus}
        onSaved={vm.fetchAttendanceData}
        isReadOnly={(vm.isEmployeeRole && !vm.isStoreOwnerOrAdmin) || vm.detailModalMode === 'view'}
        onRequestIncident={(rec, type) => {
          vm.setSelectedRecord(null);
          vm.handleOpenCreateRequest(rec, type);
        }}
      />

      {/* Modal Duyệt chấm công */}
      <ApprovalRequestsModal
        isOpen={vm.showApprovalModal}
        onClose={() => vm.setShowApprovalModal(false)}
        branchId={
          vm.activeBranch && vm.activeBranch.id !== 'ALL' ? vm.activeBranch.id : undefined
        }
        onSuccess={() => {
          vm.fetchAttendanceData();
          vm.fetchPendingApprovalCount();
          vm.setNotification({
            isOpen: true,
            type: 'success',
            title: 'Đã xử lý yêu cầu',
            message: 'Trạng thái phiếu yêu cầu đã được cập nhật vào hệ thống.',
          });
        }}
      />

      {/* Modal Tạo yêu cầu (Xin nghỉ, Đổi ca, Sự cố FaceID, Làm thêm giờ OT) */}
      {vm.requestModalSchedule && (
        <CreateScheduleRequestModal
          isOpen={vm.showCreateRequestModal}
          onClose={() => {
            vm.setShowCreateRequestModal(false);
            vm.setRequestModalSchedule(null);
          }}
          schedule={vm.requestModalSchedule}
          initialType={vm.requestModalInitialType}
          onSuccess={vm.fetchAttendanceData}
        />
      )}

      {/* Modal Lịch sử yêu cầu của ca */}
      {vm.historyModalScheduleId && (
        <ScheduleRequestsHistoryModal
          isOpen={!!vm.historyModalScheduleId}
          onClose={() => vm.setHistoryModalScheduleId(null)}
          scheduleId={vm.historyModalScheduleId}
          shiftTitle={vm.historyModalTitle}
          onChanged={vm.fetchAttendanceData}
        />
      )}

      {/* Modal Chấm công AI FaceID */}
      <FaceIdAttendanceModal
        isOpen={vm.isFaceIdModalOpen}
        onClose={() => vm.setIsFaceIdModalOpen(false)}
        branchId={vm.effectiveBranchId}
        branchName={vm.effectiveBranchName}
        onSuccess={() => {
          window.dispatchEvent(new CustomEvent('pos-attendance-updated'));
          vm.fetchAttendanceData();
        }}
      />

      {vm.notification && (
        <NotificationModal
          isOpen={vm.notification.isOpen}
          onClose={() => vm.setNotification(null)}
          type={vm.notification.type}
          title={vm.notification.title}
          message={vm.notification.message}
        />
      )}
    </div>
  );
};
