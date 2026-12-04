/**
 * Custom hook điều phối toàn bộ state và luồng dữ liệu của trang Lịch làm việc (`WorkSchedulePage`):
 * đồng bộ chi nhánh qua `useActiveBranch`, điều hướng tuần, tải nhân viên/ca/lịch làm việc,
 * chuyển chế độ xem theo nhân viên hoặc theo ca, cập nhật & xóa ca theo phạm vi và quản lý các modal.
 */
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type {
  Employee,
  EmployeeStatus,
  WorkShiftDefinition,
  ScheduleAssignment,
  Branch,
} from '../types';
import type {
  ScheduleScopeType,
  ScheduleScopeDateRange,
} from '../components/work-schedule/ScheduleScopeConfirmModal';
import { ScheduleRequestType } from '../types/scheduleApprovalTypes';
import { employeeApi } from '../api/employeeApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { scheduleApi, getShiftColor, isLeaveSchedule, isScheduleDeletable } from '../api/scheduleApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranch } from './useActiveBranch';
import { getWeekDates } from '../components/work-schedule/list/weekDateUtils';
import type { DayOfWeekKey } from '../components/work-schedule/add-schedule/scheduleConflictUtils';

export interface RequestModalScheduleInfo {
  id: string;
  workDate: string;
  shiftName: string;
  branchId: string;
  plannedStartTime: string;
  plannedEndTime: string;
  employeeId: string;
}

export interface ScheduleMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export function useWorkSchedule() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const location = useLocation();
  const roleUpper = (user?.role || '').toUpperCase();
  const isEmployeePortal =
    location.pathname.startsWith('/employee/') || location.pathname === '/employee';
  const isStoreOwnerOrAdmin = roleUpper === 'STORE_OWNER' || roleUpper === 'STOREOWNER';
  const isEmployeeRole =
    isEmployeePortal ||
    (!isStoreOwnerOrAdmin &&
      (roleUpper === 'STAFF' || roleUpper === 'EMPLOYEE' || roleUpper === 'CASHIER'));

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<WorkShiftDefinition[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [assignments, setAssignments] = useState<ScheduleAssignment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const activeBranch = useActiveBranch();

  const [viewMode, setViewMode] = useState<'by_employee' | 'by_shift'>(() =>
    isEmployeeRole ? 'by_shift' : 'by_employee'
  );
  useEffect(() => {
    if (isEmployeeRole) setViewMode('by_shift');
  }, [isEmployeeRole]);

  const [searchEmployee, setSearchEmployee] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [shiftCurrentPage, setShiftCurrentPage] = useState<number>(1);
  const [shiftPageSize, setShiftPageSize] = useState<number>(10);

  const weekData = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  // Modal & menu state
  const [showAddModal, setShowAddModal] = useState(false);
  const [requestModalSchedule, setRequestModalSchedule] = useState<RequestModalScheduleInfo | null>(null);
  const [requestModalInitialType, setRequestModalInitialType] = useState<ScheduleRequestType>(
    ScheduleRequestType.LeaveRequest
  );
  const [showCreateRequestModal, setShowCreateRequestModal] = useState(false);
  const [historyModalScheduleId, setHistoryModalScheduleId] = useState<string | null>(null);
  const [historyModalTitle, setHistoryModalTitle] = useState<string>('');
  const [openMenuScheduleId, setOpenMenuScheduleId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<ScheduleMenuPosition | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<ScheduleAssignment | null>(null);
  const [deletingAssignment, setDeletingAssignment] = useState<ScheduleAssignment | null>(null);
  const [showShiftConfigModal, setShowShiftConfigModal] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<string | undefined>();
  const [selectedDay, setSelectedDay] = useState<DayOfWeekKey | undefined>();
  const [selectedDetailEmployee, setSelectedDetailEmployee] = useState<Employee | null>(null);
  const [notificationModal, setNotificationModal] = useState<{
    isOpen: boolean;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
  });

  // Đóng context menu khi click ngoài / scroll / resize
  useEffect(() => {
    const handleGlobalClose = () => {
      setOpenMenuScheduleId(null);
      setMenuPosition(null);
    };
    window.addEventListener('click', handleGlobalClose);
    window.addEventListener('scroll', handleGlobalClose, true);
    window.addEventListener('resize', handleGlobalClose);
    return () => {
      window.removeEventListener('click', handleGlobalClose);
      window.removeEventListener('scroll', handleGlobalClose, true);
      window.removeEventListener('resize', handleGlobalClose);
    };
  }, []);

  // 1. Tải danh mục chi nhánh
  useEffect(() => {
    let isMounted = true;
    employeeApi
      .getBranches()
      .then((branchList) => {
        if (isMounted) setBranches(branchList || []);
      })
      .catch(() => {
        if (isMounted) setBranches([]);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Tải danh sách nhân viên và ca mẫu theo chi nhánh
  const fetchEmployeesAndShifts = useCallback(async () => {
    try {
      const branchParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

      const [empResult, shiftResult] = await Promise.allSettled([
        isEmployeeRole
          ? Promise.resolve({ items: [] })
          : employeeApi.getEmployeesPaged({ branchId: branchParam, pageSize: 200 }),
        shiftConfigApi.getShiftConfigsPaged({
          branchId: branchParam,
          pageSize: 100,
          isActive: true,
        }),
      ]);

      if (isEmployeeRole) {
        let profile: Employee | null = null;
        try {
          profile = await employeeApi.getMyProfile();
        } catch {
          // ignore
        }
        if (profile) {
          setEmployees([profile]);
        } else {
          setEmployees([
            {
              id: user?.id || 'emp-me',
              employeeCode: user?.email ? user.email.split('@')[0].toUpperCase() : 'NV_ME',
              fullName: user?.fullName || 'Tôi',
              email: user?.email || '',
              phone: user?.phone || '',
              workingBranchIds: user?.branchId ? [user.branchId] : [],
              workingBranchNames: [],
              salaryBranchId: user?.branchId || '',
              status: 'active',
              debtAmount: 0,
            },
          ]);
        }
      } else if (empResult.status === 'fulfilled' && (empResult.value as any)?.items) {
        setEmployees((empResult.value as any).items);
      } else {
        setEmployees([]);
      }

      if (shiftResult.status === 'fulfilled' && shiftResult.value?.items) {
        const mapped: WorkShiftDefinition[] = shiftResult.value.items.map((c: ShiftConfigDto) => ({
          id: c.id,
          code: c.shiftCode,
          name: c.shiftName,
          startTime: (c.startTime || '00:00').substring(0, 5),
          endTime: (c.endTime || '00:00').substring(0, 5),
          totalHours: c.durationHours,
          checkInAllowance: `${(c.startTime || '00:00').substring(0, 5)} - ${(c.endTime || '00:00').substring(0, 5)}`,
          color: getShiftColor(c.shiftName),
          status: c.isActive ? 'active' : 'inactive',
          branchId: c.branchId,
          branchName: c.branchName || undefined,
          branchIds: c.branchIds || (c.branchId ? [c.branchId] : []),
          branchNames: c.branchNames || (c.branchName ? [c.branchName] : []),
        }));
        setShifts(mapped);
      } else {
        setShifts([]);
      }
    } catch {
      setEmployees([]);
      setShifts([]);
    }
  }, [activeBranch, isEmployeeRole, user]);

  useEffect(() => {
    fetchEmployeesAndShifts();
  }, [fetchEmployeesAndShifts]);

  // 3. Tải danh sách phân ca tuần
  const fetchSchedules = useCallback(async () => {
    setIsLoading(true);
    try {
      const branchParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

      let data: ScheduleAssignment[] = [];
      if (isEmployeeRole) {
        data = await scheduleApi.getMySchedules(weekData.fromDateIso, weekData.toDateIso);
        if (data.length > 0 && data[0].employeeId) {
          const actualEmpId = data[0].employeeId;
          setEmployees((prev) => {
            if (prev.length === 1 && prev[0].id !== actualEmpId) {
              return [
                {
                  ...prev[0],
                  id: actualEmpId,
                  employeeCode: data[0].employeeCode || prev[0].employeeCode,
                  fullName: data[0].employeeName || prev[0].fullName,
                },
              ];
            }
            return prev;
          });

          setShifts((prevShifts) => {
            const existingKeys = new Set(prevShifts.map((s) => s.id));
            const existingNames = new Set(prevShifts.map((s) => s.name.toLowerCase()));
            const newShifts: WorkShiftDefinition[] = [];

            data.forEach((item) => {
              const shiftKey = item.shiftId || item.shiftName;
              if (
                shiftKey &&
                !existingKeys.has(shiftKey) &&
                !existingNames.has(item.shiftName.toLowerCase())
              ) {
                const parts = (item.shiftTime || '').split('-');
                newShifts.push({
                  id: shiftKey,
                  name: item.shiftName || 'Ca làm việc',
                  startTime: parts[0]?.trim() || '00:00',
                  endTime: parts[1]?.trim() || '00:00',
                  totalHours: 8,
                  checkInAllowance: '15 phút',
                  color: item.shiftColor || getShiftColor(item.shiftName),
                  status: 'active',
                  branchId: item.branchId,
                  branchName: item.branchName,
                });
                existingKeys.add(shiftKey);
                existingNames.add(item.shiftName.toLowerCase());
              }
            });

            return newShifts.length > 0 ? [...prevShifts, ...newShifts] : prevShifts;
          });
        }
      } else {
        data = await scheduleApi.getSchedules({
          fromDate: weekData.fromDateIso,
          toDate: weekData.toDateIso,
          branchId: branchParam,
          pageSize: 500,
        });
      }

      const filteredData =
        !isEmployeeRole && activeBranch && activeBranch.id !== 'ALL'
          ? data.filter((item) => item.branchId === activeBranch.id)
          : data;

      setAssignments(filteredData);
    } catch (err) {
      console.error('Lỗi tải lịch làm việc từ backend:', err);
      setAssignments([]);
    } finally {
      setIsLoading(false);
    }
  }, [weekData.fromDateIso, weekData.toDateIso, activeBranch, isEmployeeRole]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  // Lọc & phân trang
  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (!matchesAnyVietnameseSearch([e.fullName, e.employeeCode], searchEmployee)) return false;
      if (!isEmployeeRole && activeBranch && activeBranch.id !== 'ALL') {
        const matchesSalaryBranch = e.salaryBranchId && e.salaryBranchId === activeBranch.id;
        const matchesWorkingBranch =
          Array.isArray(e.workingBranchIds) && e.workingBranchIds.includes(activeBranch.id);
        const hasAssignment = assignments.some(
          (a) => a.employeeId === e.id && (!a.branchId || a.branchId === activeBranch.id)
        );
        return Boolean(matchesSalaryBranch || matchesWorkingBranch || hasAssignment);
      }
      return true;
    });
  }, [employees, searchEmployee, activeBranch, assignments, isEmployeeRole]);

  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, currentPage, pageSize]);

  const filteredShifts = useMemo(() => {
    let list = shifts;
    if (!isEmployeeRole && activeBranch && activeBranch.id !== 'ALL') {
      list = list.filter((s) => {
        if (s.id === 'custom') return true;
        if (!s.branchId && (!s.branchIds || s.branchIds.length === 0)) return true;
        const shiftBranchIds =
          s.branchIds && s.branchIds.length > 0 ? s.branchIds : s.branchId ? [s.branchId] : [];
        return shiftBranchIds.includes(activeBranch.id);
      });
    }
    if (searchEmployee.trim()) {
      list = list.filter((s) => matchesAnyVietnameseSearch([s.name, s.code], searchEmployee));
    }
    return list;
  }, [shifts, activeBranch, isEmployeeRole, searchEmployee]);

  const paginatedShifts = useMemo(() => {
    const start = (shiftCurrentPage - 1) * shiftPageSize;
    return filteredShifts.slice(start, start + shiftPageSize);
  }, [filteredShifts, shiftCurrentPage, shiftPageSize]);

  useEffect(() => {
    setCurrentPage(1);
    setShiftCurrentPage(1);
  }, [searchEmployee, activeBranch, weekOffset]);

  // Handlers
  const handlePrevWeek = () => setWeekOffset((prev) => prev - 1);
  const handleNextWeek = () => setWeekOffset((prev) => prev + 1);
  const handleCurrentWeek = () => setWeekOffset(0);

  const handleResetFilters = () => {
    setSearchEmployee('');
    setWeekOffset(0);
    setCurrentPage(1);
    setShiftCurrentPage(1);
  };

  const handleRefresh = async () => {
    await Promise.allSettled([fetchEmployeesAndShifts(), fetchSchedules()]);
  };

  const handleNavigateShiftHistory = () => {
    const branchParam =
      activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id || '';
    navigate(branchParam ? `/store-owner/shifts?branchId=${branchParam}` : '/store-owner/shifts');
  };

  const handleOpenAddModal = () => {
    setSelectedEmpId(undefined);
    setSelectedDay(undefined);
    setEditingAssignment(null);
    setShowAddModal(true);
  };

  const handleOpenCell = (empId: string, day: DayOfWeekKey) => {
    if (isEmployeeRole) return;
    setSelectedEmpId(empId);
    setSelectedDay(day);
    setEditingAssignment(null);
    setShowAddModal(true);
  };

  const handleEditAssignment = (assignment: ScheduleAssignment) => {
    if (isEmployeeRole) return;
    setSelectedEmpId(assignment.employeeId);
    setSelectedDay(assignment.dayOfWeek);
    setEditingAssignment(assignment);
    setShowAddModal(true);
  };

  const handleOpenCreateRequest = (
    item: ScheduleAssignment,
    defaultType: ScheduleRequestType = ScheduleRequestType.LeaveRequest
  ) => {
    setRequestModalSchedule({
      id: item.id,
      workDate: item.workDate || item.dateStr || '',
      shiftName: item.shiftName,
      branchId: item.branchId || branches[0]?.id || '',
      plannedStartTime: item.shiftTime?.split('-')?.[0]?.trim() || '08:00',
      plannedEndTime: item.shiftTime?.split('-')?.[1]?.trim() || '12:00',
      employeeId: item.employeeId,
    });
    setRequestModalInitialType(defaultType);
    setShowCreateRequestModal(true);
  };

  const handleOpenHistory = (item: ScheduleAssignment) => {
    setHistoryModalScheduleId(item.id);
    setHistoryModalTitle(`${item.shiftName} (${item.shiftTime}) - ${item.employeeName}`);
  };

  const handleSaveAssignments = async (_newItems?: ScheduleAssignment[]) => {
    await fetchSchedules();
  };

  const handleUpdateAssignment = async (updated: ScheduleAssignment) => {
    const parts = (updated.shiftTime || '').split('-');
    const rawStart = parts[0]?.trim();
    const rawEnd = parts[1]?.trim();
    const startTime = rawStart ? (rawStart.length === 5 ? `${rawStart}:00` : rawStart) : undefined;
    const endTime = rawEnd ? (rawEnd.length === 5 ? `${rawEnd}:00` : rawEnd) : undefined;

    const matchingShift = shifts.find(
      (s) => s.id === updated.shiftId || s.name.toLowerCase() === updated.shiftName.toLowerCase()
    );
    const shiftConfigId =
      matchingShift && matchingShift.id !== 'custom'
        ? matchingShift.id
        : updated.shiftId && updated.shiftId !== 'custom'
          ? updated.shiftId
          : undefined;

    const dayInfo = weekData.days.find((d) => d.key === updated.dayOfWeek);
    const rawWorkDate = updated.workDate || dayInfo?.dateIso;
    const workDate = rawWorkDate ? String(rawWorkDate).slice(0, 10) : undefined;

    let durationHours: number | undefined;
    let isCheckInNextDay: boolean | undefined;
    if (rawStart && rawEnd) {
      const [sh, sm] = rawStart.split(':').map(Number);
      const [eh, em] = rawEnd.split(':').map(Number);
      if (!Number.isNaN(sh) && !Number.isNaN(sm) && !Number.isNaN(eh) && !Number.isNaN(em)) {
        let mins = eh * 60 + em - (sh * 60 + sm);
        if (mins <= 0) {
          mins += 24 * 60;
          isCheckInNextDay = true;
        } else {
          isCheckInNextDay = false;
        }
        durationHours = Number((mins / 60).toFixed(2));
      }
    }

    await scheduleApi.updateSchedule(updated.id, {
      employeeId: updated.employeeId,
      branchId: updated.branchId,
      workDate,
      shiftConfigId,
      shiftCode: matchingShift?.code,
      shiftName: updated.shiftName,
      plannedStartTime: startTime,
      plannedEndTime: endTime,
      durationHours,
      isCheckInNextDay,
    });

    await fetchSchedules();
  };

  const handleDeleteAssignment = (assignId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const item = assignments.find((a) => a.id === assignId);
    if (!item) return;
    if (isLeaveSchedule(item)) {
      setNotificationModal({
        isOpen: true,
        type: 'warning',
        title: 'Không thể xóa ca nghỉ phép',
        message:
          'Ca làm việc đang ở trạng thái nghỉ phép (nghỉ phép có lương hoặc không lương) không được phép xóa.',
      });
      return;
    }
    setDeletingAssignment(item);
  };

  const executeDeleteSchedule = async (
    target: ScheduleAssignment,
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    try {
      setIsLoading(true);

      if (scope === 'entire') {
        try {
          const rawList = await scheduleApi.getRawSchedules({
            employeeId: target.employeeId,
            pageSize: 1000,
          });
          const deletable = rawList.filter((s) => isScheduleDeletable(s));
          if (deletable.length > 0) {
            await Promise.allSettled(
              deletable.map((s) =>
                scheduleApi.deleteSchedule(s.id).catch((err) => console.warn(`Lỗi xóa ca ${s.id}:`, err))
              )
            );
          }

          await fetchSchedules();
          setNotificationModal({
            isOpen: true,
            type: 'success',
            title: 'Thành công',
            message: `Đã xóa toàn bộ ${deletable.length} ca làm việc chưa chấm công của nhân viên. Các ca đã có dữ liệu chấm công hoặc nghỉ phép được giữ nguyên.`,
          });
          return true;
        } catch (entireErr: any) {
          console.error('Lỗi khi xóa toàn bộ ca:', entireErr);
          setNotificationModal({
            isOpen: true,
            type: 'error',
            title: 'Lỗi xóa ca',
            message:
              entireErr?.response?.data?.message ||
              entireErr?.message ||
              'Không thể xóa toàn bộ ca làm việc.',
          });
          return false;
        }
      }

      if (isLeaveSchedule(target)) {
        if (!scope || scope === 'single') {
          setNotificationModal({
            isOpen: true,
            type: 'warning',
            title: 'Không thể xóa ca nghỉ phép',
            message:
              'Ca làm việc đang ở trạng thái nghỉ phép (nghỉ phép có lương hoặc không lương) không được phép xóa.',
          });
          return false;
        }
      } else if (isScheduleDeletable(target)) {
        await scheduleApi.deleteSchedule(target.id);
      }

      if ((scope === 'following' || scope === 'all') && dateRange?.fromDate && dateRange?.toDate) {
        try {
          const schedulesInRange = await scheduleApi.getSchedules({
            employeeId: target.employeeId,
            fromDate: dateRange.fromDate,
            toDate: dateRange.toDate,
            pageSize: 1000,
          });

          const targetDow = target.dayOfWeek;
          const targetShiftId = target.shiftId;
          const targetShiftName = target.shiftName?.toLowerCase().trim();
          const DAY_MAP: Record<number, string> = {
            0: 'CN',
            1: 'T2',
            2: 'T3',
            3: 'T4',
            4: 'T5',
            5: 'T6',
            6: 'T7',
          };

          const otherMatching = schedulesInRange.filter((s) => {
            if (s.id === target.id) return false;
            if (!isScheduleDeletable(s)) return false;
            const dow = s.dayOfWeek || (s.workDate ? DAY_MAP[new Date(s.workDate).getDay()] : undefined);
            const matchesDow = !targetDow || dow === targetDow;
            const matchesShift =
              !targetShiftId ||
              s.shiftId === targetShiftId ||
              (s.shiftName && s.shiftName.toLowerCase().trim() === targetShiftName);
            return matchesDow && matchesShift;
          });

          if (otherMatching.length > 0) {
            await Promise.allSettled(
              otherMatching.map((s) =>
                scheduleApi.deleteSchedule(s.id).catch((err) => console.warn(`Lỗi xóa ca ${s.id}:`, err))
              )
            );
          }
        } catch (fetchErr) {
          console.warn('Lỗi khi fetch và xóa các ca theo phạm vi:', fetchErr);
        }
      }

      await fetchSchedules();
      setNotificationModal({
        isOpen: true,
        type: 'success',
        title: 'Thành công',
        message: 'Đã xóa ca làm việc thành công.',
      });
      return true;
    } catch (err: any) {
      setNotificationModal({
        isOpen: true,
        type: 'error',
        title: 'Lỗi xóa ca',
        message: err?.response?.data?.message || err?.message || 'Không thể xóa ca làm việc.',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmDelete = async (
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    if (!deletingAssignment) return;
    const target = deletingAssignment;
    setDeletingAssignment(null);
    await executeDeleteSchedule(target, scope, dateRange);
  };

  const handleDeleteFromModal = async (
    assignmentId: string,
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    const target = editingAssignment || assignments.find((a) => a.id === assignmentId);
    if (target) {
      await executeDeleteSchedule(target, scope, dateRange);
    }
  };

  const handleToggleEmployeeStatus = (employeeId: string) => {
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id === employeeId) {
          const newStatus: EmployeeStatus = e.status === 'active' ? 'inactive' : 'active';
          const updated: Employee = { ...e, status: newStatus };
          if (selectedDetailEmployee?.id === employeeId) {
            setSelectedDetailEmployee(updated);
          }
          return updated;
        }
        return e;
      })
    );
  };

  const handleScheduleModalSuccess = async (actionType?: 'create' | 'update' | 'delete') => {
    await fetchSchedules();
    if (actionType !== 'delete') {
      setNotificationModal({
        isOpen: true,
        type: 'success',
        title: 'Thành công',
        message: editingAssignment
          ? 'Đã cập nhật ca làm việc thành công.'
          : 'Đã khởi tạo ca làm việc thành công vào hệ thống.',
      });
    }
  };

  return {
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
  };
}
