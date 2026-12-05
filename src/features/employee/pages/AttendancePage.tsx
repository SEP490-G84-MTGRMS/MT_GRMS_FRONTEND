/**
 * Trang Bảng chấm công (`AttendancePage`):
 * Đồng bộ API (ca làm việc, lịch chấm công, chính sách ngưỡng, phiếu chờ duyệt), lọc theo tuần/từ khóa,
 * hiển thị ma trận ca × 7 ngày và điều phối các modal chi tiết chấm công, duyệt yêu cầu, tạo yêu cầu và lịch sử.
 */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { AttendanceRecord, Branch, ActiveBranch } from '../types';
import { scheduleApi, type ScheduleResponse } from '../api/scheduleApi';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { attendancePolicyApi, type AttendancePolicyDto } from '../api/attendancePolicyApi';
import { employeeApi } from '../api/employeeApi';
import { ScheduleRequestType } from '../types/scheduleApprovalTypes';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useAuthStore } from '../../../stores/useAuthStore';
import { getWeekDates } from '../components/work-schedule/list/weekDateUtils';
import {
  mapScheduleToAttendanceRecord,
  mergeShiftRows,
  type ShiftRowItem,
} from '../components/attendance/list/attendancePageUtils';
import {
  AttendanceDetailModal,
  AttendanceToolbar,
  AttendanceTable,
} from '../components/attendance';
import type { AttendanceMenuPosition } from '../components/attendance/list/AttendanceList';
import {
  ApprovalRequestsModal,
  CreateScheduleRequestModal,
  ScheduleRequestsHistoryModal,
} from '../components/approval-requests';
import { NotificationModal } from '../../../components/common';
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

export interface AttendanceNotificationState {
  isOpen: boolean;
  type?: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface AttendanceRequestModalScheduleInfo {
  id: string;
  workDate: string;
  shiftName: string;
  branchId: string;
  plannedStartTime: string;
  plannedEndTime: string;
  employeeId: string;
  status?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: string | null;
  checkOutMethod?: string | null;
}

export const AttendancePage: React.FC = () => {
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

  const [activeBranch, setActiveBranch] = useState<ActiveBranch | null>(readStoredActiveBranch);

  // Đồng bộ chi nhánh đang chọn từ StoreOwnerLayout
  useEffect(() => {
    const handleBranchChanged = (e: Event) => {
      const customEvent = e as CustomEvent<ActiveBranch>;
      if (customEvent.detail) {
        setActiveBranch(customEvent.detail);
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === ACTIVE_BRANCH_STORAGE_KEY && e.newValue) {
        try {
          setActiveBranch(JSON.parse(e.newValue));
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

  /** Lùi bảng chấm công về tuần trước */
  const handlePrevWeek = () => setWeekOffset((prev) => prev - 1);
  /** Chuyển bảng chấm công sang tuần sau */
  const handleNextWeek = () => setWeekOffset((prev) => prev + 1);
  /** Đưa bảng chấm công về tuần hiện tại */
  const handleCurrentWeek = () => setWeekOffset(0);
  /** Đặt lại từ khóa tìm kiếm và tuần hiện tại về mặc định */
  const handleResetFilters = () => {
    setSearchEmployee('');
    setWeekOffset(0);
  };

  // Modals state
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [detailModalMode, setDetailModalMode] = useState<'view' | 'edit'>('edit');
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [requestModalSchedule, setRequestModalSchedule] =
    useState<AttendanceRequestModalScheduleInfo | null>(null);
  const [requestModalInitialType, setRequestModalInitialType] = useState<ScheduleRequestType>(
    ScheduleRequestType.CheckInIncident
  );
  const [showCreateRequestModal, setShowCreateRequestModal] = useState(false);
  const [historyModalScheduleId, setHistoryModalScheduleId] = useState<string | null>(null);
  const [historyModalTitle, setHistoryModalTitle] = useState<string>('');
  const [openMenuScheduleId, setOpenMenuScheduleId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<AttendanceMenuPosition | null>(null);

  /** Đóng menu ngữ cảnh nổi trên ô chấm công */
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

  /** Mở modal tạo phiếu yêu cầu (sự cố chấm công, xin nghỉ, OT, đổi ca) cho bản ghi chấm công đã chọn */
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

  /**
   * Tải đồng bộ dữ liệu chấm công trong tuần:
   * - Lấy cấu hình ca mẫu + lịch phân ca (toàn chi nhánh cho Owner hoặc lịch cá nhân cho Nhân viên).
   * - Lấy chính sách ngưỡng đi muộn/về sớm theo từng chi nhánh để map trạng thái chấm công chính xác.
   * - Với vai trò Nhân viên: đồng bộ thêm lịch hôm nay để hiển thị nút chuyển nhanh sang màn hình POS.
   */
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

  /** Đếm số đơn yêu cầu đang chờ duyệt theo chi nhánh để hiển thị badge trên nút Duyệt chấm công (chỉ Owner) */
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

  /** Cập nhật cục bộ trạng thái chấm công của một bản ghi sau khi chỉnh sửa trong modal chi tiết */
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

  const pendingCheckInToday = useMemo(
    () =>
      todayMySchedules.find(
        (s) => !s.checkInTime && !s.checkOutTime && s.status !== 'Cancelled'
      ) || null,
    [todayMySchedules]
  );

  /** Mở modal gửi phiếu yêu cầu chấm công vào/ra ca hôm nay để Quản lý phê duyệt */
  const handleOpenTodayAttendanceRequest = useCallback(
    (targetSchedule: ScheduleResponse, type: ScheduleRequestType) => {
      if (!user) {
        setNotification({
          isOpen: true,
          type: 'warning',
          title: 'Chưa đăng nhập tài khoản',
          message: 'Vui lòng đăng nhập tài khoản cá nhân để gửi yêu cầu chấm công.',
        });
        return;
      }

      setRequestModalSchedule({
        id: targetSchedule.id,
        workDate: targetSchedule.workDate ? targetSchedule.workDate.slice(0, 10) : '',
        shiftName: targetSchedule.shiftName || targetSchedule.shiftCode || 'Ca làm',
        branchId: targetSchedule.branchId || branches[0]?.id || '',
        plannedStartTime: targetSchedule.plannedStartTime?.substring(0, 5) || '08:00',
        plannedEndTime: targetSchedule.plannedEndTime?.substring(0, 5) || '17:00',
        employeeId: targetSchedule.employeeId,
        status: targetSchedule.status,
        checkInTime: targetSchedule.checkInTime,
        checkOutTime: targetSchedule.checkOutTime,
        checkInMethod: targetSchedule.checkInMethod,
        checkOutMethod: targetSchedule.checkOutMethod,
      });
      setRequestModalInitialType(type);
      setShowCreateRequestModal(true);
    },
    [user, branches]
  );

  /** Mở modal gửi yêu cầu chấm công vào ca cho ca đang chờ hôm nay */
  const handleRequestCheckIn = useCallback(() => {
    if (!pendingCheckInToday) return;
    handleOpenTodayAttendanceRequest(pendingCheckInToday, ScheduleRequestType.CheckInIncident);
  }, [pendingCheckInToday, handleOpenTodayAttendanceRequest]);

  /** Mở modal gửi yêu cầu chấm công ra ca cho ca đang làm việc hôm nay */
  const handleRequestCheckOut = useCallback(() => {
    if (!activeCheckedInToday) return;
    handleOpenTodayAttendanceRequest(activeCheckedInToday, ScheduleRequestType.CheckOutIncident);
  }, [activeCheckedInToday, handleOpenTodayAttendanceRequest]);

  /** Mở modal chi tiết chấm công theo chế độ xem (`view`) hoặc chấm công thủ công (`edit`) */
  const handleOpenDetail = useCallback(
    (record: AttendanceRecord, mode: 'view' | 'edit') => {
      closeContextMenu();
      setDetailModalMode(mode);
      setSelectedRecord(record);
    },
    [closeContextMenu]
  );

  /** Mở modal lịch sử tất cả đơn yêu cầu đã gửi cho bản ghi chấm công đang chọn */
  const handleOpenHistory = useCallback(
    (record: AttendanceRecord) => {
      closeContextMenu();
      setHistoryModalScheduleId(record.id);
      setHistoryModalTitle(`${record.shiftName} - ${record.employeeName}`);
    },
    [closeContextMenu]
  );

  return (
    <div className="emp-page-container">
      <AttendanceToolbar
        isStoreOwnerOrAdmin={isStoreOwnerOrAdmin}
        isEmployeeRole={isEmployeeRole}
        isLoading={isLoading}
        activeBranch={activeBranch}
        searchEmployee={searchEmployee}
        onSearchChange={setSearchEmployee}
        weekLabel={weekData.label}
        weekOffset={weekOffset}
        onPrevWeek={handlePrevWeek}
        onNextWeek={handleNextWeek}
        onCurrentWeek={handleCurrentWeek}
        onResetFilters={handleResetFilters}
        onRefresh={fetchAttendanceData}
        onOpenApprovalModal={() => setShowApprovalModal(true)}
        pendingAttendanceCount={pendingAttendanceCount}
        pendingCheckInToday={pendingCheckInToday}
        activeCheckedInToday={activeCheckedInToday}
        onRequestCheckIn={handleRequestCheckIn}
        onRequestCheckOut={handleRequestCheckOut}
        onGoToPos={() => navigate('/employee/pos')}
      />

      <AttendanceTable
        isStoreOwnerOrAdmin={isStoreOwnerOrAdmin}
        isEmployeeRole={isEmployeeRole}
        isLoading={isLoading}
        errorMessage={errorMessage}
        searchEmployee={searchEmployee}
        weekLabel={weekData.label}
        daysHeader={weekData.days}
        shifts={shifts}
        filteredRecords={filteredRecords}
        openMenuScheduleId={openMenuScheduleId}
        menuPosition={menuPosition}
        onToggleMenu={(scheduleId, position) => {
          if (!position) {
            closeContextMenu();
          } else {
            setMenuPosition(position);
            setOpenMenuScheduleId(scheduleId);
          }
        }}
        onClearSearch={() => setSearchEmployee('')}
        onRetry={fetchAttendanceData}
        onOpenDetail={handleOpenDetail}
        onOpenCreateRequest={handleOpenCreateRequest}
        onOpenHistory={handleOpenHistory}
      />

      {/* Modal chi tiết chấm công */}
      <AttendanceDetailModal
        isOpen={!!selectedRecord}
        onClose={() => setSelectedRecord(null)}
        record={selectedRecord}
        onUpdateStatus={handleUpdateRecordStatus}
        onSaved={fetchAttendanceData}
        isReadOnly={(isEmployeeRole && !isStoreOwnerOrAdmin) || detailModalMode === 'view'}
        onRequestIncident={(rec, type) => {
          setSelectedRecord(null);
          handleOpenCreateRequest(rec, type);
        }}
      />

      {/* Modal Duyệt chấm công */}
      <ApprovalRequestsModal
        isOpen={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        branchId={
          activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined
        }
        onSuccess={() => {
          fetchAttendanceData();
          fetchPendingApprovalCount();
          setNotification({
            isOpen: true,
            type: 'success',
            title: 'Đã xử lý yêu cầu',
            message: 'Trạng thái phiếu yêu cầu đã được cập nhật vào hệ thống.',
          });
        }}
      />

      {/* Modal Tạo yêu cầu (Xin nghỉ, Đổi ca, Sự cố chấm công, Làm thêm giờ OT) */}
      {requestModalSchedule && (
        <CreateScheduleRequestModal
          isOpen={showCreateRequestModal}
          onClose={() => {
            setShowCreateRequestModal(false);
            setRequestModalSchedule(null);
          }}
          schedule={requestModalSchedule}
          initialType={requestModalInitialType}
          onSuccess={() => {
            window.dispatchEvent(new CustomEvent('pos-attendance-updated'));
            fetchAttendanceData();
          }}
        />
      )}

      {/* Modal Lịch sử yêu cầu của ca */}
      {historyModalScheduleId && (
        <ScheduleRequestsHistoryModal
          isOpen={!!historyModalScheduleId}
          onClose={() => setHistoryModalScheduleId(null)}
          scheduleId={historyModalScheduleId}
          shiftTitle={historyModalTitle}
          onChanged={fetchAttendanceData}
        />
      )}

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
