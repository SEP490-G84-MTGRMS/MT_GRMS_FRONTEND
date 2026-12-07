import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import type { ActivityLogFilterState, ActivityLogPageData } from '../types/activityLog.types';

export const activityLogApi = {
  async getActivityLogs(
    params: ActivityLogFilterState,
    signal?: AbortSignal
  ): Promise<ActivityLogPageData> {
    const query: Record<string, string | number> = {
      dateRange: params.dateRange,
      page: params.page,
      pageSize: params.pageSize,
    };
    if (params.keyword.trim()) query.keyword = params.keyword.trim();
    if (params.branchId && params.branchId !== 'ALL') query.branchId = params.branchId;
    if (params.actorId && params.actorId !== 'ALL') query.actorId = params.actorId;
    if (params.module && params.module !== 'ALL') query.module = params.module;

    const response = await httpClient.get<ApiResponse<ActivityLogPageData>>(
      '/store-owner/activity-logs',
      { params: query, signal }
    );
    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || 'Không tải được lịch sử thao tác.');
    }
    return response.data.data;
  },
};
