/**
 * Hook quản lý toàn bộ trạng thái, đồng bộ API (ca làm việc, lịch chấm công, chính sách ngưỡng, phiếu chờ duyệt),
 * bộ lọc theo tuần/từ khóa, và trạng thái các modal cho trang Bảng chấm công (`AttendancePage`).
 */
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { AttendanceRecord, Branch } from '../types';
import { scheduleApi, type ScheduleResponse } from '../api/scheduleApi';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { attendancePolicyApi, type AttendancePolicyDto } from '../api/attendancePolicyApi';
import { employeeApi } from '../api/employeeApi';
import { ScheduleRequestType } from '../types/scheduleApprovalTypes';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranch } from './useActiveBranch';
import { getWeekDates } from '../components/work-schedule/list/weekDateUtils';
import {
  mapScheduleToAttendanceRecord,
  mergeShiftRows,
  type ShiftRowItem,
} from '../components/attendance/list/attendancePageUtils';

export interface AttendanceNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface RequestModalScheduleInfo {
  id: string;
  workDate: string;
  shiftName: string;
  branchId: string;
  plannedStartTime: string;
  plannedEndTime: string;
  employeeId: string;
}

export interface AttendanceMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export function useAttendancePage() {
  const { user } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  const roleUpper = (user?.role || '').toUpperCase();
  const isEmployeePortal =
    location.pathname.startsWith('/employee/') || location.pathname === '/employee';
  const isStoreOwnerOrAdmin = roleUpper === 'STORE_OWNER' || roleUpper === 'STOREOWNER';
  const isEmployeeRole =
    isEmployeePortal ||
    (!isStoreOwnerOrAdmin &&
      (roleUpper === 'STAFF' || roleUpper === 'EMPLOYEE' || roleUpper === 'CASHIER'));

  const activeBranch = useActiveBranch();

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [todayMySchedules, setTodayMySchedules] = useState<ScheduleResponse[]>([]);
  const [shifts, setShifts] = useState<ShiftRowItem[]>([]);
  const [pendingAttendanceCount, setPendingAttendanceCount] = useState<number>(0);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [notification, setNotification] = useState<AttendanceNotificationState | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchEmployee, setSearchEmployee] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);

  const weekData = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const handlePrevWeek = () => setWeekOffset((prev) => prev - 1);
  const handleNextWeek = () => setWeekOffset((prev) => prev + 1);
  const handleCurrentWeek = () => setWeekOffset(0);
  const handleResetFilters = () => {
    setSearchEmployee('');
    setWeekOffset(0);
  };

  // Modals state
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [detailModalMode, setDetailModalMode] = useState<'view' | 'edit'>('edit');
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [requestModalSchedule, setRequestModalSchedule] =
    useState<RequestModalScheduleInfo | null>(null);
  const [requestModalInitialType, setRequestModalInitialType] = useState<ScheduleRequestType>(
    ScheduleRequestType.CheckInIncident
  );
  const [showCreateRequestModal, setShowCreateRequestModal] = useState(false);
  const [historyModalScheduleId, setHistoryModalScheduleId] = useState<string | null>(null);
  const [historyModalTitle, setHistoryModalTitle] = useState<string>('');
  const [openMenuScheduleId, setOpenMenuScheduleId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<AttendanceMenuPosition | null>(null);
  const [isFaceIdModalOpen, setIsFaceIdModalOpen] = useState(false);

  const closeContextMenu = useCallback(() => {
    setOpenMenuScheduleId(null);
    setMenuPosition(null);
  }, []);

  useEffect(() => {
    window.addEventListener('click', closeContextMenu);
    window.addEventListener('scroll', closeContextMenu, true);
    window.addEventListener('resize', closeContextMenu);
    return () => {
      window.removeEventListener('click', closeContextMenu);
      window.removeEventListener('scroll', closeContextMenu, true);
      window.removeEventListener('resize', closeContextMenu);
    };
  }, [closeContextMenu]);

  const handleOpenCreateRequest = useCallback(
    (att: AttendanceRecord, type: ScheduleRequestType) => {
      setRequestModalSchedule({
        id: att.id,
        workDate: att.dateStr || '',
        shiftName: att.shiftName || 'Ca làm',
        branchId: att.branchId || branches[0]?.id || '',
        plannedStartTime: att.plannedStartTime?.substring(0, 5) || '08:00',
        plannedEndTime: att.plannedEndTime?.substring(0, 5) || '17:00',
        employeeId: att.employeeId,
      });
      setRequestModalInitialType(type);
      setShowCreateRequestModal(true);
    },
    [branches]
  );

  // Fetch danh sách chi nhánh 1 lần khi mount
  useEffect(() => {
    let isMounted = true;
    employeeApi
      .getBranches()
      .then((branchList) => {
        if (isMounted && branchList && branchList.length > 0) {
          setBranches(branchList);
        }
      })
      .catch(() => {
        // Ignored
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const fetchAttendanceData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const branchParam =
        !isEmployeeRole && activeBranch && activeBranch.id && activeBranch.id !== 'ALL'
          ? activeBranch.id
          : undefined;

      const shiftConfigsPromise = shiftConfigApi
        .getShiftConfigsPaged({
          page: 1,
          pageSize: 100,
          isActive: true,
          branchId: branchParam,
        })
        .catch((err) => {
          console.warn('Lỗi khi tải cấu hình ca:', err);
          return { items: [] as ShiftConfigDto[], totalItems: 0, page: 1, pageSize: 100 };
        });

      const schedulesPromise = isEmployeeRole
        ? scheduleApi.getRawMySchedules(weekData.fromDateIso, weekData.toDateIso)
        : scheduleApi.getRawSchedules({
            fromDate: weekData.fromDateIso,
            toDate: weekData.toDateIso,
            branchId: branchParam,
            pageSize: 1000,
          });

      const [shiftRes, rawSchedulesData] = await Promise.all([
        shiftConfigsPromise,
        schedulesPromise,
      ]);

      if (isEmployeeRole) {
        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (weekData.fromDateIso <= todayIso && todayIso <= weekData.toDateIso) {
          setTodayMySchedules(
            rawSchedulesData.filter((s) => (s.workDate || '').substring(0, 10) === todayIso)
          );
        } else {
          scheduleApi
            .getRawMySchedules(todayIso, todayIso)
            .then((list) => setTodayMySchedules(list))
            .catch(() => {});
        }
      } else {
        setTodayMySchedules([]);
      }

      const rawSchedules = branchParam
        ? rawSchedulesData.filter((s) => s.branchId === branchParam)
        : rawSchedulesData;

      setShifts(mergeShiftRows(shiftRes.items || [], rawSchedules, branchParam));

      const branchIdsToFetch = Array.from(
        new Set([
          ...(branchParam ? [branchParam] : []),
          ...rawSchedules.map((s) => s.branchId).filter((id): id is string => Boolean(id)),
        ])
      );
      const policyMap = new Map<string, AttendancePolicyDto>();
      if (branchIdsToFetch.length > 0) {
        const policyResults = await Promise.allSettled(
          branchIdsToFetch.map((bId) => attendancePolicyApi.getByBranch(bId))
        );
        policyResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value) {
            policyMap.set(branchIdsToFetch[idx], res.value);
          }
        });
      }

      setRecords(rawSchedules.map((s) => mapScheduleToAttendanceRecord(s, policyMap)));
    } catch (error: any) {
      console.error('Lỗi khi tải dữ liệu chấm công từ backend:', error);
      setErrorMessage(
        error?.message ||
          'Không thể tải dữ liệu điểm danh từ máy chủ. Vui lòng kiểm tra kết nối API.'
      );
      setRecords([]);
      setShifts([]);
    } finally {
      setIsLoading(false);
    }
  }, [weekData.fromDateIso, weekData.toDateIso, activeBranch, isEmployeeRole]);

  const fetchPendingApprovalCount = useCallback(async () => {
    if (!isStoreOwnerOrAdmin) {
      setPendingAttendanceCount(0);
      return;
    }
    try {
      const branchParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;
      const res = await scheduleApprovalApi.getPendingRequests(branchParam);
      setPendingAttendanceCount(res.total ?? res.items.length);
    } catch {
      // Giữ nguyên số đếm hiện tại nếu lỗi mạng tạm thời
    }
  }, [activeBranch, isStoreOwnerOrAdmin]);

  useEffect(() => {
    fetchAttendanceData();
  }, [fetchAttendanceData]);

  useEffect(() => {
    fetchPendingApprovalCount();
  }, [fetchPendingApprovalCount]);

  const filteredRecords = useMemo(() => {
    if (!searchEmployee.trim()) return records;
    return records.filter((r) => {
      if (isEmployeeRole) {
        return matchesAnyVietnameseSearch(
          [r.shiftName, r.shiftCode, r.dateStr, r.note],
          searchEmployee
        );
      }
      return matchesAnyVietnameseSearch([r.employeeName, r.employeeCode], searchEmployee);
    });
  }, [records, searchEmployee, isEmployeeRole]);

  const handleUpdateRecordStatus = useCallback(
    (recordId: string, newStatus: AttendanceRecord['status']) => {
      setRecords((prev) =>
        prev.map((r) => (r.id === recordId ? { ...r, status: newStatus } : r))
      );
      setSelectedRecord((prev) =>
        prev && prev.id === recordId ? { ...prev, status: newStatus } : prev
      );
    },
    []
  );

  const activeCheckedInToday = useMemo(
    () =>
      todayMySchedules.find(
        (s) => Boolean(s.checkInTime) && !s.checkOutTime && s.status !== 'Cancelled'
      ) || null,
    [todayMySchedules]
  );

  const handleOpenFaceId = useCallback(() => {
    if (!user) {
      setNotification({
        isOpen: true,
        type: 'warning',
        title: 'Chưa đăng nhập tài khoản',
        message: 'Vui lòng đăng nhập tài khoản cá nhân để thực hiện chấm công FaceID.',
      });
      return;
    }
    setIsFaceIdModalOpen(true);
  }, [user]);

  const handleOpenDetail = useCallback(
    (record: AttendanceRecord, mode: 'view' | 'edit') => {
      closeContextMenu();
      setDetailModalMode(mode);
      setSelectedRecord(record);
    },
    [closeContextMenu]
  );

  const handleOpenHistory = useCallback(
    (record: AttendanceRecord) => {
      closeContextMenu();
      setHistoryModalScheduleId(record.id);
      setHistoryModalTitle(`${record.shiftName} - ${record.employeeName}`);
    },
    [closeContextMenu]
  );

  const effectiveBranchId =
    (activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id) || '';
  const effectiveBranchName =
    activeBranch && activeBranch.id !== 'ALL' ? activeBranch.name : branches[0]?.name;

  return {
    isStoreOwnerOrAdmin,
    isEmployeeRole,
    activeBranch,
    branches,
    effectiveBranchId,
    effectiveBranchName,
    shifts,
    filteredRecords,
    pendingAttendanceCount,
    activeCheckedInToday,
    isLoading,
    errorMessage,
    searchEmployee,
    setSearchEmployee,
    weekOffset,
    weekData,
    handlePrevWeek,
    handleNextWeek,
    handleCurrentWeek,
    handleResetFilters,
    fetchAttendanceData,
    fetchPendingApprovalCount,
    handleUpdateRecordStatus,
    handleOpenFaceId,
    handleGoToPos: () => navigate('/employee/pos'),
    // Modals & context menu
    selectedRecord,
    setSelectedRecord,
    detailModalMode,
    showApprovalModal,
    setShowApprovalModal,
    requestModalSchedule,
    setRequestModalSchedule,
    requestModalInitialType,
    showCreateRequestModal,
    setShowCreateRequestModal,
    historyModalScheduleId,
    setHistoryModalScheduleId,
    historyModalTitle,
    openMenuScheduleId,
    setOpenMenuScheduleId,
    menuPosition,
    setMenuPosition,
    closeContextMenu,
    isFaceIdModalOpen,
    setIsFaceIdModalOpen,
    notification,
    setNotification,
    handleOpenDetail,
    handleOpenCreateRequest,
    handleOpenHistory,
  };
}
