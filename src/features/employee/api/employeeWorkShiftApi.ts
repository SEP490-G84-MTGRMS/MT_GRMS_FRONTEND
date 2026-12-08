import { httpClient } from '../../../api/httpClient';
import { generateUuidV7 } from '../../../utils/uuid';
import type {
  CloseEmployeeWorkShiftRequest,
  OpenEmployeeWorkShiftRequest,
  WorkShiftEligibilityDto,
  WorkShiftHandoverSummaryDto,
} from '../types/workShiftTypes';

export const employeeWorkShiftApi = {
  /** Kiểm tra điều kiện mở ca, bán hàng và đóng ca theo lịch chấm công HR & OT đã duyệt. */
  async checkEligibility(branchId?: string): Promise<WorkShiftEligibilityDto> {
    const res = await httpClient.get('/hr/work-shifts/eligibility', {
      params: { branchId },
    });
    return res.data?.data ?? res.data;
  },

  /** Lấy phiếu tổng hợp của ca làm việc đang mở tại chi nhánh (null nếu chưa có ca mở). */
  async getActiveWorkShift(branchId: string): Promise<WorkShiftHandoverSummaryDto | null> {
    const res = await httpClient.get('/hr/work-shifts/active', {
      params: { branchId },
    });
    if (res.data && typeof res.data === 'object' && 'data' in res.data) {
      return res.data.data ?? null;
    }
    return res.data || null;
  },

  /** Lấy phiếu bàn giao ca 4 khối (Bán hàng, Phiếu thu, Phiếu chi, Trả hàng) theo ID ca. */
  async getHandoverSummary(shiftId: string): Promise<WorkShiftHandoverSummaryDto> {
    const res = await httpClient.get(`/hr/work-shifts/${shiftId}/handover-summary`);
    return res.data?.data ?? res.data;
  },

  /** Mở ca làm việc mới cho nhân viên (Backend tự gắn két quầy FinanceAccounts & lịch HR). */
  async openWorkShift(request: OpenEmployeeWorkShiftRequest): Promise<WorkShiftHandoverSummaryDto> {
    const res = await httpClient.post('/hr/work-shifts/open', request, {
      headers: { 'Idempotency-Key': generateUuidV7() },
    });
    return res.data?.data ?? res.data;
  },

  /** Chốt ca làm việc, khóa số liệu 4 khối và phân bổ tiền để lại két / nộp két sắt. */
  async closeWorkShift(
    shiftId: string,
    request: CloseEmployeeWorkShiftRequest
  ): Promise<WorkShiftHandoverSummaryDto> {
    const res = await httpClient.post(`/hr/work-shifts/${shiftId}/close`, request, {
      headers: { 'Idempotency-Key': generateUuidV7() },
    });
    return res.data?.data ?? res.data;
  },
};
