import { useCallback, useEffect, useState } from 'react';
import type { FC } from 'react';
import { History, Loader2, RefreshCw } from 'lucide-react';
import { activityLogApi } from '../api/activityLogApi';
import type {
  ActivityLogFilterState,
  ActivityLogItem,
  ActivityLogPageData,
} from '../types/activityLog.types';
import { ActivityLogFilterBar } from '../components/ActivityLogFilterBar';
import { ActivityLogTable } from '../components/ActivityLogTable';
import { ActivityLogDetailModal } from '../components/ActivityLogDetailModal';
import '../../purchase-order/purchase-order.css';
import '../../supplier/supplier.css';
import '../../../styles/so-list-page.css';

const EMPTY_DATA: ActivityLogPageData = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 20,
  filters: {
    branches: [],
    actors: [],
    modules: [],
  },
};

const DEFAULT_FILTER: ActivityLogFilterState = {
  actorId: 'ALL',
  dateRange: 'all',
  page: 1,
  pageSize: 20,
};

export const StoreActivityLogPage: FC = () => {
  const [draft, setDraft] = useState<ActivityLogFilterState>(DEFAULT_FILTER);
  const [applied, setApplied] = useState<ActivityLogFilterState>(DEFAULT_FILTER);
  const [data, setData] = useState<ActivityLogPageData>(EMPTY_DATA);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setErrorMsg('');
    activityLogApi
      .getActivityLogs(applied, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_DATA);
          setErrorMsg('Không thể tải lịch sử thao tác. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [applied, refreshTick]);

  const handleApply = useCallback(() => {
    setApplied({ ...draft, page: 1 });
  }, [draft]);

  const handleReset = useCallback(() => {
    const reset: ActivityLogFilterState = {
      actorId: 'ALL',
      dateRange: 'all',
      page: 1,
      pageSize: applied.pageSize,
    };
    setDraft(reset);
    setApplied(reset);
  }, [applied.pageSize]);

  return (
    <div
      className="po-matrix-container"
      style={{
        width: '100%',
        height: '100%',
        maxHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
        overflow: 'hidden',
      }}
    >
      <div className="so-list-header">
        <div>
          <h1 className="so-list-title">
            <History size={22} color="var(--blue-primary, #0f766e)" />
            <span>Lịch sử thao tác cửa hàng</span>
            {isLoading && (
              <Loader2
                size={16}
                className="animate-spin"
                style={{ color: 'var(--blue-primary, #0f766e)' }}
              />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          <button
            type="button"
            className="po-btn po-btn-secondary"
            style={{ borderRadius: 8 }}
            disabled={isLoading}
            onClick={() => setRefreshTick((v) => v + 1)}
          >
            <RefreshCw size={14} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <ActivityLogFilterBar
          draft={draft}
          options={data.filters}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSubmit={handleApply}
          onReset={handleReset}
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          style={{
            flexShrink: 0,
            marginBottom: 8,
            padding: '8px 12px',
            borderRadius: 8,
            background: '#fff0f0',
            border: '1px solid #ffd6d6',
            color: '#b91c1c',
            fontSize: 12.5,
          }}
        >
          {errorMsg}
        </div>
      )}

      <ActivityLogTable
        items={data.items}
        total={data.total}
        page={applied.page}
        pageSize={applied.pageSize}
        isLoading={isLoading}
        onPageChange={(nextPage) => setApplied((prev) => ({ ...prev, page: nextPage }))}
        onPageSizeChange={(nextSize) => setApplied((prev) => ({ ...prev, pageSize: nextSize, page: 1 }))}
        onSelect={setSelectedLog}
      />

      <ActivityLogDetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
};

export default StoreActivityLogPage;
