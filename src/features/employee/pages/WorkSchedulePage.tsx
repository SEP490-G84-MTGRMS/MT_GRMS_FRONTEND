/**
 * Trang Quản lý Lịch làm việc (`WorkSchedulePage`).
 * Đồng bộ chi nhánh, điều hướng tuần, tải nhân viên/ca/lịch làm việc, chuyển chế độ xem theo nhân viên
 * hoặc theo ca, cập nhật & xóa ca theo phạm vi và điều phối các modal liên quan.
 */
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  RefreshCw,
  RotateCw,
  Clock,
  User,
  X,
  ArrowLeftRight,
  History,
  Edit3,
  LogIn,
  LogOut,
} from 'lucide-react';
import type {
  Employee,
  EmployeeStatus,
  WorkShiftDefinition,
  ScheduleAssignment,
  Branch,
} from '../types';
import { ScheduleRequestType } from '../types/scheduleApprovalTypes';
import { employeeApi } from '../api/employeeApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { scheduleApi, getShiftColor, isLeaveSchedule, isScheduleDeletable } from '../api/scheduleApi';
import { matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import { NotificationModal, TablePagination } from '../../../components/common';
import {
  AddScheduleModal,
  ScheduleScopeConfirmModal,
  SwapScheduleModal,
  isScheduleEligibleForSwap,
  type SwapScheduleInitialData,
} from '../components/work-schedule';
import type {
  ScheduleScopeType,
  ScheduleScopeDateRange,
} from '../components/work-schedule/ScheduleScopeConfirmModal';
import {
  getWeekDates,
  formatAssignmentDateVn,
  type WeekDayHeader,
} from '../lib/weekDateUtils';
import type { DayOfWeekKey } from '../components/work-schedule/add-schedule/scheduleConflictUtils';
import { EmployeeDetailModal } from '../components/employee-list/detail/EmployeeDetailModal';
import { ShiftConfigModal } from '../components/shift-config';
import {
  CreateScheduleRequestModal,
  ScheduleRequestsHistoryModal,
} from '../components/approval-requests';
import '../css/employee.css';
import '../css/pages/WorkSchedulePage.css';

export interface RequestModalScheduleInfo {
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
  approvalType?: string | null;
}

/** Tọa độ cố định (`position: fixed`) tính theo viewport để neo menu ngữ cảnh không bị tràn màn hình. */
export interface ScheduleMenuPosition {
  /** Khoảng cách từ mép trên viewport (khi mở xuống dưới). */
  top?: number;
  /** Khoảng cách từ mép dưới viewport (khi lật mở lên trên ở các dòng cuối). */
  bottom?: number;
  /** Khoảng cách từ mép trái viewport (cho các cột đầu tuần). */
  left?: number;
  /** Khoảng cách từ mép phải viewport (cho các cột cuối tuần). */
  right?: number;
}

interface ScheduleItemContextMenuProps {
  item: ScheduleAssignment;
  headerTitle: string;
  headerTime?: string;
  position: ScheduleMenuPosition;
  isEmployeeRole: boolean;
  isMyShift: boolean;
  onClose: () => void;
  onCreateRequest: (item: ScheduleAssignment, type: ScheduleRequestType) => void;
  onOpenHistory: (item: ScheduleAssignment) => void;
  onEditAssignment: (item: ScheduleAssignment) => void;
  onSwapAssignment?: (item: ScheduleAssignment) => void;
}

/**
 * Menu ngữ cảnh nổi khi click vào một thẻ ca làm việc trên bảng lịch (cả chế độ theo nhân viên và theo ca).
 * Cung cấp các hành động: Xin nghỉ ca, Đổi ca, Sự cố Check-in/Check-out, OT, Lịch sử yêu cầu và Cập nhật ca.
 */
const ScheduleItemContextMenu: React.FC<ScheduleItemContextMenuProps> = ({
  item,
  headerTitle,
  headerTime,
  position,
  isEmployeeRole,
  isMyShift,
  onClose,
  onCreateRequest,
  onOpenHistory,
  onEditAssignment,
  onSwapAssignment,
}) => {
  /** Đóng menu ngữ cảnh và mở modal tạo phiếu yêu cầu với loại yêu cầu tương ứng. */
  const triggerRequest = (type: ScheduleRequestType) => {
    onClose();
    onCreateRequest(item, type);
  };

  return (
    <div
      className="wsl-context-menu"
      style={{
        top: position.top,
        bottom: position.bottom,
        left: position.left,
        right: position.right,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="wsl-context-menu-header">
        <span className="wsl-context-menu-title">{headerTitle}</span>
        {headerTime && <span className="wsl-context-menu-time">{headerTime}</span>}
      </div>

      <div className="wsl-context-menu-list">
        {isMyShift && (
          <>
            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.CheckInIncident)}
            >
              <LogIn size={14} color="#0F766E" />
              <span>Yêu cầu Check-in (Vào ca)</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.CheckOutIncident)}
            >
              <LogOut size={14} color="#D97706" />
              <span>Yêu cầu Check-out (Ra ca)</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.Overtime)}
            >
              <Clock size={14} color="#2563EB" />
              <span>Làm thêm giờ (OT)</span>
            </button>

            <div className="wsl-context-menu-divider" />
          </>
        )}

        <button
          type="button"
          className="wsl-context-menu-btn"
          onClick={() => {
            onClose();
            onOpenHistory(item);
          }}
        >
          <History size={14} color="#64748B" />
          <span>Lịch sử các yêu cầu</span>
        </button>

        {!isEmployeeRole && (
          <>
            <div className="wsl-context-menu-divider" />
            {onSwapAssignment &&
              (() => {
                const canSwap = isScheduleEligibleForSwap(item);
                return (
                  <button
                    type="button"
                    className="wsl-context-menu-btn"
                    disabled={!canSwap}
                    style={!canSwap ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                    title={
                      canSwap
                        ? 'Đổi ca làm việc cho nhân viên khác cùng chi nhánh'
                        : 'Ca đã chấm công hoặc đã nghỉ, không thể đổi ca'
                    }
                    onClick={() => {
                      if (!canSwap) return;
                      onClose();
                      onSwapAssignment(item);
                    }}
                  >
                    <ArrowLeftRight size={14} color={canSwap ? '#0070F4' : '#94A3B8'} />
                    <span>Đổi ca làm việc</span>
                  </button>
                );
              })()}
            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => {
                onClose();
                onEditAssignment(item);
              }}
            >
              <Edit3 size={14} color="#0F766E" />
              <span>Cập nhật ca làm</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

/** Component trang Quản lý Lịch làm việc theo tuần (xem theo nhân viên hoặc theo ca) và điều phối các modal phân ca. */
export const WorkSchedulePage: React.FC = () => {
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

  // Chi nhánh đang chọn từ useActiveBranchStore (sessionStorage theo tab)
  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  const [viewMode, setViewMode] = useState<'by_employee' | 'by_shift'>(() =>
    isEmployeeRole ? 'by_shift' : 'by_employee'
  );
  useEffect(() => {
    if (isEmployeeRole) setViewMode('by_shift');
  }, [isEmployeeRole]);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [shiftCurrentPage, setShiftCurrentPage] = useState<number>(1);
  const [shiftPageSize, setShiftPageSize] = useState<number>(10);

  const weekData = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  // Modal & menu state
  const [showAddModal, setShowAddModal] = useState(false);
  const [swappingSchedule, setSwappingSchedule] = useState<SwapScheduleInitialData | null>(null);
  const [requestModalSchedule, setRequestModalSchedule] = useState<RequestModalScheduleInfo | null>(null);
  const [requestModalInitialType, setRequestModalInitialType] = useState<ScheduleRequestType>(
    ScheduleRequestType.CheckInIncident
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
    /** Đóng menu ngữ cảnh đang mở khi người dùng click ngoài, cuộn trang hoặc thay đổi kích thước cửa sổ. */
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

  /** Tải song song danh sách nhân viên và cấu hình ca mẫu đang hoạt động theo chi nhánh */
  const fetchEmployeesAndShifts = useCallback(async () => {
    try {
      const branchParam = activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : undefined;

      const [empResult, shiftResult] = await Promise.allSettled([
        isEmployeeRole
          ? Promise.resolve({ items: [] })
          : employeeApi.getEmployeesPaged({ branchId: branchParam, status: 'active', pageSize: 200 }),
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
        const activeItems = ((empResult.value as any).items as Employee[]).filter(
          (e) => e.status === 'active'
        );
        setEmployees(activeItems);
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

  /** Tải danh sách lịch phân ca của tuần hiện tại (`weekData.fromDateIso..toDateIso`) từ Backend */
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
      if (!isEmployeeRole && e.status !== 'active') return false;
      if (!matchesAnyVietnameseSearch([e.fullName, e.employeeCode], appliedSearch)) return false;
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
  }, [employees, appliedSearch, activeBranch, assignments, isEmployeeRole]);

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
    if (appliedSearch.trim()) {
      list = list.filter((s) => matchesAnyVietnameseSearch([s.name, s.code], appliedSearch));
    }
    return list;
  }, [shifts, activeBranch, isEmployeeRole, appliedSearch]);

  const paginatedShifts = useMemo(() => {
    const start = (shiftCurrentPage - 1) * shiftPageSize;
    return filteredShifts.slice(start, start + shiftPageSize);
  }, [filteredShifts, shiftCurrentPage, shiftPageSize]);

  useEffect(() => {
    setCurrentPage(1);
    setShiftCurrentPage(1);
  }, [appliedSearch, activeBranch, weekOffset]);

  /** Lùi lịch về tuần liền trước */
  const handlePrevWeek = () => setWeekOffset((prev) => prev - 1);
  /** Chuyển lịch sang tuần kế tiếp */
  const handleNextWeek = () => setWeekOffset((prev) => prev + 1);
  /** Đưa lịch về tuần hiện tại */
  const handleCurrentWeek = () => setWeekOffset(0);

  /** Áp dụng từ khóa tìm kiếm khi nhấn Enter hoặc bấm Tìm kiếm */
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setCurrentPage(1);
    setShiftCurrentPage(1);
  };

  /** Xóa nhanh từ khóa tìm kiếm */
  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
    setCurrentPage(1);
    setShiftCurrentPage(1);
  };

  /** Đặt lại từ khóa tìm kiếm, tuần hiện tại và phân trang về mặc định */
  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setWeekOffset(0);
    setCurrentPage(1);
    setShiftCurrentPage(1);
  };

  /** Tải lại đồng thời danh sách nhân viên/ca mẫu và lịch phân ca tuần */
  const handleRefresh = async () => {
    await Promise.allSettled([fetchEmployeesAndShifts(), fetchSchedules()]);
  };

  /** Điều hướng sang trang Lịch sử giao ca kèm tham số `branchId` hiện hành */
  const handleNavigateShiftHistory = () => {
    const branchParam =
      activeBranch && activeBranch.id !== 'ALL' ? activeBranch.id : branches[0]?.id || '';
    navigate(branchParam ? `/store-owner/shifts?branchId=${branchParam}` : '/store-owner/shifts');
  };

  /** Mở modal phân ca mới và tự động chọn ngày hôm nay */
  const handleOpenAddModal = () => {
    const todayDayMap: DayOfWeekKey[] = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const todayKey: DayOfWeekKey = todayDayMap[new Date().getDay()];
    if (weekOffset !== 0) {
      setWeekOffset(0);
    }
    setSelectedEmpId(undefined);
    setSelectedDay(todayKey);
    setEditingAssignment(null);
    setShowAddModal(true);
  };

  /** Mở modal phân ca mới điền sẵn nhân viên và thứ được bấm trực tiếp trên lưới lịch */
  const handleOpenCell = (empId: string, day: DayOfWeekKey) => {
    if (isEmployeeRole) return;
    setSelectedEmpId(empId);
    setSelectedDay(day);
    setEditingAssignment(null);
    setShowAddModal(true);
  };

  /** Mở modal ở chế độ chỉnh sửa cho một ca đã được phân */
  const handleEditAssignment = (assignment: ScheduleAssignment) => {
    if (isEmployeeRole) return;
    setSelectedEmpId(assignment.employeeId);
    setSelectedDay(assignment.dayOfWeek);
    setEditingAssignment(assignment);
    setShowAddModal(true);
  };

  /** Mở modal đổi ca làm việc 2 cột (chỉ cho Chủ cửa hàng khi ca chưa chấm công) */
  const handleSwapAssignment = (assignment: ScheduleAssignment) => {
    if (isEmployeeRole) return;
    const resolvedBranchId = assignment.branchId || branches[0]?.id || '';
    const dayObj = weekData.days.find((d) => d.key === assignment.dayOfWeek);
    let resolvedWorkDate = '';
    if (assignment.workDate) {
      resolvedWorkDate = assignment.workDate.slice(0, 10);
    } else if (dayObj?.fullDate instanceof Date) {
      const y = dayObj.fullDate.getFullYear();
      const m = String(dayObj.fullDate.getMonth() + 1).padStart(2, '0');
      const d = String(dayObj.fullDate.getDate()).padStart(2, '0');
      resolvedWorkDate = `${y}-${m}-${d}`;
    } else if (assignment.dateStr) {
      resolvedWorkDate = assignment.dateStr;
    }
    setSwappingSchedule({
      scheduleId: assignment.id,
      employeeId: assignment.employeeId,
      branchId: resolvedBranchId,
      workDate: resolvedWorkDate,
    });
  };

  /** Mở modal gửi phiếu yêu cầu (OT, sự cố chấm công) gắn với ca được chọn */
  const handleOpenCreateRequest = (
    item: ScheduleAssignment,
    defaultType: ScheduleRequestType = ScheduleRequestType.CheckInIncident
  ) => {
    setRequestModalSchedule({
      id: item.id,
      workDate: item.workDate || item.dateStr || '',
      shiftName: item.shiftName,
      branchId: item.branchId || branches[0]?.id || '',
      plannedStartTime: item.shiftTime?.split('-')?.[0]?.trim() || '08:00',
      plannedEndTime: item.shiftTime?.split('-')?.[1]?.trim() || '12:00',
      employeeId: item.employeeId,
      status: item.status ?? null,
      checkInTime: item.checkInTime ?? null,
      checkOutTime: item.checkOutTime ?? null,
      checkInMethod: item.checkInMethod ?? null,
      approvalType: item.approvalType ?? null,
    });
    setRequestModalInitialType(defaultType);
    setShowCreateRequestModal(true);
  };

  /** Mở modal xem lịch sử tất cả phiếu yêu cầu đã gửi của một ca làm việc */
  const handleOpenHistory = (item: ScheduleAssignment) => {
    setHistoryModalScheduleId(item.id);
    setHistoryModalTitle(`${item.shiftName} (${item.shiftTime}) - ${item.employeeName}`);
  };

  /** Tải lại lưới lịch sau khi tạo mới ca thành công */
  const handleSaveAssignments = async (_newItems?: ScheduleAssignment[]) => {
    await fetchSchedules();
  };

  /** Chuẩn hóa khung giờ (hỗ trợ ca qua đêm), ánh xạ `shiftConfigId` và gọi `PUT /api/schedules/{id}` */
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

  /** Kiểm tra chặn xóa ca nghỉ phép và mở popup xác nhận phạm vi xóa (`ScheduleScopeConfirmModal`) */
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

  /**
   * Thực thi xóa ca theo phạm vi người dùng chọn (`single`, `following`, `all`, `entire`):
   * chỉ xóa các ca chưa có chấm công/nghỉ phép (`isScheduleDeletable`), giữ nguyên ca đã phát sinh dữ liệu.
   */
  const executeDeleteSchedule = async (
    target: ScheduleAssignment,
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    /** Trích xuất thông điệp lỗi dễ đọc từ response API hoặc trả về thông điệp mặc định. */
    const extractErrorMessage = (err: any, fallback: string): string =>
      err?.response?.data?.message || err?.message || fallback;

    try {
      setIsLoading(true);

      if (scope === 'entire') {
        try {
          const rawList = await scheduleApi.getRawSchedules({
            employeeId: target.employeeId,
            pageSize: 1000,
          });
          const deletable = rawList.filter((s) => isScheduleDeletable(s));
          if (deletable.length === 0) {
            setNotificationModal({
              isOpen: true,
              type: 'warning',
              title: 'Không có ca để xóa',
              message:
                'Không có ca làm việc nào chưa chấm công của nhân viên có thể xóa.',
            });
            return false;
          }

          const results = await Promise.allSettled(
            deletable.map((s) => scheduleApi.deleteSchedule(s.id))
          );

          let deletedCount = 0;
          const failedMessages: string[] = [];
          results.forEach((result) => {
            if (result.status === 'fulfilled') {
              deletedCount += 1;
            } else {
              failedMessages.push(
                extractErrorMessage(result.reason, 'Không thể xóa ca làm việc.')
              );
            }
          });

          await fetchSchedules();

          if (deletedCount === 0) {
            setNotificationModal({
              isOpen: true,
              type: 'error',
              title: 'Xóa ca thất bại',
              message: failedMessages[0] || 'Không thể xóa toàn bộ ca làm việc.',
            });
            return false;
          }

          if (failedMessages.length > 0) {
            setNotificationModal({
              isOpen: true,
              type: 'warning',
              title: 'Đã xóa một phần ca làm việc',
              message: `Đã xóa ${deletedCount}/${deletable.length} ca làm việc. ${failedMessages.length} ca không thể xóa: ${failedMessages[0]}`,
            });
            return true;
          }

          setNotificationModal({
            isOpen: true,
            type: 'success',
            title: 'Thành công',
            message: `Đã xóa toàn bộ ${deletedCount} ca làm việc chưa chấm công của nhân viên. Các ca đã có dữ liệu chấm công hoặc nghỉ phép được giữ nguyên.`,
          });
          return true;
        } catch (entireErr: any) {
          console.error('Lỗi khi xóa toàn bộ ca:', entireErr);
          setNotificationModal({
            isOpen: true,
            type: 'error',
            title: 'Lỗi xóa ca',
            message: extractErrorMessage(entireErr, 'Không thể xóa toàn bộ ca làm việc.'),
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
      } else if (!isScheduleDeletable(target)) {
        if (!scope || scope === 'single') {
          setNotificationModal({
            isOpen: true,
            type: 'warning',
            title: 'Không thể xóa ca làm việc',
            message: 'Không thể xóa ca làm việc đã có dữ liệu chấm công hoặc đã hoàn thành.',
          });
          return false;
        }
      }

      let deletedCount = 0;
      const failedMessages: string[] = [];

      if (!isLeaveSchedule(target) && isScheduleDeletable(target)) {
        if (!scope || scope === 'single') {
          await scheduleApi.deleteSchedule(target.id);
          deletedCount += 1;
        } else {
          try {
            await scheduleApi.deleteSchedule(target.id);
            deletedCount += 1;
          } catch (targetErr: any) {
            failedMessages.push(extractErrorMessage(targetErr, 'Không thể xóa ca làm việc.'));
          }
        }
      }

      if ((scope === 'following' || scope === 'all') && dateRange?.fromDate && dateRange?.toDate) {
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
          const batchResults = await Promise.allSettled(
            otherMatching.map((s) => scheduleApi.deleteSchedule(s.id))
          );
          batchResults.forEach((result) => {
            if (result.status === 'fulfilled') {
              deletedCount += 1;
            } else {
              failedMessages.push(
                extractErrorMessage(result.reason, 'Không thể xóa ca làm việc.')
              );
            }
          });
        }
      }

      await fetchSchedules();

      if (deletedCount === 0 && failedMessages.length > 0) {
        setNotificationModal({
          isOpen: true,
          type: 'error',
          title: 'Lỗi xóa ca',
          message: failedMessages[0],
        });
        return false;
      }

      if (deletedCount === 0) {
        setNotificationModal({
          isOpen: true,
          type: 'warning',
          title: 'Không có ca để xóa',
          message: 'Không có ca làm việc nào đủ điều kiện để xóa.',
        });
        return false;
      }

      if (failedMessages.length > 0) {
        setNotificationModal({
          isOpen: true,
          type: 'warning',
          title: 'Đã xóa một phần ca làm việc',
          message: `Đã xóa ${deletedCount} ca làm việc. ${failedMessages.length} ca không thể xóa: ${failedMessages[0]}`,
        });
        return true;
      }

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
        message: extractErrorMessage(err, 'Không thể xóa ca làm việc.'),
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  /** Xác nhận xóa ca từ popup trên bảng lịch */
  const handleConfirmDelete = async (
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    if (!deletingAssignment) return;
    const target = deletingAssignment;
    setDeletingAssignment(null);
    await executeDeleteSchedule(target, scope, dateRange);
  };

  /** Xác nhận xóa ca khi thao tác trực tiếp từ bên trong `AddScheduleModal` */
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

  /** Đồng bộ cục bộ trạng thái `active` / `inactive` của nhân viên khi thao tác từ modal Chi tiết 360° */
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

  /** Tải lại lịch và hiển thị thông báo thành công sau khi `AddScheduleModal` hoàn tất tạo/cập nhật */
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

  /**
   * Tính toán tọa độ hiển thị (mở lên/xuống, căn trái/phải theo viewport) để mở hoặc đóng
   * menu ngữ cảnh `ScheduleItemContextMenu` cho thẻ ca vừa được click.
   */
  const computeAndOpenMenu = (
    e: React.MouseEvent<HTMLDivElement>,
    menuKey: string,
    isMenuOpen: boolean,
    isRightAligned: boolean,
    isLastRow: boolean
  ) => {
    if (isMenuOpen) {
      setOpenMenuScheduleId(null);
      setMenuPosition(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedMenuHeight = isEmployeeRole ? 245 : 285;
    const openUpward =
      (isLastRow || window.innerHeight - rect.bottom < estimatedMenuHeight + 16) &&
      rect.top > estimatedMenuHeight;
    setMenuPosition({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: isRightAligned ? undefined : Math.max(8, rect.left),
      right: isRightAligned ? Math.max(8, window.innerWidth - rect.right) : undefined,
    });
    setOpenMenuScheduleId(menuKey);
  };

  if (!isStoreOwnerOrAdmin) {
    return <Navigate to="/employee/attendance" replace />;
  }

  const deletingDateVn = formatAssignmentDateVn(deletingAssignment);
  const hasActiveFilters =
    (!isEmployeeRole && Boolean(searchInput.trim() || appliedSearch.trim())) || weekOffset !== 0;
  const daysHeader: WeekDayHeader[] = weekData.days;

  return (
    <div className="emp-page-container">
      {/* Header Bar */}
      <div className="wsl-page-header">
        <div>
          <h2 className="emp-header-title wsl-header-title">
            <span>Lịch làm việc</span>
          </h2>
        </div>

        <div className="wsl-header-right">
          <button
            type="button"
            className="emp-btn emp-btn-secondary wsl-action-btn"
            onClick={handleRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'spin' : ''} />
            <span>Tải lại</span>
          </button>

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary wsl-history-btn"
              onClick={handleNavigateShiftHistory}
              title="Xem nhật ký lịch sử ca bán hàng và bàn giao quầy thu ngân"
            >
              <Clock size={15} />
              <span>Lịch sử giao ca</span>
            </button>
          )}

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-primary wsl-action-btn"
              onClick={handleOpenAddModal}
            >
              <Plus size={16} />
              <span>Phân ca</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Week Navigator Bar */}
      <div className="emp-header-bar">
        <div className="wsl-filter-group">
          {!isEmployeeRole && (
            <form onSubmit={handleSearchSubmit} className="emp-search-form">
              <div className="emp-search-box wsl-search-box">
                <span className="emp-search-icon">
                  <Search size={16} />
                </span>
                <input
                  type="text"
                  placeholder={
                    viewMode === 'by_employee' ? 'Tìm theo mã, tên NV...' : 'Tìm theo tên, mã ca...'
                  }
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className={
                    searchInput
                      ? 'wsl-search-input wsl-search-input--has-clear'
                      : 'wsl-search-input'
                  }
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="wsl-search-clear-btn"
                    title="Xóa tìm kiếm"
                  >
                    ×
                  </button>
                )}
              </div>
              <button type="submit" className="emp-btn emp-btn-secondary emp-search-submit-btn">
                <Search size={14} />
                <span>Tìm kiếm</span>
              </button>
            </form>
          )}

          {/* Điều hướng tuần */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={handlePrevWeek}
              title="Tuần trước"
            >
              &lt;
            </button>
            <span className="emp-date-navigator-label">{weekData.label}</span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={handleNextWeek}
              title="Tuần sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className={
              weekOffset === 0
                ? 'emp-btn emp-btn-secondary wsl-current-week-btn wsl-current-week-btn--active'
                : 'emp-btn emp-btn-secondary wsl-current-week-btn'
            }
            onClick={handleCurrentWeek}
            title="Quay về tuần hiện tại (Thứ Hai - Chủ Nhật)"
          >
            Tuần này
          </button>

          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={handleResetFilters}
            title="Xóa toàn bộ bộ lọc và từ khóa"
            className={
              hasActiveFilters ? 'wsl-reset-btn wsl-reset-btn--active' : 'wsl-reset-btn'
            }
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="emp-header-actions">
          <select
            className="emp-filter-select wsl-view-mode-select"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as 'by_employee' | 'by_shift')}
          >
            <option value="by_employee">Xem theo nhân viên</option>
            <option value="by_shift">Xem theo ca</option>
          </select>
        </div>
      </div>

      {/* Work Schedule Grid */}
      {viewMode === 'by_employee' ? (
        <div className="emp-table-container">
          <table className="emp-table wsl-table">
            <thead>
              <tr>
                <th className="wsl-col-employee">Nhân viên</th>
                {daysHeader.map((d) => (
                  <th
                    key={d.key}
                    className={d.isToday ? 'wsl-col-day wsl-col-day--today' : 'wsl-col-day'}
                  >
                    <div>{d.label}</div>
                    <div className="wsl-col-day-date">{d.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="wsl-empty-cell">
                    Không có nhân viên nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                paginatedEmployees.map((emp, empRowIndex) => (
                  <tr key={emp.id} className="wsl-emp-row">
                    <td
                      className="wsl-emp-cell"
                      onClick={() => setSelectedDetailEmployee(emp)}
                      title="Nhấn để xem chi tiết lịch làm việc của nhân viên này"
                    >
                      <div className="wsl-emp-info">
                        <div className="wsl-emp-name">{emp.fullName}</div>
                        <div className="wsl-emp-code">{emp.employeeCode}</div>
                      </div>
                    </td>

                    {daysHeader.map((day, dayIndex) => {
                      const isRightAligned = dayIndex >= 4;
                      const matched = assignments.filter(
                        (a) =>
                          a && (isEmployeeRole || a.employeeId === emp.id) && a.dayOfWeek === day.key
                      );

                      return (
                        <td
                          key={day.key}
                          className={day.isToday ? 'wsl-day-cell wsl-day-cell--today' : 'wsl-day-cell'}
                        >
                          <div className="wsl-day-stack">
                            {matched.map((item) => {
                              const isOnLeave = isLeaveSchedule(item);
                              const isMenuOpen = openMenuScheduleId === item.id;
                              const isLastRow =
                                paginatedEmployees.length > 1 &&
                                empRowIndex === paginatedEmployees.length - 1;

                              return (
                                <div key={item.id} className="wsl-shift-chip-anchor">
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!isEmployeeRole) {
                                        handleEditAssignment(item);
                                        return;
                                      }
                                      computeAndOpenMenu(
                                        e,
                                        item.id,
                                        isMenuOpen,
                                        isRightAligned,
                                        isLastRow
                                      );
                                    }}
                                    className={
                                      isOnLeave
                                        ? 'wsl-shift-chip wsl-shift-chip--leave'
                                        : 'wsl-shift-chip'
                                    }
                                    style={
                                      isOnLeave
                                        ? undefined
                                        : {
                                            background: `${item.shiftColor}18`,
                                            color: item.shiftColor,
                                          }
                                    }
                                    title={
                                      !isEmployeeRole
                                        ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                        : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                    }
                                  >
                                    <span>
                                      {isOnLeave ? `[Nghỉ] ${item.shiftName}` : item.shiftName}
                                      {item.approvalType === 'OVERTIME_SHIFT' && (
                                        <span className="wsl-ot-badge">OT</span>
                                      )}
                                    </span>
                                    {!isEmployeeRole && !isOnLeave && (
                                      <button
                                        type="button"
                                        className="wsl-shift-chip-delete"
                                        style={{ color: item.shiftColor }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteAssignment(item.id, e);
                                        }}
                                        title="Hủy ca"
                                      >
                                        <X size={15} strokeWidth={2.5} />
                                      </button>
                                    )}
                                  </div>

                                  {isMenuOpen && menuPosition && (
                                    <ScheduleItemContextMenu
                                      item={item}
                                      headerTitle={item.shiftName}
                                      headerTime={item.shiftTime}
                                      position={menuPosition}
                                      isEmployeeRole={isEmployeeRole}
                                      isMyShift
                                      onClose={() => setOpenMenuScheduleId(null)}
                                      onCreateRequest={handleOpenCreateRequest}
                                      onOpenHistory={handleOpenHistory}
                                      onEditAssignment={handleEditAssignment}
                                      onSwapAssignment={handleSwapAssignment}
                                    />
                                  )}
                                </div>
                              );
                            })}

                            <button
                              type="button"
                              className="wsl-add-cell-btn"
                              onClick={() => handleOpenCell(emp.id, day.key)}
                              title="Thêm lịch làm việc"
                            >
                              +
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <TablePagination
            currentPage={currentPage}
            pageSize={pageSize}
            totalItems={filteredEmployees.length}
            pageSizeOptions={[10, 20, 50]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            itemLabel="nhân viên"
            isLoading={isLoading}
          />
        </div>
      ) : (
        <div className="emp-table-container">
          <table className="emp-table wsl-table">
            <thead>
              <tr>
                <th className="wsl-col-shift">Ca làm việc</th>
                {daysHeader.map((d) => (
                  <th
                    key={d.key}
                    className={d.isToday ? 'wsl-col-day wsl-col-day--today' : 'wsl-col-day'}
                  >
                    <div>{d.label}</div>
                    <div className="wsl-col-day-date">{d.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="wsl-empty-cell">
                    Chưa có ca làm việc nào được cấu hình cho chi nhánh này.
                  </td>
                </tr>
              ) : (
                paginatedShifts.map((sh, shiftRowIndex) => (
                  <tr key={sh.id} className="wsl-shift-row">
                    <td className="wsl-shift-cell">
                      <div className="wsl-shift-name">{sh.name}</div>
                      <div className="wsl-shift-time">
                        {sh.id === 'custom'
                          ? 'Thời gian linh hoạt theo phân ca'
                          : `${sh.startTime} - ${sh.endTime} (${sh.totalHours}h)`}
                      </div>
                    </td>

                    {daysHeader.map((day, dayIndex) => {
                      const isRightAligned = dayIndex >= 4;
                      const assignedEmps = assignments.filter(
                        (a) =>
                          a &&
                          (a.shiftId === sh.id ||
                            a.shiftName.toLowerCase() === sh.name.toLowerCase()) &&
                          a.dayOfWeek === day.key
                      );

                      return (
                        <td
                          key={day.key}
                          className={
                            day.isToday
                              ? 'wsl-shift-day-cell wsl-shift-day-cell--today'
                              : 'wsl-shift-day-cell'
                          }
                        >
                          <div className="wsl-shift-day-stack">
                            {assignedEmps.map((item) => {
                              if (!item) return null;
                              const isOnLeave = isLeaveSchedule(item);
                              const menuKey = `shift_${item.id}`;
                              const isMenuOpen = openMenuScheduleId === menuKey;
                              const isLastRow =
                                paginatedShifts.length > 1 &&
                                shiftRowIndex === paginatedShifts.length - 1;
                              const isMyShift =
                                !isEmployeeRole ||
                                Boolean(
                                  (user?.id && item.employeeId === user.id) ||
                                    (user?.fullName &&
                                      item.employeeName?.trim().toLowerCase() ===
                                        user.fullName.trim().toLowerCase()) ||
                                    (user?.email &&
                                      item.employeeCode?.trim().toLowerCase() ===
                                        user.email.split('@')[0].trim().toLowerCase())
                                );

                              return (
                                <div key={item.id} className="wsl-emp-card-anchor">
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!isEmployeeRole) {
                                        handleEditAssignment(item);
                                        return;
                                      }
                                      computeAndOpenMenu(
                                        e,
                                        menuKey,
                                        isMenuOpen,
                                        isRightAligned,
                                        isLastRow
                                      );
                                    }}
                                    className={
                                      isOnLeave
                                        ? 'wsl-emp-card wsl-emp-card--leave'
                                        : 'wsl-emp-card'
                                    }
                                    title={
                                      !isEmployeeRole
                                        ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                        : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                    }
                                  >
                                    <div
                                      className={
                                        isOnLeave
                                          ? 'wsl-emp-card-name wsl-emp-card-name--leave'
                                          : 'wsl-emp-card-name'
                                      }
                                    >
                                      <User size={13} color={isOnLeave ? '#7E22CE' : '#0F766E'} />
                                      <span>
                                        {isOnLeave
                                          ? `[Nghỉ] ${item.employeeName || ''}`
                                          : item.employeeName || ''}
                                        {item.approvalType === 'OVERTIME_SHIFT' && (
                                          <span className="wsl-ot-badge">OT</span>
                                        )}
                                      </span>
                                    </div>
                                    {sh.id === 'custom' && item.shiftTime && (
                                      <div className="wsl-custom-time-badge">{item.shiftTime}</div>
                                    )}
                                  </div>

                                  {isMenuOpen && menuPosition && (
                                    <ScheduleItemContextMenu
                                      item={item}
                                      headerTitle={item.employeeName}
                                      headerTime={item.shiftTime || sh.startTime}
                                      position={menuPosition}
                                      isEmployeeRole={isEmployeeRole}
                                      isMyShift={isMyShift}
                                      onClose={() => setOpenMenuScheduleId(null)}
                                      onCreateRequest={handleOpenCreateRequest}
                                      onOpenHistory={handleOpenHistory}
                                      onEditAssignment={handleEditAssignment}
                                      onSwapAssignment={handleSwapAssignment}
                                    />
                                  )}
                                </div>
                              );
                            })}
                            {assignedEmps.length === 0 && (
                              <span className="wsl-empty-shift-text">Trống ca</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <TablePagination
            currentPage={shiftCurrentPage}
            pageSize={shiftPageSize}
            totalItems={filteredShifts.length}
            pageSizeOptions={[10, 20, 50]}
            onPageChange={setShiftCurrentPage}
            onPageSizeChange={(newSize) => {
              setShiftPageSize(newSize);
              setShiftCurrentPage(1);
            }}
            itemLabel="ca làm việc"
            isLoading={isLoading}
          />
        </div>
      )}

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

      {/* Modal Đổi Ca Làm Việc (2 cột: Nhân viên | Đổi cho nhân viên) */}
      <SwapScheduleModal
        isOpen={!!swappingSchedule}
        onClose={() => setSwappingSchedule(null)}
        initialSchedule={swappingSchedule}
        onSuccess={(result) => {
          fetchSchedules();
          setNotificationModal({
            isOpen: true,
            type: 'success',
            title: 'Đổi ca làm việc thành công',
            message: result.message || 'Đã cập nhật lịch đổi ca thành công.',
          });
        }}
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
