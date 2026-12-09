/**
 * Các hàm thuần kiểm tra hợp lệ và tương thích loại phiếu yêu cầu ca làm việc:
 * - Ma trận tương thích loại đơn theo trạng thái ca và các đơn đang chờ / đã duyệt;
 * - Validate lý do giải trình, số phút OT, tệp ảnh minh chứng;
 * - Chuẩn hóa tiền tố ngày ISO và dựng payload gửi lên API tạo / cập nhật đơn.
 */
import {
  ScheduleRequestType,
  ScheduleApprovalStatus,
  type CreateScheduleApprovalRequestDto,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { formatLocalDateIso, getVietnamToday } from '../../../lib/vietnamTime';
import { safeFormatTime } from '../shared/approvalRequestMeta';

/**
 * Thông tin tối thiểu của một ca làm việc được chọn để tạo hoặc chỉnh sửa phiếu yêu cầu.
 * Dùng chung cho dropdown chọn ca cá nhân, ca truyền trực tiếp từ lịch và ca suy ra từ đơn chỉnh sửa.
 */
export interface ScheduleSelectionItem {
  /** Mã định danh ca làm việc (ScheduleId) */
  id: string;
  /** Ngày làm việc của ca (định dạng ISO `YYYY-MM-DD` hoặc chuỗi ngày từ API) */
  workDate: string;
  /** Tên hiển thị của ca làm việc (ví dụ: Ca sáng, Ca chiều) */
  shiftName: string;
  /** Mã chi nhánh nơi ca làm việc diễn ra */
  branchId: string;
  /** Giờ bắt đầu dự kiến của ca (HH:mm hoặc HH:mm:ss) */
  plannedStartTime?: string | null;
  /** Giờ kết thúc dự kiến của ca (HH:mm hoặc HH:mm:ss) */
  plannedEndTime?: string | null;
  /** Mã nhân viên được phân ca */
  employeeId: string;
  /** Trạng thái hiện tại của ca (ví dụ: Scheduled, InProgress, Completed, OnLeave, Cancelled) */
  status?: string | null;
  /** Thời điểm nhân viên đã check-in thực tế (nếu có) */
  checkInTime?: string | null;
  /** Thời điểm nhân viên đã check-out thực tế (nếu có) */
  checkOutTime?: string | null;
  /** Phương thức check-in (ví dụ: MANUAL, INCIDENT_PENDING, INCIDENT_EXPLAINED) */
  checkInMethod?: string | null;
  /** Phương thức check-out (ví dụ: MANUAL, INCIDENT_PENDING, INCIDENT_EXPLAINED) */
  checkOutMethod?: string | null;
  /** Loại phê duyệt/phân loại ca (ví dụ: OVERTIME_SHIFT, OVERTIME, INCIDENT_RESOLVED) */
  approvalType?: string | null;
}

/** Số lượng ảnh minh chứng tối đa được phép đính kèm trong một phiếu yêu cầu */
export const MAX_EVIDENCE_IMAGES = 8;

/** Dung lượng tối đa của mỗi tệp ảnh minh chứng tính theo byte (5MB) */
export const MAX_EVIDENCE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** Danh sách định dạng MIME hợp lệ cho ảnh minh chứng tải lên */
export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/jpg',
];

/**
 * Chuẩn hóa chuỗi ngày làm việc về tiền tố ngày ISO `YYYY-MM-DD` để ghép với giờ vào/ra ca.
 * Hỗ trợ các định dạng đầu vào: `YYYY-MM-DD...`, `DD/MM/YYYY`, `DD/MM`; nếu trống hoặc không khớp
 * sẽ fallback về ngày hiện tại theo múi giờ Việt Nam.
 *
 * @param workDate Chuỗi ngày làm việc cần chuẩn hóa
 * @returns Chuỗi ngày định dạng `YYYY-MM-DD`
 */
export function resolveIsoDatePrefix(workDate?: string | null): string {
  const raw = (workDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const dmyFull = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyFull) {
    return `${dmyFull[3]}-${dmyFull[2].padStart(2, '0')}-${dmyFull[1].padStart(2, '0')}`;
  }
  const dmyShort = raw.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (dmyShort) {
    const year = getVietnamToday().getFullYear();
    return `${year}-${dmyShort[2].padStart(2, '0')}-${dmyShort[1].padStart(2, '0')}`;
  }
  return formatLocalDateIso(getVietnamToday());
}

/**
 * Kiểm tra tính hợp lệ của lý do giải trình trong phiếu yêu cầu:
 * bắt buộc nhập, tối thiểu 5 ký tự sau khi trim và không vượt quá 500 ký tự.
 *
 * @param reason Nội dung lý do giải trình người dùng nhập
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ
 */
export function validateReason(
  reason: string,
  requestType?: ScheduleRequestType
): string | null {
  const isRequired =
    requestType === undefined || requestType === ScheduleRequestType.Overtime;

  if (isRequired && !reason.trim()) {
    return 'Vui lòng nhập lý do giải trình.';
  }
  if (isRequired && reason.trim().length < 5) {
    return 'Lý do giải trình tối thiểu 5 ký tự.';
  }
  if (reason.length > 500) {
    return 'Lý do giải trình không vượt quá 500 ký tự.';
  }
  return null;
}

/**
 * Kiểm tra tính hợp lệ của số phút làm thêm giờ (OT):
 * chỉ áp dụng khi loại phiếu là `Overtime`, yêu cầu nằm trong khoảng từ 15 đến 480 phút.
 *
 * @param requestType Loại phiếu yêu cầu đang chọn
 * @param overtimeMinutes Số phút OT đề xuất
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ
 */
export function validateOvertimeMinutes(
  requestType: ScheduleRequestType,
  overtimeMinutes: number
): string | null {
  if (
    requestType === ScheduleRequestType.Overtime &&
    (overtimeMinutes < 15 || overtimeMinutes > 480)
  ) {
    return 'Số phút làm thêm giờ (OT) phải từ 15 đến 480 phút.';
  }
  return null;
}

/**
 * Kiểm tra danh sách tệp ảnh minh chứng sắp tải lên về tổng số lượng ảnh,
 * định dạng MIME hợp lệ và giới hạn dung lượng mỗi tệp (≤ 5MB).
 *
 * @param files Danh sách tệp mới người dùng vừa chọn
 * @param currentCount Số lượng ảnh minh chứng đã đính kèm trước đó
 * @returns Thông báo lỗi đầu tiên phát hiện được hoặc `null` nếu toàn bộ hợp lệ
 */
export function validateEvidenceFiles(files: File[], currentCount: number): string | null {
  if (currentCount + files.length > MAX_EVIDENCE_IMAGES) {
    return `Tối đa chỉ được đính kèm ${MAX_EVIDENCE_IMAGES} ảnh.`;
  }
  for (const file of files) {
    if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type)) {
      return `Tệp "${file.name}" không hợp lệ. Chỉ chấp nhận tệp ảnh (.jpg, .jpeg, .png, .webp).`;
    }
    if (file.size > MAX_EVIDENCE_FILE_SIZE_BYTES) {
      return `Tệp "${file.name}" vượt quá dung lượng 5MB.`;
    }
  }
  return null;
}

/**
 * Đánh giá ma trận tương thích và trả về lý do khóa (disable) một loại phiếu yêu cầu
 * dựa trên chế độ chỉnh sửa, trạng thái hiện tại của ca làm việc và các đơn đang chờ / đã duyệt của ca đó.
 * Trả về `null` nếu loại phiếu hợp lệ để chọn.
 *
 * @param params Tham số kiểm tra gồm loại phiếu cần xét, ca đang chọn, danh sách đơn hiện có và đơn đang sửa (nếu có)
 * @returns Lý do không thể chọn loại phiếu hoặc `null` nếu được phép chọn
 */
export function getOptionDisabledReason(params: {
  optType: ScheduleRequestType;
  selectedSchedule: ScheduleSelectionItem | null;
  existingRequests: ScheduleApprovalRequestDto[];
  editRequest?: ScheduleApprovalRequestDto | null;
}): string | null {
  const { optType, selectedSchedule, existingRequests, editRequest } = params;

  if (editRequest) {
    return optType !== editRequest.requestType ? 'Không thể đổi loại phiếu khi chỉnh sửa' : null;
  }
  if (!selectedSchedule) return null;

  const pendingRequests = existingRequests.filter(
    (r) => r.status === ScheduleApprovalStatus.Pending
  );
  const approvedRequests = existingRequests.filter(
    (r) => r.status === ScheduleApprovalStatus.Approved
  );
  const rejectedRequests = existingRequests.filter(
    (r) => r.status === ScheduleApprovalStatus.Rejected
  );

  if (pendingRequests.some((r) => r.requestType === optType)) {
    return 'Đã có đơn cùng loại đang chờ duyệt';
  }

  if (selectedSchedule.status === 'Cancelled') {
    return 'Ca làm việc đã bị hủy';
  }

  if (selectedSchedule.status === 'OnLeave') {
    return 'Ca đang ở trạng thái nghỉ phép';
  }

  if (optType === ScheduleRequestType.CheckInIncident) {
    if (approvedRequests.some((r) => r.requestType === ScheduleRequestType.CheckInIncident)) {
      return 'Yêu cầu Vào ca đã được duyệt';
    }
    if (rejectedRequests.some((r) => r.requestType === ScheduleRequestType.CheckInIncident)) {
      return 'Yêu cầu Vào ca đã bị từ chối — liên hệ Chủ cửa hàng nếu cần điều chỉnh';
    }
  }

  if (optType === ScheduleRequestType.CheckOutIncident) {
    if (approvedRequests.some((r) => r.requestType === ScheduleRequestType.CheckOutIncident)) {
      return 'Yêu cầu Ra ca đã được duyệt';
    }
    if (rejectedRequests.some((r) => r.requestType === ScheduleRequestType.CheckOutIncident)) {
      return 'Yêu cầu Ra ca đã bị từ chối — liên hệ Chủ cửa hàng nếu cần điều chỉnh';
    }
  }

  if (optType === ScheduleRequestType.Overtime) {
    if (selectedSchedule.approvalType?.toUpperCase() === 'OVERTIME_SHIFT') {
      return 'Ca này là ca tăng ca (OVERTIME_SHIFT), không thể gửi thêm đơn OT';
    }
    const normalizedStatus = (selectedSchedule.status ?? '').toUpperCase();
    const hasCheckedIn =
      Boolean(selectedSchedule.checkInTime) ||
      normalizedStatus === 'INPROGRESS' ||
      normalizedStatus === 'COMPLETED' ||
      pendingRequests.some((r) => r.requestType === ScheduleRequestType.CheckInIncident) ||
      approvedRequests.some((r) => r.requestType === ScheduleRequestType.CheckInIncident);
    if (!hasCheckedIn) {
      return 'Cần Check-in vào ca trước khi gửi đơn OT (OT trước ca do Chủ tạo ca OT)';
    }
  }

  return null;
}

/**
 * Đóng gói dữ liệu từ form tạo/chỉnh sửa thành DTO chuẩn `CreateScheduleApprovalRequestDto`
 * để gửi lên API `createRequest` hoặc `updateRequest`, bao gồm các trường đặc thù theo từng loại đơn
 * (nghỉ phép, sự cố check-in, sự cố check-out, làm thêm giờ OT).
 *
 * @param params Dữ liệu các trường form hiện tại và thông tin ca làm việc đang áp dụng
 * @returns Payload DTO sẵn sàng gửi lên backend
 */
export function buildScheduleRequestPayload(params: {
  requestType: ScheduleRequestType;
  reason: string;
  evidenceImageUrls: string[];
  selectedSchedule: ScheduleSelectionItem;
  checkInTime: string;
  checkOutTime: string;
  overtimeMinutes: number;
}): CreateScheduleApprovalRequestDto {
  const {
    requestType,
    reason,
    evidenceImageUrls,
    selectedSchedule,
    checkInTime,
    checkOutTime,
    overtimeMinutes,
  } = params;

  const payload: CreateScheduleApprovalRequestDto = {
    requestType,
    reason: reason.trim(),
    evidenceImageUrls: evidenceImageUrls.length > 0 ? evidenceImageUrls : null,
  };

  if (requestType === ScheduleRequestType.CheckInIncident) {
    const datePrefix = resolveIsoDatePrefix(selectedSchedule.workDate);
    payload.requestedCheckInTime = `${datePrefix}T${safeFormatTime(checkInTime, '08:00')}:00`;
  } else if (requestType === ScheduleRequestType.CheckOutIncident) {
    const baseDatePrefix = resolveIsoDatePrefix(selectedSchedule.workDate);
    const formattedOut = safeFormatTime(checkOutTime, '17:00');
    const formattedPlannedStart = safeFormatTime(selectedSchedule.plannedStartTime, '08:00');
    const formattedPlannedEnd = safeFormatTime(selectedSchedule.plannedEndTime, '17:00');

    const toMinutes = (hhmm: string): number => {
      const parts = hhmm.split(':');
      const h = Number(parts[0]) || 0;
      const m = Number(parts[1]) || 0;
      return h * 60 + m;
    };

    const outMinutes = toMinutes(formattedOut);
    const startMinutes = toMinutes(formattedPlannedStart);
    const endMinutes = toMinutes(formattedPlannedEnd);
    const isOvernightShift = endMinutes <= startMinutes;

    let checkOutDatePrefix = baseDatePrefix;
    if (isOvernightShift && outMinutes < startMinutes) {
      const dateParts = baseDatePrefix.split('-').map(Number);
      if (dateParts.length === 3 && !dateParts.some(Number.isNaN)) {
        const nextDay = new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2] + 1));
        const y = nextDay.getUTCFullYear();
        const m = String(nextDay.getUTCMonth() + 1).padStart(2, '0');
        const d = String(nextDay.getUTCDate()).padStart(2, '0');
        checkOutDatePrefix = `${y}-${m}-${d}`;
      }
    }

    payload.requestedCheckOutTime = `${checkOutDatePrefix}T${formattedOut}:00`;
  } else if (requestType === ScheduleRequestType.Overtime) {
    payload.requestedOvertimeMinutes = overtimeMinutes;
  }

  return payload;
}
