/**
 * Modal Phân ca làm việc / Cập nhật ca làm việc (`AddScheduleModal`).
 * Quản lý toàn bộ state, đồng bộ danh sách ca mẫu theo chi nhánh, tải chuỗi lịch lặp lại,
 * kiểm tra xung đột ca, điều phối 3 khu vực UI (Chọn ca làm việc, Lặp lại hàng tuần,
 * Áp dụng cho nhân viên khác) và popup xác nhận phạm vi khi hủy ca (`ScheduleScopeConfirmModal`).
 */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, Check, Clock, ChevronDown, Calendar } from 'lucide-react';
import type { Employee, WorkShiftDefinition, Branch, ScheduleAssignment } from '../../../types';
import { shiftConfigApi } from '../../../api/shiftConfigApi';
import {
  scheduleApi,
  isLeaveSchedule,
  isScheduleDeletable,
  type CreateRecurringSchedulePayload,
  type RecurringSeriesResponse,
} from '../../../api/scheduleApi';
import {
  ScheduleScopeConfirmModal,
  type ScheduleScopeType,
  type ScheduleScopeDateRange,
} from '../ScheduleScopeConfirmModal';
import { getVietnamToday, getVietnamTodayIso } from '../../../lib/vietnamTime';
import {
  DAYS,
  DAY_ORDER,
  VALID_DAYS,
  checkScheduleConflicts,
  filterShiftsByBranches,
  getScheduleDayOfWeek,
  getShiftIntervalMinutes,
  mapShiftConfigToDefinition,
  validateRepeatEndDate,
  type ActiveDayItem,
  type DayOfWeekKey,
} from './scheduleConflictUtils';
import '../../../css/components/AddScheduleModal.css';

/** Props đầu vào của modal phân ca / chỉnh sửa ca làm việc `AddScheduleModal`. */
export interface AddScheduleModalProps {
  /** Trạng thái đóng/mở modal. */
  isOpen: boolean;
  /** Callback đóng modal. */
  onClose: () => void;
  /** Danh sách nhân viên có thể được phân ca. */
  employees: Employee[];
  /** Danh sách ca mẫu dự phòng (trong lúc tải hoặc khi API trả về rỗng). */
  shifts?: WorkShiftDefinition[];
  /** Danh sách chi nhánh của hệ thống. */
  branches: Branch[];
  /** ID nhân viên được chọn sẵn khi mở modal tạo mới từ một ô cụ thể. */
  defaultEmployeeId?: string;
  /** Thứ trong tuần được chọn sẵn khi mở modal tạo mới. */
  defaultDayOfWeek?: DayOfWeekKey;
  /** Chuỗi ngày hiển thị mặc định (tùy chọn). */
  defaultDateStr?: string;
  /** Ngày bắt đầu mặc định định dạng ISO `YYYY-MM-DD`. */
  defaultStartDate?: string;
  /** Danh sách 7 ngày của tuần đang xem trên bảng lịch. */
  weekDays?: Array<{
    key: DayOfWeekKey;
    label: string;
    date: string | number;
    dateStr?: string;
    dateIso?: string;
    fullDate?: any;
    isToday?: boolean;
  }>;
  /** Toàn bộ các phân ca hiện có trong tuần để kiểm tra xung đột phía client. */
  weekAssignments?: ScheduleAssignment[];
  /** Bản ghi ca cần chỉnh sửa; nếu `null`/`undefined` thì modal chạy ở chế độ Tạo mới. */
  editingAssignment?: ScheduleAssignment | null;
  /** Callback nhận danh sách ca vừa tạo mới thành công. */
  onSave?: (assignments: ScheduleAssignment[]) => void;
  /** Callback cập nhật ca đơn ở chế độ chỉnh sửa. */
  onUpdate?: (updatedAssignment: ScheduleAssignment) => void;
  /** Callback xóa ca theo phạm vi (`single`, `following`, `all`, `entire`). */
  onDelete?: (
    assignmentId: string,
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => Promise<void> | void;
  /** Callback thông báo thao tác thành công để trang cha tải lại dữ liệu. */
  onSuccess?: (actionType?: 'create' | 'update' | 'delete') => Promise<void> | void;
}

/**
 * Kiểm tra dự phòng xem ca làm việc có lặp lại ở tuần kế tiếp (+7 ngày) hay không
 * khi API `getRecurringSeries` không trả về chuỗi lặp rõ ràng.
 *
 * @param assignment Bản ghi phân ca đang chỉnh sửa.
 * @returns `true` nếu tồn tại cùng ca đó cho cùng nhân viên sau đúng 7 ngày.
 */
async function checkIsRepeatingSchedule(assignment: ScheduleAssignment): Promise<boolean> {
  try {
    // Bước 1: Phân tích ngày gốc của ca từ workDate hoặc dateStr
    let baseDate: Date | null = null;
    if (assignment.workDate) {
      const d = new Date(assignment.workDate);
      if (!isNaN(d.getTime())) baseDate = d;
    }
    if (!baseDate && assignment.dateStr) {
      const parts = assignment.dateStr.split('/');
      if (parts.length >= 2) {
        const dd = parseInt(parts[0], 10);
        const mm = parseInt(parts[1], 10) - 1;
        const yyyy = parts.length >= 3 ? parseInt(parts[2], 10) : getVietnamToday().getFullYear();
        const d = new Date(yyyy, mm, dd);
        if (!isNaN(d.getTime())) baseDate = d;
      }
    }
    if (!baseDate) return false;

    // Bước 2: Tính ngày +7 (tuần kế tiếp) và tra cứu lịch của nhân viên trong đúng ngày đó
    const nextWeekDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 7);
    const dd = String(nextWeekDate.getDate()).padStart(2, '0');
    const mm = String(nextWeekDate.getMonth() + 1).padStart(2, '0');
    const nextWeekDateIso = `${nextWeekDate.getFullYear()}-${mm}-${dd}`;

    const nextWeekSchedules = await scheduleApi.getSchedules({
      employeeId: assignment.employeeId,
      fromDate: nextWeekDateIso,
      toDate: nextWeekDateIso,
      pageSize: 10,
    });

    // Bước 3: Kiểm tra xem có ca nào trùng shiftId hoặc tên ca ở tuần sau hay không
    const targetShiftId = assignment.shiftId;
    const targetShiftName = assignment.shiftName?.toLowerCase().trim();

    return nextWeekSchedules.some(
      (s) =>
        (targetShiftId && s.shiftId === targetShiftId) ||
        (targetShiftName && s.shiftName && s.shiftName.toLowerCase().trim() === targetShiftName)
    );
  } catch (err) {
    console.warn('Lỗi kiểm tra ca tuần sau:', err);
    return false;
  }
}

/**
 * Component modal Phân ca làm việc / Cập nhật ca làm việc.
 * Hỗ trợ phân ca đơn, lặp lại hàng tuần có ngày kết thúc bắt buộc, áp dụng đồng thời cho nhiều nhân viên
 * cùng chi nhánh, đồng bộ chuỗi lặp khi chỉnh sửa và hủy ca theo phạm vi.
 */
export const AddScheduleModal: React.FC<AddScheduleModalProps> = ({
  isOpen,
  onClose,
  employees,
  shifts,
  branches,
  defaultEmployeeId,
  defaultDayOfWeek,
  defaultStartDate,
  weekDays,
  weekAssignments,
  editingAssignment,
  onSave,
  onUpdate,
  onDelete,
  onSuccess,
}) => {
  const isEditMode = !!editingAssignment;

  /** Trạng thái hiển thị và loại hành động cho popup xác nhận phạm vi áp dụng (`ScheduleScopeConfirmModal`). */
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [scopeAction, setScopeAction] = useState<'update' | 'delete'>('delete');

  /** Nhân viên chính được phân ca, trạng thái submit API và thông tin chuỗi lịch lặp lại. */
  const [employeeId, setEmployeeId] = useState(
    editingAssignment?.employeeId || defaultEmployeeId || employees[0]?.id || ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [recurringSeriesInfo, setRecurringSeriesInfo] = useState<RecurringSeriesResponse | null>(null);
  const [isLoadingRecurringSeries, setIsLoadingRecurringSeries] = useState(false);

  /** Bản ghi nhân viên hiện đang được chọn trong form. */
  const currentEmp = useMemo(
    () => employees.find((e) => e.id === employeeId) || employees[0],
    [employees, employeeId]
  );

  /** Tập hợp ID chi nhánh (làm việc + hưởng lương) gắn với nhân viên hiện tại. */
  const currentEmpBranchIds = useMemo(() => {
    const list: string[] = [];
    if (currentEmp?.workingBranchIds && Array.isArray(currentEmp.workingBranchIds)) {
      list.push(...currentEmp.workingBranchIds.filter(Boolean));
    }
    if (currentEmp?.salaryBranchId && !list.includes(currentEmp.salaryBranchId)) {
      list.push(currentEmp.salaryBranchId);
    }
    return list;
  }, [currentEmp]);

  /** Chi nhánh ưu tiên đầu tiên của nhân viên dùng làm mặc định khi gọi API. */
  const currentEmpBranchId = useMemo(() => currentEmpBranchIds[0] || undefined, [currentEmpBranchIds]);

  /** Trạng thái danh sách ca mẫu, ca đang chọn và dropdown tìm kiếm ca (Section 1). */
  const [shiftsData, setShiftsData] = useState<WorkShiftDefinition[]>(shifts || []);
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);
  const [isShiftDropdownOpen, setIsShiftDropdownOpen] = useState(false);
  const [shiftSearchKeyword, setShiftSearchKeyword] = useState('');
  const shiftDropdownRef = useRef<HTMLDivElement>(null);

  /** Danh sách ca mẫu đã lọc theo chi nhánh của nhân viên hiện tại. */
  const activeShifts = useMemo(() => {
    const base = shiftsData.length > 0 ? shiftsData : shifts || [];
    return filterShiftsByBranches(base, currentEmpBranchIds);
  }, [shiftsData, shifts, currentEmpBranchIds]);

  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    editingAssignment?.shiftId || activeShifts[0]?.id || ''
  );
  const [isOvertimeShift, setIsOvertimeShift] = useState<boolean>(false);

  /** Danh sách ca mẫu đã lọc tiếp theo từ khóa tìm kiếm trong dropdown chọn ca. */
  const filteredShifts = useMemo(
    () =>
      activeShifts.filter(
        (s) =>
          s.name.toLowerCase().includes(shiftSearchKeyword.toLowerCase()) ||
          s.startTime.includes(shiftSearchKeyword) ||
          s.endTime.includes(shiftSearchKeyword)
      ),
    [activeShifts, shiftSearchKeyword]
  );

  /** Trạng thái cấu hình lặp lại hàng tuần: cờ bật/tắt, các thứ lặp và ngày kết thúc (Section 2). */
  const [isRepeating, setIsRepeating] = useState(false);
  const [selectedDays, setSelectedDays] = useState<DayOfWeekKey[]>(
    editingAssignment ? [editingAssignment.dayOfWeek] : defaultDayOfWeek ? [defaultDayOfWeek] : ['T3']
  );
  const [endDate, setEndDate] = useState('');
  const endDateInputRef = useRef<HTMLInputElement>(null);

  /** Trạng thái áp dụng ca tương tự cho nhiều nhân viên cùng chi nhánh (Section 3). */
  const [applyToOthers, setApplyToOthers] = useState(false);
  const [otherEmployeeSearch, setOtherEmployeeSearch] = useState('');
  const [selectedOtherEmpIds, setSelectedOtherEmpIds] = useState<string[]>([]);
  const [isOtherEmpDropdownOpen, setIsOtherEmpDropdownOpen] = useState(false);

  /** Đóng dropdown chọn ca khi người dùng click ra ngoài vùng dropdown. */
  useEffect(() => {
    /** Kiểm tra mục tiêu click nằm ngoài vùng dropdown chọn ca để tự động đóng menu. */
    const handleClickOutside = (event: MouseEvent) => {
      if (shiftDropdownRef.current && !shiftDropdownRef.current.contains(event.target as Node)) {
        setIsShiftDropdownOpen(false);
      }
    };
    if (isShiftDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isShiftDropdownOpen]);

  /** Tải danh sách cấu hình ca đang hoạt động từ `ShiftConfigsController` theo chi nhánh của nhân viên hiện tại. */
  useEffect(() => {
    if (!isOpen) return;
    let isSubscribed = true;

    /** Gọi API tải danh sách ca mẫu đang hoạt động theo chi nhánh của nhân viên, có fallback về `shifts`. */
    const fetchShiftConfigs = async () => {
      setIsLoadingShifts(true);
      try {
        const res = await shiftConfigApi.getShiftConfigsPaged({
          isActive: true,
          pageSize: 100,
          branchId: currentEmpBranchId,
          branchIds: currentEmpBranchIds.length > 0 ? currentEmpBranchIds : undefined,
        });
        if (!isSubscribed) return;

        const items = res.items || [];
        if (items.length > 0) {
          setShiftsData(items.map(mapShiftConfigToDefinition));
        } else {
          setShiftsData(filterShiftsByBranches(shifts || [], currentEmpBranchIds));
        }
      } catch (err) {
        console.warn('Lỗi khi fetch ca làm việc từ ShiftConfigsController, dùng shifts dự phòng:', err);
        setShiftsData(filterShiftsByBranches(shifts || [], currentEmpBranchIds));
      } finally {
        if (isSubscribed) setIsLoadingShifts(false);
      }
    };

    fetchShiftConfigs();
    return () => {
      isSubscribed = false;
    };
  }, [isOpen, currentEmp?.id, currentEmpBranchId, currentEmpBranchIds]);

  /** Tự động đối chiếu và gán lại ca hợp lệ khi đổi nhân viên hoặc khi danh sách ca vừa tải xong. */
  useEffect(() => {
    if (activeShifts.length === 0) return;
    if (editingAssignment) {
      const matchedShift = activeShifts.find(
        (s) =>
          s.id === editingAssignment.shiftId ||
          (editingAssignment.shiftName &&
            s.name.toLowerCase().trim() === editingAssignment.shiftName.toLowerCase().trim())
      );
      if (matchedShift && !activeShifts.some((s) => s.id === selectedShiftId)) {
        setSelectedShiftId(matchedShift.id);
      }
    } else if (!activeShifts.some((s) => s.id === selectedShiftId)) {
      setSelectedShiftId(activeShifts[0].id);
    }
  }, [activeShifts, editingAssignment, selectedShiftId]);

  /** Chuẩn hóa danh sách 7 ngày của tuần hiện tại để hiển thị nút chọn thứ và đối chiếu ngày ISO. */
  const activeDaysList: ActiveDayItem[] = useMemo(() => {
    if (weekDays && weekDays.length > 0) {
      return weekDays.map((w) => ({
        key: w.key,
        label: w.label,
        date: w.dateStr || String(w.date),
        dateIso: w.dateIso || '',
      }));
    }
    return DAYS.map((d) => ({ key: d.key, label: d.label, date: d.date, dateIso: '' }));
  }, [weekDays]);

  /** Ngày bắt đầu áp dụng lịch (`YYYY-MM-DD`) tính từ ca đang sửa, props mặc định hoặc ngày neo trên lưới tuần. */
  const calculatedStartDate: string = useMemo(() => {
    if (editingAssignment?.workDate) {
      return editingAssignment.workDate.slice(0, 10);
    }
    if (defaultStartDate) return defaultStartDate;
    const anchorKey = defaultDayOfWeek || selectedDays[0] || 'T2';
    const anchorDayObj = activeDaysList.find((d) => d.key === anchorKey);
    if (anchorDayObj?.dateIso) return anchorDayObj.dateIso;

    const fallbackKey = selectedDays[0];
    const fallbackDayObj = fallbackKey ? activeDaysList.find((d) => d.key === fallbackKey) : undefined;
    if (fallbackDayObj?.dateIso) return fallbackDayObj.dateIso;

    return getVietnamTodayIso();
  }, [editingAssignment, defaultStartDate, defaultDayOfWeek, selectedDays, activeDaysList]);

  /** Khởi tạo lại toàn bộ state form mỗi khi mở modal hoặc thay đổi bản ghi `editingAssignment`. */
  useEffect(() => {
    if (!isOpen) return;

    setSubmitError(null);
    setIsSubmitting(false);
    setEndDate('');
    setRecurringSeriesInfo(null);
    setIsLoadingRecurringSeries(false);
    setIsShiftDropdownOpen(false);
    setShiftSearchKeyword('');
    setIsOtherEmpDropdownOpen(false);
    setIsOvertimeShift(editingAssignment?.approvalType === 'OVERTIME_SHIFT');

    if (editingAssignment) {
      setEmployeeId(editingAssignment.employeeId);
      const matchedShift = activeShifts.find(
        (s) =>
          s.id === editingAssignment.shiftId ||
          (editingAssignment.shiftName &&
            s.name.toLowerCase().trim() === editingAssignment.shiftName.toLowerCase().trim())
      );
      setSelectedShiftId(matchedShift ? matchedShift.id : editingAssignment.shiftId || activeShifts[0]?.id || '');

      setSelectedDays([editingAssignment.dayOfWeek]);
      setIsRepeating(false);
      setApplyToOthers(false);
      setSelectedOtherEmpIds([]);

      let isSubscribed = true;
      const fromDateIso = editingAssignment.workDate
        ? String(editingAssignment.workDate).slice(0, 10)
        : undefined;
      const targetShiftConfigId =
        editingAssignment.shiftId && editingAssignment.shiftId !== 'custom'
          ? editingAssignment.shiftId
          : undefined;

      setIsLoadingRecurringSeries(true);
      scheduleApi
        .getRecurringSeries({
          employeeId: editingAssignment.employeeId,
          shiftConfigId: targetShiftConfigId,
          shiftName: editingAssignment.shiftName,
          fromDate: fromDateIso,
        })
        .then(async (series) => {
          if (!isSubscribed) return;
          if (series) {
            setRecurringSeriesInfo(series);
            if (series.endDate) {
              setEndDate(String(series.endDate).slice(0, 10));
            }
          }

          const seriesDays = (series?.repeatDays || []).filter((d): d is DayOfWeekKey =>
            (VALID_DAYS as readonly string[]).includes(d)
          );

          if (series && (series.isRepeating || series.schedules.length > 1) && seriesDays.length > 0) {
            const mergedDays = Array.from(new Set([...seriesDays, editingAssignment.dayOfWeek]));
            mergedDays.sort((a, b) => (DAY_ORDER[a] || 0) - (DAY_ORDER[b] || 0));
            setIsRepeating(true);
            setSelectedDays(mergedDays);
            return;
          }

          const fallbackRepeat = await checkIsRepeatingSchedule(editingAssignment);
          if (!isSubscribed) return;
          setIsRepeating(fallbackRepeat);
          setSelectedDays([editingAssignment.dayOfWeek]);
        })
        .catch(() => {
          if (!isSubscribed) return;
        })
        .finally(() => {
          if (isSubscribed) setIsLoadingRecurringSeries(false);
        });

      return () => {
        isSubscribed = false;
      };
    } else {
      if (defaultEmployeeId) {
        setEmployeeId(defaultEmployeeId);
      } else if (employees.length > 0) {
        setEmployeeId(employees[0].id);
      }
      setSelectedDays(defaultDayOfWeek ? [defaultDayOfWeek] : ['T2']);
      setIsRepeating(false);
      setSelectedShiftId(activeShifts[0]?.id || '');
      setApplyToOthers(false);
      setSelectedOtherEmpIds([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingAssignment, defaultEmployeeId, defaultDayOfWeek]);

  /** Đối tượng cấu hình ca đang được chọn trong dropdown. */
  const currentSelectedShift = useMemo(
    () => activeShifts.find((s) => s.id === selectedShiftId),
    [activeShifts, selectedShiftId]
  );

  /** Ngày hiển thị định dạng `dd/MM/yyyy` truyền cho modal xác nhận phạm vi xóa ca. */
  const displayDateFormatted = useMemo(() => {
    if (editingAssignment?.workDate) {
      const d = new Date(editingAssignment.workDate);
      if (!isNaN(d.getTime())) {
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        return `${dd}/${mm}/${d.getFullYear()}`;
      }
    }
    if (!editingAssignment?.dateStr) return '16/10/2026';
    const str = editingAssignment.dateStr;
    return str.split('/').length === 3 ? str : `${str}/${getVietnamToday().getFullYear()}`;
  }, [editingAssignment]);

  /** Nhãn thứ và ngày hiển thị ở phần tiêu đề phụ của modal (ví dụ `Thứ 2, 28/09/2026`). */
  const currentDayInfo = useMemo(() => {
    const activeKey = isEditMode
      ? selectedDays[0] || defaultDayOfWeek || 'T2'
      : defaultDayOfWeek || selectedDays[0] || 'T2';
    const dayItem = activeDaysList.find((d) => d.key === activeKey);
    if (dayItem) {
      const datePart =
        dayItem.date.includes('/') && dayItem.date.split('/').length === 3
          ? dayItem.date
          : dayItem.dateIso
            ? dayItem.dateIso.split('-').reverse().join('/')
            : `${dayItem.date}/${getVietnamToday().getFullYear()}`;
      return `${dayItem.label}, ${datePart}`;
    }
    return 'Thứ 2';
  }, [isEditMode, selectedDays, defaultDayOfWeek, activeDaysList]);

  /** Câu tóm tắt các thứ lặp lại hàng tuần cùng mốc ngày bắt đầu. */
  const repeatSummaryText = useMemo(() => {
    const startVn = calculatedStartDate ? calculatedStartDate.split('-').reverse().join('/') : '';
    const fromSuffix = startVn ? ` (từ ${startVn} trở đi)` : '';
    if (selectedDays.length === DAYS.length) {
      return `Lặp lại tất cả các ngày trong tuần${fromSuffix}`;
    }
    const names = DAYS.filter((d) => selectedDays.includes(d.key)).map((d) => d.label);
    return `Lặp lại ${names.join(', ')} hàng tuần${fromSuffix}`;
  }, [selectedDays, calculatedStartDate]);

  /** Danh sách nhân viên ứng viên cùng chi nhánh (loại trừ nhân viên chính và lọc theo từ khóa tìm kiếm). */
  const candidateOtherEmployees = useMemo(() => {
    return (employees || [])
      .filter((e) => e.id !== employeeId)
      .filter((e) => {
        if (currentEmpBranchIds.length === 0) return true;
        return currentEmpBranchIds.some(
          (bId) =>
            e.salaryBranchId === bId || (e.workingBranchIds && e.workingBranchIds.includes(bId))
        );
      })
      .filter(
        (e) =>
          (e.fullName || '').toLowerCase().includes(otherEmployeeSearch.trim().toLowerCase()) ||
          (e.employeeCode || '').toLowerCase().includes(otherEmployeeSearch.trim().toLowerCase())
      );
  }, [employees, employeeId, currentEmpBranchIds, otherEmployeeSearch]);

  /** Tự động loại bỏ nhân viên phụ không còn chung chi nhánh khi người dùng đổi nhân viên chính. */
  useEffect(() => {
    if (currentEmpBranchIds.length === 0 || selectedOtherEmpIds.length === 0) return;
    setSelectedOtherEmpIds((prev) =>
      prev.filter((id) => {
        const emp = employees.find((e) => e.id === id);
        if (!emp) return false;
        return currentEmpBranchIds.some(
          (bId) =>
            emp.salaryBranchId === bId ||
            (emp.workingBranchIds && emp.workingBranchIds.includes(bId))
        );
      })
    );
  }, [currentEmpBranchIds, employees]);

  /** Bật/tắt một thứ trong tuần cho lịch lặp lại (luôn giữ tối thiểu 1 ngày được chọn). */
  const handleToggleDay = (day: DayOfWeekKey) => {
    if (selectedDays.includes(day)) {
      if (selectedDays.length === 1) return;
      setSelectedDays(selectedDays.filter((d) => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  /** Chọn tất cả 7 thứ trong tuần hoặc thu gọn về 1 ngày mặc định. */
  const handleToggleSelectAllDays = () => {
    if (selectedDays.length === DAYS.length) {
      setSelectedDays([defaultDayOfWeek || editingAssignment?.dayOfWeek || 'T2']);
    } else {
      setSelectedDays(DAYS.map((d) => d.key));
    }
  };

  /**
   * Bật/tắt chế độ lặp lại hàng tuần; khi bật sẽ gọi `getRecurringSeries`
   * để tự nạp sẵn các thứ lặp và ngày kết thúc của chuỗi ca hiện có (nếu đã tồn tại).
   */
  const handleToggleRepeating = (checked: boolean) => {
    // Bước 1: Cập nhật cờ lặp lại; nếu tắt thì thu gọn về 1 ngày và xóa ngày kết thúc
    setIsRepeating(checked);
    if (!checked) {
      setSelectedDays([selectedDays[0] || defaultDayOfWeek || 'T2']);
      setEndDate('');
      return;
    }

    // Bước 2: Khi bật lặp lại, gọi API getRecurringSeries để tự nạp sẵn các thứ lặp và ngày kết thúc
    const targetEmpId = currentEmp?.id || employeeId;
    if (!targetEmpId) return;

    const targetShiftCfgId =
      selectedShiftId && selectedShiftId !== 'custom' ? selectedShiftId : undefined;
    const targetShiftName = currentSelectedShift?.name || editingAssignment?.shiftName || undefined;

    setIsLoadingRecurringSeries(true);
    scheduleApi
      .getRecurringSeries({
        employeeId: targetEmpId,
        shiftConfigId: targetShiftCfgId,
        shiftName: targetShiftName,
        fromDate: calculatedStartDate,
      })
      .then((series) => {
        if (!series) return;
        setRecurringSeriesInfo(series);
        if (series.endDate) {
          setEndDate(String(series.endDate).slice(0, 10));
        }
        const seriesDays = (series.repeatDays || []).filter((d): d is DayOfWeekKey =>
          (VALID_DAYS as readonly string[]).includes(d)
        );
        if (seriesDays.length > 0) {
          const baseDay = editingAssignment?.dayOfWeek;
          const merged = baseDay ? Array.from(new Set([...seriesDays, baseDay])) : seriesDays;
          merged.sort((a, b) => (DAY_ORDER[a] || 0) - (DAY_ORDER[b] || 0));
          setSelectedDays(merged);
        }
      })
      .catch(() => { })
      .finally(() => setIsLoadingRecurringSeries(false));
  };

  /** Bật/tắt chọn một nhân viên khác trong danh sách áp dụng ca tương tự. */
  const handleToggleOtherEmp = (empId: string) => {
    setSelectedOtherEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  /** Gỡ một nhân viên khỏi danh sách thẻ chip áp dụng ca tương tự. */
  const handleRemoveOtherEmp = (empId: string) => {
    setSelectedOtherEmpIds((prev) => prev.filter((id) => id !== empId));
  };

  /**
   * Nhánh 1 — Submit cập nhật ca làm việc: kiểm tra ngày kết thúc & xung đột ca,
   * sau đó đồng bộ chuỗi lặp (`syncRecurringSchedule`) hoặc cập nhật ca đơn (`onUpdate`).
   */
  const submitEditSchedule = async (
    currentShift: WorkShiftDefinition,
    branchNameFinal: string
  ) => {
    if (!currentEmp || !editingAssignment) return;

    // Bước 1: Kiểm tra ngày kết thúc bắt buộc nếu đang bật chế độ lặp lại hàng tuần
    const endDateErr = validateRepeatEndDate(isRepeating, endDate, calculatedStartDate);
    if (endDateErr) {
      setSubmitError(endDateErr);
      return;
    }

    // Bước 2: Chuẩn hóa khung giờ ca và kiểm tra xung đột với các ca hiện có trong tuần
    const shiftName = currentShift.name;
    const rawStartTime = currentShift.startTime || '08:00';
    const rawEndTime = currentShift.endTime || '17:00';
    const shiftTime = `${rawStartTime} - ${rawEndTime}`;
    const [newStartMin, newEndMin] = getShiftIntervalMinutes(rawStartTime, rawEndTime);
    const newShiftHours =
      currentShift.totalHours || Math.round(((newEndMin - newStartMin) / 60) * 100) / 100;

    const activeDay = selectedDays[0] || editingAssignment.dayOfWeek;
    const dayObj = activeDaysList.find((item) => item.key === activeDay);
    const daysToCheckEdit = isRepeating
      ? selectedDays.length > 0
        ? selectedDays
        : [activeDay]
      : [activeDay];

    const conflictErr = checkScheduleConflicts({
      mode: 'edit',
      targetEmpIds: [currentEmp.id],
      employees,
      fallbackEmp: currentEmp,
      daysToCheck: daysToCheckEdit,
      activeDaysList,
      weekAssignments: weekAssignments || [],
      activeShifts,
      shiftIdFinal: currentShift.id,
      shiftName,
      shiftTime,
      rawStartTime,
      rawEndTime,
      newShiftHours,
      isRepeating,
      calculatedStartDate,
      editingAssignment,
    });
    if (conflictErr) {
      setSubmitError(conflictErr);
      return;
    }

    // Bước 3: Đóng gói bản ghi cập nhật và gọi syncRecurringSchedule (nếu lặp) hoặc onUpdate (ca đơn)
    const updatedItem: ScheduleAssignment = {
      ...editingAssignment,
      employeeId: currentEmp.id,
      employeeName: currentEmp.fullName,
      employeeCode: currentEmp.employeeCode,
      shiftId: currentShift.id,
      shiftName,
      shiftTime,
      shiftColor: currentShift.color || '#0F766E',
      dayOfWeek: activeDay,
      dateStr: dayObj?.date || editingAssignment.dateStr,
      branchId: currentEmpBranchId,
      branchName: branchNameFinal,
    };

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      if (isRepeating) {
        const daysToSync = selectedDays.length > 0 ? selectedDays : [updatedItem.dayOfWeek];
        const formattedStart = rawStartTime.length === 5 ? `${rawStartTime}:00` : rawStartTime;
        const formattedEnd = rawEndTime.length === 5 ? `${rawEndTime}:00` : rawEndTime;

        await scheduleApi.syncRecurringSchedule({
          employeeId: currentEmp.id,
          branchId: currentEmpBranchId || branches[0]?.id || '',
          startDate: calculatedStartDate,
          hasEndDate: true,
          endDate,
          repeatDays: daysToSync,
          sourceScheduleId: editingAssignment.id,
          originalShiftConfigId:
            editingAssignment.shiftId && editingAssignment.shiftId !== 'custom'
              ? editingAssignment.shiftId
              : null,
          originalShiftName: editingAssignment.shiftName,
          shiftConfigId: currentShift.id ?? null,
          shiftCode: currentSelectedShift?.code,
          shiftName,
          plannedStartTime: formattedStart,
          plannedEndTime: formattedEnd,
          durationHours: newShiftHours,
          isCheckInNextDay: rawEndTime <= rawStartTime,
        });
      } else if (onUpdate) {
        await onUpdate(updatedItem);
      } else if (onSave) {
        onSave([updatedItem]);
      }

      if (onSuccess) {
        await onSuccess('update');
      }
      onClose();
    } catch (err: any) {
      console.error('Lỗi khi cập nhật ca làm việc:', err);
      setSubmitError(err?.response?.data?.message || err?.message || 'Cập nhật ca làm việc thất bại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Nhánh 2 — Submit tạo mới ca làm việc (ca đơn, nhiều nhân viên cùng lúc hoặc lặp hàng tuần):
   * kiểm tra ngày kết thúc & xung đột khung giờ rồi gọi `createRecurringSchedule`.
   */
  const submitCreateSchedule = async (currentShift: WorkShiftDefinition) => {
    if (!currentEmp) return;

    // Bước 1: Kiểm tra ngày kết thúc bắt buộc khi bật chế độ lặp lại hàng tuần
    const endDateErr = validateRepeatEndDate(isRepeating, endDate, calculatedStartDate);
    if (endDateErr) {
      setSubmitError(endDateErr);
      return;
    }

    // Bước 2: Gom danh sách nhân viên đích (nhân viên chính + các nhân viên áp dụng cùng)
    const targetEmpIds = [currentEmp.id];
    if (applyToOthers && selectedOtherEmpIds.length > 0) {
      targetEmpIds.push(...selectedOtherEmpIds);
    }

    // Bước 3: Chuẩn hóa khung giờ và kiểm tra xung đột ca cho toàn bộ nhân viên đích
    const shiftName = currentShift.name;
    const rawStartTime = currentShift.startTime || '08:00';
    const rawEndTime = currentShift.endTime || '17:00';
    const shiftTime = `${rawStartTime} - ${rawEndTime}`;
    const [newStartMin, newEndMin] = getShiftIntervalMinutes(rawStartTime, rawEndTime);
    const newShiftHours =
      currentShift.totalHours || Math.round(((newEndMin - newStartMin) / 60) * 100) / 100;

    const isSingleShift = !isRepeating;
    const targetRepeatDays = isSingleShift
      ? [selectedDays[0] || defaultDayOfWeek || 'T2']
      : selectedDays;

    const conflictErr = checkScheduleConflicts({
      mode: 'create',
      targetEmpIds,
      employees,
      fallbackEmp: currentEmp,
      daysToCheck: targetRepeatDays,
      activeDaysList,
      weekAssignments: weekAssignments || [],
      activeShifts,
      shiftIdFinal: currentShift.id,
      shiftName,
      shiftTime,
      rawStartTime,
      rawEndTime,
      newShiftHours,
      isRepeating,
      calculatedStartDate,
    });
    if (conflictErr) {
      setSubmitError(conflictErr);
      return;
    }

    // Bước 4: Đóng gói payload tạo lịch và gọi API createRecurringSchedule
    const targetBranchId = currentEmpBranchId || branches[0]?.id || '';
    if (!targetBranchId) {
      setSubmitError('Chi nhánh không được để trống.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const payload: CreateRecurringSchedulePayload = {
        employeeId: currentEmp.id,
        branchId: targetBranchId,
        startDate: calculatedStartDate,
        hasEndDate: true,
        endDate: isSingleShift ? calculatedStartDate : endDate,
        repeatDays: targetRepeatDays,
        additionalEmployeeIds: applyToOthers && selectedOtherEmpIds.length > 0 ? selectedOtherEmpIds : [],
        shiftConfigId: currentShift.id,
        shiftCode: currentShift.code,
        shiftName,
        plannedStartTime: rawStartTime.length === 5 ? `${rawStartTime}:00` : rawStartTime,
        plannedEndTime: rawEndTime.length === 5 ? `${rawEndTime}:00` : rawEndTime,
        durationHours: currentShift.totalHours,
        isCheckInNextDay: rawEndTime <= rawStartTime,
        isOvertimeShift,
      };

      const resultAssignments = await scheduleApi.createRecurringSchedule(payload);

      if (onSuccess) {
        await onSuccess();
      }
      if (onSave) {
        onSave(resultAssignments);
      }
      onClose();
    } catch (err: any) {
      console.error('Lỗi khởi tạo ca làm việc:', err);
      setSubmitError(
        err?.response?.data?.message ||
        err?.message ||
        'Không thể khởi tạo ca làm việc. Vui lòng kiểm tra lại thời gian ca.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Kiểm tra ngày bắt đầu làm việc của nhân viên & ca được chọn, rồi điều phối sang nhánh Sửa hoặc Tạo mới. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEmp) return;

    // Bước 1: Chặn phân ca vào ngày trước ngày bắt đầu làm việc của nhân viên
    if (currentEmp.startDate) {
      const empStartStr = currentEmp.startDate.slice(0, 10);
      if (calculatedStartDate && calculatedStartDate < empStartStr) {
        setSubmitError(
          `Không thể phân ca cho nhân viên "${currentEmp.fullName}" vào ngày ${calculatedStartDate} trước ngày bắt đầu làm việc (${empStartStr}).`
        );
        return;
      }
    }

    // Bước 2: Xác nhận ca mẫu đang chọn và chi nhánh hiển thị cuối cùng
    const currentShift = currentSelectedShift || activeShifts.find((s) => s.id === selectedShiftId);
    if (!currentShift) {
      setSubmitError('Vui lòng chọn một ca làm việc.');
      return;
    }

    const branchNameFinal =
      currentEmp?.workingBranchNames?.[0] ||
      currentEmp?.salaryBranchName ||
      branches.find((b) => b.id === currentEmpBranchId)?.name ||
      branches[0]?.name ||
      'Chi nhánh trung tâm';

    // Bước 3: Điều phối sang nhánh Cập nhật hoặc Tạo mới tùy chế độ modal
    if (isEditMode && editingAssignment) {
      await submitEditSchedule(currentShift, branchNameFinal);
    } else {
      await submitCreateSchedule(currentShift);
    }
  };

  /** Thực thi xóa ca theo phạm vi (`single`, `following`, `all`, `entire`) khi xác nhận từ `ScheduleScopeConfirmModal`. */
  const handleConfirmScopedDelete = async (
    scope: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => {
    if (!editingAssignment) {
      setShowScopeModal(false);
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      // Bước 1: Ưu tiên ủy quyền xử lý xóa cho callback onDelete của trang cha nếu có
      if (onDelete) {
        await onDelete(editingAssignment.id, scope, dateRange);
      } else {
        // Bước 2: Tự thực thi xóa trực tiếp theo phạm vi ('entire' hoặc 'single'/'following'/'all')
        if (scope === 'entire') {
          const rawList = await scheduleApi.getRawSchedules({
            employeeId: editingAssignment.employeeId,
            pageSize: 1000,
          });
          const deletable = rawList.filter((s) => isScheduleDeletable(s));
          if (deletable.length > 0) {
            await Promise.allSettled(deletable.map((s) => scheduleApi.deleteSchedule(s.id)));
          }
        } else {
          if (isScheduleDeletable(editingAssignment)) {
            await scheduleApi.deleteSchedule(editingAssignment.id);
          }

          if ((scope === 'following' || scope === 'all') && dateRange?.fromDate && dateRange?.toDate) {
            const daysToDelete = isRepeating
              ? selectedDays
              : [selectedDays[0] || editingAssignment.dayOfWeek];
            const targetShiftNameLower = (editingAssignment.shiftName || '').toLowerCase().trim();

            const schedulesInRange = await scheduleApi.getSchedules({
              employeeId: editingAssignment.employeeId,
              fromDate: dateRange.fromDate,
              toDate: dateRange.toDate,
              pageSize: 1000,
            });

            const matchingOther = schedulesInRange.filter((s) => {
              if (s.id === editingAssignment.id) return false;
              if (!isScheduleDeletable(s)) return false;
              const dow = getScheduleDayOfWeek(s);
              const matchesDow = !daysToDelete.length || daysToDelete.includes(dow);
              const matchesShift =
                !targetShiftNameLower ||
                (s.shiftName && s.shiftName.toLowerCase().trim() === targetShiftNameLower) ||
                s.shiftId === editingAssignment.shiftId;
              return matchesDow && matchesShift;
            });

            if (matchingOther.length > 0) {
              await Promise.allSettled(matchingOther.map((s) => scheduleApi.deleteSchedule(s.id)));
            }
          }
        }

        if (onSuccess) {
          await onSuccess('delete');
        }
      }

      // Bước 3: Đóng popup phạm vi và modal chỉnh sửa sau khi hoàn tất
      setShowScopeModal(false);
      onClose();
    } catch (err: any) {
      console.error('Lỗi khi xóa ca theo phạm vi:', err);
      setSubmitError(err?.response?.data?.message || err?.message || 'Xóa ca làm việc thất bại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card asm-card">
        {/* Header Modal: tiêu đề, bộ chọn nhân viên (chế độ tạo mới) và ngày áp dụng */}
        <div className="asm-header">
          <div>
            <div className="asm-title-row">
              <h3 className="asm-title">
                {isEditMode ? 'Cập nhật ca làm việc' : 'Phân ca làm việc'}
              </h3>
              {isEditMode && <span className="asm-edit-badge">Chỉnh sửa</span>}
            </div>
            <div className="asm-subtitle">
              {!isEditMode ? (
                <select
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setSubmitError(null);
                  }}
                  className="asm-emp-select"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="asm-emp-name">{currentEmp?.fullName}</span>
              )}
              <span className="asm-subtitle-sep">|</span>
              <span>{currentDayInfo}</span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn asm-close-btn"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="emp-modal-body asm-body">
            {/* Section 1: Chọn ca làm việc có ô tìm kiếm nhanh và hiển thị chi nhánh + tổng giờ */}
            <div>
              <div className="asm-section-label asm-section-label--spaced">
                Chọn ca làm việc
              </div>

              <div ref={shiftDropdownRef} className="asm-dropdown-anchor">
                <div
                  onClick={() => setIsShiftDropdownOpen((prev) => !prev)}
                  className={
                    isShiftDropdownOpen
                      ? 'asm-shift-trigger asm-shift-trigger--open'
                      : 'asm-shift-trigger'
                  }
                >
                  <div className="asm-shift-trigger-content">
                    <Clock size={16} color="#64748B" className="asm-icon-shrink-0" />
                    {currentSelectedShift ? (
                      <div className="asm-shift-selected">
                        <span className="asm-shift-selected-name">
                          {currentSelectedShift.name}
                        </span>
                        <span className="asm-shift-selected-time">
                          ({currentSelectedShift.startTime} - {currentSelectedShift.endTime})
                        </span>
                      </div>
                    ) : (
                      <span className="asm-shift-placeholder">Chọn ca làm việc...</span>
                    )}
                  </div>

                  <ChevronDown
                    size={16}
                    className={isShiftDropdownOpen ? 'asm-chevron asm-chevron--open' : 'asm-chevron'}
                  />
                </div>

                {isShiftDropdownOpen && (
                  <div className="asm-shift-menu">
                    {/* Thanh tìm kiếm ca mẫu */}
                    <div className="asm-shift-search-wrap">
                      <div className="asm-shift-search-box">
                        <Search size={14} color="#94A3B8" />
                        <input
                          type="text"
                          value={shiftSearchKeyword}
                          onChange={(e) => setShiftSearchKeyword(e.target.value)}
                          placeholder="Tìm kiếm ca làm việc..."
                          className="asm-shift-search-input"
                          autoFocus
                        />
                        {shiftSearchKeyword && (
                          <button
                            type="button"
                            onClick={() => setShiftSearchKeyword('')}
                            className="asm-search-clear-btn"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Trạng thái đồng bộ & số lượng ca tìm thấy */}
                    <div className="asm-shift-status-bar">
                      <span>Tìm thấy {filteredShifts.length} ca làm việc</span>
                      {isLoadingShifts && (
                        <span className="asm-shift-sync-label">
                          Đang đồng bộ ShiftConfig...
                        </span>
                      )}
                    </div>

                    {/* Danh sách tùy chọn ca mẫu */}
                    <div className="asm-shift-list">
                      {isLoadingShifts && filteredShifts.length === 0 && (
                        <div className="asm-shift-loading">
                          Đang tải danh sách ca từ ShiftConfig...
                        </div>
                      )}

                      {filteredShifts.map((sh) => {
                        const isSelected = selectedShiftId === sh.id;
                        return (
                          <div
                            key={sh.id}
                            onClick={() => {
                              setSelectedShiftId(sh.id);
                              setIsShiftDropdownOpen(false);
                            }}
                            className={
                              isSelected
                                ? 'asm-shift-option asm-shift-option--selected'
                                : 'asm-shift-option'
                            }
                          >
                            <div>
                              <div
                                className={
                                  isSelected
                                    ? 'asm-shift-option-title asm-shift-option-title--selected'
                                    : 'asm-shift-option-title'
                                }
                              >
                                <span>{sh.name}</span>
                                {sh.branchNames && sh.branchNames.length > 1 ? (
                                  <span className="asm-branch-pill">
                                    {sh.branchNames.length} chi nhánh
                                  </span>
                                ) : sh.branchNames?.[0] || sh.branchName ? (
                                  <span className="asm-branch-pill">
                                    {sh.branchNames?.[0] || sh.branchName}
                                  </span>
                                ) : null}
                              </div>
                              <div className="asm-shift-option-time">
                                {sh.startTime} - {sh.endTime} ({sh.totalHours}h)
                              </div>
                            </div>

                            {isSelected && <Check size={16} color="#0F766E" />}
                          </div>
                        );
                      })}

                      {!filteredShifts.length && (
                        <div className="asm-shift-empty">
                          Không tìm thấy ca làm việc nào phù hợp
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Lặp lại hàng tuần — công tắc bật/tắt, tóm tắt chuỗi lặp, chọn thứ & ngày kết thúc */}
            <div className="asm-section-divider">
              <div className="asm-section-header">
                <div className="asm-section-label">Lặp lại hàng tuần</div>
                <label className="asm-switch">
                  <input
                    type="checkbox"
                    checked={isRepeating}
                    onChange={(e) => handleToggleRepeating(e.target.checked)}
                    className="asm-switch-input"
                  />
                  <span
                    className={
                      isRepeating
                        ? 'asm-switch-track asm-switch-track--on'
                        : 'asm-switch-track'
                    }
                  />
                  <span
                    className={
                      isRepeating
                        ? 'asm-switch-thumb asm-switch-thumb--on'
                        : 'asm-switch-thumb'
                    }
                  />
                </label>
              </div>

              <div
                className={
                  isRepeating ? 'asm-repeat-hint' : 'asm-repeat-hint asm-repeat-hint--single'
                }
              >
                {isRepeating
                  ? isEditMode
                    ? 'Lịch làm việc sẽ được cập nhật lặp lại vào các ngày được chọn từ tuần này trở đi'
                    : 'Lịch làm việc sẽ được tự động lặp lại vào các ngày trong tuần'
                  : isEditMode
                    ? '✓ Chỉ cập nhật duy nhất ca làm việc này (không ảnh hưởng các tuần sau)'
                    : '✓ Chế độ chỉ tạo 1 ca duy nhất vào ngày được chọn'}
              </div>

              {isRepeating && (
                <div className="asm-repeat-body">
                  {(isLoadingRecurringSeries ||
                    (recurringSeriesInfo && recurringSeriesInfo.schedules.length > 0)) && (
                      <div
                        data-testid="recurring-series-summary"
                        className="asm-series-summary"
                      >
                        {isLoadingRecurringSeries ? (
                          <span>Đang tải danh sách ca lặp lại hàng tuần...</span>
                        ) : (
                          <div>
                            <span className="asm-series-count">
                              Đang lặp {recurringSeriesInfo!.schedules.length} ca
                            </span>
                            {recurringSeriesInfo!.repeatDays.length > 0 && (
                              <span> ({recurringSeriesInfo!.repeatDays.join(', ')})</span>
                            )}
                            {recurringSeriesInfo!.plannedStartTime && recurringSeriesInfo!.plannedEndTime && (
                              <span>
                                {' '}• {String(recurringSeriesInfo!.plannedStartTime).slice(0, 5)} -{' '}
                                {String(recurringSeriesInfo!.plannedEndTime).slice(0, 5)}
                              </span>
                            )}
                            {recurringSeriesInfo!.startDate && recurringSeriesInfo!.endDate && (
                              <span>
                                {' '}• Từ{' '}
                                {String(recurringSeriesInfo!.startDate).slice(0, 10).split('-').reverse().join('/')} đến{' '}
                                {String(recurringSeriesInfo!.endDate).slice(0, 10).split('-').reverse().join('/')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Danh sách nút chọn thứ trong tuần */}
                  <div className="asm-days-row">
                    {activeDaysList.map((d) => {
                      const isSelected = selectedDays.includes(d.key);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() => handleToggleDay(d.key)}
                          className={
                            isSelected ? 'asm-day-btn asm-day-btn--selected' : 'asm-day-btn'
                          }
                        >
                          {d.label}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleToggleSelectAllDays}
                      className="asm-select-all-btn"
                    >
                      {selectedDays.length === activeDaysList.length ? 'Bỏ chọn' : 'Chọn tất cả'}
                    </button>
                  </div>

                  <div className="asm-repeat-summary-text">
                    {repeatSummaryText}
                  </div>

                  {/* Ngày kết thúc bắt buộc cho chuỗi lặp */}
                  <div className="asm-end-date-box">
                    <div className="asm-end-date-row">
                      <label
                        htmlFor="recurring-end-date-input"
                        className="asm-end-date-label"
                      >
                        Ngày kết thúc <span className="asm-required-mark">*</span>
                      </label>

                      <div className="asm-end-date-controls">
                        <span className="asm-end-date-prefix">Đến ngày:</span>
                        <div className="asm-end-date-input-wrap">
                          <input
                            ref={endDateInputRef}
                            id="recurring-end-date-input"
                            type="date"
                            value={endDate}
                            min={calculatedStartDate}
                            onClick={() => {
                              try {
                                endDateInputRef.current?.showPicker?.();
                              } catch {
                                // Trình duyệt không hỗ trợ showPicker
                              }
                            }}
                            onChange={(e) => {
                              setEndDate(e.target.value);
                              setSubmitError(null);
                            }}
                            className="emp-form-input asm-end-date-input"
                            required
                          />
                          <button
                            type="button"
                            className="asm-end-date-picker-btn"
                            aria-label="Mở lịch chọn ngày"
                            onClick={() => {
                              endDateInputRef.current?.focus();
                              try {
                                endDateInputRef.current?.showPicker?.();
                              } catch {
                                // Trình duyệt không hỗ trợ showPicker
                              }
                            }}
                          >
                            <Calendar size={15} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="asm-end-date-note">
                      {endDate ? (
                        <div className="asm-end-date-status asm-end-date-status--valid">
                          <span className="asm-status-dot asm-status-dot--valid" />
                          Hệ thống sẽ tạo lịch đến ngày <strong>{endDate.split('-').reverse().join('/')}</strong>.
                        </div>
                      ) : (
                        <div className="asm-end-date-status asm-end-date-status--warn">
                          <span className="asm-status-dot asm-status-dot--warn" />
                          Vui lòng chọn ngày kết thúc (từ ngày {calculatedStartDate.split('-').reverse().join('/')} trở đi).
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Thêm lịch tương tự cho nhân viên khác cùng chi nhánh (chỉ ở chế độ tạo mới) */}
            {!isEditMode && (
              <div className="asm-section-divider">
                <div className="asm-section-header">
                  <div className="asm-section-label">
                    Thêm lịch tương tự cho nhân viên khác
                  </div>
                  <label className="asm-switch">
                    <input
                      type="checkbox"
                      checked={applyToOthers}
                      onChange={(e) => setApplyToOthers(e.target.checked)}
                      className="asm-switch-input"
                    />
                    <span
                      className={
                        applyToOthers
                          ? 'asm-switch-track asm-switch-track--on'
                          : 'asm-switch-track'
                      }
                    />
                    <span
                      className={
                        applyToOthers
                          ? 'asm-switch-thumb asm-switch-thumb--on'
                          : 'asm-switch-thumb'
                      }
                    />
                  </label>
                </div>

                <div className="asm-other-emp-hint">
                  {currentEmp?.workingBranchNames?.[0] || currentEmp?.salaryBranchName ? (
                    <span>
                      Chỉ áp dụng cho các nhân viên cùng chi nhánh (
                      <strong className="asm-branch-highlight">
                        {currentEmp?.workingBranchNames?.[0] || currentEmp?.salaryBranchName}
                      </strong>
                      )
                    </span>
                  ) : (
                    'Lịch làm việc sẽ được áp dụng cho các nhân viên cùng chi nhánh'
                  )}
                </div>

                {applyToOthers && (
                  <div className="asm-other-emp-body">
                    <div className="asm-other-emp-search-box">
                      <Search size={15} color="#94A3B8" />
                      <input
                        type="text"
                        placeholder="Tìm kiếm nhân viên cùng chi nhánh..."
                        value={otherEmployeeSearch}
                        onChange={(e) => {
                          setOtherEmployeeSearch(e.target.value);
                          setIsOtherEmpDropdownOpen(true);
                        }}
                        onFocus={() => setIsOtherEmpDropdownOpen(true)}
                        className="asm-other-emp-search-input"
                      />
                    </div>

                    {/* Danh sách chip nhân viên phụ đã chọn */}
                    {selectedOtherEmpIds.length > 0 && (
                      <div className="asm-chip-list">
                        {selectedOtherEmpIds.map((id) => {
                          const emp = employees.find((e) => e.id === id);
                          if (!emp) return null;
                          return (
                            <span key={id} className="asm-emp-chip">
                              <span>{emp.fullName}</span>
                              <span
                                onClick={() => handleRemoveOtherEmp(id)}
                                className="asm-emp-chip-remove"
                                title="Bỏ chọn"
                              >
                                <X size={12} />
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Dropdown danh sách nhân viên ứng viên cùng chi nhánh */}
                    {isOtherEmpDropdownOpen && (
                      <div className="asm-other-emp-menu">
                        {candidateOtherEmployees.length ? (
                          candidateOtherEmployees.map((e) => {
                            const isChecked = selectedOtherEmpIds.includes(e.id);
                            return (
                              <div
                                key={e.id}
                                onClick={() => handleToggleOtherEmp(e.id)}
                                className={
                                  isChecked
                                    ? 'asm-other-emp-option asm-other-emp-option--checked'
                                    : 'asm-other-emp-option'
                                }
                              >
                                <div
                                  className={
                                    isChecked
                                      ? 'asm-other-emp-option-text asm-other-emp-option-text--checked'
                                      : 'asm-other-emp-option-text'
                                  }
                                >
                                  <span className="asm-other-emp-option-name">{e.fullName}</span>{' '}
                                  <span className="asm-other-emp-option-code">({e.employeeCode})</span>
                                </div>
                                {isChecked && <Check size={14} color="#0F766E" />}
                              </div>
                            );
                          })
                        ) : (
                          <div className="asm-other-emp-empty">
                            Không tìm thấy nhân viên cùng chi nhánh nào phù hợp
                          </div>
                        )}
                        <div className="asm-other-emp-footer">
                          <button
                            type="button"
                            onClick={() => setIsOtherEmpDropdownOpen(false)}
                            className="asm-other-emp-close-btn"
                          >
                            Đóng
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tùy chọn đánh dấu Ca làm thêm giờ (OT nguyên ca) */}
            {!isEditMode && (
              <div className="asm-section-divider">
                <div className="asm-section-header">
                  <div>
                    <div className="asm-section-label">Ca làm thêm giờ (OT)</div>
                    <div className="asm-repeat-hint asm-repeat-hint--single">
                      Toàn bộ giờ làm thực tế của ca này sẽ tính theo hệ số OT
                    </div>
                  </div>
                  <label className="asm-switch">
                    <input
                      type="checkbox"
                      aria-label="Ca làm thêm giờ (OT)"
                      checked={isOvertimeShift}
                      onChange={(e) => setIsOvertimeShift(e.target.checked)}
                      className="asm-switch-input"
                    />
                    <span
                      className={
                        isOvertimeShift
                          ? 'asm-switch-track asm-switch-track--on'
                          : 'asm-switch-track'
                      }
                    />
                    <span
                      className={
                        isOvertimeShift
                          ? 'asm-switch-thumb asm-switch-thumb--on'
                          : 'asm-switch-thumb'
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Banner hiển thị lỗi kiểm tra dữ liệu hoặc lỗi trả về từ API */}
            {submitError && (
              <div className="asm-error-banner">
                <span>{submitError}</span>
                <button
                  type="button"
                  onClick={() => setSubmitError(null)}
                  className="asm-error-dismiss-btn"
                >
                  &times;
                </button>
              </div>
            )}
          </div>

          {/* Footer Modal: nút Hủy ca này (chế độ sửa), Bỏ qua và Lưu / Cập nhật */}
          <div
            className={
              isEditMode && onDelete
                ? 'emp-modal-footer asm-footer asm-footer--split'
                : 'emp-modal-footer asm-footer'
            }
          >
            {isEditMode && onDelete && (!editingAssignment || !isLeaveSchedule(editingAssignment)) && (
              <button
                type="button"
                className="emp-btn asm-delete-btn"
                onClick={() => {
                  if (editingAssignment) {
                    setScopeAction('delete');
                    setShowScopeModal(true);
                  }
                }}
              >
                Hủy ca này
              </button>
            )}

            <div className="asm-footer-actions">
              <button
                type="button"
                className="emp-btn emp-btn-secondary asm-cancel-btn"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Bỏ qua
              </button>
              <button
                type="submit"
                className={
                  isSubmitting
                    ? 'emp-btn emp-btn-primary asm-submit-btn asm-submit-btn--submitting'
                    : 'emp-btn emp-btn-primary asm-submit-btn'
                }
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang lưu...' : isEditMode ? 'Cập nhật' : 'Lưu'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Popup xác nhận phạm vi áp dụng khi xóa ca (1 ngày, từ ngày này trở đi, toàn bộ chuỗi, toàn bộ lịch) */}
      <ScheduleScopeConfirmModal
        isOpen={showScopeModal}
        onClose={() => setShowScopeModal(false)}
        actionType={scopeAction}
        employeeId={currentEmp?.id || editingAssignment?.employeeId}
        branchId={currentEmpBranchId || editingAssignment?.branchId}
        shiftId={editingAssignment?.shiftId}
        shiftName={editingAssignment?.shiftName}
        dayOfWeek={editingAssignment?.dayOfWeek}
        dateStr={displayDateFormatted}
        startDateStr={displayDateFormatted}
        selectedDays={
          isRepeating ? selectedDays : [selectedDays[0] || editingAssignment?.dayOfWeek || 'T2']
        }
        onConfirm={handleConfirmScopedDelete}
      />
    </div>
  );
};
