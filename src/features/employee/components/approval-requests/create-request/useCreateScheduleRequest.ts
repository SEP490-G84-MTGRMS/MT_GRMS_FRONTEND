/**
 * Custom hook quản lý state, tải danh sách ca cá nhân / danh sách đơn hiện có của ca,
 * đọc ảnh minh chứng, kiểm tra tương thích & validate và gửi API tạo / cập nhật phiếu yêu cầu.
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScheduleRequestType,
  LeaveType,
  ScheduleRequestTypeLabels,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { scheduleApprovalApi } from '../../../api/scheduleApprovalApi';
import { scheduleApi } from '../../../api/scheduleApi';
import { extractErrorMessage } from '../../../api/payslipApi';
import { formatLocalDateIso, getVietnamToday } from '../../../lib/vietnamTime';
import { readFileAsDataUrl } from '../../../../../utils/imageFile';
import { formatDateVn, safeFormatTime } from '../shared/approvalRequestMeta';
import {
  buildScheduleRequestPayload,
  getOptionDisabledReason,
  validateEvidenceFiles,
  validateOvertimeMinutes,
  validateReason,
  type ScheduleSelectionItem,
} from './scheduleRequestValidators';

export interface UseCreateScheduleRequestParams {
  isOpen: boolean;
  schedule?: ScheduleSelectionItem | null;
  initialType?: ScheduleRequestType;
  editRequest?: ScheduleApprovalRequestDto | null;
  onSuccess?: () => void;
}

const ALL_REQUEST_TYPES: ScheduleRequestType[] = [
  ScheduleRequestType.CheckInIncident,
  ScheduleRequestType.CheckOutIncident,
  ScheduleRequestType.LeaveRequest,
  ScheduleRequestType.ShiftSwap,
  ScheduleRequestType.Overtime,
];

export function useCreateScheduleRequest({
  isOpen,
  schedule = null,
  initialType = ScheduleRequestType.LeaveRequest,
  editRequest = null,
  onSuccess,
}: UseCreateScheduleRequestParams) {
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleSelectionItem | null>(schedule);
  const [mySchedules, setMySchedules] = useState<ScheduleSelectionItem[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState<boolean>(false);

  const [requestType, setRequestType] = useState<ScheduleRequestType>(initialType);
  const [leaveType, setLeaveType] = useState<LeaveType>(LeaveType.SickLeave);
  const [isPaidLeaveRequested, setIsPaidLeaveRequested] = useState<boolean>(false);
  const [checkInTime, setCheckInTime] = useState<string>('08:00');
  const [checkOutTime, setCheckOutTime] = useState<string>('17:00');
  const [overtimeMinutes, setOvertimeMinutes] = useState<number>(60);
  const [reason, setReason] = useState<string>('');

  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [evidenceImageUrls, setEvidenceImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reasonTouched, setReasonTouched] = useState<boolean>(false);
  const [existingRequests, setExistingRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  const [createdNotification, setCreatedNotification] = useState<{
    isOpen: boolean;
    requestTypeLabel: string;
    shiftInfo: string;
  }>({
    isOpen: false,
    requestTypeLabel: '',
    shiftInfo: '',
  });

  const reasonError = validateReason(reason);
  const overtimeError = validateOvertimeMinutes(requestType, overtimeMinutes);

  // Khởi tạo form khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    setRequestType(initialType);
    setLeaveType(LeaveType.SickLeave);
    setIsPaidLeaveRequested(false);
    setOvertimeMinutes(60);
    setReason('');
    setReasonTouched(false);
    setEvidenceImageUrls([]);
    setUploadingImage(false);
    setUploadError(null);
    setErrorMessage(null);
    setCreatedNotification({ isOpen: false, requestTypeLabel: '', shiftInfo: '' });

    if (editRequest) {
      setRequestType(editRequest.requestType);
      setLeaveType(editRequest.leaveType || LeaveType.SickLeave);
      setIsPaidLeaveRequested(Boolean(editRequest.isPaidLeave));
      setOvertimeMinutes(editRequest.requestedOvertimeMinutes ?? 60);
      setReason(editRequest.reason || '');
      setEvidenceImageUrls(
        editRequest.evidenceImageUrls && editRequest.evidenceImageUrls.length > 0
          ? editRequest.evidenceImageUrls
          : []
      );

      const resolvedSchedule: ScheduleSelectionItem = schedule || {
        id: editRequest.scheduleId,
        workDate: editRequest.workDate ? editRequest.workDate.slice(0, 10) : '',
        shiftName: editRequest.shiftName || 'Ca làm việc',
        branchId: editRequest.branchId,
        plannedStartTime: editRequest.plannedStartTime || '08:00',
        plannedEndTime: editRequest.plannedEndTime || '17:00',
        employeeId: editRequest.employeeId,
      };
      setSelectedSchedule(resolvedSchedule);
      setCheckInTime(
        editRequest.requestedCheckInTime
          ? editRequest.requestedCheckInTime.slice(11, 16)
          : safeFormatTime(resolvedSchedule.plannedStartTime, '08:00')
      );
      setCheckOutTime(
        editRequest.requestedCheckOutTime
          ? editRequest.requestedCheckOutTime.slice(11, 16)
          : safeFormatTime(resolvedSchedule.plannedEndTime, '17:00')
      );
      return;
    }

    if (schedule) {
      setSelectedSchedule(schedule);
      setCheckInTime(safeFormatTime(schedule.plannedStartTime, '08:00'));
      setCheckOutTime(safeFormatTime(schedule.plannedEndTime, '17:00'));
    } else {
      setLoadingSchedules(true);
      const vnToday = getVietnamToday();
      const fromDate = formatLocalDateIso(
        new Date(vnToday.getFullYear(), vnToday.getMonth(), vnToday.getDate() - 7)
      );
      const toDate = formatLocalDateIso(
        new Date(vnToday.getFullYear(), vnToday.getMonth(), vnToday.getDate() + 14)
      );

      scheduleApi
        .getRawMySchedules(fromDate, toDate)
        .then((res) => {
          const list: ScheduleSelectionItem[] = (res || []).map((s) => ({
            id: s.id,
            workDate: s.workDate ? s.workDate.slice(0, 10) : '',
            shiftName: s.shiftName || s.shiftCode || 'Ca làm việc',
            branchId: s.branchId,
            plannedStartTime: s.plannedStartTime || '08:00',
            plannedEndTime: s.plannedEndTime || '17:00',
            employeeId: s.employeeId,
            status: s.status,
            checkInTime: s.checkInTime,
            checkOutTime: s.checkOutTime,
            checkInMethod: s.checkInMethod,
            checkOutMethod: s.checkOutMethod,
          }));
          setMySchedules(list);
          if (list.length > 0) {
            setSelectedSchedule(list[0]);
            setCheckInTime(safeFormatTime(list[0].plannedStartTime, '08:00'));
            setCheckOutTime(safeFormatTime(list[0].plannedEndTime, '17:00'));
          } else {
            setSelectedSchedule(null);
          }
        })
        .catch(() => {
          setMySchedules([]);
          setSelectedSchedule(null);
        })
        .finally(() => setLoadingSchedules(false));
    }
  }, [isOpen, initialType, schedule, editRequest]);

  // Tải danh sách yêu cầu hiện có của ca để kiểm tra xung đột giữa các loại đơn
  useEffect(() => {
    if (!isOpen || editRequest || !selectedSchedule?.id) {
      setExistingRequests([]);
      return;
    }

    let cancelled = false;
    scheduleApprovalApi
      .getRequestsByScheduleId(selectedSchedule.id)
      .then((res) => {
        if (!cancelled) setExistingRequests(res || []);
      })
      .catch(() => {
        if (!cancelled) setExistingRequests([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, editRequest, selectedSchedule?.id]);

  /** Kiểm tra xem loại phiếu yêu cầu có bị khóa do xung đột với trạng thái ca hoặc đơn hiện có hay không */
  const checkOptionDisabledReason = useCallback(
    (optType: ScheduleRequestType) =>
      getOptionDisabledReason({
        optType,
        selectedSchedule,
        existingRequests,
        editRequest,
      }),
    [selectedSchedule, existingRequests, editRequest]
  );

  const selectedOptionDisabledReason = checkOptionDisabledReason(requestType);

  // Tự động chuyển sang loại phiếu hợp lệ đầu tiên nếu loại đang chọn bị disable
  useEffect(() => {
    if (!isOpen || editRequest || !selectedSchedule || !selectedOptionDisabledReason) return;
    const firstValid = ALL_REQUEST_TYPES.find((t) => !checkOptionDisabledReason(t));
    if (firstValid && firstValid !== requestType) {
      setRequestType(firstValid);
    }
  }, [
    isOpen,
    editRequest,
    selectedSchedule,
    existingRequests,
    selectedOptionDisabledReason,
    checkOptionDisabledReason,
    requestType,
  ]);

  /** Chuyển ca làm việc đang chọn từ dropdown cá nhân và đồng bộ giờ vào/ra dự kiến */
  const handleSelectScheduleChange = (scheduleId: string) => {
    const found = mySchedules.find((s) => s.id === scheduleId);
    if (found) {
      setSelectedSchedule(found);
      setCheckInTime(safeFormatTime(found.plannedStartTime, '08:00'));
      setCheckOutTime(safeFormatTime(found.plannedEndTime, '17:00'));
    }
  };

  /** Validate định dạng/dung lượng ảnh minh chứng và đọc sang DataURL để hiển thị preview */
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = '';

    const validationError = validateEvidenceFiles(files, evidenceImageUrls.length);
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    try {
      setUploadingImage(true);
      setUploadError(null);
      const dataUrls = await Promise.all(files.map(readFileAsDataUrl));
      setEvidenceImageUrls((prev) => [...prev, ...dataUrls]);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Không thể đọc tệp ảnh đã chọn.';
      setUploadError(msg);
    } finally {
      setUploadingImage(false);
    }
  };

  /** Xóa một ảnh minh chứng khỏi danh sách đính kèm theo vị trí */
  const handleRemoveImage = (indexToRemove: number) => {
    setEvidenceImageUrls((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  /** Hiển thị lỗi trên đầu form và cuộn mượt vùng nội dung modal lên trên cùng */
  const showFormError = (msg: string) => {
    setErrorMessage(msg);
    modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * Validate toàn bộ điều kiện (chọn ca, tương thích loại đơn, ảnh đang tải, phút OT, lý do),
   * đóng gói payload và gọi API tạo mới (`createRequest`) hoặc cập nhật đơn Pending (`updateRequest`).
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReasonTouched(true);

    if (!selectedSchedule) {
      showFormError('Vui lòng chọn ca làm việc.');
      return;
    }
    if (selectedOptionDisabledReason) {
      showFormError(selectedOptionDisabledReason);
      return;
    }
    if (uploadingImage) {
      showFormError('Ảnh minh chứng đang được tải lên, vui lòng chờ giây lát.');
      return;
    }
    if (overtimeError) {
      showFormError(overtimeError);
      return;
    }
    if (reasonError) {
      showFormError(reasonError);
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const payload = buildScheduleRequestPayload({
        requestType,
        reason,
        evidenceImageUrls,
        leaveType,
        isPaidLeaveRequested,
        selectedSchedule,
        checkInTime,
        checkOutTime,
        overtimeMinutes,
      });

      const savedRequest = editRequest
        ? await scheduleApprovalApi.updateRequest(editRequest.id, payload)
        : await scheduleApprovalApi.createRequest(selectedSchedule.id, payload);

      onSuccess?.();
      const shiftName = savedRequest?.shiftName || selectedSchedule.shiftName || 'Ca làm việc';
      const workDateLabel = formatDateVn(savedRequest?.workDate || selectedSchedule.workDate);
      setCreatedNotification({
        isOpen: true,
        requestTypeLabel: ScheduleRequestTypeLabels[requestType] || 'Yêu cầu ca làm việc',
        shiftInfo: workDateLabel ? `${shiftName} (${workDateLabel})` : shiftName,
      });
    } catch (err: unknown) {
      const msg = extractErrorMessage(err, 'Gửi yêu cầu thất bại. Vui lòng thử lại sau.');
      showFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return {
    modalBodyRef,
    fileInputRef,
    selectedSchedule,
    mySchedules,
    loadingSchedules,
    requestType,
    setRequestType,
    leaveType,
    setLeaveType,
    isPaidLeaveRequested,
    setIsPaidLeaveRequested,
    checkInTime,
    setCheckInTime,
    checkOutTime,
    setCheckOutTime,
    overtimeMinutes,
    setOvertimeMinutes,
    reason,
    setReason,
    reasonTouched,
    setReasonTouched,
    reasonError,
    overtimeError,
    evidenceImageUrls,
    uploadingImage,
    uploadError,
    submitting,
    errorMessage,
    setErrorMessage,
    createdNotification,
    setCreatedNotification,
    selectedOptionDisabledReason,
    checkOptionDisabledReason,
    handleSelectScheduleChange,
    handleFileChange,
    handleRemoveImage,
    handleSubmit,
  };
}
