/**
 * Trang Quản lý Lịch làm việc (`WorkSchedulePage`).
 * Điều phối thanh công cụ (`WorkScheduleToolbar`), ma trận lịch tuần (`WorkScheduleGrid`)
 * và các modal: Phân/sửa ca, Chi tiết nhân viên 360°, Cấu hình ca, Xác nhận phạm vi xóa,
 * Gửi phiếu yêu cầu và Lịch sử yêu cầu.
 */
import React from 'react';
import { Navigate } from 'react-router-dom';
import { NotificationModal } from '../../../components/common';
import { useWorkSchedule } from '../hooks/useWorkSchedule';
import {
  AddScheduleModal,
  ScheduleScopeConfirmModal,
  WorkScheduleToolbar,
  WorkScheduleGrid,
} from '../components/work-schedule';
import { formatAssignmentDateVn } from '../components/work-schedule/list/weekDateUtils';
import { EmployeeDetailModal } from '../components/employee-list/detail/EmployeeDetailModal';
import { ShiftConfigModal } from '../components/shift-config';
import { CreateScheduleRequestModal } from '../components/approval-requests/CreateScheduleRequestModal';
import { ScheduleRequestsHistoryModal } from '../components/approval-requests/ScheduleRequestsHistoryModal';
import '../employee.css';

export const WorkSchedulePage: React.FC = () => {
  const {
    user,
    isStoreOwnerOrAdmin,
    isEmployeeRole,
    employees,
    shifts,
    branches,
    activeBranch,
    assignments,
    isLoading,
    viewMode,
    setViewMode,
    searchEmployee,
    setSearchEmployee,
    weekOffset,
    weekData,
    filteredEmployees,
    paginatedEmployees,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    filteredShifts,
    paginatedShifts,
    shiftCurrentPage,
    setShiftCurrentPage,
    shiftPageSize,
    setShiftPageSize,
    showAddModal,
    setShowAddModal,
    editingAssignment,
    setEditingAssignment,
    deletingAssignment,
    setDeletingAssignment,
    showShiftConfigModal,
    setShowShiftConfigModal,
    selectedEmpId,
    selectedDay,
    selectedDetailEmployee,
    setSelectedDetailEmployee,
    requestModalSchedule,
    setRequestModalSchedule,
    requestModalInitialType,
    showCreateRequestModal,
    setShowCreateRequestModal,
    historyModalScheduleId,
    setHistoryModalScheduleId,
    historyModalTitle,
    setHistoryModalTitle,
    openMenuScheduleId,
    setOpenMenuScheduleId,
    menuPosition,
    setMenuPosition,
    notificationModal,
    setNotificationModal,
    fetchEmployeesAndShifts,
    fetchSchedules,
    handlePrevWeek,
    handleNextWeek,
    handleCurrentWeek,
    handleResetFilters,
    handleRefresh,
    handleNavigateShiftHistory,
    handleOpenAddModal,
    handleOpenCell,
    handleEditAssignment,
    handleOpenCreateRequest,
    handleOpenHistory,
    handleSaveAssignments,
    handleUpdateAssignment,
    handleDeleteAssignment,
    handleConfirmDelete,
    handleDeleteFromModal,
    handleToggleEmployeeStatus,
    handleScheduleModalSuccess,
  } = useWorkSchedule();

  if (!isStoreOwnerOrAdmin) {
    return <Navigate to="/employee/attendance" replace />;
  }

  const deletingDateVn = formatAssignmentDateVn(deletingAssignment);

  return (
    <div className="emp-page-container">
      <WorkScheduleToolbar
        isEmployeeRole={isEmployeeRole}
        isLoading={isLoading}
        viewMode={viewMode}
        searchEmployee={searchEmployee}
        activeBranch={activeBranch}
        weekLabel={weekData.label}
        weekOffset={weekOffset}
        onRefresh={handleRefresh}
        onNavigateShiftHistory={handleNavigateShiftHistory}
        onOpenAddModal={handleOpenAddModal}
        onSearchChange={setSearchEmployee}
        onPrevWeek={handlePrevWeek}
        onNextWeek={handleNextWeek}
        onCurrentWeek={handleCurrentWeek}
        onResetFilters={handleResetFilters}
        onViewModeChange={setViewMode}
      />

      <WorkScheduleGrid
        viewMode={viewMode}
        isEmployeeRole={isEmployeeRole}
        isLoading={isLoading}
        user={user}
        daysHeader={weekData.days}
        assignments={assignments}
        filteredEmployeesCount={filteredEmployees.length}
        paginatedEmployees={paginatedEmployees}
        currentPage={currentPage}
        pageSize={pageSize}
        filteredShiftsCount={filteredShifts.length}
        paginatedShifts={paginatedShifts}
        shiftCurrentPage={shiftCurrentPage}
        shiftPageSize={shiftPageSize}
        openMenuScheduleId={openMenuScheduleId}
        menuPosition={menuPosition}
        onSetOpenMenuScheduleId={setOpenMenuScheduleId}
        onSetMenuPosition={setMenuPosition}
        onSelectDetailEmployee={setSelectedDetailEmployee}
        onOpenCell={handleOpenCell}
        onEditAssignment={handleEditAssignment}
        onDeleteAssignment={handleDeleteAssignment}
        onOpenCreateRequest={handleOpenCreateRequest}
        onOpenHistory={handleOpenHistory}
        onEmployeePageChange={setCurrentPage}
        onEmployeePageSizeChange={(newSize) => {
          setPageSize(newSize);
          setCurrentPage(1);
        }}
        onShiftPageChange={setShiftCurrentPage}
        onShiftPageSizeChange={(newSize) => {
          setShiftPageSize(newSize);
          setShiftCurrentPage(1);
        }}
      />

      {/* Modal Phân Ca / Cập Nhật Ca Làm Việc */}
      <AddScheduleModal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setEditingAssignment(null);
        }}
        employees={employees}
        shifts={shifts}
        branches={branches}
        defaultEmployeeId={selectedEmpId}
        defaultDayOfWeek={selectedDay}
        weekDays={weekData.days}
        weekAssignments={assignments}
        editingAssignment={editingAssignment}
        onSave={handleSaveAssignments}
        onSuccess={handleScheduleModalSuccess}
        onUpdate={handleUpdateAssignment}
        onDelete={handleDeleteFromModal}
      />

      {/* Modal Chi Tiết Lịch Làm Việc Của Nhân Viên (360 độ - tab Lịch làm việc) */}
      <EmployeeDetailModal
        isOpen={!!selectedDetailEmployee}
        onClose={() => setSelectedDetailEmployee(null)}
        employee={selectedDetailEmployee}
        initialTab="schedule"
        onToggleStatus={handleToggleEmployeeStatus}
      />

      {/* Modal Quản lý Cấu hình Ca Làm Việc Chuẩn */}
      <ShiftConfigModal
        isOpen={showShiftConfigModal}
        onClose={() => {
          setShowShiftConfigModal(false);
          fetchSchedules();
          fetchEmployeesAndShifts();
        }}
        branchId={
          activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id || 'b1'
        }
        branchName={
          activeBranch && activeBranch.id !== 'ALL'
            ? activeBranch.name
            : branches[0]?.name || 'Chi nhánh mặc định'
        }
      />

      {/* Popup xác nhận phạm vi khi hủy ca từ bảng lịch */}
      <ScheduleScopeConfirmModal
        isOpen={!!deletingAssignment}
        onClose={() => setDeletingAssignment(null)}
        actionType="delete"
        employeeId={deletingAssignment?.employeeId}
        branchId={deletingAssignment?.branchId}
        shiftId={deletingAssignment?.shiftId}
        shiftName={deletingAssignment?.shiftName}
        dayOfWeek={deletingAssignment?.dayOfWeek}
        selectedDays={deletingAssignment?.dayOfWeek ? [deletingAssignment.dayOfWeek] : undefined}
        dateStr={deletingDateVn}
        startDateStr={deletingDateVn}
        onConfirm={handleConfirmDelete}
      />

      {/* Modal Thông báo Kết quả / Lỗi */}
      <NotificationModal
        isOpen={notificationModal.isOpen}
        onClose={() => setNotificationModal((prev) => ({ ...prev, isOpen: false }))}
        type={notificationModal.type}
        title={notificationModal.title}
        message={notificationModal.message}
      />

      {/* Modal Gửi phiếu yêu cầu */}
      <CreateScheduleRequestModal
        isOpen={showCreateRequestModal}
        onClose={() => {
          setShowCreateRequestModal(false);
          setRequestModalSchedule(null);
        }}
        schedule={requestModalSchedule}
        initialType={requestModalInitialType}
        onSuccess={fetchSchedules}
      />

      {/* Modal Lịch sử các yêu cầu đã gửi cho ca */}
      <ScheduleRequestsHistoryModal
        isOpen={!!historyModalScheduleId}
        onClose={() => {
          setHistoryModalScheduleId(null);
          setHistoryModalTitle('');
        }}
        scheduleId={historyModalScheduleId}
        shiftTitle={historyModalTitle}
        onChanged={fetchSchedules}
      />
    </div>
  );
};
