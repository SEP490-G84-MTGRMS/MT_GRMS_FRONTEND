import { httpClient } from '../../../api/httpClient';
import { generateUuidV7 } from '../../../utils/uuid';
import type {
  CloseEmployeeWorkShiftRequest,
  OpenEmployeeWorkShiftRequest,
  WorkShiftEligibilityDto,
  WorkShiftHandoverSummaryDto,
  WorkShiftTillOptionDto,
} from '../types/workShiftTypes';

/** Đối tượng API client cho nghiệp vụ Mở ca, Kiểm tra điều kiện, Két quầy và Đóng ca làm việc nhân viên (`/api/hr/work-shifts`). */
export const employeeWorkShiftApi = {
  /** Kiểm tra điều kiện mở ca, bán hàng và đóng ca theo lịch chấm công HR & OT đã duyệt. */
  async checkEligibility(branchId?: string): Promise<WorkShiftEligibilityDto> {
    const res = await httpClient.get('/hr/work-shifts/eligibility', {
      params: { branchId },
    });
    return res.data?.data ?? res.data;
  },

  /** Lấy danh sách két quầy (Till) của chi nhánh kèm trạng thái đang trống/đang sử dụng để chọn khi mở ca. */
  async getBranchTills(branchId: string): Promise<WorkShiftTillOptionDto[]> {
    // Bước 1: Gọi endpoint danh sách két quầy theo chi nhánh
    const res = await httpClient.get('/hr/work-shifts/tills', {
      params: { branchId },
    });
    // Bước 2: Bóc tách payload chuẩn hóa thành mảng an toàn
    const payload = res.data?.data ?? res.data;
    return Array.isArray(payload) ? payload : [];
  },

  /** Lấy phiếu tổng hợp của ca làm việc đang mở của tài khoản hiện tại tại chi nhánh (null nếu chưa mở ca). */
  async getActiveWorkShift(branchId: string): Promise<WorkShiftHandoverSummaryDto | null> {
    const res = await httpClient.get('/hr/work-shifts/active', {
      params: { branchId },
    });
    // Giữ nguyên giá trị null khi API bọc response trong trường data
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
    // Gửi kèm Idempotency-Key (UUIDv7) để chống mở trùng ca khi bấm lặp hoặc retry mạng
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
    // Gửi kèm Idempotency-Key (UUIDv7) để chống chốt ca trùng lặp khi retry mạng
    const res = await httpClient.post(`/hr/work-shifts/${shiftId}/close`, request, {
      headers: { 'Idempotency-Key': generateUuidV7() },
    });
    return res.data?.data ?? res.data;
  },
};
