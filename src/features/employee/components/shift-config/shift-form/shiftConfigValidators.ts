/**
 * Các hàm validate thuần cho form Thêm / Sửa cấu hình ca làm việc (`ShiftConfigModal`).
 * Kiểm tra: Tên ca (không dấu cùng chi nhánh), Mã ca, Khung giờ & chống trùng 100% ca đang hoạt động,
 * Phạm vi chi nhánh và Mô tả ca.
 */
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { normalizeVietnameseComparison } from '../../../lib/vietnamTime';
import { calculateShiftDuration, formatTimeHHmm, hasBranchOverlap } from '../shared/shiftTimeUtils';

export interface ShiftConfigFormValues {
  shiftName: string;
  shiftCode: string;
  startTime: string;
  endTime: string;
  selectedBranchIds: string[];
  description: string;
}

export interface ShiftConfigFormErrors {
  shiftName: string | null;
  shiftCode: string | null;
  time: string | null;
  branches: string | null;
  description: string | null;
}

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const SHIFT_CODE_REGEX = /^[A-Za-z0-9_-]{2,30}$/;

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

export function validateShiftBranches(selectedBranchIds: string[]): string | null {
  const validBranchIds = selectedBranchIds.filter((id) => Boolean(id && id.trim()));
  if (validBranchIds.length === 0) {
    return 'Vui lòng chọn ít nhất một chi nhánh áp dụng.';
  }
  return null;
}

export function validateShiftDescription(description: string): string | null {
  if (description && description.trim().length > 255) {
    return 'Mô tả ca không được vượt quá 255 ký tự.';
  }
  return null;
}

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

export function getFirstShiftConfigError(errors: ShiftConfigFormErrors): string | null {
  return errors.shiftName || errors.shiftCode || errors.time || errors.branches || errors.description;
}
