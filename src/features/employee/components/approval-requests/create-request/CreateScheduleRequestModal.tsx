/**
 * Modal tạo mới hoặc chỉnh sửa phiếu yêu cầu ca làm việc
 * (Nghỉ phép, Đổi ca, Sự cố Check-in/Check-out, Làm thêm OT).
 * Quản lý trực tiếp toàn bộ state form, tải danh sách ca cá nhân / đơn hiện có của ca,
 * kiểm tra tương thích & validate, đọc ảnh minh chứng, render trường đặc thù theo loại phiếu
 * và gọi API tạo mới / cập nhật đơn.
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Loader2, Calendar, AlertTriangle, Paperclip, Plus } from 'lucide-react';
import {
  ScheduleRequestType,
  LeaveType,
  LeaveTypeLabels,
  ScheduleRequestTypeLabels,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { scheduleApprovalApi } from '../../../api/scheduleApprovalApi';
import { scheduleApi } from '../../../api/scheduleApi';
import { extractErrorMessage } from '../../../api/payslipApi';
import { formatLocalDateIso, getVietnamToday } from '../../../lib/vietnamTime';
import { readFileAsDataUrl } from '../../../../../utils/imageFile';
import { NotificationModal } from '../../../../../components/common';
import {
  SCHEDULE_REQUEST_OPTIONS,
  formatDateVn,
  safeFormatTime,
} from '../shared/approvalRequestMeta';
import {
  MAX_EVIDENCE_IMAGES,
  buildScheduleRequestPayload,
  getOptionDisabledReason,
  validateEvidenceFiles,
  validateOvertimeMinutes,
  validateReason,
  type ScheduleSelectionItem,
} from './scheduleRequestValidators';
import './CreateScheduleRequestModal.css';

export type { ScheduleSelectionItem };

/**
 * Props đầu vào cho modal tạo mới / chỉnh sửa phiếu yêu cầu ca làm việc.
 */
export interface CreateScheduleRequestModalProps {
  /** Trạng thái đóng/mở của modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Ca làm việc cố định được truyền sẵn (nếu mở từ một ca cụ thể trên lịch) */
  schedule?: ScheduleSelectionItem | null;
  /** Loại phiếu yêu cầu chọn mặc định khi mở modal ở chế độ tạo mới */
  initialType?: ScheduleRequestType;
  /** Dữ liệu phiếu yêu cầu đang ở trạng thái Pending cần chỉnh sửa (nếu mở ở chế độ sửa) */
  editRequest?: ScheduleApprovalRequestDto | null;
  /** Callback chạy sau khi tạo mới hoặc cập nhật phiếu thành công */
  onSuccess?: () => void;
}

/** Thứ tự ưu tiên tất cả các loại phiếu dùng để tự động chọn loại hợp lệ đầu tiên khi loại hiện tại bị khóa */
const ALL_REQUEST_TYPES: ScheduleRequestType[] = [
  ScheduleRequestType.CheckInIncident,
  ScheduleRequestType.CheckOutIncident,
  ScheduleRequestType.LeaveRequest,
  ScheduleRequestType.ShiftSwap,
  ScheduleRequestType.Overtime,
];

/**
 * Modal tạo mới hoặc chỉnh sửa phiếu yêu cầu ca làm việc dành cho nhân viên.
 * Hỗ trợ:
 * - Chọn ca làm việc (từ ca truyền sẵn hoặc tự động tải danh sách ca cá nhân trong 3 tuần gần nhất);
 * - Chọn loại phiếu yêu cầu kèm kiểm tra ma trận xung đột với trạng thái ca & đơn hiện có;
 * - Nhập thông tin đặc thù theo từng loại đơn (Nghỉ phép, Đổi ca, Check-in, Check-out, OT);
 * - Đính kèm, xem trước và xóa tối đa 8 ảnh minh chứng;
 * - Gửi API tạo mới hoặc cập nhật phiếu và hiển thị thông báo thành công.
 */
export const CreateScheduleRequestModal: React.FC<CreateScheduleRequestModalProps> = ({
  isOpen,
  onClose,
  schedule = null,
  initialType = ScheduleRequestType.LeaveRequest,
  editRequest = null,
  onSuccess,
}) => {
  /** Ca làm việc đang được chọn để áp dụng phiếu yêu cầu */
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleSelectionItem | null>(schedule);
  /** Danh sách ca làm việc cá nhân tải về khi không có prop `schedule` truyền sẵn */
  const [mySchedules, setMySchedules] = useState<ScheduleSelectionItem[]>([]);
  /** Trạng thái đang tải danh sách ca cá nhân */
  const [loadingSchedules, setLoadingSchedules] = useState<boolean>(false);

  /** Loại phiếu yêu cầu đang chọn */
  const [requestType, setRequestType] = useState<ScheduleRequestType>(initialType);
  /** Hình thức nghỉ phép áp dụng cho loại đơn `LeaveRequest` */
  const [leaveType, setLeaveType] = useState<LeaveType>(LeaveType.SickLeave);
  /** Cờ đề xuất nghỉ hưởng lương (nếu còn phép năm) cho loại đơn `LeaveRequest` */
  const [isPaidLeaveRequested, setIsPaidLeaveRequested] = useState<boolean>(false);
  /** Giờ vào ca thực tế đề xuất (HH:mm) cho loại đơn `CheckInIncident` */
  const [checkInTime, setCheckInTime] = useState<string>('08:00');
  /** Giờ ra ca thực tế đề xuất (HH:mm) cho loại đơn `CheckOutIncident` */
  const [checkOutTime, setCheckOutTime] = useState<string>('17:00');
  /** Số phút làm thêm giờ đề xuất cho loại đơn `Overtime` */
  const [overtimeMinutes, setOvertimeMinutes] = useState<number>(60);
  /** Nội dung lý do giải trình bắt buộc của phiếu yêu cầu */
  const [reason, setReason] = useState<string>('');

  /** Tham chiếu vùng cuộn nội dung modal để cuộn lên đầu khi có lỗi submit */
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  /** Tham chiếu input chọn tệp ảnh minh chứng ẩn */
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  /** Danh sách URL / DataURL ảnh minh chứng đang đính kèm */
  const [evidenceImageUrls, setEvidenceImageUrls] = useState<string[]>([]);
  /** Trạng thái đang đọc / xử lý tệp ảnh minh chứng */
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  /** Thông báo lỗi riêng của khu vực đính kèm ảnh minh chứng */
  const [uploadError, setUploadError] = useState<string | null>(null);

  /** Trạng thái đang gửi request tạo mới hoặc cập nhật phiếu lên API */
  const [submitting, setSubmitting] = useState<boolean>(false);
  /** Thông báo lỗi tổng quát hiển thị trên đầu form */
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Đánh dấu người dùng đã tương tác với ô lý do để hiển thị validate inline */
  const [reasonTouched, setReasonTouched] = useState<boolean>(false);
  /** Danh sách các phiếu yêu cầu đã tồn tại của ca đang chọn để kiểm tra xung đột */
  const [existingRequests, setExistingRequests] = useState<ScheduleApprovalRequestDto[]>([]);
  /** Trạng thái modal thông báo sau khi gửi / cập nhật phiếu thành công */
  const [createdNotification, setCreatedNotification] = useState<{
    isOpen: boolean;
    requestTypeLabel: string;
    shiftInfo: string;
  }>({
    isOpen: false,
    requestTypeLabel: '',
    shiftInfo: '',
  });

  /** Kết quả kiểm tra lỗi hợp lệ của lý do giải trình và số phút OT */
  const reasonError = validateReason(reason);
  const overtimeError = validateOvertimeMinutes(requestType, overtimeMinutes);

  /**
   * Effect khởi tạo lại toàn bộ state form mỗi khi mở modal:
   * - Nếu có `editRequest`: nạp dữ liệu đơn cũ và ca tương ứng;
   * - Nếu có `schedule`: gán trực tiếp ca và đồng bộ giờ chuẩn;
   * - Ngược lại: tải danh sách ca cá nhân trong khoảng [-7 ngày, +14 ngày] quanh hôm nay (giờ VN).
   */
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

  /**
   * Effect tải danh sách phiếu yêu cầu hiện có của ca đang chọn (chỉ ở chế độ tạo mới)
   * nhằm kiểm tra xung đột giữa các loại đơn đang chờ / đã duyệt.
   */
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

  /**
   * Kiểm tra xem một loại phiếu yêu cầu có bị khóa do xung đột với trạng thái ca
   * hoặc các đơn hiện có của ca đó hay không.
   */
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

  /** Lý do bị khóa của loại phiếu đang được chọn hiện tại (nếu có) */
  const selectedOptionDisabledReason = checkOptionDisabledReason(requestType);

  /**
   * Effect tự động chuyển sang loại phiếu hợp lệ đầu tiên trong `ALL_REQUEST_TYPES`
   * nếu loại phiếu hiện tại bị disable sau khi chọn ca hoặc tải xong danh sách đơn hiện có.
   */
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

  /**
   * Xử lý khi nhân viên đổi ca làm việc từ dropdown cá nhân và đồng bộ lại giờ vào/ra dự kiến.
   */
  const handleSelectScheduleChange = (scheduleId: string) => {
    const found = mySchedules.find((s) => s.id === scheduleId);
    if (found) {
      setSelectedSchedule(found);
      setCheckInTime(safeFormatTime(found.plannedStartTime, '08:00'));
      setCheckOutTime(safeFormatTime(found.plannedEndTime, '17:00'));
    }
  };

  /**
   * Xử lý sự kiện chọn tệp ảnh minh chứng: kiểm tra giới hạn số lượng/định dạng/dung lượng
   * rồi chuyển sang DataURL để hiển thị ảnh xem trước và đính kèm khi gửi đơn.
   */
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

  /**
   * Xóa một ảnh minh chứng khỏi danh sách đính kèm theo chỉ số vị trí.
   */
  const handleRemoveImage = (indexToRemove: number) => {
    setEvidenceImageUrls((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  /**
   * Hiển thị thông báo lỗi trên đầu form và cuộn mượt vùng nội dung modal lên trên cùng.
   */
  const showFormError = (msg: string) => {
    setErrorMessage(msg);
    modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * Xử lý submit form: validate toàn bộ điều kiện (chọn ca, tương thích loại đơn, ảnh đang tải,
   * phút OT, lý do), đóng gói payload và gọi API tạo mới (`createRequest`) hoặc cập nhật đơn
   * Pending (`updateRequest`), sau đó mở modal thông báo thành công.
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

  if (!isOpen) return null;

  /**
   * Khu vực UI thông báo thành công sau khi gửi hoặc cập nhật phiếu yêu cầu.
   */
  if (createdNotification.isOpen) {
    return (
      <NotificationModal
        isOpen={createdNotification.isOpen}
        onClose={() => {
          setCreatedNotification({ isOpen: false, requestTypeLabel: '', shiftInfo: '' });
          onClose();
        }}
        type="success"
        title={editRequest ? 'Cập nhật phiếu yêu cầu thành công' : 'Gửi phiếu yêu cầu thành công'}
        message={
          <div>
            <p className="csr-notif-lead">
              Yêu cầu <strong>{createdNotification.requestTypeLabel}</strong>
              {createdNotification.shiftInfo ? (
                <>
                  {' '}
                  cho ca <strong>{createdNotification.shiftInfo}</strong>
                </>
              ) : null}{' '}
              {editRequest ? 'đã được cập nhật thành công.' : 'đã được gửi thành công.'}
            </p>
            <p className="csr-notif-sub">
              Phiếu đang ở trạng thái chờ Store Owner xem xét và phê duyệt.
            </p>
          </div>
        }
        confirmText="Đóng"
      />
    );
  }

  return (
    <div className="emp-modal-overlay csr-overlay">
      <div className="emp-modal-box csr-modal-box">
        {/* Tiêu đề modal và nút đóng */}
        <div className="emp-modal-header csr-modal-header">
          <h3 className="csr-modal-title">
            {editRequest ? 'Chỉnh sửa phiếu yêu cầu ca làm việc' : 'Tạo phiếu yêu cầu ca làm việc'}
          </h3>
          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Biểu mẫu nhập thông tin phiếu yêu cầu */}
        <form onSubmit={handleSubmit} className="csr-form">
          <div ref={modalBodyRef} className="emp-modal-body csr-modal-body">
            {/* Banner thông báo lỗi xác thực hoặc lỗi API */}
            {errorMessage && (
              <div className="csr-error-banner">
                <AlertTriangle size={16} className="csr-icon-shrink" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Khu vực hiển thị hoặc chọn ca làm việc áp dụng */}
            <div>
              <label className="csr-field-label">
                Ca làm việc áp dụng <span className="csr-required-star">*</span>
              </label>

              {schedule || (editRequest && selectedSchedule) ? (
                <div className="csr-schedule-card">
                  <Calendar size={16} color="#0F766E" />
                  <span>
                    <b>{(schedule || selectedSchedule)!.shiftName}</b> (
                    {safeFormatTime((schedule || selectedSchedule)!.plannedStartTime)} -{' '}
                    {safeFormatTime((schedule || selectedSchedule)!.plannedEndTime)}) •{' '}
                    {formatDateVn((schedule || selectedSchedule)!.workDate)}
                  </span>
                </div>
              ) : (
                <div>
                  {loadingSchedules ? (
                    <div className="csr-schedule-loading">
                      <Loader2 size={15} className="emp-spin-icon" />
                      <span>Đang tải danh sách ca làm việc...</span>
                    </div>
                  ) : mySchedules.length === 0 ? (
                    <div className="csr-schedule-empty">
                      Không có ca làm việc nào trong 3 tuần gần đây để gửi đơn.
                    </div>
                  ) : (
                    <select
                      className="emp-form-select csr-schedule-select"
                      value={selectedSchedule?.id || ''}
                      onChange={(e) => handleSelectScheduleChange(e.target.value)}
                      required
                    >
                      {mySchedules.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shiftName} ({safeFormatTime(s.plannedStartTime)} -{' '}
                          {safeFormatTime(s.plannedEndTime)}) • {formatDateVn(s.workDate)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {/* Khu vực chọn loại phiếu yêu cầu (lưới 2 cột kèm trạng thái khóa tương thích) */}
            <div>
              <label className="csr-field-label csr-field-label--lg-gap">
                Loại phiếu yêu cầu <span className="csr-required-star">*</span>
              </label>

              <div className="csr-type-grid">
                {SCHEDULE_REQUEST_OPTIONS.map((opt) => {
                  const isSelected = requestType === opt.type;
                  const disabledReason = checkOptionDisabledReason(opt.type);
                  const isDisabledOption = Boolean(disabledReason);
                  const Icon = opt.icon;
                  return (
                    <div
                      key={opt.type}
                      onClick={() => {
                        if (!isDisabledOption && !editRequest) {
                          setRequestType(opt.type);
                          setErrorMessage(null);
                        }
                      }}
                      title={disabledReason || opt.desc}
                      className={`csr-type-option${
                        isSelected && !isDisabledOption ? ' csr-type-option--selected' : ''
                      }${isDisabledOption ? ' csr-type-option--disabled' : ''}${
                        editRequest ? ' csr-type-option--locked' : ''
                      }`}
                    >
                      <Icon
                        size={18}
                        color={isSelected && !isDisabledOption ? '#0F766E' : '#64748B'}
                        className="csr-icon-shrink"
                      />
                      <div className="csr-type-option-body">
                        <div
                          className={`csr-type-option-title${
                            isSelected && !isDisabledOption
                              ? ' csr-type-option-title--selected'
                              : ''
                          }`}
                        >
                          {opt.title}
                        </div>
                        <div
                          className={`csr-type-option-desc${
                            disabledReason
                              ? ' csr-type-option-desc--error'
                              : isSelected
                                ? ' csr-type-option-desc--selected'
                                : ''
                          }`}
                        >
                          {disabledReason || opt.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Khu vực các trường nhập đặc thù theo từng loại phiếu: Nghỉ phép */}
            {requestType === ScheduleRequestType.LeaveRequest && (
              <div className="csr-detail-panel">
                <div>
                  <label className="csr-sub-label">Hình thức nghỉ</label>
                  <select
                    className="emp-form-select csr-panel-select"
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  >
                    {Object.entries(LeaveTypeLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="csr-checkbox-label">
                  <input
                    type="checkbox"
                    checked={isPaidLeaveRequested}
                    onChange={(e) => setIsPaidLeaveRequested(e.target.checked)}
                    className="csr-checkbox-input"
                  />
                  <span>Đề xuất tính hưởng lương (nếu còn ngày phép năm)</span>
                </label>
              </div>
            )}

            {/* Khu vực hướng dẫn nhập đặc thù theo từng loại phiếu: Đổi ca */}
            {requestType === ScheduleRequestType.ShiftSwap && (
              <div className="csr-swap-guide">
                Vui lòng ghi rõ <b>thông tin ca muốn đổi</b> (ngày/ca mong muốn hoặc người đổi cùng
                nếu có) và <b>lý do</b> ở ô bên dưới để Chủ cửa hàng xem xét phê duyệt và sắp xếp
                lại lịch làm việc.
              </div>
            )}

            {/* Khu vực các trường nhập đặc thù theo từng loại phiếu: Sự cố Check-in */}
            {requestType === ScheduleRequestType.CheckInIncident && (
              <div className="csr-detail-panel">
                <div className="csr-panel-row-header">
                  <span className="csr-panel-label">Giờ vào ca thực tế đề xuất</span>
                  <button
                    type="button"
                    className="csr-link-btn"
                    onClick={() => {
                      if (selectedSchedule?.plannedStartTime) {
                        setCheckInTime(safeFormatTime(selectedSchedule.plannedStartTime, '08:00'));
                      }
                    }}
                  >
                    Theo giờ ca chuẩn
                  </button>
                </div>

                <div>
                  <input
                    type="time"
                    className="emp-form-input csr-time-input"
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    required
                  />
                </div>

                <div className="csr-info-note csr-info-note--emerald">
                  <span>💡</span>
                  <span>
                    <strong>Mở ca ngay:</strong> Gửi đơn báo sự cố Check-in thành công sẽ tự động
                    kích hoạt giờ vào ca để bạn có thể mở ca bán hàng POS ngay lập tức. Chủ cửa hàng
                    sẽ đối soát ảnh minh chứng sau.
                  </span>
                </div>
              </div>
            )}

            {/* Khu vực các trường nhập đặc thù theo từng loại phiếu: Sự cố Check-out */}
            {requestType === ScheduleRequestType.CheckOutIncident && (
              <div className="csr-detail-panel">
                <div className="csr-panel-row-header">
                  <span className="csr-panel-label">Giờ ra ca thực tế đề xuất</span>
                  <button
                    type="button"
                    className="csr-link-btn"
                    onClick={() => {
                      if (selectedSchedule?.plannedEndTime) {
                        setCheckOutTime(safeFormatTime(selectedSchedule.plannedEndTime, '17:00'));
                      }
                    }}
                  >
                    Theo giờ ca chuẩn
                  </button>
                </div>

                <div>
                  <input
                    type="time"
                    className="emp-form-input csr-time-input"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    required
                  />
                </div>

                <div className="csr-info-note csr-info-note--blue">
                  <span>ℹ️</span>
                  <span>
                    <strong>Báo sự cố Check-out:</strong> Áp dụng khi bạn đã đóng ca POS nhưng không
                    thể quét FaceID ra về hoặc quên chấm công ra. Đơn sẽ được gửi cho Chủ duyệt để
                    chốt giờ làm thực tế.
                  </span>
                </div>
              </div>
            )}

            {/* Khu vực các trường nhập đặc thù theo từng loại phiếu: Làm thêm giờ (OT) */}
            {requestType === ScheduleRequestType.Overtime && (
              <div className="csr-detail-panel">
                <div className="csr-panel-row-header">
                  <label className="csr-panel-label">Số phút tăng ca đề xuất</label>
                  <span className="csr-ot-hours">{(overtimeMinutes / 60).toFixed(1)} giờ</span>
                </div>

                <div className="csr-ot-controls">
                  <input
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    className={`emp-form-input csr-ot-input${
                      overtimeError ? ' csr-ot-input--error' : ''
                    }`}
                    value={overtimeMinutes}
                    onChange={(e) => setOvertimeMinutes(parseInt(e.target.value, 10) || 0)}
                    required
                  />
                  <span className="csr-ot-unit">phút</span>

                  <div className="csr-ot-presets">
                    {[30, 60, 90, 120].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setOvertimeMinutes(mins)}
                        className={`csr-ot-preset-btn${
                          overtimeMinutes === mins ? ' csr-ot-preset-btn--active' : ''
                        }`}
                      >
                        +{mins}p
                      </button>
                    ))}
                  </div>
                </div>
                {overtimeError && <div className="csr-field-error">• {overtimeError}</div>}
              </div>
            )}

            {/* Khu vực nhập lý do giải trình bắt buộc kèm bộ đếm ký tự */}
            <div>
              <div className="csr-label-row">
                <label className="csr-field-label-inline">
                  Lý do giải trình <span className="csr-required-star">*</span>
                </label>
                <span
                  className={`csr-char-count${reason.length > 500 ? ' csr-char-count--over' : ''}`}
                >
                  {reason.length}/500
                </span>
              </div>
              <textarea
                className={`emp-form-textarea csr-reason-textarea${
                  reasonTouched && reasonError ? ' csr-reason-textarea--error' : ''
                }`}
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (!reasonTouched) setReasonTouched(true);
                }}
                onBlur={() => setReasonTouched(true)}
                placeholder="Nhập lý do gửi yêu cầu (tối thiểu 5 ký tự)..."
                required
              />
              {reasonTouched && reasonError && (
                <div className="csr-field-error">• {reasonError}</div>
              )}
            </div>

            {/* Khu vực chọn, xem trước thumbnail và xóa ảnh minh chứng đính kèm */}
            <div>
              <div className="csr-label-row">
                <label className="csr-evidence-label">
                  <Paperclip size={14} color="#0F766E" />
                  <span>
                    Ảnh chứng cứ / Tệp đính kèm ({evidenceImageUrls.length}/{MAX_EVIDENCE_IMAGES})
                  </span>
                </label>
                {evidenceImageUrls.length > 0 && (
                  <span className="csr-evidence-count">
                    Đã chọn {evidenceImageUrls.length} ảnh
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/jpg"
                onChange={handleFileChange}
                className="csr-file-input-hidden"
              />

              {uploadError && (
                <div className="csr-upload-error">
                  <AlertTriangle size={13} className="csr-icon-shrink" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadingImage ? (
                <div className="csr-uploading-box">
                  <Loader2 size={16} className="emp-spin-icon" />
                  <span>Đang tải ảnh lên Cloudinary...</span>
                </div>
              ) : evidenceImageUrls.length > 0 ? (
                <div className="csr-thumb-list">
                  {evidenceImageUrls.map((url, idx) => (
                    <div key={idx} className="csr-thumb-card">
                      <a href={url} target="_blank" rel="noreferrer" title="Xem ảnh lớn">
                        <img
                          src={url}
                          alt={`Minh chứng ${idx + 1}`}
                          className="csr-thumb-img"
                        />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        title="Xóa ảnh này"
                        className="csr-thumb-remove-btn"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}

                  {evidenceImageUrls.length < MAX_EVIDENCE_IMAGES && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="csr-thumb-add-btn"
                    >
                      <Plus size={16} />
                      <span>Thêm</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="csr-upload-empty-btn"
                >
                  <Paperclip size={15} color="#0F766E" />
                  <span>Chọn một hoặc nhiều ảnh từ thiết bị</span>
                  <span className="csr-upload-hint">
                    (Tối đa {MAX_EVIDENCE_IMAGES} ảnh, mỗi ảnh ≤ 5MB)
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Thanh nút thao tác cuối modal (Hủy / Gửi hoặc Lưu thay đổi) */}
          <div className="emp-modal-footer csr-modal-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary csr-footer-btn"
              onClick={onClose}
              disabled={submitting || uploadingImage}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary csr-footer-btn-submit"
              disabled={
                submitting ||
                uploadingImage ||
                Boolean(selectedOptionDisabledReason) ||
                (!selectedSchedule && mySchedules.length === 0)
              }
            >
              {submitting ? 'Đang lưu...' : editRequest ? 'Lưu thay đổi' : 'Gửi yêu cầu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateScheduleRequestModal;
