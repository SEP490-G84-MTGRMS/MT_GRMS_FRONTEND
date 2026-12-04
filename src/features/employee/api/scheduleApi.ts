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
  type CreateScheduleItemRequest,
  type CreateScheduleItemPayload,
  type UpdateScheduleRequest,
  type UpdateSchedulePayload,
  type BatchCreateScheduleRequest,
  type BatchCreateSchedulePayload,
  type CreateRecurringScheduleRequest,
  type CreateRecurringSchedulePayload,
  type PublishSchedulesRequest,
  type PublishSchedulesPayload,
  type PublishSchedulesResponse,
  type ManualAttendanceType,
  type ManualAttendanceRequest,
  type ManualAttendancePayload,
  type ResetAttendanceRequest,
  type ResetAttendancePayload,
  type ResetAttendanceResponse,
  type SelfCheckInRequest,
  type FaceIdCheckInRequest,
  type FaceIdCheckOutRequest,
  type TodayStaffDescriptorDto,
  type RecurringSeriesResponse,
  type SyncRecurringScheduleRequest,
  type SyncRecurringSchedulePayload,
  type SyncRecurringScheduleResponse,
} from '../types';

export { MANUAL_ATTENDANCE_TYPE, ScheduleStatus };
export type {
  ScheduleResponse,
  ScheduleQueryFilter,
  CreateScheduleItemRequest,
  CreateScheduleItemPayload,
  UpdateScheduleRequest,
  UpdateSchedulePayload,
  BatchCreateScheduleRequest,
  BatchCreateSchedulePayload,
  CreateRecurringScheduleRequest,
  CreateRecurringSchedulePayload,
  PublishSchedulesRequest,
  PublishSchedulesPayload,
  PublishSchedulesResponse,
  ManualAttendanceType,
  ManualAttendanceRequest,
  ManualAttendancePayload,
  ResetAttendanceRequest,
  ResetAttendancePayload,
  ResetAttendanceResponse,
  SelfCheckInRequest,
  FaceIdCheckInRequest,
  FaceIdCheckOutRequest,
  TodayStaffDescriptorDto,
  RecurringSeriesResponse,
  SyncRecurringScheduleRequest,
  SyncRecurringSchedulePayload,
  SyncRecurringScheduleResponse,
};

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

export const isLeaveSchedule = (s: {
  status?: string | null;
  approvalType?: string | null;
  checkInMethod?: string | null;
  isLeave?: boolean | null;
}): boolean => {
  const statusLower = (s.status || '').toLowerCase();
  const approvalUpper = (s.approvalType || '').toUpperCase();
  const methodUpper = (s.checkInMethod || '').toUpperCase();
  return (
    Boolean(s.isLeave) ||
    statusLower === 'onleave' ||
    approvalUpper === 'PAID_LEAVE' ||
    approvalUpper === 'UNPAID_LEAVE' ||
    methodUpper === 'MANUAL_PAID_LEAVE' ||
    methodUpper === 'MANUAL_UNPAID_LEAVE'
  );
};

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

export const mapScheduleResponseToAssignment = (s: ScheduleResponse): ScheduleAssignment => {
  const d = new Date(s.workDate);
  const dayOfWeek = DAY_KEYS[d.getDay()] || 'T2';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dateStr = `${dd}/${mm}`;

  const startFormatted = (s.plannedStartTime || '00:00').substring(0, 5);
  const endFormatted = (s.plannedEndTime || '00:00').substring(0, 5);
  const approvalUpper = (s.approvalType || '').toUpperCase();
  const isLeave = isLeaveSchedule(s);
  const isPaidLeave =
    approvalUpper === 'PAID_LEAVE' ||
    (s.checkInMethod || '').toUpperCase() === 'MANUAL_PAID_LEAVE';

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

function buildScheduleFilterParams(filter: ScheduleQueryFilter): Record<string, string | number> {
  const params: Record<string, string | number> = {};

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

export const scheduleApi = {
  /**
   * Tra cứu danh sách lịch làm việc đầy đủ (bao gồm thông tin chấm công, check-in, check-out, đi muộn)
   * GET /api/schedules
   */
  async getRawSchedules(filter: ScheduleQueryFilter = {}): Promise<ScheduleResponse[]> {
    const res = await httpClient.get<ApiResponse<ScheduleResponse[]>>('/schedules', {
      params: buildScheduleFilterParams(filter),
    });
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
   * Tra cứu lịch làm việc cá nhân của tài khoản đang đăng nhập
   * GET /api/schedules/my-schedule
   */
  async getMySchedules(fromDate?: string, toDate?: string): Promise<ScheduleAssignment[]> {
    const raw = await scheduleApi.getRawMySchedules(fromDate, toDate);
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
   * Tạo một ca làm việc đơn lẻ
   * POST /api/schedules
   */
  async createSchedule(payload: CreateScheduleItemRequest): Promise<ScheduleAssignment> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>('/schedules', payload);
    if (res.data?.success && res.data.data) {
      return mapScheduleResponseToAssignment(res.data.data);
    }
    throw new Error(res.data?.message || 'Tạo ca làm việc thất bại.');
  },

  /**
   * Phân ca hàng loạt theo danh sách
   * POST /api/schedules/batch
   */
  async batchCreateSchedules(payload: BatchCreateScheduleRequest): Promise<ScheduleAssignment[]> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse[]>>('/schedules/batch', payload);
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data.map(mapScheduleResponseToAssignment);
    }
    throw new Error(res.data?.message || 'Phân ca hàng loạt thất bại.');
  },

  /**
   * Đặt lịch lặp lại cho nhân viên đến ngày kết thúc chỉ định (endDate bắt buộc)
   * POST /api/schedules/recurring
   */
  async createRecurringSchedule(
    payload: CreateRecurringScheduleRequest
  ): Promise<ScheduleAssignment[]> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse[]>>(
      '/schedules/recurring',
      payload
    );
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
    const res = await httpClient.put<ApiResponse<ScheduleResponse>>(`/schedules/${id}`, payload);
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
    const res = await httpClient.delete<ApiResponse<object>>(`/schedules/${id}`);
    return res.status === 204 || !!res.data?.success;
  },

  /**
   * Ban hành lịch làm việc theo khoảng ngày
   * POST /api/schedules/publish
   */
  async publishSchedules(payload: PublishSchedulesRequest): Promise<PublishSchedulesResponse> {
    const res = await httpClient.post<ApiResponse<PublishSchedulesResponse>>(
      '/schedules/publish',
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Ban hành ca thất bại.');
  },

  /**
   * Chấm công thủ công (Đi làm, Nghỉ phép có lương, Nghỉ phép không lương)
   * POST /api/schedules/{id}/attendance
   */
  async recordManualAttendance(
    id: string,
    payload: ManualAttendanceRequest
  ): Promise<ScheduleResponse> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>(
      `/schedules/${id}/attendance`,
      payload
    );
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
    const res = await httpClient.post<ApiResponse<ResetAttendanceResponse>>(
      `/schedules/${id}/attendance/reset`,
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể hủy kết quả chấm công.');
  },

  /**
   * Lấy danh sách vector khuôn mặt nhân viên trong ngày theo chi nhánh (phục vụ FaceMatcher tại POS)
   * GET /api/schedules/face-id/today-descriptors?branchId=...
   */
  async getTodayStaffDescriptors(branchId: string): Promise<TodayStaffDescriptorDto[]> {
    const res = await httpClient.get<ApiResponse<TodayStaffDescriptorDto[]>>(
      '/schedules/face-id/today-descriptors',
      {
        params: { branchId },
      }
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    return [];
  },

  /**
   * Nhân viên tự chấm công vào ca trực của chính mình (khi chưa đăng ký FaceID)
   * POST /api/schedules/{id}/self-check-in
   */
  async selfCheckIn(scheduleId: string, note?: string | null): Promise<ScheduleResponse> {
    const body: SelfCheckInRequest = { note: note ?? null };
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>(
      `/schedules/${scheduleId}/self-check-in`,
      body
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Chấm công vào ca thất bại.');
  },

  /**
   * Điểm danh vào ca bằng FaceID
   * POST /api/schedules/face-id/check-in
   */
  async checkInFaceId(payload: FaceIdCheckInRequest): Promise<ScheduleResponse> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>(
      '/schedules/face-id/check-in',
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Điểm danh vào ca FaceID thất bại.');
  },

  /**
   * Điểm danh ra ca bằng FaceID
   * POST /api/schedules/face-id/check-out
   */
  async checkOutFaceId(payload: FaceIdCheckOutRequest): Promise<ScheduleResponse> {
    const res = await httpClient.post<ApiResponse<ScheduleResponse>>(
      '/schedules/face-id/check-out',
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Điểm danh ra ca FaceID thất bại.');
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
    const res = await httpClient.put<ApiResponse<SyncRecurringScheduleResponse>>(
      '/schedules/recurring-sync',
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể đồng bộ lịch lặp lại.');
  },
};
