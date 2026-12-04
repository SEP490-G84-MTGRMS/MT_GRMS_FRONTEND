/**
 * Custom hook quản lý state, tải dữ liệu ca/lịch chi tiết, chấm công thủ công 3 chế độ
 * (Đi làm, Nghỉ phép hưởng lương, Nghỉ không lương) và hủy kết quả chấm công (Reset)
 * cho `AttendanceDetailModal` (vai trò Quản lý / Chủ cửa hàng).
 */
import React, { useState, useEffect, useMemo } from 'react';
import type { AttendanceRecord } from '../../../types';
import { shiftConfigApi, type ShiftConfigDto } from '../../../api/shiftConfigApi';
import {
  MANUAL_ATTENDANCE_TYPE,
  scheduleApi,
  type ScheduleResponse,
  type UpdateSchedulePayload,
  type ManualAttendancePayload,
} from '../../../api/scheduleApi';
import type { NotificationType } from '../../../../../components/common';
import {
  detectAttendanceType,
  extractHHmm,
  validateManualAttendanceInputs,
  validateResetAttendanceReason,
  type AttendanceModeType,
} from './attendanceDetailUtils';

export interface UseAttendanceDetailParams {
  record: AttendanceRecord;
  onUpdateStatus?: (recordId: string, newStatus: AttendanceRecord['status']) => void;
  onSaved?: () => void;
}

export interface DetailNotificationState {
  isOpen: boolean;
  type: NotificationType;
  title: string;
  message: string | React.ReactNode;
  closeParentOnDismiss?: boolean;
}

export function useAttendanceDetail({
  record,
  onUpdateStatus,
  onSaved,
}: UseAttendanceDetailParams) {
  const [availableShifts, setAvailableShifts] = useState<ShiftConfigDto[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [isLoadingShifts, setIsLoadingShifts] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [scheduleDetail, setScheduleDetail] = useState<ScheduleResponse | null>(null);

  // Confirm reset & Notification
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [resetReason, setResetReason] = useState<string>('');
  const [resetReasonError, setResetReasonError] = useState<string>('');
  const [notification, setNotification] = useState<DetailNotificationState>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    closeParentOnDismiss: false,
  });

  // Form states
  const [note, setNote] = useState(record.note || '');
  const [attendanceType, setAttendanceType] = useState<AttendanceModeType>(() =>
    detectAttendanceType(record.approvalType, record.checkInMethod)
  );
  const [hasCheckIn, setHasCheckIn] = useState<boolean>(true);
  const [checkInTime, setCheckInTime] = useState<string>(
    record.checkInTime || record.plannedStartTime || '08:00'
  );
  const [hasCheckOut, setHasCheckOut] = useState<boolean>(true);
  const [checkOutTime, setCheckOutTime] = useState<string>(
    record.checkOutTime || record.plannedEndTime || '17:00'
  );

  // Sync khi record thay đổi
  useEffect(() => {
    setNote(record.note || '');
    setAttendanceType(detectAttendanceType(record.approvalType, record.checkInMethod));
    setCheckInTime(record.checkInTime || record.plannedStartTime || '08:00');
    setCheckOutTime(record.checkOutTime || record.plannedEndTime || '17:00');
    setHasCheckIn(!!record.checkInTime || record.status === 'ontime' || record.status === 'late');
    setHasCheckOut(!!record.checkOutTime || record.status === 'ontime' || record.status === 'early');
  }, [record]);

  // 1. Fetch danh sách ca mẫu của chi nhánh
  useEffect(() => {
    let isMounted = true;
    const fetchBranchShifts = async () => {
      setIsLoadingShifts(true);
      try {
        const shiftList = await shiftConfigApi.getShiftConfigsByBranch(record.branchId, true);
        if (!isMounted) return;
        setAvailableShifts(shiftList);

        const matched = shiftList.find(
          (s) =>
            s.id === record.shiftConfigId ||
            s.shiftCode === record.shiftCode ||
            s.shiftName.trim().toLowerCase() === record.shiftName.trim().toLowerCase()
        );
        const currentShift = matched || (shiftList.length > 0 ? shiftList[0] : null);
        if (currentShift) {
          setSelectedShiftId(currentShift.id);
          if (!record.checkInTime && currentShift.startTime) {
            setCheckInTime(extractHHmm(currentShift.startTime));
          }
          if (!record.checkOutTime && currentShift.endTime) {
            setCheckOutTime(extractHHmm(currentShift.endTime));
          }
        }
      } catch (err) {
        console.warn('Lỗi khi tải cấu hình ca của chi nhánh:', err);
      } finally {
        if (isMounted) setIsLoadingShifts(false);
      }
    };

    fetchBranchShifts();
    return () => {
      isMounted = false;
    };
  }, [
    record.branchId,
    record.shiftConfigId,
    record.shiftCode,
    record.shiftName,
    record.checkInTime,
    record.checkOutTime,
  ]);

  // 2. Fetch chi tiết lịch làm việc từ GET /api/schedules/{id}
  useEffect(() => {
    let isMounted = true;
    const fetchSchedule = async () => {
      if (!record.id) return;
      try {
        const schedule = await scheduleApi.getScheduleById(record.id);
        if (!isMounted) return;
        setScheduleDetail(schedule);

        if (schedule.checkInTime) {
          setCheckInTime(extractHHmm(schedule.checkInTime));
          setHasCheckIn(true);
        } else {
          if (schedule.plannedStartTime) setCheckInTime(extractHHmm(schedule.plannedStartTime));
          setHasCheckIn(
            !!record.checkInTime || record.status === 'ontime' || record.status === 'late'
          );
        }

        if (schedule.checkOutTime) {
          setCheckOutTime(extractHHmm(schedule.checkOutTime));
          setHasCheckOut(true);
        } else {
          if (schedule.plannedEndTime) setCheckOutTime(extractHHmm(schedule.plannedEndTime));
          setHasCheckOut(
            !!record.checkOutTime || record.status === 'ontime' || record.status === 'early'
          );
        }

        setAttendanceType(
          detectAttendanceType(schedule.approvalType, schedule.checkInMethod, schedule.status)
        );
        if (schedule.approvalReason) setNote(schedule.approvalReason);
      } catch (err) {
        console.warn('Không lấy được chi tiết lịch trực tiếp, sử dụng dữ liệu record:', err);
      }
    };

    fetchSchedule();
    return () => {
      isMounted = false;
    };
  }, [record.id, record.checkInTime, record.checkOutTime, record.status]);

  const hasAttendanceData = useMemo(() => {
    const statusRaw = (scheduleDetail?.status || '').toLowerCase();
    const approvalTypeRaw = (scheduleDetail?.approvalType || record.approvalType || '').toUpperCase();
    const checkInMethodRaw = (
      scheduleDetail?.checkInMethod ||
      record.checkInMethod ||
      ''
    ).toUpperCase();
    return (
      Boolean(scheduleDetail?.checkInTime || record.checkInTime) ||
      Boolean(scheduleDetail?.checkOutTime || record.checkOutTime) ||
      approvalTypeRaw === 'PAID_LEAVE' ||
      approvalTypeRaw === 'UNPAID_LEAVE' ||
      checkInMethodRaw === 'MANUAL_PAID_LEAVE' ||
      checkInMethodRaw === 'MANUAL_UNPAID_LEAVE' ||
      record.status !== 'not_checked' ||
      ['inprogress', 'completed', 'cancelled', 'onleave'].includes(statusRaw)
    );
  }, [scheduleDetail, record]);

  const isFaceIdAttendance = useMemo(() => {
    const inMethod = (scheduleDetail?.checkInMethod || record.checkInMethod || '').toUpperCase();
    const outMethod = (scheduleDetail?.checkOutMethod || '').toUpperCase();
    return inMethod === 'FACE_ID' || outMethod === 'FACE_ID';
  }, [scheduleDetail, record.checkInMethod]);

  /** Đổi ca làm việc đang chọn và đồng bộ giờ check-in/check-out mặc định theo khung giờ ca mẫu */
  const handleSelectShift = (shiftId: string) => {
    setSelectedShiftId(shiftId);
    const targetShift = availableShifts.find((s) => s.id === shiftId);
    if (targetShift) {
      if (targetShift.startTime) setCheckInTime(extractHHmm(targetShift.startTime));
      if (targetShift.endTime) setCheckOutTime(extractHHmm(targetShift.endTime));
    }
  };

  /** Mở hộp thoại thông báo thông tin/cảnh báo ngay trong modal chấm công */
  const showInfoModal = (title: string, message: string) => {
    setNotification({
      isOpen: true,
      type: 'info',
      title,
      message,
      closeParentOnDismiss: false,
    });
  };

  /**
   * Validate dữ liệu chấm công thủ công, cập nhật ca mẫu nếu có thay đổi,
   * gửi `POST /api/schedules/{id}/attendance` (Đi làm / Nghỉ có lương / Nghỉ không lương) và đồng bộ trạng thái bảng.
   */
  const handleSave = async () => {
    const validationErr = validateManualAttendanceInputs(
      attendanceType,
      hasCheckIn,
      checkInTime,
      hasCheckOut,
      checkOutTime,
      note
    );
    if (validationErr) {
      setNotification({
        isOpen: true,
        type: 'warning',
        title: validationErr.title,
        message: validationErr.message,
        closeParentOnDismiss: false,
      });
      return;
    }

    setIsSaving(true);
    try {
      const selectedShiftObj = availableShifts.find((s) => s.id === selectedShiftId);
      if (selectedShiftObj && selectedShiftObj.id !== record.shiftConfigId && record.id) {
        const updatePayload: UpdateSchedulePayload = {
          shiftConfigId: selectedShiftObj.id,
          shiftCode: selectedShiftObj.shiftCode,
          shiftName: selectedShiftObj.shiftName,
          plannedStartTime: selectedShiftObj.startTime
            ? `${selectedShiftObj.startTime.substring(0, 5)}:00`
            : undefined,
          plannedEndTime: selectedShiftObj.endTime
            ? `${selectedShiftObj.endTime.substring(0, 5)}:00`
            : undefined,
          durationHours: selectedShiftObj.durationHours,
        };
        await scheduleApi.updateSchedule(record.id, updatePayload).catch((err) => {
          console.warn('Lỗi gọi updateSchedule backend:', err);
        });
      }

      const attendanceTypeMap = {
        working: MANUAL_ATTENDANCE_TYPE.Working,
        paid_leave: MANUAL_ATTENDANCE_TYPE.PaidLeave,
        unpaid_leave: MANUAL_ATTENDANCE_TYPE.UnpaidLeave,
      };

      const manualPayload: ManualAttendancePayload = {
        attendanceType: attendanceTypeMap[attendanceType],
        checkInTime:
          attendanceType === 'working' && hasCheckIn && checkInTime
            ? `${checkInTime.substring(0, 5)}:00`
            : null,
        checkOutTime:
          attendanceType === 'working' && hasCheckOut && checkOutTime
            ? `${checkOutTime.substring(0, 5)}:00`
            : null,
        note: note.trim() || null,
      };

      let recordedResult: ScheduleResponse | null = null;
      if (record.id) {
        recordedResult = await scheduleApi.recordManualAttendance(record.id, manualPayload);
        setScheduleDetail(recordedResult);
      }

      if (onUpdateStatus && record.id) {
        if (attendanceType === 'paid_leave' || attendanceType === 'unpaid_leave') {
          onUpdateStatus(record.id, 'absent');
        } else if (recordedResult) {
          if (recordedResult.lateMinutes > 0) {
            onUpdateStatus(record.id, 'late');
          } else if (recordedResult.earlyLeaveMinutes > 0) {
            onUpdateStatus(record.id, 'early');
          } else {
            onUpdateStatus(record.id, 'ontime');
          }
        } else {
          onUpdateStatus(record.id, 'ontime');
        }
      }

      if (onSaved) onSaved();

      const typeLabel =
        attendanceType === 'paid_leave'
          ? 'Nghỉ phép hưởng lương (vẫn được tính đủ giờ công ca)'
          : attendanceType === 'unpaid_leave'
            ? 'Nghỉ không lương (0 giờ công)'
            : `Đi làm (${hasCheckIn ? checkInTime : '--:--'} - ${hasCheckOut ? checkOutTime : '--:--'})`;

      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Lưu chấm công thành công',
        message: React.createElement(
          'span',
          null,
          'Đã cập nhật trạng thái ',
          React.createElement('b', null, typeLabel),
          ' cho nhân viên ',
          React.createElement('b', null, record.employeeName),
          '.'
        ),
        closeParentOnDismiss: true,
      });
    } catch (err: any) {
      console.error('Lỗi khi lưu thiết lập chấm công:', err);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Lưu chấm công thất bại',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Có lỗi xảy ra khi lưu thiết lập chấm công.',
        closeParentOnDismiss: false,
      });
    } finally {
      setIsSaving(false);
    }
  };

  /** Kiểm tra xem ca đã có dữ liệu chấm công chưa trước khi mở hộp thoại xác nhận hủy chấm công */
  const handleResetAttendance = () => {
    if (!hasAttendanceData) {
      showInfoModal(
        'Chưa có dữ liệu chấm công',
        'Ca làm việc này hiện chưa có dữ liệu chấm công để hủy.'
      );
      return;
    }
    setResetReason('');
    setResetReasonError('');
    setConfirmResetOpen(true);
  };

  /** Validate lý do hủy chấm công (bắt buộc nếu chấm công bằng FaceID) và gọi `POST /api/schedules/{id}/attendance/reset` */
  const handleConfirmResetAttendance = async () => {
    const err = validateResetAttendanceReason(resetReason, isFaceIdAttendance);
    if (err) {
      setResetReasonError(err);
      return;
    }

    const trimmedReason = resetReason.trim();
    setResetReasonError('');
    setIsResetting(true);
    try {
      let resultMessage: React.ReactNode = React.createElement(
        'span',
        null,
        'Kết quả chấm công của nhân viên ',
        React.createElement('b', null, record.employeeName),
        ' đã được đặt lại về trạng thái chờ vào ca.'
      );
      let isWarning = false;

      if (record.id) {
        const res = await scheduleApi.resetManualAttendance(record.id, {
          reason: trimmedReason || null,
        });
        setScheduleDetail(res.schedule);
        resultMessage = res.message || resultMessage;
        isWarning = res.hasUnpaidPayslip;
      }
      if (onUpdateStatus) onUpdateStatus(record.id, 'not_checked');
      if (onSaved) onSaved();

      setConfirmResetOpen(false);
      setNotification({
        isOpen: true,
        type: isWarning ? 'warning' : 'success',
        title: 'Đã hủy kết quả chấm công',
        message: resultMessage,
        closeParentOnDismiss: true,
      });
    } catch (err: any) {
      setConfirmResetOpen(false);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Không thể hủy chấm công',
        message: err?.response?.data?.message || err?.message || 'Không thể hủy kết quả chấm công.',
        closeParentOnDismiss: false,
      });
    } finally {
      setIsResetting(false);
    }
  };

  return {
    availableShifts,
    selectedShiftId,
    isLoadingShifts,
    isSaving,
    isResetting,
    scheduleDetail,
    note,
    setNote,
    attendanceType,
    setAttendanceType,
    hasCheckIn,
    setHasCheckIn,
    checkInTime,
    setCheckInTime,
    hasCheckOut,
    setHasCheckOut,
    checkOutTime,
    setCheckOutTime,
    hasAttendanceData,
    isFaceIdAttendance,
    confirmResetOpen,
    setConfirmResetOpen,
    resetReason,
    setResetReason,
    resetReasonError,
    setResetReasonError,
    notification,
    setNotification,
    showInfoModal,
    handleSelectShift,
    handleSave,
    handleResetAttendance,
    handleConfirmResetAttendance,
  };
}
