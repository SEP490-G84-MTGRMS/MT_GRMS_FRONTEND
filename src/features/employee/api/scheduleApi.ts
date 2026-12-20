/**
 * Client gọi API cho cụm Lịch làm việc & Chấm công (`SchedulesController`: `/api/schedules`).
 * Toàn bộ Request/Response DTO được định nghĩa tập trung trong `types/scheduleTypes.ts`
 * và `types/attendanceTypes.ts`, đồng thời re-export tại đây để tương thích ngược.
 */
import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import {
  MANUAL_ATTENDANCE_TYPE,
  ScheduleStatus,
  type ScheduleAssignment,
  type ScheduleResponse,
  type ScheduleQueryFilter,
  type UpdateScheduleRequest,
  type UpdateSchedulePayload,
  type CreateRecurringScheduleRequest,
  type CreateRecurringSchedulePayload,
  type ManualAttendanceType,
  type ManualAttendanceRequest,
  type ManualAttendancePayload,
  type ScheduleAdjustmentItem,
  type ResetAttendanceRequest,
  type ResetAttendancePayload,
  type ResetAttendanceResponse,
  type RecurringSeriesResponse,
  type SyncRecurringScheduleRequest,
  type SyncRecurringSchedulePayload,
  type SyncRecurringScheduleResponse,
} from '../types';

export { MANUAL_ATTENDANCE_TYPE, ScheduleStatus };
export type {
  ScheduleResponse,
  ScheduleQueryFilter,
  UpdateScheduleRequest,
  UpdateSchedulePayload,
  CreateRecurringScheduleRequest,
  CreateRecurringSchedulePayload,
  ManualAttendanceType,
  ManualAttendanceRequest,
  ManualAttendancePayload,
  ScheduleAdjustmentItem,
  ResetAttendanceRequest,
  ResetAttendancePayload,
  ResetAttendanceResponse,
  RecurringSeriesResponse,
  SyncRecurringScheduleRequest,
  SyncRecurringSchedulePayload,
  SyncRecurringScheduleResponse,
};

/**
 * Trả về mã màu đại diện cho ca làm việc dựa theo tên hoặc mã ca (sáng, chiều, đêm/tối, mặc định).
 */
export const getShiftColor = (nameOrCode: string = ''): string => {
  const lower = nameOrCode.toLowerCase();
  if (lower.includes('sáng') || lower.includes('sang')) return '#3B82F6';
  if (lower.includes('chiều') || lower.includes('chieu')) return '#10B981';
  if (lower.includes('đêm') || lower.includes('dem') || lower.includes('tối') || lower.includes('toi')) return '#6366F1';
  return '#F59E0B';
};

const DAY_KEYS: Array<'CN' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7'> = [
  'CN',
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
  'T7',
];

/**
 * Kiểm tra bản ghi lịch làm việc có phải là ca nghỉ phép (có lương hoặc không lương) hay không.
 */
export const isLeaveSchedule = (s: {
  status?: string | null;
  approvalType?: string | null;
  checkInMethod?: string | null;
  isLeave?: boolean | null;
}): boolean => {
  const approvalUpper = (s.approvalType || '').toUpperCase();
  const methodUpper = (s.checkInMethod || '').toUpperCase();
  return (
    Boolean(s.isLeave) ||
    approvalUpper === 'PAID_LEAVE' ||
    approvalUpper === 'UNPAID_LEAVE' ||
    methodUpper === 'MANUAL_PAID_LEAVE' ||
    methodUpper === 'MANUAL_UNPAID_LEAVE'
  );
};

/**
 * Kiểm tra một ca làm việc có thể xóa được không (không phải ca nghỉ phép, chưa chấm công và chưa hoàn thành/đang diễn ra).
 */
export const isScheduleDeletable = (s: {
  status?: string | null;
  approvalType?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: string | null;
  isLeave?: boolean | null;
}): boolean => {
  if (isLeaveSchedule(s)) return false;
  if (s.checkInTime || s.checkOutTime) return false;
  const statusLower = (s.status || '').toLowerCase();
  if (statusLower === 'completed' || statusLower === 'inprogress') return false;
  return true;
};

/**
 * Chuyển đổi DTO `ScheduleResponse` từ Backend sang ViewModel `ScheduleAssignment` phục vụ hiển thị lịch.
 */
export const mapScheduleResponseToAssignment = (s: ScheduleResponse): ScheduleAssignment => {
  // Bước 1: Xác định thứ trong tuần và chuỗi ngày hiển thị dd/MM từ ngày làm việc
  const d = new Date(s.workDate);
  const dayOfWeek = DAY_KEYS[d.getDay()] || 'T2';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dateStr = `${dd}/${mm}`;

  // Bước 2: Chuẩn hóa khung giờ dự kiến (HH:mm) và phân loại trạng thái nghỉ phép
  const startFormatted = (s.plannedStartTime || '00:00').substring(0, 5);
  const endFormatted = (s.plannedEndTime || '00:00').substring(0, 5);
  const approvalUpper = (s.approvalType || '').toUpperCase();
  const isLeave = isLeaveSchedule(s);
  const isPaidLeave =
    approvalUpper === 'PAID_LEAVE' ||
    (s.checkInMethod || '').toUpperCase() === 'MANUAL_PAID_LEAVE';

  // Bước 3: Ánh xạ đầy đủ các trường sang ViewModel ScheduleAssignment
  return {
    id: s.id,
    employeeId: s.employeeId,
    employeeName: s.employeeName || 'Nhân viên',
    employeeCode: s.employeeCode || '',
    userId: s.userId ?? null,
    shiftId: s.shiftConfigId || s.shiftCode || s.id,
    shiftConfigId: s.shiftConfigId ?? null,
    shiftCode: s.shiftCode || '',
    shiftName: s.shiftName || 'Ca làm việc',
    shiftTime: `${startFormatted} - ${endFormatted}`,
    shiftColor: getShiftColor(s.shiftName || s.shiftCode),
    plannedStartTime: s.plannedStartTime,
    plannedEndTime: s.plannedEndTime,
    durationHours: s.durationHours,
    isCheckInNextDay: s.isCheckInNextDay,
    dayOfWeek,
    dateStr,
    workDate: s.workDate,
    branchId: s.branchId,
    branchName: s.branchName || 'Chi nhánh',
    status: s.status,
    approvalType: s.approvalType,
    approvalStatus: s.approvalStatus,
    approvalReason: s.approvalReason,
    checkInTime: s.checkInTime,
    checkOutTime: s.checkOutTime,
    checkInMethod: s.checkInMethod,
    lateMinutes: s.lateMinutes,
    earlyLeaveMinutes: s.earlyLeaveMinutes,
    overtimeMinutes: s.overtimeMinutes,
    actualWorkHours: s.actualWorkHours,
    isLeave,
    isPaidLeave,
  };
};

/**
 * Tạo đối tượng query params cho API tra cứu lịch làm việc từ bộ lọc `ScheduleQueryFilter`.
 */
function buildScheduleFilterParams(filter: ScheduleQueryFilter): Record<string, string | number> {
  // Bước 1: Khởi tạo object chứa các query params hợp lệ
  const params: Record<string, string | number> = {};

  // Bước 2: Chỉ đính kèm các điều kiện lọc có giá trị (bỏ qua chi nhánh 'all' hoặc rỗng)
  if (filter.branchId && filter.branchId !== '' && filter.branchId !== 'all') {
    params.branchId = filter.branchId;
  }
  if (filter.employeeId && filter.employeeId !== '') {
    params.employeeId = filter.employeeId;
  }
  if (filter.fromDate) {
    params.fromDate = filter.fromDate;
  }
  if (filter.toDate) {
    params.toDate = filter.toDate;
  }
  if (filter.status) {
    params.status = filter.status;
  }
  if (filter.keyword) {
    params.keyword = filter.keyword;
  }
  if (filter.page) {
    params.page = filter.page;
  }
  if (filter.pageSize) {
    params.pageSize = filter.pageSize;
  }

  return params;
}

/**
 * Đối tượng tập hợp các phương thức gọi API cho module Lịch làm việc & Chấm công (`/api/schedules`).
 */
export const scheduleApi = {
  /**
   * Tra cứu danh sách lịch làm việc đầy đủ (bao gồm thông tin chấm công, check-in, check-out, đi muộn)
   * GET /api/schedules
   */
  async getRawSchedules(filter: ScheduleQueryFilter = {}): Promise<ScheduleResponse[]> {
    // Bước 1: Chuẩn hóa tham số lọc và gửi yêu cầu GET /schedules
    const res = await httpClient.get<ApiResponse<ScheduleResponse[]>>('/schedules', {
      params: buildScheduleFilterParams(filter),
    });
    // Bước 2: Trả về danh sách lịch thô nếu API phản hồi thành công, ngược lại trả mảng rỗng
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    return [];
  },

  /**
   * Tra cứu danh sách lịch làm việc đã ánh xạ sang ViewModel `ScheduleAssignment`
   * GET /api/schedules
   */
  async getSchedules(filter: ScheduleQueryFilter = {}): Promise<ScheduleAssignment[]> {
    const raw = await scheduleApi.getRawSchedules(filter);
    return raw.map(mapScheduleResponseToAssignment);
  },

  /**
   * Tra cứu danh sách `ScheduleResponse` thô của tài khoản đang đăng nhập
   * GET /api/schedules/my-schedule
   */
  async getRawMySchedules(fromDate?: string, toDate?: string): Promise<ScheduleResponse[]> {
    const params: Record<string, string> = {};
    if (fromDate) params.fromDate = fromDate;
    if (toDate) params.toDate = toDate;
    const res = await httpClient.get<ApiResponse<ScheduleResponse[]>>('/schedules/my-schedule', {
      params,
    });
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    return [];
  },

  /**
   * Đặt lịch lặp lại cho nhân viên đến ngày kết thúc chỉ định (endDate bắt buộc)
   * POST /api/schedules/recurring
   */
  async createRecurringSchedule(
    payload: CreateRecurringScheduleRequest
  ): Promise<ScheduleAssignment[]> {
    // Bước 1: Gửi payload tạo lịch lặp lại tới POST /schedules/recurring
    const res = await httpClient.post<ApiResponse<ScheduleResponse[]>>(
      '/schedules/recurring',
      payload
    );
    // Bước 2: Ánh xạ danh sách ca vừa tạo sang ScheduleAssignment hoặc ném lỗi nghiệp vụ
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data.map(mapScheduleResponseToAssignment);
    }
    throw new Error(res.data?.message || 'Khởi tạo ca làm việc lặp lại thất bại.');
  },

  /**
   * Lấy chi tiết lịch làm việc theo ID
   * GET /api/schedules/{id}
   */
  async getScheduleById(id: string): Promise<ScheduleResponse> {
    const res = await httpClient.get<ApiResponse<ScheduleResponse>>(`/schedules/${id}`);
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không tìm thấy ca làm việc.');
  },

  /**
   * Cập nhật thông tin ca làm việc
   * PUT /api/schedules/{id}
   */
  async updateSchedule(id: string, payload: UpdateScheduleRequest): Promise<ScheduleAssignment> {
    // Bước 1: Gửi dữ liệu cập nhật ca tới PUT /schedules/{id}
    const res = await httpClient.put<ApiResponse<ScheduleResponse>>(`/schedules/${id}`, payload);
    // Bước 2: Chuyển đổi kết quả sang ScheduleAssignment nếu thành công
    if (res.data?.success && res.data.data) {
      return mapScheduleResponseToAssignment(res.data.data);
    }
    throw new Error(res.data?.message || 'Cập nhật ca làm việc thất bại.');
  },

  /**
   * Xóa ca làm việc (API trả 204 No Content khi xóa thành công)
   * DELETE /api/schedules/{id}
   */
  async deleteSchedule(id: string): Promise<boolean> {
    // Bước 1: Gửi yêu cầu xóa ca tới DELETE /schedules/{id}
    const res = await httpClient.delete<ApiResponse<object>>(`/schedules/${id}`);
    // Bước 2: Kiểm tra mã trạng thái 204 hoặc cờ success từ backend
    if (res.status !== 204 && res.data && res.data.success === false) {
      throw new Error(res.data.message || 'Không thể xóa ca làm việc.');
    }
    return res.status === 204 || !!res.data?.success;
  },

  /**
   * Chấm công thủ công (Đi làm, Nghỉ phép có lương, Nghỉ phép không lương)
   * POST /api/schedules/{id}/attendance
   */
  async recordManualAttendance(
    id: string,
    payload: ManualAttendanceRequest
  ): Promise<ScheduleResponse> {
    // Bước 1: Gửi thông tin chấm công thủ công và các khoản thưởng/phạt kèm theo
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>(
      `/schedules/${id}/attendance`,
      payload
    );
    // Bước 2: Trả về bản ghi lịch đã cập nhật hoặc ném lỗi nếu thất bại
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Chấm công thủ công thất bại.');
  },

  /**
   * Hủy chấm công và đưa ca làm việc về trạng thái chờ vào ca (Published)
   * POST /api/schedules/{id}/attendance/reset
   */
  async resetManualAttendance(
    id: string,
    payload: ResetAttendanceRequest = {}
  ): Promise<ResetAttendanceResponse> {
    // Bước 1: Gửi yêu cầu reset chấm công kèm lý do (nếu có)
    const res = await httpClient.post<ApiResponse<ResetAttendanceResponse>>(
      `/schedules/${id}/attendance/reset`,
      payload
    );
    // Bước 2: Trả về kết quả reset (bao gồm cảnh báo bảng lương chưa thanh toán nếu có)
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể hủy kết quả chấm công.');
  },

  /**
   * Lấy thông tin chuỗi ca lặp lại hàng tuần của nhân viên
   * GET /api/schedules/recurring-series
   */
  async getRecurringSeries(params: {
    employeeId: string;
    shiftConfigId?: string | null;
    shiftName?: string | null;
    fromDate?: string;
    toDate?: string;
  }): Promise<RecurringSeriesResponse | null> {
    const res = await httpClient.get<ApiResponse<RecurringSeriesResponse>>(
      '/schedules/recurring-series',
      {
        params: {
          employeeId: params.employeeId,
          shiftConfigId: params.shiftConfigId || undefined,
          shiftName: params.shiftName || undefined,
          fromDate: params.fromDate || undefined,
          toDate: params.toDate || undefined,
        },
      }
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    return null;
  },

  /**
   * Đồng bộ cập nhật chuỗi ca lặp lại hàng tuần (cập nhật/thêm/bỏ các ca tương lai chưa chấm công)
   * PUT /api/schedules/recurring-sync
   */
  async syncRecurringSchedule(
    payload: SyncRecurringScheduleRequest
  ): Promise<SyncRecurringScheduleResponse> {
    // Bước 1: Gửi cấu hình chuỗi lặp mới tới PUT /schedules/recurring-sync
    const res = await httpClient.put<ApiResponse<SyncRecurringScheduleResponse>>(
      '/schedules/recurring-sync',
      payload
    );
    // Bước 2: Trả về kết quả đồng bộ chuỗi ca hoặc ném lỗi nếu thất bại
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể đồng bộ lịch lặp lại.');
  },
};
