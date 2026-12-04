/**
 * Custom hook quản lý trạng thái, bộ lọc, đồng bộ chi nhánh (qua `useActiveBranch`),
 * phân trang, bật/tắt trạng thái và xóa ca làm việc cho `ShiftConfigPage`.
 */
import React, { useState, useEffect, useCallback } from 'react';
import type { Branch } from '../types';
import { employeeApi } from '../api/employeeApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useActiveBranch } from './useActiveBranch';

export type ShiftStatusFilter = 'all' | 'active' | 'inactive';

export interface ShiftNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string | React.ReactNode;
}

export function useShiftConfigList() {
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
  const activeBranch = useActiveBranch(() => {
    setCurrentPage(1);
  });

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

  // Tải danh sách cấu hình ca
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

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (status: ShiftStatusFilter) => {
    setFilterStatus(status);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setFilterStatus('all');
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  const handleOpenCreate = () => {
    setEditingShift(null);
    setShowFormModal(true);
  };

  const handleOpenEdit = (shift: ShiftConfigDto) => {
    setEditingShift(shift);
    setShowFormModal(true);
  };

  const handleCloseFormModal = () => {
    setShowFormModal(false);
    setEditingShift(null);
  };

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

  const handleAttendancePolicySaved = (branchId: string) => {
    const branchName = branches.find((b) => b.id === branchId)?.name || 'Chi nhánh';
    setNotification({
      isOpen: true,
      type: 'success',
      title: 'Lưu cài đặt thành công',
      message: `Đã cập nhật các thiết lập chấm công cho ${branchName} thành công.`,
    });
  };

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

  return {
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
  };
}
