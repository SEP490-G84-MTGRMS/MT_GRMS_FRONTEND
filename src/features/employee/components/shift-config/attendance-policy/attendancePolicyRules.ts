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

export type { WorkHourConversionRule };

export interface AttendanceConfig {
  // 1. Thiết lập số giờ tính công
  standardDayHours: number;
  isConvertHoursToDays: boolean;
  conversionRules: WorkHourConversionRule[];

  // 2. Cài đặt đi muộn - về sớm
  enableLateThreshold: boolean;
  lateThresholdMinutes: number;
  enableEarlyLeaveThreshold: boolean;
  earlyLeaveThresholdMinutes: number;

  // 3. Metadata đồng bộ từ AttendancePolicyResponse
  isCustomized?: boolean;
}

export type AttendanceConfigsByBranch = Record<string, AttendanceConfig>;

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

/** Giá trị mặc định đồng bộ 1-1 với BranchAttendancePolicyService.GetByBranchIdAsync bên Backend */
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

/** Alias giữ tương thích ngược */
export const EMPTY_ATTENDANCE_CONFIG = DEFAULT_ATTENDANCE_CONFIG;

/** Chuyển đổi AttendancePolicyResponse từ Backend sang AttendanceConfig của FE */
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

export function removeTieredRule(
  prev: WorkHourConversionRule[],
  id: string
): WorkHourConversionRule[] {
  const idx = prev.findIndex((r) => r.id === id);
  if (prev.length <= 2 || idx < 2) return prev;
  return normalizeTieredRules(prev.filter((r) => r.id !== id));
}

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
