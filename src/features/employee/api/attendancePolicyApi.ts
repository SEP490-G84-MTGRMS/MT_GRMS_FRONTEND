import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import type {
  WorkHourConversionRule,
  AttendancePolicyDto,
  AttendancePolicyResponse,
  UpsertAttendancePolicyRequest,
  UpsertAttendancePolicyPayload,
  CopyAttendancePolicyRequest,
  CopyAttendancePolicyPayload,
  CopyAttendancePolicyResult,
  CopyAttendancePolicyResultDto,
} from '../types';

export type {
  WorkHourConversionRule,
  AttendancePolicyDto,
  AttendancePolicyResponse,
  UpsertAttendancePolicyRequest,
  UpsertAttendancePolicyPayload,
  CopyAttendancePolicyRequest,
  CopyAttendancePolicyPayload,
  CopyAttendancePolicyResult,
  CopyAttendancePolicyResultDto,
};

/**
 * Client gọi các API quản lý chính sách chấm công theo chi nhánh (tải cấu hình, lưu upsert và sao chép đa chi nhánh).
 */
export const attendancePolicyApi = {
  /**
   * Lấy cấu hình chính sách chấm công theo BranchId
   * GET /api/attendance-policies/branch/{branchId}
   */
  async getByBranch(branchId: string): Promise<AttendancePolicyResponse> {
    // Bước 1: Gọi API lấy cấu hình chính sách chấm công theo mã chi nhánh
    const res = await httpClient.get<ApiResponse<AttendancePolicyResponse>>(
      `/attendance-policies/branch/${branchId}`
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể tải cấu hình chấm công chi nhánh.');
  },

  /**
   * Cập nhật / tạo mới chính sách chấm công chi nhánh (Upsert)
   * PUT /api/attendance-policies/branch/{branchId}
   */
  async upsertPolicy(
    branchId: string,
    payload: UpsertAttendancePolicyRequest
  ): Promise<AttendancePolicyResponse> {
    // Bước 1: Gửi yêu cầu PUT tạo mới hoặc cập nhật cấu hình chính sách chấm công của chi nhánh
    const res = await httpClient.put<ApiResponse<AttendancePolicyResponse>>(
      `/attendance-policies/branch/${branchId}`,
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể lưu cấu hình chấm công.');
  },

  /**
   * Sao chép chính sách sang các chi nhánh khác
   * POST /api/attendance-policies/copy
   */
  async copyPolicy(
    payload: CopyAttendancePolicyRequest
  ): Promise<CopyAttendancePolicyResultDto> {
    // Bước 1: Gửi yêu cầu POST sao chép chính sách từ chi nhánh nguồn sang các chi nhánh đích
    const res = await httpClient.post<ApiResponse<CopyAttendancePolicyResultDto>>(
      '/attendance-policies/copy',
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể sao chép cấu hình chấm công.');
  },
};
