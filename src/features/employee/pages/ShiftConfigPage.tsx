/**
 * Trang Quản lý Cấu hình Ca làm việc & Chính sách Chấm công (`ShiftConfigPage`).
 * Quản lý trạng thái, bộ lọc, đồng bộ chi nhánh, phân trang, bật/tắt trạng thái, xóa ca
 * và điều phối 4 modal: `ShiftConfigModal`, `ConfirmModal`, `AttendanceConfigModal`, `NotificationModal`.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { Branch, ActiveBranch } from '../types';
import { employeeApi } from '../api/employeeApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { ConfirmModal, NotificationModal } from '../../../components/common';
import {
  ShiftConfigToolbar,
  ShiftConfigTable,
  ShiftConfigModal,
  AttendanceConfigModal,
} from '../components/shift-config';
import type { ShiftStatusFilter } from '../components/shift-config/list/ShiftConfigToolbar';
import '../employee.css';

const ACTIVE_BRANCH_STORAGE_KEY = 'mtgrms_active_branch';

/** Đọc và parse thông tin chi nhánh đang chọn từ localStorage */
function readStoredActiveBranch(): ActiveBranch | null {
  try {
    const stored = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // ignore
  }
  return null;
}

export interface ShiftNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
}

export const ShiftConfigPage: React.FC = () => {
  const [shifts, setShifts] = useState<ShiftConfigDto[]>([]);
  const [allBranchShifts, setAllBranchShifts] = useState<ShiftConfigDto[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Bộ lọc & phân trang
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<ShiftStatusFilter>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalItems, setTotalItems] = useState<number>(0);

  // Đồng bộ chi nhánh đang chọn từ thanh điều hướng
  const [activeBranch, setActiveBranch] = useState<ActiveBranch | null>(readStoredActiveBranch);

  useEffect(() => {
    const handleBranchChanged = (e: Event) => {
      const customEvent = e as CustomEvent<ActiveBranch>;
      if (customEvent.detail) {
        setActiveBranch(customEvent.detail);
        setCurrentPage(1);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === ACTIVE_BRANCH_STORAGE_KEY && e.newValue) {
        try {
          setActiveBranch(JSON.parse(e.newValue));
          setCurrentPage(1);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('mtgrms:branch-changed', handleBranchChanged);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('mtgrms:branch-changed', handleBranchChanged);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftConfigDto | null>(null);
  const [deletingShift, setDeletingShift] = useState<ShiftConfigDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAttendanceConfigModal, setShowAttendanceConfigModal] = useState(false);
  const [notification, setNotification] = useState<ShiftNotificationState | null>(null);

  // Tải danh sách chi nhánh
  useEffect(() => {
    employeeApi
      .getBranches()
      .then((bList) => {
        setBranches(bList || []);
      })
      .catch((err) => {
        console.error('Lỗi tải danh sách chi nhánh:', err);
      });
  }, []);

  // Debounce từ khóa tìm kiếm 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  /**
   * Tải song song danh sách ca làm việc phân trang và danh sách đầy đủ ca của chi nhánh
   * (phục vụ validate trùng ca); tự lọc tiếng Việt không dấu phía Client khi có từ khóa.
   */
  const fetchShifts = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const statusParam =
        filterStatus === 'active' ? true : filterStatus === 'inactive' ? false : undefined;
      const branchIdParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

      const trimmedKeyword = debouncedSearchTerm.trim();
      const [pagedResult, fullBranchList] = await Promise.all([
        shiftConfigApi.getShiftConfigsPaged({
          branchId: branchIdParam,
          isActive: statusParam,
          page: trimmedKeyword ? 1 : currentPage,
          pageSize: trimmedKeyword ? 1000 : pageSize,
        }),
        shiftConfigApi.getShiftConfigsByBranch(branchIdParam),
      ]);

      setAllBranchShifts(fullBranchList);

      const rawItems = pagedResult.items || [];
      if (trimmedKeyword) {
        const matchedItems = rawItems.filter((s) =>
          matchesAnyVietnameseSearch([s.shiftCode, s.shiftName], trimmedKeyword)
        );
        const startIdx = (currentPage - 1) * pageSize;
        setShifts(matchedItems.slice(startIdx, startIdx + pageSize));
        setTotalItems(matchedItems.length);
      } else {
        setShifts(rawItems);
        setTotalItems(pagedResult.totalItems || 0);
      }
    } catch (err: any) {
      console.error('Lỗi tải ca làm việc:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Không thể tải danh sách cấu hình ca làm việc.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearchTerm, activeBranch, filterStatus, currentPage, pageSize]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  /** Cập nhật từ khóa tìm kiếm ca và đưa về trang 1 */
  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  /** Thay đổi bộ lọc trạng thái hoạt động của ca và đưa về trang 1 */
  const handleStatusFilterChange = (status: ShiftStatusFilter) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  /** Đặt lại từ khóa, trạng thái lọc và phân trang về mặc định */
  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setFilterStatus('all');
    setCurrentPage(1);
  };

  /** Đổi số bản ghi trên mỗi trang và quay về trang 1 */
  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  /** Mở `ShiftConfigModal` ở chế độ tạo ca mẫu mới */
  const handleOpenCreate = () => {
    setEditingShift(null);
    setShowFormModal(true);
  };

  /** Mở `ShiftConfigModal` ở chế độ chỉnh sửa ca mẫu đã chọn */
  const handleOpenEdit = (shift: ShiftConfigDto) => {
    setEditingShift(shift);
    setShowFormModal(true);
  };

  /** Đóng `ShiftConfigModal` và xóa dữ liệu ca đang sửa */
  const handleCloseFormModal = () => {
    setShowFormModal(false);
    setEditingShift(null);
  };

  /** Callback sau khi lưu ca thành công: tải lại danh sách và hiển thị thông báo kết quả */
  const handleShiftSaved = async (savedShift?: ShiftConfigDto) => {
    const isEdit = Boolean(editingShift);
    const shiftName = savedShift?.shiftName || editingShift?.shiftName || '';
    await fetchShifts();
    setNotification({
      isOpen: true,
      type: 'success',
      title: isEdit ? 'Cập nhật thành công' : 'Tạo ca thành công',
      message: isEdit
        ? `Đã cập nhật ca làm việc "${shiftName}" thành công.`
        : `Đã tạo ca làm việc "${shiftName}" thành công.`,
    });
  };

  /** Bật/tắt trạng thái hoạt động (`isActive`) của ca mẫu qua `PATCH /api/shift-configs/{id}/status` */
  const handleToggleStatus = async (shift: ShiftConfigDto) => {
    try {
      const nextStatus = !shift.isActive;
      await shiftConfigApi.updateShiftConfigStatus(shift.id, nextStatus);
      setShifts((prev) =>
        prev.map((item) => (item.id === shift.id ? { ...item, isActive: nextStatus } : item))
      );
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Cập nhật thành công',
        message: `Đã ${nextStatus ? 'kích hoạt' : 'tạm ngưng'} ca làm việc "${shift.shiftName}".`,
      });
    } catch (err: any) {
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Cập nhật thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể cập nhật trạng thái ca.',
      });
    }
  };

  /** Xác nhận xóa ca làm việc qua `DELETE /api/shift-configs/{id}` và tải lại bảng */
  const handleConfirmDelete = async () => {
    if (!deletingShift) return;
    const deletedName = deletingShift.shiftName;
    try {
      setIsDeleting(true);
      await shiftConfigApi.deleteShiftConfig(deletingShift.id);
      setDeletingShift(null);
      await fetchShifts();
      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Xóa ca thành công',
        message: `Đã xóa ca làm việc "${deletedName}" khỏi hệ thống.`,
      });
    } catch (err: any) {
      console.error('Lỗi xóa ca làm việc:', err);
      setDeletingShift(null);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Xóa ca thất bại',
        message: err?.response?.data?.message || err?.message || 'Không thể xóa ca làm việc.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  /** Callback sau khi lưu chính sách chấm công chi nhánh thành công */
  const handleAttendancePolicySaved = (branchId: string) => {
    const branchName = branches.find((b) => b.id === branchId)?.name || 'Chi nhánh';
    setNotification({
      isOpen: true,
      type: 'success',
      title: 'Lưu cài đặt thành công',
      message: `Đã cập nhật các thiết lập chấm công cho ${branchName} thành công.`,
    });
  };

  /** Ánh xạ danh sách `branchIds` của ca mẫu sang tên các chi nhánh áp dụng để hiển thị trên bảng */
  const getBranchNamesDisplay = useCallback(
    (shift: ShiftConfigDto): string[] => {
      const ids = shift.branchIds && shift.branchIds.length > 0 ? shift.branchIds : [shift.branchId];
      return ids.map((id) => {
        const b = branches.find((item) => (item.id || '').toLowerCase() === (id || '').toLowerCase());
        return b ? b.name : shift.branchName || 'Chi nhánh';
      });
    },
    [branches]
  );

  const defaultBranchId =
    activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id;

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
