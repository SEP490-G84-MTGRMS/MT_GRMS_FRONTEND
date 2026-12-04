/**
 * Các hàm validate thuần cho form Thêm / Sửa cấu hình ca làm việc (`ShiftConfigModal`).
 * Kiểm tra: Tên ca (không phân biệt dấu trong cùng chi nhánh), Mã ca, Khung giờ & chống trùng 100%
 * ca đang hoạt động, Phạm vi chi nhánh và Mô tả ca.
 */
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { normalizeVietnameseComparison } from '../../../lib/vietnamTime';
import { calculateShiftDuration, formatTimeHHmm, hasBranchOverlap } from '../shared/shiftTimeUtils';

/**
 * Tập giá trị đầu vào của form cấu hình ca làm việc dùng cho hàm validate tổng hợp.
 */
export interface ShiftConfigFormValues {
  /** Tên ca làm việc (bắt buộc, tối đa 100 ký tự) */
  shiftName: string;
  /** Mã ca làm việc (tùy chọn, 2–30 ký tự không dấu nếu nhập) */
  shiftCode: string;
  /** Giờ bắt đầu ca theo định dạng `HH:mm` */
  startTime: string;
  /** Giờ kết thúc ca theo định dạng `HH:mm` */
  endTime: string;
  /** Danh sách mã chi nhánh áp dụng cho ca mẫu */
  selectedBranchIds: string[];
  /** Ghi chú / mô tả công việc của ca (tùy chọn, tối đa 255 ký tự) */
  description: string;
}

/**
 * Kết quả validate 5 nhóm trường của form cấu hình ca làm việc.
 * Giá trị `null` biểu thị trường hợp lệ.
 */
export interface ShiftConfigFormErrors {
  /** Thông báo lỗi của trường Tên ca */
  shiftName: string | null;
  /** Thông báo lỗi của trường Mã ca */
  shiftCode: string | null;
  /** Thông báo lỗi của khung giờ làm việc (định dạng, thời lượng hoặc trùng ca) */
  time: string | null;
  /** Thông báo lỗi của trường Phạm vi chi nhánh áp dụng */
  branches: string | null;
  /** Thông báo lỗi của trường Mô tả ca */
  description: string | null;
}

/** Biểu thức chính quy kiểm tra định dạng giờ chuẩn 24h `HH:mm` (00:00 – 23:59) */
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Biểu thức chính quy kiểm tra mã ca hợp lệ: 2–30 ký tự chữ không dấu, số, gạch ngang hoặc gạch dưới */
const SHIFT_CODE_REGEX = /^[A-Za-z0-9_-]{2,30}$/;

/**
 * Kiểm tra tính hợp lệ của Tên ca làm việc:
 * - Không được để trống, không vượt quá 100 ký tự.
 * - Không được trùng tên (so sánh chuẩn hóa tiếng Việt không dấu & không phân biệt hoa/thường)
 *   với bất kỳ ca hiện có nào giao nhau về chi nhánh áp dụng (trừ chính ca đang sửa).
 *
 * @param shiftName Tên ca người dùng nhập.
 * @param selectedBranchIds Danh sách chi nhánh đang chọn áp dụng.
 * @param existingShifts Danh sách các ca hiện có để kiểm tra trùng lặp.
 * @param editingShiftId Mã ca đang chỉnh sửa (nếu ở chế độ Sửa) để bỏ qua khi so sánh trùng.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateShiftName(
  shiftName: string,
  selectedBranchIds: string[],
  existingShifts: ShiftConfigDto[],
  editingShiftId?: string
): string | null {
  const trimmed = shiftName.trim();
  if (!trimmed) {
    return 'Tên ca làm việc không được để trống.';
  }
  if (trimmed.length > 100) {
    return 'Tên ca làm việc không được vượt quá 100 ký tự.';
  }

  const normalized = normalizeVietnameseComparison(trimmed);
  const isDuplicate = existingShifts.some((s) => {
    if (editingShiftId && s.id === editingShiftId) return false;
    if (!hasBranchOverlap(s, selectedBranchIds)) return false;
    return normalizeVietnameseComparison(s.shiftName) === normalized;
  });

  if (isDuplicate) {
    return `Tên ca '${trimmed}' đã tồn tại trong chi nhánh (không phân biệt dấu và chữ hoa/thường).`;
  }
  return null;
}

/**
 * Kiểm tra tính hợp lệ của Mã ca làm việc:
 * - Cho phép để trống (Backend tự sinh mã dạng `CA001`).
 * - Nếu có nhập: phải khớp `SHIFT_CODE_REGEX` (2–30 ký tự) và không trùng mã (uppercase)
 *   với ca khác cùng chi nhánh áp dụng.
 *
 * @param shiftCode Mã ca người dùng nhập.
 * @param selectedBranchIds Danh sách chi nhánh đang chọn áp dụng.
 * @param existingShifts Danh sách các ca hiện có để kiểm tra trùng lặp.
 * @param editingShiftId Mã ca đang chỉnh sửa (nếu có).
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateShiftCode(
  shiftCode: string,
  selectedBranchIds: string[],
  existingShifts: ShiftConfigDto[],
  editingShiftId?: string
): string | null {
  const trimmed = shiftCode.trim();
  if (!trimmed) return null; // Tùy chọn: để trống Backend tự sinh mã ca

  if (trimmed.length < 2 || trimmed.length > 30 || !SHIFT_CODE_REGEX.test(trimmed)) {
    return 'Mã ca phải từ 2 đến 30 ký tự và chỉ gồm chữ cái không dấu, số, gạch ngang/dưới.';
  }

  const upper = trimmed.toUpperCase();
  const isDuplicateCode = existingShifts.some((s) => {
    if (editingShiftId && s.id === editingShiftId) return false;
    if (!hasBranchOverlap(s, selectedBranchIds)) return false;
    return (s.shiftCode || '').toUpperCase() === upper;
  });

  if (isDuplicateCode) {
    return `Mã ca '${upper}' đã tồn tại trong chi nhánh.`;
  }
  return null;
}

/**
 * Kiểm tra tính hợp lệ của khung giờ làm việc (`startTime` – `endTime`):
 * - Bắt buộc nhập đủ 2 mốc đúng định dạng `HH:mm` và không được trùng nhau.
 * - Thời lượng tính được phải nằm trong đoạn `[0.5 giờ, 24 giờ]` (hỗ trợ ca qua đêm).
 * - Chống trùng 100% khung giờ với các ca đang hoạt động (`isActive !== false`) có giao chi nhánh.
 *
 * @param startTime Giờ bắt đầu (`HH:mm`).
 * @param endTime Giờ kết thúc (`HH:mm`).
 * @param selectedBranchIds Danh sách chi nhánh đang chọn áp dụng.
 * @param existingShifts Danh sách các ca hiện có để kiểm tra trùng khung giờ.
 * @param editingShiftId Mã ca đang chỉnh sửa (nếu có).
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateShiftTime(
  startTime: string,
  endTime: string,
  selectedBranchIds: string[],
  existingShifts: ShiftConfigDto[],
  editingShiftId?: string
): string | null {
  if (!startTime || !endTime) {
    return 'Giờ bắt đầu và giờ kết thúc ca không được để trống.';
  }
  if (!HHMM_REGEX.test(startTime) || !HHMM_REGEX.test(endTime)) {
    return 'Giờ làm việc phải có định dạng HH:mm hợp lệ (00:00 - 23:59).';
  }
  if (startTime === endTime) {
    return 'Giờ bắt đầu và giờ kết thúc ca không được trùng nhau (thời lượng ca phải lớn hơn 0).';
  }

  const { hours } = calculateShiftDuration(startTime, endTime);
  if (hours < 0.5) {
    return 'Thời lượng ca làm việc tối thiểu phải từ 0.5 giờ (30 phút).';
  }
  if (hours > 24) {
    return 'Thời lượng ca làm việc phải lớn hơn 0 và không được vượt quá 24 giờ.';
  }

  const duplicateTimeShift = existingShifts.find((s) => {
    if (editingShiftId && s.id === editingShiftId) return false;
    if (s.isActive === false) return false;
    if (!hasBranchOverlap(s, selectedBranchIds)) return false;
    return formatTimeHHmm(s.startTime, '00:00') === startTime && formatTimeHHmm(s.endTime, '00:00') === endTime;
  });

  if (duplicateTimeShift) {
    return `Khung giờ ${startTime} - ${endTime} bị trùng hoàn toàn với ca "${duplicateTimeShift.shiftName}" đang hoạt động trong chi nhánh.`;
  }
  return null;
}

/**
 * Kiểm tra phạm vi chi nhánh áp dụng: phải chọn ít nhất 1 `branchId` hợp lệ (khác rỗng).
 *
 * @param selectedBranchIds Danh sách mã chi nhánh đang chọn.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateShiftBranches(selectedBranchIds: string[]): string | null {
  const validBranchIds = selectedBranchIds.filter((id) => Boolean(id && id.trim()));
  if (validBranchIds.length === 0) {
    return 'Vui lòng chọn ít nhất một chi nhánh áp dụng.';
  }
  return null;
}

/**
 * Kiểm tra độ dài trường Mô tả ca: tối đa 255 ký tự sau khi `trim()`.
 *
 * @param description Nội dung mô tả ca người dùng nhập.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateShiftDescription(description: string): string | null {
  if (description && description.trim().length > 255) {
    return 'Mô tả ca không được vượt quá 255 ký tự.';
  }
  return null;
}

/**
 * Thực thi toàn bộ 5 hàm validate trên form cấu hình ca làm việc và gom kết quả vào một object.
 *
 * @param values Bộ giá trị hiện tại của các trường trong `ShiftConfigModal`.
 * @param existingShifts Danh sách ca hiện có để kiểm tra trùng tên/mã/khung giờ.
 * @param editingShiftId Mã ca đang sửa (nếu ở chế độ Chỉnh sửa).
 * @returns Object `ShiftConfigFormErrors` chứa lỗi từng nhóm trường.
 */
export function validateShiftConfigForm(
  values: ShiftConfigFormValues,
  existingShifts: ShiftConfigDto[],
  editingShiftId?: string
): ShiftConfigFormErrors {
  return {
    shiftName: validateShiftName(values.shiftName, values.selectedBranchIds, existingShifts, editingShiftId),
    shiftCode: validateShiftCode(values.shiftCode, values.selectedBranchIds, existingShifts, editingShiftId),
    time: validateShiftTime(values.startTime, values.endTime, values.selectedBranchIds, existingShifts, editingShiftId),
    branches: validateShiftBranches(values.selectedBranchIds),
    description: validateShiftDescription(values.description),
  };
}

/**
 * Lấy ra thông báo lỗi đầu tiên từ `ShiftConfigFormErrors` theo thứ tự ưu tiên hiển thị trên form:
 * Tên ca -> Mã ca -> Khung giờ -> Chi nhánh áp dụng -> Mô tả ca.
 *
 * @param errors Kết quả validate từ `validateShiftConfigForm`.
 * @returns Chuỗi lỗi đầu tiên hoặc `null` nếu form hoàn toàn hợp lệ.
 */
export function getFirstShiftConfigError(errors: ShiftConfigFormErrors): string | null {
  return errors.shiftName || errors.shiftCode || errors.time || errors.branches || errors.description;
}
