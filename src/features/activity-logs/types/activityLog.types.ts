export type ActivityDateRange = 'all' | 'today' | '7d' | '30d';

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  actorRoleLabel: string;
  module: string;
  moduleLabel: string;
  actionType: string;
  actionTitle: string;
  targetEntity: string;
  targetId: string;
  description: string;
  branchId?: string | null;
  branchName: string;
  ipAddress: string;
  details?: {
    oldValue?: unknown;
    newValue?: unknown;
  };
}

export interface ActivityLogFilterOptions {
  branches: Array<{ id: string; name: string }>;
  actors: Array<{ id: string; name: string; roleLabel: string }>;
  modules: Array<{ value: string; label: string }>;
}

export interface ActivityLogPageData {
  items: ActivityLogItem[];
  total: number;
  page: number;
  pageSize: number;
  filters: ActivityLogFilterOptions;
}

export interface ActivityLogFilterState {
  keyword: string;
  branchId: string;
  actorId: string;
  module: string;
  dateRange: ActivityDateRange;
  page: number;
  pageSize: number;
}
