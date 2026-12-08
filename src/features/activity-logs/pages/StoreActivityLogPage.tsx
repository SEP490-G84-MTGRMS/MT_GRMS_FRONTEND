import { useCallback, useEffect, useState } from 'react';
import type { FC } from 'react';
import { Download, History, Loader2, RefreshCw } from 'lucide-react';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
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

export const StoreActivityLogPage: FC = () => {
  const activeBranchId = useActiveBranchStore((s) => s.activeBranch?.id ?? null);
  const initialBranch = activeBranchId && activeBranchId !== 'ALL' ? activeBranchId : 'ALL';

  const [draft, setDraft] = useState<ActivityLogFilterState>({
    keyword: '',
    branchId: initialBranch,
    actorId: 'ALL',
    module: 'ALL',
    dateRange: 'all',
    page: 1,
    pageSize: 20,
  });
  const [applied, setApplied] = useState<ActivityLogFilterState>({
    keyword: '',
    branchId: initialBranch,
    actorId: 'ALL',
    module: 'ALL',
    dateRange: 'all',
    page: 1,
    pageSize: 20,
  });
  const [data, setData] = useState<ActivityLogPageData>(EMPTY_DATA);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  useEffect(() => {
    const nextBranch = activeBranchId && activeBranchId !== 'ALL' ? activeBranchId : 'ALL';
    setDraft((prev) => (prev.branchId === nextBranch ? prev : { ...prev, branchId: nextBranch, page: 1 }));
    setApplied((prev) => (prev.branchId === nextBranch ? prev : { ...prev, branchId: nextBranch, page: 1 }));
  }, [activeBranchId]);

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
      keyword: '',
      branchId: 'ALL',
      actorId: 'ALL',
      module: 'ALL',
      dateRange: 'all',
      page: 1,
      pageSize: applied.pageSize,
    };
    setDraft(reset);
    setApplied(reset);
  }, [applied.pageSize]);

  const handleExportCsv = () => {
    const cell = (value: string) => {
      const safe = /^[=+@\-\t\r\n]/.test(value) ? "'" + value : value;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const rows = data.items.map((item) => [
      new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
      item.actorName,
      item.actorRoleLabel,
      item.moduleLabel,
      item.actionTitle,
      item.description,
      item.branchName,
    ]);
    const csv = [
      ['Thời gian', 'Nhân viên', 'Vai trò', 'Chức năng', 'Thao tác', 'Nội dung', 'Chi nhánh'],
      ...rows,
    ]
      .map((r) => r.map(cell).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'THViet_Lich_Su_Thao_Tac.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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
          <button
            type="button"
            className="po-btn po-btn-primary"
            style={{ borderRadius: 8 }}
            disabled={isLoading || !data.items.length}
            onClick={handleExportCsv}
          >
            <Download size={14} />
            <span>Xuất CSV</span>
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
