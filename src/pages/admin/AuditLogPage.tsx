import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { AuditLogTable, AuditLogDetailModal } from '../../features/admin/components';
import { auditApi, type AuditLogPageData } from '../../features/admin/api/auditApi';
import type { AuditLogItem, AuditFilterParams } from '../../features/admin/types/audit.types';
import { TablePagination } from '../../components/common';
import { SelectDropdown, type SelectDropdownOption } from '../../components/common/SelectDropdown';
import './adminPlans.css';
import './auditLog.css';

const emptyPage: AuditLogPageData = { items: [], total: 0, page: 1, pageSize: 20, actionTypes: [] };

const SCOPE_OPTIONS: SelectDropdownOption[] = [
  { value: 'ALL', label: 'Tất cả phạm vi' },
  { value: 'PLATFORM', label: 'Nền tảng (Admin & SaaS)' },
  { value: 'TENANT', label: 'Hoạt động cửa hàng' },
];

const DATE_RANGE_OPTIONS: SelectDropdownOption[] = [
  { value: 'all', label: 'Toàn bộ thời gian' },
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày gần nhất' },
  { value: '30d', label: '30 ngày gần nhất' },
];

interface AppliedAuditFilter {
  keyword: string;
  actionType: string;
  scope: 'ALL' | 'PLATFORM' | 'TENANT';
  dateRange: AuditFilterParams['dateRange'];
  page: number;
  pageSize: number;
}

export const AuditLogPage = () => {
  // Giá trị trên thanh lọc (chỉ gọi API khi bấm Tìm kiếm)
  const [keywordInput, setKeywordInput] = useState('');
  const [scopeInput, setScopeInput] = useState<'ALL' | 'PLATFORM' | 'TENANT'>('ALL');
  const [actionTypeInput, setActionTypeInput] = useState('ALL');
  const [dateRangeInput, setDateRangeInput] = useState<AuditFilterParams['dateRange']>('all');

  // Bộ lọc đang áp dụng để gọi API
  const [appliedFilter, setAppliedFilter] = useState<AppliedAuditFilter>({
    keyword: '',
    actionType: 'ALL',
    scope: 'ALL',
    dateRange: 'all',
    page: 1,
    pageSize: 20,
  });

  const [data, setData] = useState<AuditLogPageData>(emptyPage);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    auditApi
      .getAuditLogs(
        {
          keyword: appliedFilter.keyword,
          actionType: appliedFilter.actionType,
          scope: appliedFilter.scope,
          dateRange: appliedFilter.dateRange,
          page: appliedFilter.page,
          pageSize: appliedFilter.pageSize,
        },
        controller.signal,
      )
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(emptyPage);
          setError('Không tải được nhật ký kiểm toán. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [appliedFilter, refreshTick]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAppliedFilter((prev) => ({
      ...prev,
      keyword: keywordInput.trim(),
      scope: scopeInput,
      actionType: actionTypeInput,
      dateRange: dateRangeInput,
      page: 1,
    }));
  };

  const actionOptions: SelectDropdownOption[] = [
    { value: 'ALL', label: 'Tất cả hành động' },
  ];
  const seenActions = new Set<string>(['ALL']);
  for (const action of data.actionTypes) {
    if (!seenActions.has(action)) {
      seenActions.add(action);
      actionOptions.push({ value: action, label: action });
    }
  }
  if (actionTypeInput !== 'ALL' && !seenActions.has(actionTypeInput)) {
    actionOptions.push({ value: actionTypeInput, label: actionTypeInput });
  }

  return (
    <div className="admin-plans admin-audit-logs">
      <header className="plans-hero">
        <div>
          <p className="plans-eyebrow">GIÁM SÁT NỀN TẢNG</p>
          <h1>Nhật ký kiểm toán</h1>
          <p>Tra cứu lịch sử thao tác, người thực hiện và dữ liệu thay đổi trên hệ thống.</p>
        </div>
        <div className="plans-toolbar-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-btn-square"
            onClick={() => setRefreshTick((value) => value + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={16} /> Làm mới
          </button>
        </div>
      </header>

      <form className="plans-toolbar audit-toolbar" onSubmit={handleSearchSubmit}>
        <label className="plans-search" style={{ borderRadius: 8 }}>
          <Search size={17} />
          <input
            aria-label="Tìm nhật ký"
            value={keywordInput}
            maxLength={200}
            onChange={(event) => setKeywordInput(event.target.value)}
            placeholder="Tìm người thực hiện, hành động, mã đối tượng, IP..."
          />
        </label>

        <SelectDropdown
          ariaLabel="Phạm vi"
          value={scopeInput}
          options={SCOPE_OPTIONS}
          onChange={(value) => setScopeInput(value as 'ALL' | 'PLATFORM' | 'TENANT')}
          minWidth={175}
          triggerStyle={{ height: 38, borderRadius: 8 }}
        />

        <SelectDropdown
          ariaLabel="Loại hành động"
          value={actionTypeInput}
          options={actionOptions}
          onChange={setActionTypeInput}
          minWidth={175}
          triggerStyle={{ height: 38, borderRadius: 8 }}
        />

        <SelectDropdown
          ariaLabel="Thời gian"
          value={dateRangeInput || 'all'}
          options={DATE_RANGE_OPTIONS}
          onChange={(value) => setDateRangeInput(value as AuditFilterParams['dateRange'])}
          minWidth={165}
          triggerStyle={{ height: 38, borderRadius: 8 }}
        />

        <button
          type="submit"
          className="admin-btn admin-btn-primary admin-btn-square"
          disabled={isLoading}
          style={{ height: 38, padding: '0 16px' }}
        >
          <Search size={14} />
          <span>Tìm kiếm</span>
        </button>
      </form>

      <div className="audit-meta">
        <span>Thời gian hiển thị theo Việt Nam (UTC+7)</span>
        <span>Nhật ký chỉ đọc</span>
      </div>

      {error ? (
        <div className="audit-state" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-btn-square"
            onClick={() => setRefreshTick((value) => value + 1)}
          >
            Thử lại
          </button>
        </div>
      ) : (
        <section className="plans-table-card" aria-busy={isLoading}>
          <div className="plans-table-summary">
            {isLoading ? (
              'Đang tải nhật ký...'
            ) : (
              <>
                <strong>{data.total.toLocaleString('vi-VN')}</strong> bản ghi phù hợp
              </>
            )}
          </div>
          {isLoading ? (
            <div className="audit-state" role="status">
              Đang tải nhật ký kiểm toán...
            </div>
          ) : (
            <AuditLogTable logs={data.items} onSelectLog={setSelectedLog} />
          )}
          {!isLoading && (
            <TablePagination
              currentPage={data.page}
              pageSize={appliedFilter.pageSize}
              totalItems={data.total}
              itemLabel="bản ghi"
              onPageChange={(nextPage) => setAppliedFilter((prev) => ({ ...prev, page: nextPage }))}
              onPageSizeChange={(nextSize) =>
                setAppliedFilter((prev) => ({ ...prev, page: 1, pageSize: nextSize }))
              }
            />
          )}
        </section>
      )}

      <AuditLogDetailModal
        log={selectedLog}
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
};
