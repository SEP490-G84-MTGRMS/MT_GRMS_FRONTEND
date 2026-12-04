/**
 * Custom hook quản lý toàn bộ state và luồng xử lý của `AddScheduleModal`:
 * tải danh sách ca mẫu theo chi nhánh nhân viên, tải chuỗi lịch lặp lại (`getRecurringSeries`),
 * kiểm tra xung đột ca, submit Tạo mới / Cập nhật và Xóa ca theo phạm vi.
 */
import { useState, useEffect, useMemo } from 'react';
import type { Employee, WorkShiftDefinition, Branch, ScheduleAssignment } from '../../../types';
import { shiftConfigApi } from '../../../api/shiftConfigApi';
import {
  scheduleApi,
  isScheduleDeletable,
  type CreateRecurringSchedulePayload,
  type RecurringSeriesResponse,
} from '../../../api/scheduleApi';
import type { ScheduleScopeType, ScheduleScopeDateRange } from '../ScheduleScopeConfirmModal';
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

export interface AddScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  shifts?: WorkShiftDefinition[];
  branches: Branch[];
  defaultEmployeeId?: string;
  defaultDayOfWeek?: DayOfWeekKey;
  defaultDateStr?: string;
  defaultStartDate?: string;
  weekDays?: Array<{
    key: DayOfWeekKey;
    label: string;
    date: string | number;
    dateStr?: string;
    dateIso?: string;
    fullDate?: any;
    isToday?: boolean;
  }>;
  weekAssignments?: ScheduleAssignment[];
  editingAssignment?: ScheduleAssignment | null;
  onSave?: (assignments: ScheduleAssignment[]) => void;
  onUpdate?: (updatedAssignment: ScheduleAssignment) => void;
  onDelete?: (
    assignmentId: string,
    scope?: ScheduleScopeType,
    dateRange?: ScheduleScopeDateRange
  ) => Promise<void> | void;
  onSuccess?: (actionType?: 'create' | 'update' | 'delete') => Promise<void> | void;
}

/** Kiểm tra dự phòng xem ca làm việc có lặp lại ở tuần kế tiếp (+7 ngày) hay không */
async function checkIsRepeatingSchedule(assignment: ScheduleAssignment): Promise<boolean> {
  try {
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

export function useAddScheduleForm({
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
}: AddScheduleModalProps) {
  const isEditMode = !!editingAssignment;

  // Popup xác nhận phạm vi áp dụng khi xóa ca
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [scopeAction, setScopeAction] = useState<'update' | 'delete'>('delete');

  // Nhân viên chính & trạng thái gửi API
  const [employeeId, setEmployeeId] = useState(
    editingAssignment?.employeeId || defaultEmployeeId || employees[0]?.id || ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [recurringSeriesInfo, setRecurringSeriesInfo] = useState<RecurringSeriesResponse | null>(null);
  const [isLoadingRecurringSeries, setIsLoadingRecurringSeries] = useState(false);

  const currentEmp = useMemo(
    () => employees.find((e) => e.id === employeeId) || employees[0],
    [employees, employeeId]
  );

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

  const currentEmpBranchId = useMemo(() => currentEmpBranchIds[0] || undefined, [currentEmpBranchIds]);

  // Danh sách ca mẫu
  const [shiftsData, setShiftsData] = useState<WorkShiftDefinition[]>(shifts || []);
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);

  const activeShifts = useMemo(() => {
    const base = shiftsData.length > 0 ? shiftsData : shifts || [];
    return filterShiftsByBranches(base, currentEmpBranchIds);
  }, [shiftsData, shifts, currentEmpBranchIds]);

  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    editingAssignment?.shiftId || activeShifts[0]?.id || ''
  );

  // Lặp lại hàng tuần
  const [isRepeating, setIsRepeating] = useState(false);
  const [selectedDays, setSelectedDays] = useState<DayOfWeekKey[]>(
    editingAssignment ? [editingAssignment.dayOfWeek] : defaultDayOfWeek ? [defaultDayOfWeek] : ['T3']
  );
  const [endDate, setEndDate] = useState('');

  // Thêm lịch tương tự cho nhân viên khác
  const [applyToOthers, setApplyToOthers] = useState(false);
  const [otherEmployeeSearch, setOtherEmployeeSearch] = useState('');
  const [selectedOtherEmpIds, setSelectedOtherEmpIds] = useState<string[]>([]);

  // Fetch cấu hình ca từ ShiftConfigsController theo chi nhánh của nhân viên hiện tại
  useEffect(() => {
    if (!isOpen) return;
    let isSubscribed = true;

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

  // Tự động gán ca hợp lệ khi đổi nhân viên hoặc danh sách ca cập nhật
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

  // Khởi tạo form khi mở modal hoặc đổi editingAssignment
  useEffect(() => {
    if (!isOpen) return;

    setSubmitError(null);
    setIsSubmitting(false);
    setEndDate('');
    setRecurringSeriesInfo(null);
    setIsLoadingRecurringSeries(false);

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

  const currentSelectedShift = useMemo(
    () => activeShifts.find((s) => s.id === selectedShiftId),
    [activeShifts, selectedShiftId]
  );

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

  const repeatSummaryText = useMemo(() => {
    const startVn = calculatedStartDate ? calculatedStartDate.split('-').reverse().join('/') : '';
    const fromSuffix = startVn ? ` (từ ${startVn} trở đi)` : '';
    if (selectedDays.length === DAYS.length) {
      return `Lặp lại tất cả các ngày trong tuần${fromSuffix}`;
    }
    const names = DAYS.filter((d) => selectedDays.includes(d.key)).map((d) => d.label);
    return `Lặp lại ${names.join(', ')} hàng tuần${fromSuffix}`;
  }, [selectedDays, calculatedStartDate]);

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

  // Lọc bỏ nhân viên khác không còn cùng chi nhánh khi đổi nhân viên chính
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

  /** Bật/tắt một thứ trong tuần cho lịch lặp lại (luôn giữ tối thiểu 1 ngày được chọn) */
  const handleToggleDay = (day: DayOfWeekKey) => {
    if (selectedDays.includes(day)) {
      if (selectedDays.length === 1) return;
      setSelectedDays(selectedDays.filter((d) => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  /** Chọn tất cả 7 thứ trong tuần hoặc thu gọn về 1 ngày mặc định */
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
    setIsRepeating(checked);
    if (!checked) {
      setSelectedDays([selectedDays[0] || defaultDayOfWeek || 'T2']);
      setEndDate('');
      return;
    }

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
      .catch(() => {})
      .finally(() => setIsLoadingRecurringSeries(false));
  };

  /** Bật/tắt chọn một nhân viên khác để phân ca tương tự */
  const handleToggleOtherEmp = (empId: string) => {
    setSelectedOtherEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  /** Gỡ một nhân viên khỏi danh sách áp dụng ca tương tự */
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

    const endDateErr = validateRepeatEndDate(isRepeating, endDate, calculatedStartDate);
    if (endDateErr) {
      setSubmitError(endDateErr);
      return;
    }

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

    const endDateErr = validateRepeatEndDate(isRepeating, endDate, calculatedStartDate);
    if (endDateErr) {
      setSubmitError(endDateErr);
      return;
    }

    const targetEmpIds = [currentEmp.id];
    if (applyToOthers && selectedOtherEmpIds.length > 0) {
      targetEmpIds.push(...selectedOtherEmpIds);
    }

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

  /** Kiểm tra ngày bắt đầu làm việc của nhân viên & ca được chọn, rồi điều phối sang nhánh Sửa hoặc Tạo mới */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEmp) return;

    if (currentEmp.startDate) {
      const empStartStr = currentEmp.startDate.slice(0, 10);
      if (calculatedStartDate && calculatedStartDate < empStartStr) {
        setSubmitError(
          `Không thể phân ca cho nhân viên "${currentEmp.fullName}" vào ngày ${calculatedStartDate} trước ngày bắt đầu làm việc (${empStartStr}).`
        );
        return;
      }
    }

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

    if (isEditMode && editingAssignment) {
      await submitEditSchedule(currentShift, branchNameFinal);
    } else {
      await submitCreateSchedule(currentShift);
    }
  };

  /** Thực thi xóa ca theo phạm vi (`single`, `following`, `all`, `entire`) khi xác nhận từ `ScheduleScopeConfirmModal` */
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

      if (onDelete) {
        await onDelete(editingAssignment.id, scope, dateRange);
      } else {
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

      setShowScopeModal(false);
      onClose();
    } catch (err: any) {
      console.error('Lỗi khi xóa ca theo phạm vi:', err);
      setSubmitError(err?.response?.data?.message || err?.message || 'Xóa ca làm việc thất bại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    isEditMode,
    showScopeModal,
    setShowScopeModal,
    scopeAction,
    setScopeAction,
    employeeId,
    setEmployeeId,
    currentEmp,
    currentEmpBranchId,
    activeShifts,
    isLoadingShifts,
    selectedShiftId,
    setSelectedShiftId,
    currentSelectedShift,
    isRepeating,
    selectedDays,
    endDate,
    setEndDate,
    recurringSeriesInfo,
    isLoadingRecurringSeries,
    activeDaysList,
    calculatedStartDate,
    displayDateFormatted,
    currentDayInfo,
    repeatSummaryText,
    applyToOthers,
    setApplyToOthers,
    otherEmployeeSearch,
    setOtherEmployeeSearch,
    selectedOtherEmpIds,
    candidateOtherEmployees,
    isSubmitting,
    submitError,
    setSubmitError,
    handleToggleDay,
    handleToggleSelectAllDays,
    handleToggleRepeating,
    handleToggleOtherEmp,
    handleRemoveOtherEmp,
    handleSubmit,
    handleConfirmScopedDelete,
  };
}
