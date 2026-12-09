/**
 * Trang Bảng chấm công (`AttendancePage`):
 * Đồng bộ API (ca làm việc, lịch chấm công, chính sách ngưỡng, phiếu chờ duyệt), lọc theo tuần/từ khóa,
 * hiển thị ma trận ca × 7 ngày và điều phối các modal chi tiết chấm công, duyệt yêu cầu, tạo yêu cầu và lịch sử.
 */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  ClipboardCheck,
  RefreshCw,
  RotateCw,
  Store,
  Check,
  Clock,
  AlertCircle,
  Eye,
  Edit3,
  History,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { AttendanceRecord, Branch } from '../types';
import { getShiftColor, scheduleApi, type ScheduleResponse } from '../api/scheduleApi';
import { scheduleApprovalApi } from '../api/scheduleApprovalApi';
import { shiftConfigApi, type ShiftConfigDto } from '../api/shiftConfigApi';
import { attendancePolicyApi, type AttendancePolicyDto } from '../api/attendancePolicyApi';
import { employeeApi } from '../api/employeeApi';
import { ScheduleRequestType } from '../types/scheduleApprovalTypes';
import { getVietnamToday, matchesAnyVietnameseSearch } from '../lib/vietnamTime';
import { getWeekDates } from '../lib/weekDateUtils';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import { AttendanceDetailModal } from '../components/attendance';
import {
  ApprovalRequestsModal,
  CreateScheduleRequestModal,
  ScheduleRequestsHistoryModal,
} from '../components/approval-requests';
import { NotificationModal } from '../../../components/common';
import '../css/employee.css';
import '../css/pages/AttendancePage.css';

// ============================================================================
// TYPES & HELPER FUNCTIONS
// ============================================================================

export interface ShiftRowItem {
  id: string;
  code?: string;
  name: string;
  startTime: string;
  endTime: string;
  color: string;
  ids?: string[];
  codes?: string[];
}

export interface AttendanceMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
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

const DAY_KEYS: Array<'CN' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7'> = [
  'CN',
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
  'T7',
];

const LEGEND_ITEMS = [
  { modifier: 'ontime', label: 'Đúng giờ' },
  { modifier: 'late', label: 'Đi muộn / Về sớm' },
  { modifier: 'missing', label: 'Chấm công thiếu' },
  { modifier: 'not-checked', label: 'Chưa chấm công' },
  { modifier: 'absent', label: 'Nghỉ làm' },
];

/** Chuẩn hóa chuỗi thời gian ISO hoặc `HH:mm:ss` từ API sang định dạng `HH:mm`. */
const formatAttendanceTime = (isoOrTime?: string | null): string | undefined => {
  if (!isoOrTime) return undefined;
  if (isoOrTime.includes('T') || isoOrTime.includes(' ')) {
    const parts = isoOrTime.includes('T') ? isoOrTime.split('T')[1] : isoOrTime.split(' ')[1];
    if (parts) {
      const p = parts.split(':');
      if (p.length >= 2) {
        return `${p[0].padStart(2, '0')}:${p[1].padStart(2, '0')}`;
      }
      return parts.substring(0, 5);
    }
  }
  if (isoOrTime.includes(':')) {
    const parts = isoOrTime.trim().split(':');
    if (parts.length >= 2) {
      return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    }
    return isoOrTime.substring(0, 5);
  }
  return isoOrTime;
};

/** Chuyển chuỗi giờ `HH:mm` thành tổng số phút tính từ 00:00 để so sánh ngưỡng chấm công. */
const parseMinutesFromHHmm = (hhmm?: string | null): number | null => {
  if (!hhmm || hhmm === '--:--') return null;
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

/** Tính số phút đi muộn và về sớm thực tế sau khi áp dụng chính sách ngưỡng của chi nhánh. */
const evaluateAttendanceThresholds = (
  s: ScheduleResponse,
  checkInTime?: string | null,
  checkOutTime?: string | null,
  policy?: AttendancePolicyDto
): { effectiveLateMinutes: number; effectiveEarlyLeaveMinutes: number } => {
  if (!policy) {
    return {
      effectiveLateMinutes: s.lateMinutes || 0,
      effectiveEarlyLeaveMinutes: s.earlyLeaveMinutes || 0,
    };
  }

  const plannedStartMins = parseMinutesFromHHmm(formatAttendanceTime(s.plannedStartTime));
  const plannedEndMins = parseMinutesFromHHmm(formatAttendanceTime(s.plannedEndTime));
  const checkInMins = parseMinutesFromHHmm(checkInTime);
  const checkOutMins = parseMinutesFromHHmm(checkOutTime);

  let effectiveLateMinutes = 0;
  if (policy.enableLateThreshold) {
    if (checkInMins !== null && plannedStartMins !== null) {
      let diff = checkInMins - plannedStartMins;
      if (diff < -720) diff += 1440;
      effectiveLateMinutes = diff > policy.lateThresholdMinutes ? diff : 0;
    } else if (s.lateMinutes > policy.lateThresholdMinutes) {
      effectiveLateMinutes = s.lateMinutes;
    }
  }

  let effectiveEarlyLeaveMinutes = 0;
  if (policy.enableEarlyLeaveThreshold) {
    if (checkOutMins !== null && plannedEndMins !== null) {
      let diff = plannedEndMins - checkOutMins;
      if (diff < -720) diff += 1440;
      effectiveEarlyLeaveMinutes = diff > policy.earlyLeaveThresholdMinutes ? diff : 0;
    } else if (s.earlyLeaveMinutes > policy.earlyLeaveThresholdMinutes) {
      effectiveEarlyLeaveMinutes = s.earlyLeaveMinutes;
    }
  }

  return { effectiveLateMinutes, effectiveEarlyLeaveMinutes };
};

/** Ánh xạ bản ghi lịch phân ca từ Backend sang `AttendanceRecord` kèm trạng thái chấm công đã tính ngưỡng. */
const mapScheduleToAttendanceRecord = (
  s: ScheduleResponse,
  policyMap?: Map<string, AttendancePolicyDto>
): AttendanceRecord => {
  const d = new Date(s.workDate);
  const dayOfWeek = DAY_KEYS[d.getDay()] || 'T2';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dateStr = `${dd}/${mm}`;

  const checkInTime = formatAttendanceTime(s.checkInTime);
  const checkOutTime = formatAttendanceTime(s.checkOutTime);

  const branchPolicy = s.branchId ? policyMap?.get(s.branchId) : undefined;
  const { effectiveLateMinutes, effectiveEarlyLeaveMinutes } = evaluateAttendanceThresholds(
    s,
    checkInTime,
    checkOutTime,
    branchPolicy
  );

  const isPaidLeave =
    s.approvalType === 'PAID_LEAVE' || s.checkInMethod === 'MANUAL_PAID_LEAVE';
  const isUnpaidLeave =
    s.approvalType === 'UNPAID_LEAVE' ||
    s.checkInMethod === 'MANUAL_UNPAID_LEAVE' ||
    s.status === 'Cancelled';

  const hasCheckIn = Boolean(s.checkInTime);
  const hasCheckOut = Boolean(s.checkOutTime);

  let status: AttendanceRecord['status'] = 'not_checked';
  if (isUnpaidLeave || isPaidLeave) {
    status = 'absent';
  } else if (hasCheckIn !== hasCheckOut) {
    status = 'missing';
  } else if (hasCheckIn && hasCheckOut) {
    if (effectiveLateMinutes > 0) {
      status = 'late';
    } else if (effectiveEarlyLeaveMinutes > 0) {
      status = 'early';
    } else {
      status = 'ontime';
    }
  } else {
    const today = getVietnamToday();
    const scheduleDate = new Date(s.workDate);
    scheduleDate.setHours(0, 0, 0, 0);
    if (scheduleDate < today) {
      status = 'absent';
    } else {
      status = 'not_checked';
    }
  }

  const workDateIso = s.workDate ? s.workDate.substring(0, 10) : '';

  return {
    id: s.id,
    employeeId: s.employeeId,
    employeeName: s.employeeName || 'Nhân viên',
    employeeCode: s.employeeCode || '',
    avatarUrl: s.employeeAvatarUrl || undefined,
    shiftId: s.shiftConfigId || s.shiftCode || s.shiftName,
    shiftConfigId: s.shiftConfigId || undefined,
    shiftCode: s.shiftCode || '',
    shiftName: s.shiftName || 'Ca làm việc',
    dayOfWeek,
    dateStr,
    workDateIso,
    branchId: s.branchId,
    branchName: s.branchName || 'Chi nhánh',
    checkInTime,
    checkOutTime,
    plannedStartTime: formatAttendanceTime(s.plannedStartTime),
    plannedEndTime: formatAttendanceTime(s.plannedEndTime),
    status,
    lateMinutes: effectiveLateMinutes,
    workHours: s.actualWorkHours > 0 ? s.actualWorkHours : (s.durationHours || 0),
    gpsLocation: s.branchName || 'Chi nhánh',
    deviceInfo: s.checkInMethod || 'Chấm công hệ thống',
    checkInMethod: s.checkInMethod || undefined,
    approvalType: s.approvalType || undefined,
    approvalStatus: String(s.approvalStatus ?? ''),
    note: s.approvalReason || undefined,
    bonusAmount: s.bonusAmount ?? 0,
    penaltyAmount: s.penaltyAmount ?? 0,
    adjustmentsJson: s.adjustmentsJson ?? null,
  };
};

/** Gộp danh sách cấu hình ca mẫu và các ca phát sinh từ lịch phân ca thành các dòng ca duy nhất trên bảng. */
function mergeShiftRows(
  shiftConfigs: ShiftConfigDto[],
  rawSchedules: ScheduleResponse[],
  branchParam?: string
): ShiftRowItem[] {
  const shiftRows: ShiftRowItem[] = [];

  /** Gộp ca ứng viên vào dòng đã tồn tại (trùng ID, tên hoặc mã) hoặc thêm dòng ca mới vào bảng. */
  const mergeOrPushShiftRow = (candidate: {
    id: string;
    code?: string;
    name: string;
    startTime: string;
    endTime: string;
  }) => {
    const normName = (candidate.name || '').trim().toLowerCase();
    const normCode = (candidate.code || '').trim().toLowerCase();
    const existing = shiftRows.find(
      (row) =>
        row.id === candidate.id ||
        row.ids?.includes(candidate.id) ||
        (normName && row.name.trim().toLowerCase() === normName) ||
        (normCode && row.codes?.includes(normCode))
    );

    if (existing) {
      existing.ids = Array.from(new Set([...(existing.ids || [existing.id]), candidate.id]));
      if (normCode) {
        existing.codes = Array.from(new Set([...(existing.codes || []), normCode]));
      }
      return;
    }

    shiftRows.push({
      id: candidate.id,
      code: candidate.code,
      name: candidate.name || 'Ca làm việc',
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      color: getShiftColor(candidate.name || candidate.code),
      ids: [candidate.id],
      codes: normCode ? [normCode] : [],
    });
  };

  shiftConfigs.forEach((sc) => {
    if (branchParam) {
      const belongsToBranch =
        sc.branchId === branchParam ||
        (Array.isArray(sc.branchIds) && sc.branchIds.includes(branchParam)) ||
        (!sc.branchId && (!sc.branchIds || sc.branchIds.length === 0));
      if (!belongsToBranch) return;
    }
    mergeOrPushShiftRow({
      id: sc.id,
      code: sc.shiftCode,
      name: sc.shiftName,
      startTime: sc.startTime ? sc.startTime.substring(0, 5) : '00:00',
      endTime: sc.endTime ? sc.endTime.substring(0, 5) : '00:00',
    });
  });

  rawSchedules.forEach((s) => {
    const key = s.shiftConfigId || s.shiftCode || s.shiftName;
    if (!key) return;
    mergeOrPushShiftRow({
      id: key,
      code: s.shiftCode,
      name: s.shiftName || 'Ca làm việc',
      startTime: s.plannedStartTime ? s.plannedStartTime.substring(0, 5) : '00:00',
      endTime: s.plannedEndTime ? s.plannedEndTime.substring(0, 5) : '00:00',
    });
  });

  return shiftRows;
}

/** Render nhãn trạng thái chấm công dạng pill (đúng giờ, muộn/về sớm, thiếu, chưa chấm công, nghỉ). */
const renderStatusPill = (att: AttendanceRecord) => {
  if (att.status === 'ontime') {
    return (
      <span className="attl-status-pill attl-status-pill--ontime">
        <span className="attl-status-dot attl-status-dot--ontime">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Đúng giờ</span>
      </span>
    );
  }
  if (att.status === 'late' || att.status === 'early') {
    return (
      <span className="attl-status-pill attl-status-pill--late">
        <span className="attl-status-dot attl-status-dot--late">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>{att.status === 'late' ? `Muộn ${att.lateMinutes}p` : 'Về sớm'}</span>
      </span>
    );
  }
  if (att.status === 'missing') {
    return (
      <span className="attl-status-pill attl-status-pill--missing">
        <span className="attl-status-dot attl-status-dot--missing">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chấm công thiếu</span>
      </span>
    );
  }
  if (att.status === 'not_checked') {
    return (
      <span className="attl-status-pill attl-status-pill--not-checked">
        <span className="attl-status-dot attl-status-dot--not-checked">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chưa chấm công</span>
      </span>
    );
  }
  if (att.status === 'absent') {
    return (
      <span className="attl-status-pill attl-status-pill--absent">
        <span className="attl-status-dot attl-status-dot--absent">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>
          {att.approvalType === 'PAID_LEAVE'
            ? 'Nghỉ có lương'
            : att.approvalType === 'UNPAID_LEAVE'
              ? 'Nghỉ không lương'
              : 'Nghỉ làm'}
        </span>
      </span>
    );
  }
  return null;
};

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

/** Component trang Bảng chấm công theo ma trận ca × 7 ngày, hỗ trợ cả vai trò Chủ cửa hàng và Nhân viên. */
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

  const activeBranch = useActiveBranchStore((s) => s.activeBranch);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [todayMySchedules, setTodayMySchedules] = useState<ScheduleResponse[]>([]);
  const [shifts, setShifts] = useState<ShiftRowItem[]>([]);
  const [pendingAttendanceCount, setPendingAttendanceCount] = useState<number>(0);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [notification, setNotification] = useState<AttendanceNotificationState | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);

  const weekData = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  /** Lùi bảng chấm công về tuần trước */
  const handlePrevWeek = () => setWeekOffset((prev) => prev - 1);
  /** Chuyển bảng chấm công sang tuần sau */
  const handleNextWeek = () => setWeekOffset((prev) => prev + 1);
  /** Đưa bảng chấm công về tuần hiện tại */
  const handleCurrentWeek = () => setWeekOffset(0);
  /** Áp dụng từ khóa tìm kiếm khi nhấn Enter hoặc bấm Tìm kiếm */
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };
  /** Xóa nhanh từ khóa tìm kiếm */
  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
  };
  /** Đặt lại từ khóa tìm kiếm và tuần hiện tại về mặc định */
  const handleResetFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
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
    if (!appliedSearch.trim()) return records;
    return records.filter((r) => {
      if (isEmployeeRole) {
        return matchesAnyVietnameseSearch(
          [r.shiftName, r.shiftCode, r.dateStr, r.note],
          appliedSearch
        );
      }
      return matchesAnyVietnameseSearch([r.employeeName, r.employeeCode], appliedSearch);
    });
  }, [records, appliedSearch, isEmployeeRole]);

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

  const hasActiveFilters =
    (!isEmployeeRole && Boolean(searchInput.trim() || appliedSearch.trim())) || weekOffset !== 0;
  const isOwnerView = isStoreOwnerOrAdmin || !isEmployeeRole;

  /**
   * Tính toán tọa độ menu thao tác nổi dựa trên vị trí thẻ chấm công vừa bấm
   * (tự đảo hướng mở lên trên khi gần đáy màn hình hoặc hàng cuối, và neo phải với 3 cột cuối tuần).
   */
  const handleCardClick = (
    e: React.MouseEvent<HTMLDivElement>,
    att: AttendanceRecord,
    isMenuOpen: boolean,
    shiftIndex: number,
    isRightAligned: boolean
  ) => {
    e.stopPropagation();
    if (isMenuOpen) {
      closeContextMenu();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedMenuHeight = isOwnerView ? 130 : 230;
    const isLastRow = shifts.length > 1 && shiftIndex === shifts.length - 1;
    const openUpward =
      (isLastRow || window.innerHeight - rect.bottom < estimatedMenuHeight + 16) &&
      rect.top > estimatedMenuHeight;
    setMenuPosition({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: isRightAligned ? undefined : Math.max(8, rect.left),
      right: isRightAligned ? Math.max(8, window.innerWidth - rect.right) : undefined,
    });
    setOpenMenuScheduleId(att.id);
  };

  return (
    <div className="emp-page-container">
      {/* Thanh tiêu đề trang và nhóm nút hành động nhanh (Chấm công Vào ca / Ra ca, Tải lại) */}
      <div className="attl-topbar">
        <div>
          <h2 className="emp-header-title attl-header-title">
            <span>Bảng chấm công</span>
          </h2>
        </div>

        <div className="attl-topbar-actions">
          {!isStoreOwnerOrAdmin && activeCheckedInToday && (
            <button
              type="button"
              className="emp-btn emp-btn-primary attl-request-checkout-btn"
              onClick={handleRequestCheckOut}
              title={`Gửi yêu cầu chấm công ra ca (${activeCheckedInToday.shiftName || 'Ca trực'})`}
            >
              <LogOut size={16} />
              <span>Yêu cầu Ra ca</span>
            </button>
          )}
          {!isStoreOwnerOrAdmin && !activeCheckedInToday && pendingCheckInToday && (
            <button
              type="button"
              className="emp-btn emp-btn-primary attl-request-checkin-btn"
              onClick={handleRequestCheckIn}
              title={`Gửi yêu cầu chấm công vào ca (${pendingCheckInToday.shiftName || 'Ca trực'})`}
            >
              <LogIn size={16} />
              <span>Yêu cầu Vào ca</span>
            </button>
          )}
          <button
            type="button"
            className="emp-btn emp-btn-secondary attl-inline-btn"
            onClick={fetchAttendanceData}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'emp-spin' : ''} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {/* Banner trạng thái đã chấm công vào ca hôm nay -> nút đi thẳng vào màn hình Bán hàng POS */}
      {isEmployeeRole && activeCheckedInToday && (
        <div className="attl-pos-banner">
          <div className="attl-pos-banner-info">
            <ClipboardCheck size={18} color="#059669" />
            <span>
              {`Đã chấm công vào ca hôm nay (${activeCheckedInToday.shiftName || 'Ca trực'}) lúc ${formatAttendanceTime(activeCheckedInToday.checkInTime) || '--:--'}.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/employee/pos')}
            className="attl-pos-banner-btn"
          >
            <Store size={15} />
            <span>Vào màn hình Bán hàng POS</span>
          </button>
        </div>
      )}

      {/* Thanh bộ lọc: ô tìm nhân viên, điều hướng tuần, đặt lại và nút Duyệt chấm công */}
      <div className="emp-header-bar attl-filter-bar">
        <div className="attl-filter-group">
          {!isEmployeeRole && (
            <form onSubmit={handleSearchSubmit} className="emp-search-form">
              <div className="emp-search-box attl-search-box">
                <span className="emp-search-icon">
                  <Search size={16} />
                </span>
                <input
                  type="text"
                  placeholder="Tìm theo mã, tên NV..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className={`attl-search-input ${searchInput ? 'attl-search-input--has-value' : ''}`}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="attl-search-clear-btn"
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

          {/* Bộ điều hướng tuần (< | Tuần hiện tại | >) */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={handlePrevWeek}
              title="Tuần trước"
            >
              &lt;
            </button>
            <span
              className="emp-date-navigator-label attl-week-label"
              onClick={handleCurrentWeek}
              title="Nhấn để về tuần hiện tại"
            >
              {weekData.label}
            </span>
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
            className={`emp-btn emp-btn-secondary attl-current-week-btn ${weekOffset === 0 ? 'attl-current-week-btn--active' : ''}`}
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
            className={`attl-reset-btn ${hasActiveFilters ? 'attl-reset-btn--active' : ''}`}
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="emp-header-actions attl-header-actions">
          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary emp-approval-btn attl-inline-btn"
              onClick={() => setShowApprovalModal(true)}
            >
              <ClipboardCheck size={15} />
              <span>Duyệt chấm công</span>
              {pendingAttendanceCount > 0 && (
                <span className="emp-pending-badge">{pendingAttendanceCount}</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Thông báo lỗi tải dữ liệu (nếu có) kèm nút Thử lại */}
      {errorMessage && (
        <div className="attl-error-banner">
          <div className="attl-error-banner-text">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            className="emp-btn emp-btn-secondary attl-retry-btn"
            onClick={fetchAttendanceData}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Ma trận bảng chấm công theo ca và ngày */}
      <div className="emp-table-container attl-table-container">
        {isLoading ? (
          <div className="attl-state-box">
            <RefreshCw size={28} className="emp-spin attl-state-spinner" />
            <div className="attl-state-loading-text">
              Đang tải dữ liệu điểm danh thực tế từ máy chủ...
            </div>
          </div>
        ) : (shifts.length === 0 && filteredRecords.length === 0) ||
          (Boolean(appliedSearch.trim()) && filteredRecords.length === 0) ? (
          <div className="attl-state-box">
            <Clock size={36} className="attl-state-empty-icon" />
            <div className="attl-state-empty-title">
              {appliedSearch.trim()
                ? 'Không tìm thấy nhân viên phù hợp'
                : 'Không có dữ liệu ca làm việc hoặc chấm công'}
            </div>
            <p className="attl-state-empty-desc">
              {appliedSearch.trim()
                ? `Không có kết quả nào khớp với "${appliedSearch.trim()}".`
                : `Không tìm thấy ca làm việc nào trong tuần này (${weekData.label}). Hãy phân ca trước tại mục "Lịch làm việc".`}
            </p>
            <button
              type="button"
              className="emp-btn emp-btn-secondary attl-state-btn"
              onClick={appliedSearch.trim() ? handleClearSearch : fetchAttendanceData}
            >
              {appliedSearch.trim() ? 'Xóa tìm kiếm' : 'Tải lại trang'}
            </button>
          </div>
        ) : (
          <table className="emp-table attl-table">
            <colgroup>
              <col className="attl-col-shift" />
              {weekData.days.map((d) => (
                <col key={d.key} className="attl-col-day" />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="attl-th-shift">Ca làm việc</th>
                {weekData.days.map((d) => (
                  <th
                    key={d.key}
                    className={`attl-th-day ${d.isToday ? 'attl-th-day--today' : ''}`}
                  >
                    <div>{d.label}</div>
                    <div className="attl-th-day-date">{d.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shifts.map((sh, shiftIndex) => (
                <tr key={sh.id} className="attl-shift-row">
                  <td className="attl-td-shift">
                    <div className="attl-shift-name">{sh.name}</div>
                    <div className="attl-shift-time">
                      {sh.startTime} - {sh.endTime}
                    </div>
                  </td>

                  {weekData.days.map((day, dayIndex) => {
                    const isRightAligned = dayIndex >= 4;
                    const dayRecords = filteredRecords.filter((r) => {
                      const matchDay = r.workDateIso
                        ? r.workDateIso === day.dateIso
                        : r.dayOfWeek === day.key;
                      const matchShift =
                        (r.shiftConfigId &&
                          (r.shiftConfigId === sh.id || sh.ids?.includes(r.shiftConfigId))) ||
                        (r.shiftCode && sh.codes?.includes(r.shiftCode.trim().toLowerCase())) ||
                        (r.shiftCode &&
                          sh.code &&
                          r.shiftCode.trim().toLowerCase() === sh.code.trim().toLowerCase()) ||
                        (r.shiftName &&
                          sh.name &&
                          r.shiftName.trim().toLowerCase() === sh.name.trim().toLowerCase()) ||
                        r.shiftId === sh.id;
                      return matchDay && matchShift;
                    });

                    return (
                      <td
                        key={day.key}
                        className={`attl-td-day ${day.isToday ? 'attl-td-day--today' : ''}`}
                      >
                        <div className="attl-cell-stack">
                          {dayRecords.map((att) => {
                            const isMenuOpen = openMenuScheduleId === att.id;
                            return (
                              <div key={att.id} className="attl-card-wrap">
                                <div
                                  onClick={(e) =>
                                    handleCardClick(e, att, isMenuOpen, shiftIndex, isRightAligned)
                                  }
                                  className="attl-card"
                                  title={
                                    isOwnerView
                                      ? 'Bấm để xem chi tiết hoặc cập nhật chấm công thủ công'
                                      : 'Bấm để xem chi tiết hoặc gửi yêu cầu'
                                  }
                                >
                                  <div className="attl-card-name">
                                    <span>{att.employeeName}</span>
                                    {att.approvalType === 'OVERTIME_SHIFT' && (
                                      <span className="attl-ot-badge">OT</span>
                                    )}
                                  </div>
                                  <div className="attl-card-time">
                                    {att.checkInTime
                                      ? `${att.checkInTime} - ${att.checkOutTime || '...'}`
                                      : att.approvalType === 'PAID_LEAVE'
                                        ? 'Nghỉ phép có lương'
                                        : att.approvalType === 'UNPAID_LEAVE'
                                          ? 'Nghỉ không lương'
                                          : 'Chưa check-in'}
                                  </div>
                                  <div className="attl-card-status">{renderStatusPill(att)}</div>
                                </div>

                                {/* Menu thao tác nổi phân quyền theo Chủ cửa hàng / Nhân viên */}
                                {isMenuOpen && menuPosition && (
                                  <div
                                    className="attl-floating-menu"
                                    style={{
                                      top: menuPosition.top,
                                      bottom: menuPosition.bottom,
                                      left: menuPosition.left,
                                      right: menuPosition.right,
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="attl-menu-header">
                                      <span className="attl-menu-emp-name">
                                        {att.employeeName}
                                      </span>
                                      <span className="attl-menu-time">
                                        {att.checkInTime || sh.startTime}
                                      </span>
                                    </div>

                                    {isOwnerView ? (
                                      <div className="attl-menu-list">
                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => handleOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => handleOpenDetail(att, 'edit')}
                                        >
                                          <Edit3 size={14} color="#2563EB" />
                                          <span>Cập nhật chấm công thủ công</span>
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="attl-menu-list">
                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => handleOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            closeContextMenu();
                                            handleOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckInIncident
                                            );
                                          }}
                                        >
                                          <LogIn size={14} color="#0F766E" />
                                          <span>Yêu cầu Check-in (Vào ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            closeContextMenu();
                                            handleOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckOutIncident
                                            );
                                          }}
                                        >
                                          <LogOut size={14} color="#D97706" />
                                          <span>Yêu cầu Check-out (Ra ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            closeContextMenu();
                                            handleOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.Overtime
                                            );
                                          }}
                                        >
                                          <Clock size={14} color="#2563EB" />
                                          <span>Làm thêm giờ (OT)</span>
                                        </button>

                                        <div className="attl-menu-divider" />

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => handleOpenHistory(att)}
                                        >
                                          <History size={14} color="#64748B" />
                                          <span>Lịch sử các yêu cầu của ca</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {dayRecords.length === 0 && (
                            <div className="attl-empty-cell">-</div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Thanh chú thích 5 trạng thái chấm công */}
      <div className="attl-legend-wrap">
        <div className="attl-legend-bar">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} className="attl-legend-item">
              <span className={`attl-legend-dot attl-legend-dot--${item.modifier}`}>
                <Check size={11} strokeWidth={3} />
              </span>
              <span className="attl-legend-label">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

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
