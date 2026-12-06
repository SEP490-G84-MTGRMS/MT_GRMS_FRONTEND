/**
 * Toàn bộ kiểu cấu hình và thuật toán thuần xử lý danh sách bậc thang quy đổi giờ làm -> ngày công:
 * - Luôn cố định tối thiểu 2 mức cơ bản (Mức 1, Mức 2).
 * - Các mức 1..(n-1) dạng khoảng ("từ ... đến dưới ..."), mức cuối cùng dạng mở ("từ ... trở lên").
 * - Tự động nối mốc `from` của mức sau bằng mốc `to` của mức liền trước.
 */
import type {
  AttendancePolicyResponse,
  WorkHourConversionRule,
} from '../../../api/attendancePolicyApi';

/** Re-export kiểu quy tắc quy đổi một bậc giờ làm -> số ngày công từ API layer */
export type { WorkHourConversionRule };

/**
 * Cấu trúc state cấu hình chính sách chấm công theo từng chi nhánh ở tầng Frontend.
 * Ánh xạ trực tiếp với DTO `AttendancePolicyResponse` và `UpsertAttendancePolicyRequest`.
 */
export interface AttendanceConfig {
  /** Số giờ làm việc tiêu chuẩn của 1 ngày công hoàn chỉnh (0 < x <= 24, thường là 8 giờ) */
  standardDayHours: number;
  /** Cờ bật/tắt chế độ tự động quy đổi số giờ làm thực tế sang số ngày công theo bậc thang */
  isConvertHoursToDays: boolean;
  /** Danh sách các bậc thang quy đổi giờ làm -> ngày công (tối thiểu 2 mức) */
  conversionRules: WorkHourConversionRule[];

  /** Cờ bật/tắt áp dụng ngưỡng dung sai đi muộn */
  enableLateThreshold: boolean;
  /** Số phút trễ tối đa cho phép trước khi ghi nhận vi phạm đi muộn (0..240 phút) */
  lateThresholdMinutes: number;
  /** Cờ bật/tắt áp dụng ngưỡng dung sai về sớm */
  enableEarlyLeaveThreshold: boolean;
  /** Số phút về sớm tối đa cho phép trước giờ tan ca mà không tính vi phạm (0..240 phút) */
  earlyLeaveThresholdMinutes: number;

  /** Cờ metadata từ Backend cho biết chi nhánh đã từng tùy biến chính sách riêng hay đang dùng mặc định */
  isCustomized?: boolean;
}

/**
 * Từ điển ánh xạ `branchId` -> `AttendanceConfig`, dùng khi cần cache hoặc quản lý
 * chính sách chấm công của nhiều chi nhánh cùng lúc.
 */
export type AttendanceConfigsByBranch = Record<string, AttendanceConfig>;

/**
 * Khởi tạo danh sách 2 bậc quy đổi giờ làm -> ngày công mặc định:
 * - Mức 1 (`range`): Từ 1 giờ 0 phút đến dưới 4 giờ 30 phút -> 0.5 công.
 * - Mức 2 (`gte`): Từ 4 giờ 30 phút trở lên -> 1 công.
 *
 * @returns Mảng mới gồm 2 bậc quy đổi mặc định (tạo instance mới mỗi lần gọi để tránh mutate chung).
 */
export function createDefaultConversionRules(): WorkHourConversionRule[] {
  return [
    {
      id: 'rule-1',
      type: 'range',
      fromHours: 1,
      fromMinutes: 0,
      toHours: 4,
      toMinutes: 30,
      workUnits: 0.5,
      workUnitsLabel: '0.5 công',
    },
    {
      id: 'rule-2',
      type: 'gte',
      fromHours: 4,
      fromMinutes: 30,
      workUnits: 1,
      workUnitsLabel: '1 công',
    },
  ];
}

/**
 * Cấu hình chính sách chấm công mặc định của chi nhánh.
 * Giá trị đồng bộ 1-1 với `BranchAttendancePolicyService.GetByBranchIdAsync` bên Backend.
 */
export const DEFAULT_ATTENDANCE_CONFIG: AttendanceConfig = {
  standardDayHours: 8,
  isConvertHoursToDays: true,
  conversionRules: createDefaultConversionRules(),
  enableLateThreshold: true,
  lateThresholdMinutes: 0,
  enableEarlyLeaveThreshold: true,
  earlyLeaveThresholdMinutes: 0,
  isCustomized: false,
};

/** Alias của `DEFAULT_ATTENDANCE_CONFIG` để giữ tương thích ngược với các module gọi cũ */
export const EMPTY_ATTENDANCE_CONFIG = DEFAULT_ATTENDANCE_CONFIG;

/**
 * Chuyển đổi DTO `AttendancePolicyResponse` nhận từ Backend sang object `AttendanceConfig`
 * dùng cho state form của Frontend, đồng thời parse và chuẩn hóa danh sách bậc quy đổi.
 *
 * @param dto Dữ liệu chính sách chấm công trả về từ API `GET /api/attendance-policies/branch/{branchId}`.
 * @returns Cấu hình `AttendanceConfig` đã điền đầy đủ giá trị fallback an toàn.
 */
export function mapPolicyResponseToConfig(dto: AttendancePolicyResponse): AttendanceConfig {
  const normalizedRules = parseConversionRulesJson(dto.conversionRulesJson);
  return {
    standardDayHours: dto.standardDayHours ?? 8,
    isConvertHoursToDays: dto.isConvertHoursToDays ?? true,
    conversionRules: normalizedRules,
    enableLateThreshold: dto.enableLateThreshold ?? true,
    lateThresholdMinutes: dto.lateThresholdMinutes ?? 0,
    enableEarlyLeaveThreshold: dto.enableEarlyLeaveThreshold ?? true,
    earlyLeaveThresholdMinutes: dto.earlyLeaveThresholdMinutes ?? 0,
    isCustomized: Boolean(dto.isCustomized),
  };
}

/**
 * Chuẩn hóa danh sách bậc quy đổi giờ làm -> ngày công theo bất biến bậc thang:
 * 1. Đảm bảo luôn có ít nhất 2 bậc (bù từ danh sách mặc định nếu thiếu).
 * 2. Bậc 0 giữ mốc `from` gốc; mọi bậc `i >= 1` tự động nối `from` bằng `to` của bậc `i - 1`.
 * 3. Mọi bậc từ `0..(n-2)` bắt buộc có `type = 'range'` và mốc `to > from` (tối đa 24:00).
 * 4. Bậc cuối cùng (`n - 1`) bắt buộc có `type = 'gte'` và loại bỏ `toHours`/`toMinutes`.
 *
 * @param input Mảng bậc quy đổi thô cần chuẩn hóa.
 * @returns Mảng bậc quy đổi mới đã chuẩn hóa liên tiếp và bất biến (immutable).
 */
export function normalizeTieredRules(input: WorkHourConversionRule[]): WorkHourConversionRule[] {
  const defaults = createDefaultConversionRules();
  const base = input.length >= 2 ? input : [...input, ...defaults.slice(input.length)];
  const result: WorkHourConversionRule[] = [];

  for (let index = 0; index < base.length; index++) {
    const rule = base[index];
    const isLast = index === base.length - 1;
    const fromHours = index === 0 ? (rule.fromHours ?? 0) : (result[index - 1].toHours ?? 0);
    const fromMinutes = index === 0 ? (rule.fromMinutes ?? 0) : (result[index - 1].toMinutes ?? 0);

    if (isLast) {
      const { toHours: _th, toMinutes: _tm, ...rest } = rule;
      result.push({
        ...rest,
        type: 'gte',
        fromHours,
        fromMinutes,
      });
      continue;
    }

    const fromTotal = fromHours * 60 + fromMinutes;
    const existingToTotal = (rule.toHours ?? 0) * 60 + (rule.toMinutes ?? 0);
    const hasValidExistingTo = rule.toHours !== undefined && existingToTotal > fromTotal;
    const fallbackToTotal = Math.min(24 * 60, fromTotal + 240);

    result.push({
      ...rule,
      type: 'range',
      fromHours,
      fromMinutes,
      toHours: hasValidExistingTo ? rule.toHours! : Math.floor(fallbackToTotal / 60),
      toMinutes: hasValidExistingTo ? (rule.toMinutes ?? 0) : fallbackToTotal % 60,
    });
  }

  return result;
}

/**
 * Parse chuỗi JSON `conversionRulesJson` từ Backend thành mảng `WorkHourConversionRule`
 * và đi qua `normalizeTieredRules` để đảm bảo luôn hợp lệ ngay cả khi JSON rỗng hoặc lỗi cú pháp.
 *
 * @param json Chuỗi JSON quy tắc quy đổi lưu trong database (có thể `null` hoặc `undefined`).
 * @returns Mảng bậc quy đổi đã chuẩn hóa (tối thiểu 2 mức).
 */
export function parseConversionRulesJson(json?: string | null): WorkHourConversionRule[] {
  let parsedRules: WorkHourConversionRule[] = [];
  if (json) {
    try {
      const parsed = JSON.parse(json);
      if (Array.isArray(parsed)) {
        parsedRules = parsed;
      }
    } catch (e) {
      console.warn('Lỗi parse conversionRulesJson:', e);
    }
  }
  return normalizeTieredRules(parsedRules);
}

/**
 * Thêm một bậc quy đổi mới vào cuối danh sách bậc thang:
 * - Chuyển bậc cuối hiện tại từ dạng mở (`gte`) sang dạng khoảng (`range`) với mốc `to` tự tính.
 * - Tạo bậc cuối mới dạng mở (`gte`) bắt đầu ngay tại mốc `to` đó, tăng `workUnits` thêm 0.5 (trần 5 công).
 *
 * @param prev Danh sách bậc quy đổi hiện tại.
 * @returns Danh sách bậc quy đổi mới có thêm 1 bậc ở cuối.
 */
export function addTieredRule(prev: WorkHourConversionRule[]): WorkHourConversionRule[] {
  const normalized = normalizeTieredRules(prev);
  const prevLast = normalized[normalized.length - 1];
  const prevFromTotal = (prevLast.fromHours ?? 0) * 60 + (prevLast.fromMinutes ?? 0);

  // Tính mốc chuyển tiếp sao cho luôn lớn hơn mốc trước và <= 23:59
  const nextBoundaryTotal =
    prevFromTotal < 8 * 60
      ? 8 * 60
      : prevFromTotal + 240 < 24 * 60
        ? prevFromTotal + 240
        : Math.min(23 * 60 + 59, prevFromTotal + Math.max(1, Math.floor((24 * 60 - prevFromTotal) / 2)));

  const boundaryHours = Math.floor(nextBoundaryTotal / 60);
  const boundaryMinutes = nextBoundaryTotal % 60;
  const nextWorkUnits = Math.min(
    5,
    Math.round(((Number(prevLast.workUnits) || 1) + 0.5) * 100) / 100
  );

  const updatedPrevLast: WorkHourConversionRule = {
    ...prevLast,
    type: 'range',
    toHours: boundaryHours,
    toMinutes: boundaryMinutes,
  };

  const newLastRule: WorkHourConversionRule = {
    id: `rule-${Date.now()}-${normalized.length + 1}`,
    type: 'gte',
    fromHours: boundaryHours,
    fromMinutes: boundaryMinutes,
    workUnits: nextWorkUnits,
    workUnitsLabel: `${nextWorkUnits} công`,
  };

  return [...normalized.slice(0, -1), updatedPrevLast, newLastRule];
}

/**
 * Xóa một bậc quy đổi theo `id` (chỉ cho phép xóa từ Mức 3 trở đi để bảo toàn tối thiểu 2 mức cơ bản),
 * sau đó gọi `normalizeTieredRules` để nối lại các mốc liền kề và cập nhật lại bậc cuối thành `gte`.
 *
 * @param prev Danh sách bậc quy đổi hiện tại.
 * @param id Mã định danh `id` của bậc cần xóa.
 * @returns Danh sách bậc quy đổi mới sau khi xóa, hoặc trả về nguyên `prev` nếu không hợp lệ.
 */
export function removeTieredRule(
  prev: WorkHourConversionRule[],
  id: string
): WorkHourConversionRule[] {
  const idx = prev.findIndex((r) => r.id === id);
  if (prev.length <= 2 || idx < 2) return prev;
  return normalizeTieredRules(prev.filter((r) => r.id !== id));
}

/**
 * Cập nhật cục bộ các thuộc tính của một bậc quy đổi theo `id`.
 * Nếu mốc kết thúc (`toHours` hoặc `toMinutes`) thay đổi và tồn tại bậc liền sau,
 * tự động đồng bộ mốc bắt đầu (`fromHours`, `fromMinutes`) của bậc liền sau cho khớp liên tục.
 *
 * @param prev Danh sách bậc quy đổi hiện tại.
 * @param id Mã định danh `id` của bậc cần sửa.
 * @param updates Các trường cần cập nhật một phần trên bậc đó.
 * @returns Danh sách bậc quy đổi mới sau khi cập nhật.
 */
export function updateTieredRule(
  prev: WorkHourConversionRule[],
  id: string,
  updates: Partial<WorkHourConversionRule>
): WorkHourConversionRule[] {
  const idx = prev.findIndex((r) => r.id === id);
  if (idx === -1) return prev;
  const next = prev.map((r, i) => (i === idx ? { ...r, ...updates } : r));
  if ((updates.toHours !== undefined || updates.toMinutes !== undefined) && idx + 1 < next.length) {
    const updatedCurrent = next[idx];
    next[idx + 1] = {
      ...next[idx + 1],
      fromHours: updatedCurrent.toHours ?? 0,
      fromMinutes: updatedCurrent.toMinutes ?? 0,
    };
  }
  return next;
}
