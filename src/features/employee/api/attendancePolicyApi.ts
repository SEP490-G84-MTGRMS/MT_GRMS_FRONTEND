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

export const attendancePolicyApi = {
  /**
   * Lấy cấu hình chính sách chấm công theo BranchId
   * GET /api/attendance-policies/branch/{branchId}
   */
  async getByBranch(branchId: string): Promise<AttendancePolicyResponse> {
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
