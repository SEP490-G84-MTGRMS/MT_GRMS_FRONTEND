/**
 * Trang Quản lý Cấu hình Ca làm việc & Chính sách Chấm công (`ShiftConfigPage`).
 * Điều phối layout danh sách ca (Toolbar + Table) và 4 modal:
 * `ShiftConfigModal`, `ConfirmModal`, `AttendanceConfigModal`, `NotificationModal`.
 */
import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ConfirmModal, NotificationModal } from '../../../components/common';
import { useShiftConfigList } from '../hooks/useShiftConfigList';
import {
  ShiftConfigToolbar,
  ShiftConfigTable,
  ShiftConfigModal,
  AttendanceConfigModal,
} from '../components/shift-config';
import '../employee.css';

export const ShiftConfigPage: React.FC = () => {
  const {
    shifts,
    allBranchShifts,
    branches,
    activeBranch,
    defaultBranchId,
    isLoading,
    errorMessage,
    searchTerm,
    filterStatus,
    currentPage,
    pageSize,
    totalItems,
    showFormModal,
    editingShift,
    deletingShift,
    isDeleting,
    showAttendanceConfigModal,
    notification,
    setCurrentPage,
    setDeletingShift,
    setShowAttendanceConfigModal,
    setNotification,
    fetchShifts,
    handleSearchChange,
    handleStatusFilterChange,
    handleResetFilters,
    handlePageSizeChange,
    handleOpenCreate,
    handleOpenEdit,
    handleCloseFormModal,
    handleShiftSaved,
    handleToggleStatus,
    handleConfirmDelete,
    handleAttendancePolicySaved,
    getBranchNamesDisplay,
  } = useShiftConfigList();

  return (
    <div className="emp-page-container">
      {/* Header tiêu đề trang */}
      <div className="emp-page-header">
        <h2 className="emp-header-title">
          <span>Cấu hình ca làm việc</span>
        </h2>
      </div>

      {/* Thanh công cụ & bộ lọc */}
      <ShiftConfigToolbar
        searchTerm={searchTerm}
        activeBranch={activeBranch}
        filterStatus={filterStatus}
        onSearchChange={handleSearchChange}
        onStatusFilterChange={handleStatusFilterChange}
        onResetFilters={handleResetFilters}
        onOpenCreate={handleOpenCreate}
        onOpenAttendanceConfig={() => setShowAttendanceConfigModal(true)}
      />

      {/* Thông báo lỗi tải danh sách */}
      {errorMessage && (
        <div
          style={{
            padding: '12px 16px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 8,
            color: '#B91C1C',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchShifts}
            style={{
              background: '#FFFFFF',
              border: '1px solid #FCA5A5',
              borderRadius: 6,
              padding: '4px 10px',
              fontSize: 12,
              cursor: 'pointer',
              color: '#B91C1C',
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng danh sách ca làm việc + phân trang */}
      <ShiftConfigTable
        shifts={shifts}
        isLoading={isLoading}
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        getBranchNamesDisplay={getBranchNamesDisplay}
        onPageChange={setCurrentPage}
        onPageSizeChange={handlePageSizeChange}
        onOpenCreate={handleOpenCreate}
        onOpenEdit={handleOpenEdit}
        onToggleStatus={handleToggleStatus}
        onRequestDelete={setDeletingShift}
      />

      {/* Modal Tạo mới / Chỉnh sửa ca làm việc (dùng chung với WorkSchedulePage) */}
      <ShiftConfigModal
        isOpen={showFormModal}
        onClose={handleCloseFormModal}
        branchId={defaultBranchId}
        branches={branches}
        shiftToEdit={editingShift}
        existingShifts={allBranchShifts}
        onSaved={handleShiftSaved}
      />

      {/* Modal Xác nhận xóa ca */}
      <ConfirmModal
        isOpen={Boolean(deletingShift)}
        onClose={() => setDeletingShift(null)}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa ca làm việc"
        itemName={deletingShift?.shiftName}
        message={
          <>
            <p style={{ margin: 0 }}>
              Bạn có chắc chắn muốn xóa ca làm việc <b>"{deletingShift?.shiftName}"</b> khỏi hệ thống?
            </p>
            <p
              style={{
                margin: '10px 0 0',
                fontSize: 12.5,
                color: '#B45309',
                backgroundColor: '#FEF3C7',
                padding: '8px 12px',
                borderRadius: 6,
                lineHeight: 1.5,
              }}
            >
              ⚠️ <b>Lưu ý:</b> Ca làm việc sau khi xóa sẽ không còn hiển thị khi xếp lịch mới.
            </p>
          </>
        }
        isLoading={isDeleting}
        confirmText="Xóa ca"
        cancelText="Hủy"
      />

      {/* Modal Cấu hình chính sách chấm công chi nhánh */}
      <AttendanceConfigModal
        isOpen={showAttendanceConfigModal}
        onClose={() => setShowAttendanceConfigModal(false)}
        branches={branches}
        initialBranchId={defaultBranchId}
        onSaveSuccess={handleAttendancePolicySaved}
      />

      {/* Modal Thông báo kết quả */}
      {notification && (
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={() => setNotification(null)}
          type={notification.type}
          title={notification.title}
          message={notification.message}
        />
      )}
    </div>
  );
};
