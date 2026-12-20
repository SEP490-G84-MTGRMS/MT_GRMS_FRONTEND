/**
 * Client gọi API cho cụm Phiếu yêu cầu phê duyệt ca làm việc (`ScheduleApprovalRequestsController`).
 * Bao gồm các thao tác tạo/sửa/xóa đơn của nhân viên và tra cứu/duyệt đơn của quản lý.
 */
import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import type {
  CreateScheduleApprovalRequestDto,
  ReviewScheduleApprovalRequestDto,
  ScheduleApprovalRequestDto,
  ScheduleApprovalStatus,
  PendingApprovalRequestsResponse,
  ScheduleRequestType,
} from '../types/scheduleApprovalTypes';

/**
 * Đối tượng tập hợp các phương thức gọi API quản lý phiếu yêu cầu ca làm việc (OT, sự cố Check-in/Check-out).
 */
export const scheduleApprovalApi = {
  /**
   * Nhân viên gửi đơn yêu cầu cho một ca làm việc
   */
  createRequest: async (scheduleId: string, data: CreateScheduleApprovalRequestDto): Promise<ScheduleApprovalRequestDto> => {
    // Bước 1: Gửi payload tạo đơn yêu cầu gắn với mã ca làm việc
    const res = await httpClient.post<ApiResponse<ScheduleApprovalRequestDto>>(`/schedules/${scheduleId}/requests`, data);
    // Bước 2: Trả về thông tin phiếu yêu cầu vừa được khởi tạo
    return res.data.data!;
  },

  /**
   * Cập nhật đơn yêu cầu (chỉ khi đang ở trạng thái Pending)
   */
  updateRequest: async (requestId: string, data: CreateScheduleApprovalRequestDto): Promise<ScheduleApprovalRequestDto> => {
    // Bước 1: Gửi dữ liệu chỉnh sửa tới PUT /schedule-approval-requests/{requestId}
    const res = await httpClient.put<ApiResponse<ScheduleApprovalRequestDto>>(`/schedule-approval-requests/${requestId}`, data);
    // Bước 2: Trả về phiếu yêu cầu sau khi cập nhật
    return res.data.data!;
  },

  /**
   * Xóa đơn yêu cầu (chỉ khi đang ở trạng thái Pending)
   */
  deleteRequest: async (requestId: string): Promise<boolean> => {
    // Bước 1: Gửi yêu cầu hủy/xóa phiếu đang chờ duyệt
    const res = await httpClient.delete<ApiResponse<boolean>>(`/schedule-approval-requests/${requestId}`);
    // Bước 2: Trả về kết quả boolean (mặc định false nếu không có dữ liệu)
    return res.data.data ?? false;
  },

  /**
   * Lấy lịch sử các đơn đã gửi của một ca làm việc
   */
  getRequestsByScheduleId: async (scheduleId: string): Promise<ScheduleApprovalRequestDto[]> => {
    // Bước 1: Tra cứu toàn bộ danh sách phiếu gắn với scheduleId
    const res = await httpClient.get<ApiResponse<ScheduleApprovalRequestDto[]>>(`/schedules/${scheduleId}/requests`);
    // Bước 2: Trả về mảng phiếu yêu cầu hoặc mảng rỗng
    return res.data.data ?? [];
  },

  /**
   * Quản lý lấy danh sách các đơn đang chờ phê duyệt (Pending)
   */
  getPendingRequests: async (branchId?: string, requestType?: ScheduleRequestType): Promise<PendingApprovalRequestsResponse> => {
    // Bước 1: Gọi API lấy danh sách đơn Pending kèm bộ lọc chi nhánh và loại đơn
    const res = await httpClient.get<ApiResponse<PendingApprovalRequestsResponse>>('/schedule-approval-requests/pending', {
      params: { branchId, requestType },
    });
    // Bước 2: Trả về dữ liệu phân nhóm gồm total và items
    return res.data.data ?? { total: 0, items: [] };
  },

  /**
   * Quản lý lấy danh sách tất cả các đơn yêu cầu có lọc theo Chi nhánh, Loại đơn, Trạng thái, Ngày làm việc
   */
  getAllRequests: async (
    branchId?: string,
    requestType?: ScheduleRequestType,
    status?: ScheduleApprovalStatus | 'ALL',
    workDate?: string
  ): Promise<PendingApprovalRequestsResponse> => {
    // Bước 1: Gom các tham số lọc hợp lệ (bỏ qua trạng thái 'ALL')
    const params: Record<string, any> = {};
    if (branchId) params.branchId = branchId;
    if (requestType) params.requestType = requestType;
    if (status && status !== 'ALL') params.status = status;
    if (workDate) params.workDate = workDate;

    // Bước 2: Gọi API GET /schedule-approval-requests và trả về danh sách đơn khớp điều kiện
    const res = await httpClient.get<ApiResponse<PendingApprovalRequestsResponse>>('/schedule-approval-requests', {
      params,
    });
    return res.data.data ?? { total: 0, items: [] };
  },

  /**
   * Quản lý phê duyệt hoặc từ chối đơn yêu cầu
   */
  reviewRequest: async (requestId: string, data: ReviewScheduleApprovalRequestDto): Promise<boolean> => {
    // Bước 1: Gửi quyết định duyệt/từ chối kèm ghi chú và phút OT được duyệt (nếu có)
    const res = await httpClient.post<ApiResponse<boolean>>(`/schedule-approval-requests/${requestId}/review`, data);
    // Bước 2: Trả về kết quả xử lý từ máy chủ
    return res.data.data ?? false;
  },
};
