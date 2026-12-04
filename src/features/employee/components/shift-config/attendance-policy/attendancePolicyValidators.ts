/**
 * Các hàm validate thuần cho cấu hình chính sách chấm công chi nhánh (`AttendanceConfigModal`).
 * Kiểm tra: Chi nhánh, Số giờ ngày công chuẩn, Ngưỡng đi muộn/về sớm, chi tiết từng mức quy đổi
 * và phát hiện chồng lấn khoảng giờ giữa các mức.
 */
import type { WorkHourConversionRule } from '../../../api/attendancePolicyApi';
import type { AttendanceConfig } from './attendancePolicyRules';

/**
 * Kết quả kiểm tra lỗi chi tiết cho từng dòng bậc quy đổi giờ làm -> ngày công,
 * dùng để tô viền đỏ chính xác từng ô input bị sai trên giao diện.
 */
export interface RuleItemErrors {
  /** `true` nếu mốc bắt đầu (`fromHours`, `fromMinutes`) sai miền giá trị hoặc vượt 24:00 */
  isFromInvalid: boolean;
  /** `true` nếu mốc kết thúc (`toHours`, `toMinutes`) của bậc dạng `range` sai miền giá trị */
  isToInvalid: boolean;
  /** `true` nếu mốc kết thúc <= mốc bắt đầu trên bậc dạng `range` */
  isRangeOrderInvalid: boolean;
  /** `true` nếu số công quy đổi (`workUnits`) <= 0, > 5 hoặc nhiều hơn 2 chữ số thập phân */
  isWorkUnitsInvalid: boolean;
  /** Tổng hợp cho biết bậc quy đổi hiện tại có ít nhất một lỗi hợp lệ hay không */
  hasError: boolean;
}

/**
 * Kết quả validate tổng thể toàn bộ danh sách bậc quy đổi giờ làm -> ngày công.
 */
export interface RulesValidationResult {
  /** Thông báo lỗi đầu tiên phát hiện được (hoặc `null` nếu toàn bộ danh sách hợp lệ) */
  error: string | null;
  /** Tập hợp `id` các bậc quy đổi bị chồng lấn khoảng giờ hoặc trùng loại `gte` */
  overlappingIds: Set<string>;
}

/**
 * Kiểm tra chi nhánh được chọn để áp dụng chính sách chấm công không bị trống.
 *
 * @param selectedBranchId Mã định danh chi nhánh đang chọn.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateBranchId(selectedBranchId: string): string | null {
  if (!selectedBranchId) {
    return 'Chi nhánh không được để trống.';
  }
  return null;
}

/**
 * Kiểm tra số giờ chuẩn của 1 ngày công: phải là số hữu hạn trong khoảng `(0, 24]`
 * và có tối đa 2 chữ số thập phân.
 *
 * @param val Số giờ chuẩn người dùng nhập.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateStandardDayHours(val: number): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0 || val > 24) {
    return 'Số giờ chuẩn của 1 ngày công phải lớn hơn 0 và không vượt quá 24 giờ.';
  }
  if (Math.abs(Math.round(val * 100) - val * 100) > 1e-9) {
    return 'Số giờ chuẩn chỉ được phép tối đa 2 chữ số thập phân.';
  }
  return null;
}

/**
 * Kiểm tra ngưỡng số phút đi muộn tối đa khi chế độ tính đi muộn đang bật:
 * bắt buộc là số nguyên trong đoạn `[0, 240]` (tối đa 4 giờ).
 *
 * @param enabled Trạng thái checkbox bật/tắt tính đi muộn.
 * @param val Số phút đi muộn người dùng nhập.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ (hoặc khi checkbox đang tắt).
 */
export function validateLateThresholdMinutes(enabled: boolean, val: number): string | null {
  if (!enabled) return null;
  if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > 240) {
    return 'Số phút đi muộn tối đa phải là số nguyên từ 0 đến 240 phút (4 giờ).';
  }
  return null;
}

/**
 * Kiểm tra ngưỡng số phút về sớm tối đa khi chế độ tính về sớm đang bật:
 * bắt buộc là số nguyên trong đoạn `[0, 240]` (tối đa 4 giờ).
 *
 * @param enabled Trạng thái checkbox bật/tắt tính về sớm.
 * @param val Số phút về sớm người dùng nhập.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ (hoặc khi checkbox đang tắt).
 */
export function validateEarlyLeaveThresholdMinutes(enabled: boolean, val: number): string | null {
  if (!enabled) return null;
  if (typeof val !== 'number' || !Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > 240) {
    return 'Số phút về sớm tối đa phải là số nguyên từ 0 đến 240 phút (4 giờ).';
  }
  return null;
}

/**
 * Chuẩn hóa số phút dung sai về số nguyên hợp lệ `[0..240]` khi checkbox đang tắt,
 * đảm bảo payload gửi lên khớp tuyệt đối với `UpsertAttendancePolicyRequestValidator` bên Backend.
 *
 * @param val Giá trị phút hiện có trong state (có thể không hợp lệ khi input bị disable).
 * @returns Chính `val` nếu là số nguyên thuộc `[0, 240]`, ngược lại trả về `0`.
 */
export function sanitizeThresholdMinutes(val: number): number {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 240) {
    return val;
  }
  return 0;
}

/**
 * Kiểm tra chi tiết tính hợp lệ của một bậc quy đổi đơn lẻ:
 * - Mốc `from`: giờ nguyên `[0..24]`, phút nguyên `[0..59]`, tổng phút <= 1440 (riêng `gte` phải < 1440).
 * - Mốc `to` (nếu `type === 'range'`): giờ nguyên `[0..24]`, phút nguyên `[0..59]`, tổng phút <= 1440 và `to > from`.
 * - Số công (`workUnits`): số hữu hạn trong `(0, 5]` và tối đa 2 chữ số thập phân.
 *
 * @param rule Bậc quy đổi giờ làm -> ngày công cần kiểm tra.
 * @returns Object `RuleItemErrors` chứa cờ lỗi chi tiết cho từng thành phần.
 */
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

/**
 * Validate toàn bộ danh sách bậc quy đổi khi bật chế độ quy đổi giờ làm thành ngày công:
 * 1. Đảm bảo danh sách không rỗng.
 * 2. Kiểm tra lỗi chi tiết từng dòng bằng `getRuleItemErrors`.
 * 3. Kiểm tra chéo giữa các dòng: tối đa 1 bậc dạng `gte`, không chồng lấn giữa các khoảng `range`
 *    và không có khoảng `range` nào vượt qua mốc bắt đầu của bậc `gte`.
 *
 * @param isConvertHoursToDays Cờ bật/tắt quy đổi giờ làm sang ngày công.
 * @param rules Danh sách bậc quy đổi hiện tại.
 * @returns `RulesValidationResult` gồm thông báo lỗi đầu tiên và tập `overlappingIds`.
 */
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

/**
 * Kiểm tra tính hợp lệ của chi nhánh nguồn và danh sách chi nhánh đích trước khi sao chép chính sách:
 * - Chi nhánh nguồn không được rỗng.
 * - Phải chọn ít nhất 1 chi nhánh đích.
 * - Danh sách chi nhánh đích không được chứa chính chi nhánh nguồn.
 *
 * @param sourceBranchId Mã chi nhánh nguồn đang cấu hình.
 * @param targetBranchIds Danh sách mã chi nhánh đích sẽ nhận bản sao.
 * @returns Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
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

/**
 * Chạy tuần tự toàn bộ các hàm validate cấu hình chính sách chấm công và trả về lỗi đầu tiên
 * theo thứ tự ưu tiên: Chi nhánh -> Số giờ chuẩn -> Đi muộn -> Về sớm -> Bậc quy đổi giờ công.
 *
 * @param selectedBranchId Mã chi nhánh đang cấu hình.
 * @param config Trạng thái cấu hình hiện tại của chi nhánh.
 * @param rules Danh sách bậc quy đổi giờ làm -> ngày công hiện tại.
 * @returns Thông báo lỗi đầu tiên phát hiện được hoặc `null` nếu toàn bộ hợp lệ.
 */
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
