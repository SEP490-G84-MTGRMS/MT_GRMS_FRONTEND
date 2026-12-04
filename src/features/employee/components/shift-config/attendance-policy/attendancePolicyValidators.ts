/**
 * Các hàm validate thuần cho cấu hình chính sách chấm công chi nhánh (`AttendanceConfigModal`).
 * Kiểm tra: Chi nhánh, Số giờ ngày công chuẩn, Ngưỡng đi muộn/về sớm, chi tiết từng mức quy đổi
 * và phát hiện chồng lấn khoảng giờ giữa các mức.
 */
import type { WorkHourConversionRule } from '../../../api/attendancePolicyApi';
import type { AttendanceConfig } from './attendancePolicyRules';

export interface RuleItemErrors {
  isFromInvalid: boolean;
  isToInvalid: boolean;
  isRangeOrderInvalid: boolean;
  isWorkUnitsInvalid: boolean;
  hasError: boolean;
}

export interface RulesValidationResult {
  error: string | null;
  overlappingIds: Set<string>;
}

export function validateBranchId(selectedBranchId: string): string | null {
  if (!selectedBranchId) {
    return 'Chi nhánh không được để trống.';
  }
  return null;
}

export function validateStandardDayHours(val: number): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0 || val > 24) {
    return 'Số giờ chuẩn của 1 ngày công phải lớn hơn 0 và không vượt quá 24 giờ.';
  }
  if (Math.abs(Math.round(val * 100) - val * 100) > 1e-9) {
    return 'Số giờ chuẩn chỉ được phép tối đa 2 chữ số thập phân.';
  }
  return null;
}

export function validateLateThresholdMinutes(enabled: boolean, val: number): string | null {
  if (!enabled) return null;
  if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > 240) {
    return 'Số phút đi muộn tối đa phải là số nguyên từ 0 đến 240 phút (4 giờ).';
  }
  return null;
}

export function validateEarlyLeaveThresholdMinutes(enabled: boolean, val: number): string | null {
  if (!enabled) return null;
  if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > 240) {
    return 'Số phút về sớm tối đa phải là số nguyên từ 0 đến 240 phút (4 giờ).';
  }
  return null;
}

/**
 * Chuẩn hóa số phút dung sai về số nguyên hợp lệ [0..240] khi checkbox đang tắt,
 * đảm bảo khớp tuyệt đối với UpsertAttendancePolicyRequestValidator bên Backend.
 */
export function sanitizeThresholdMinutes(val: number): number {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 240) {
    return val;
  }
  return 0;
}

export function getRuleItemErrors(rule: WorkHourConversionRule): RuleItemErrors {
  const fromH = rule.fromHours ?? 0;
  const fromM = rule.fromMinutes ?? 0;
  const fromTotal = fromH * 60 + fromM;

  const isFromInvalid =
    typeof fromH !== 'number' ||
    typeof fromM !== 'number' ||
    !Number.isInteger(fromH) ||
    !Number.isInteger(fromM) ||
    fromH < 0 ||
    fromH > 24 ||
    fromM < 0 ||
    fromM > 59 ||
    fromTotal > 1440 ||
    (rule.type === 'gte' && fromTotal >= 1440);

  const isWorkUnitsInvalid =
    typeof rule.workUnits !== 'number' ||
    !Number.isFinite(rule.workUnits) ||
    rule.workUnits <= 0 ||
    rule.workUnits > 5 ||
    Math.abs(Math.round(rule.workUnits * 100) - rule.workUnits * 100) > 1e-9;

  let isToInvalid = false;
  let isRangeOrderInvalid = false;

  if (rule.type === 'range') {
    const toH = rule.toHours ?? 0;
    const toM = rule.toMinutes ?? 0;
    const toTotal = toH * 60 + toM;

    isToInvalid =
      typeof toH !== 'number' ||
      typeof toM !== 'number' ||
      !Number.isInteger(toH) ||
      !Number.isInteger(toM) ||
      toH < 0 ||
      toH > 24 ||
      toM < 0 ||
      toM > 59 ||
      toTotal > 1440;

    if (!isFromInvalid && !isToInvalid && toTotal <= fromTotal) {
      isRangeOrderInvalid = true;
    }
  }

  return {
    isFromInvalid,
    isToInvalid,
    isRangeOrderInvalid,
    isWorkUnitsInvalid,
    hasError: isFromInvalid || isToInvalid || isRangeOrderInvalid || isWorkUnitsInvalid,
  };
}

export function validateConversionRules(
  isConvertHoursToDays: boolean,
  rules: WorkHourConversionRule[]
): RulesValidationResult {
  const emptyResult: RulesValidationResult = { error: null, overlappingIds: new Set<string>() };
  if (!isConvertHoursToDays) return emptyResult;

  if (!rules || rules.length === 0) {
    return {
      error: 'Vui lòng thêm ít nhất một quy tắc quy đổi giờ làm thành ngày công.',
      overlappingIds: new Set<string>(),
    };
  }

  const ranges: { index: number; id: string; fromTotal: number; toTotal: number }[] = [];
  const gteRules: { index: number; id: string; fromTotal: number }[] = [];

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    const err = getRuleItemErrors(r);
    if (err.isWorkUnitsInvalid) {
      return {
        error: `Số công quy đổi ở Dòng ${i + 1} phải lớn hơn 0, không vượt quá 5 và tối đa 2 chữ số thập phân.`,
        overlappingIds: new Set<string>(),
      };
    }
    if (err.isRangeOrderInvalid) {
      return {
        error: `Quy tắc quy đổi công không hợp lệ ở Dòng ${i + 1}: mốc giờ kết thúc phải lớn hơn mốc giờ bắt đầu.`,
        overlappingIds: new Set<string>(),
      };
    }
    if (err.isFromInvalid) {
      return {
        error: `Mốc giờ/phút bắt đầu trong quy tắc quy đổi công không hợp lệ (Dòng ${i + 1}, tối đa 24:00).`,
        overlappingIds: new Set<string>(),
      };
    }
    if (err.isToInvalid) {
      return {
        error: `Mốc giờ/phút kết thúc trong quy tắc quy đổi công không hợp lệ (Dòng ${i + 1}, tối đa 24:00).`,
        overlappingIds: new Set<string>(),
      };
    }

    const fromTotal = (r.fromHours ?? 0) * 60 + (r.fromMinutes ?? 0);
    if (r.type === 'gte') {
      gteRules.push({ index: i + 1, id: r.id, fromTotal });
    } else {
      const toTotal = (r.toHours ?? 0) * 60 + (r.toMinutes ?? 0);
      ranges.push({ index: i + 1, id: r.id, fromTotal, toTotal });
    }
  }

  const overlappingIds = new Set<string>();
  let firstCrossError: string | null = null;

  if (gteRules.length > 1) {
    gteRules.forEach((g) => overlappingIds.add(g.id));
    firstCrossError = "Chỉ được cấu hình tối đa một quy tắc dạng 'Từ ... giờ trở lên'.";
  }

  const activeGte = gteRules.length === 1 ? gteRules[0] : null;
  for (let i = 0; i < ranges.length; i++) {
    if (activeGte && ranges[i].toTotal > activeGte.fromTotal) {
      overlappingIds.add(ranges[i].id);
      overlappingIds.add(activeGte.id);
      if (!firstCrossError) {
        firstCrossError = `Khoảng giờ quy đổi ở Dòng ${ranges[i].index} đang chồng lấn lên mốc 'Từ ... giờ trở lên'.`;
      }
    }
    for (let j = i + 1; j < ranges.length; j++) {
      if (Math.max(ranges[i].fromTotal, ranges[j].fromTotal) < Math.min(ranges[i].toTotal, ranges[j].toTotal)) {
        overlappingIds.add(ranges[i].id);
        overlappingIds.add(ranges[j].id);
        if (!firstCrossError) {
          firstCrossError = `Các khoảng giờ quy đổi công không được chồng lấn lên nhau (Dòng ${ranges[i].index} và Dòng ${ranges[j].index}).`;
        }
      }
    }
  }

  return { error: firstCrossError, overlappingIds };
}

export function validateCopyPolicyTargets(
  sourceBranchId: string,
  targetBranchIds: string[]
): string | null {
  if (!sourceBranchId) {
    return 'Chi nhánh nguồn không được để trống.';
  }
  if (targetBranchIds.length === 0) {
    return 'Vui lòng chọn ít nhất một chi nhánh đích để sao chép.';
  }
  if (targetBranchIds.includes(sourceBranchId)) {
    return 'Danh sách chi nhánh đích không được chứa chi nhánh nguồn.';
  }
  return null;
}

export function getFirstPolicyConfigError(
  selectedBranchId: string,
  config: AttendanceConfig,
  rules: WorkHourConversionRule[]
): string | null {
  return (
    validateBranchId(selectedBranchId) ||
    validateStandardDayHours(config.standardDayHours) ||
    validateLateThresholdMinutes(config.enableLateThreshold, config.lateThresholdMinutes) ||
    validateEarlyLeaveThresholdMinutes(config.enableEarlyLeaveThreshold, config.earlyLeaveThresholdMinutes) ||
    validateConversionRules(config.isConvertHoursToDays, rules).error
  );
}
