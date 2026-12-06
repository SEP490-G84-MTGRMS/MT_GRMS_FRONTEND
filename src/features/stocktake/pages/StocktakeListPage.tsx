import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { FC, CSSProperties } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ClipboardList,
  Plus,
  Search,
  RotateCcw,
  Eye,
  Edit3,
  Package,
  Loader2,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { AdminToast, type ToastState } from '../../admin/components';
import { TablePagination } from '../../../components/common';
import { branchApi } from '../../purchase-order/api/branchApi';
import { stocktakeApi } from '../api/stocktakeApi';
import {
  SCOPE_TYPE_LABELS,
  type StocktakeListItem,
  type StocktakeFilterState,
  type StocktakeStatus,
} from '../types/stocktake.types';
import '../../purchase-order/purchase-order.css';
import '../../supplier/supplier.css';
import '../../../styles/so-list-page.css';

const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
const fmtMoney = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));

export const stocktakeStatusBadge = (status: StocktakeStatus | string) => {
  switch (status) {
    case 'DRAFT':
      return { label: 'Bản nháp', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
    case 'COMPLETED':
      return { label: 'Đã cân bằng kho', bg: '#e8f9ee', color: '#008a38', border: '#bbf7d0' };
    default:
      return { label: status, bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  }
};

const STATUS_OPTIONS: { value: '' | StocktakeStatus; label: string }[] = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'COMPLETED', label: 'Đã cân bằng kho' },
];

type SortField = 'code' | 'branchName' | 'createdAt' | 'lineCount' | 'discrepancyLines' | 'status';
type SortDirection = 'asc' | 'desc';

export const StocktakeListPage: FC<{ defaultRole?: 'store_owner' | 'employee' }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isEmployee, isBranchLocked, scopedBranchId } = useBranchScope(defaultRole);
  const basePath = isEmployee ? '/employee/stocktakes' : '/store-owner/stocktakes';
  const batchPath = isEmployee ? '/employee/inventory' : '/store-owner/inventory';

  const [draft, setDraft] = useState<StocktakeFilterState>(() => ({
    keyword: '',
    branchId: scopedBranchId,
    status: '',
    pageIndex: 1,
    pageSize: 15,
  }));
  const [applied, setApplied] = useState<StocktakeFilterState>(() => ({
    keyword: '',
    branchId: scopedBranchId,
    status: '',
    pageIndex: 1,
    pageSize: 15,
  }));

  useEffect(() => {
    setDraft((prev) =>
      prev.branchId === scopedBranchId ? prev : { ...prev, branchId: scopedBranchId, pageIndex: 1 }
    );
    setApplied((prev) =>
      prev.branchId === scopedBranchId ? prev : { ...prev, branchId: scopedBranchId, pageIndex: 1 }
    );
  }, [scopedBranchId]);

  const [items, setItems] = useState<StocktakeListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);

  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasScrollY, setHasScrollY] = useState(false);

  const showToast = useCallback(
    (message: string, type: ToastState['type'] = 'error') => {
      setToast({ id: Date.now().toString(), message, type });
      setTimeout(() => setToast(null), 4000);
    },
    []
  );

  useEffect(() => {
    const state = location.state as { toastMessage?: string; highlightId?: string } | null;
    if (state?.toastMessage) {
      showToast(state.toastMessage, 'success');
    }
    if (state?.highlightId) {
      setHighlightId(state.highlightId);
    }
  }, [location.state, showToast]);

  useEffect(() => {
    let mounted = true;
    branchApi
      .getBranches({ status: 'active', pageIndex: 1, pageSize: 100 })
      .then((res) => {
        if (!mounted) return;
        if (res.items?.length) {
          setBranches(
            res.items.map((b) => ({
              id: b.id,
              name: `${b.code || ''} — ${b.name}`.trim(),
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await stocktakeApi.getList(applied);
      setItems(res.items);
      setTotalCount(res.totalCount);
    } catch (err: unknown) {
      setItems([]);
      setTotalCount(0);
      const e = err as {
        response?: { status?: number; data?: { message?: string } };
        message?: string;
      };
      const rawMsg =
        e.response?.data?.message || e.message || 'Không thể tải danh sách phiếu kiểm kê.';
      setLoadError(rawMsg);
      showToast(rawMsg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [applied, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortField(null);
        setSortDir('asc');
      }
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const sortedItems = useMemo(() => {
    if (!sortField) return items;
    return [...items].sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';
      switch (sortField) {
        case 'code':
          valA = a.code.toLowerCase();
          valB = b.code.toLowerCase();
          break;
        case 'branchName':
          valA = (a.branchName || '').toLowerCase();
          valB = (b.branchName || '').toLowerCase();
          break;
        case 'createdAt':
          valA = new Date(a.createdAt).getTime();
          valB = new Date(b.createdAt).getTime();
          break;
        case 'lineCount':
          valA = a.lineCount;
          valB = b.lineCount;
          break;
        case 'discrepancyLines':
          valA = a.discrepancyLines;
          valB = b.discrepancyLines;
          break;
        case 'status':
          valA = a.status;
          valB = b.status;
          break;
      }
      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [items, sortField, sortDir]);

  useEffect(() => {
    const updateScrollState = () => {
      if (bodyRef.current) {
        setHasScrollY(bodyRef.current.scrollHeight > bodyRef.current.clientHeight);
      }
    };
    updateScrollState();

    let observer: ResizeObserver | null = null;
    if (bodyRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(bodyRef.current);
    }
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('resize', updateScrollState);
      observer?.disconnect();
    };
  }, [sortedItems, applied.pageSize]);

  const handleBodyScroll = () => {
    if (headerRef.current && bodyRef.current) {
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
    }
  };

  const handleApplySearch = () => {
    setApplied({ ...draft, pageIndex: 1 });
  };

  const handleReset = () => {
    const reset: StocktakeFilterState = {
      keyword: '',
      branchId: scopedBranchId,
      status: '',
      pageIndex: 1,
      pageSize: applied.pageSize,
    };
    setDraft(reset);
    setApplied(reset);
  };

  const tableColGroup = (
    <colgroup>
      <col style={{ width: '4%' }} />
      <col style={{ width: '12%' }} />
      <col style={{ width: '13%' }} />
      <col style={{ width: '11%' }} />
      <col style={{ width: '11%' }} />
      <col style={{ width: '10%' }} />
      <col style={{ width: '6%' }} />
      <col style={{ width: '6%' }} />
      <col style={{ width: '7%' }} />
      <col style={{ width: '9%' }} />
      <col style={{ width: '9%' }} />
      <col style={{ width: '7%' }} />
    </colgroup>
  );

  const thStyle: CSSProperties = {
    backgroundColor: '#f8fafc',
    padding: '7px 6px',
    fontSize: 10.5,
    fontWeight: 700,
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: '0.01em',
    whiteSpace: 'nowrap',
    lineHeight: 1.2,
    boxSizing: 'border-box',
    borderBottom: '1px solid #cbd5e1',
    userSelect: 'none',
  };

  const tdStyle: CSSProperties = {
    padding: '6px 6px',
    borderBottom: '1px solid #f1f5f9',
    verticalAlign: 'middle',
    fontSize: 12.5,
    color: '#334155',
    boxSizing: 'border-box',
  };

  const sortIcon = (field: SortField) => (
    <ArrowUpDown
      size={11}
      style={{ color: sortField === field ? '#0066ff' : '#94a3b8', flexShrink: 0 }}
    />
  );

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
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div className="so-list-header">
        <div>
          <h1 className="so-list-title">
            <ClipboardList size={22} color="var(--blue-primary, #0066ff)" />
            <span>Danh Sách Phiếu Kiểm Kê Hàng Hóa</span>
            {isLoading && (
              <Loader2
                size={16}
                className="animate-spin"
                style={{ color: 'var(--blue-primary, #0066ff)' }}
              />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          <button
            type="button"
            className="po-btn po-btn-secondary"
            onClick={() => navigate(batchPath)}
            title="Xem danh sách tồn kho & lô hàng"
          >
            <Package size={14} />
            <span>Tồn kho &amp; Lô hàng</span>
          </button>
          <button
            type="button"
            className="po-btn po-btn-primary"
            onClick={() => navigate(`${basePath}/create`)}
          >
            <Plus size={14} />
            <span>Tạo phiếu kiểm kê</span>
          </button>
        </div>
      </div>

      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <div className="so-list-filter">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(240px, 1.4fr) minmax(200px, 1fr) minmax(200px, 1fr) auto',
              gap: '10px 14px',
              alignItems: 'center',
              minWidth: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <label
                htmlFor="stocktake-keyword"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#475569',
                  whiteSpace: 'nowrap',
                }}
              >
                Từ khóa:
              </label>
              <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                <input
                  id="stocktake-keyword"
                  type="text"
                  className="so-list-filter-input"
                  placeholder="Nhập mã phiếu (KK-...), người tạo..."
                  value={draft.keyword}
                  onChange={(e) => setDraft((prev) => ({ ...prev, keyword: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplySearch()}
                  style={{
                    width: '100%',
                    height: 32,
                    paddingRight: draft.keyword ? 28 : 10,
                    fontWeight: 500,
                    borderColor: draft.keyword ? '#0066ff' : '#cbd5e1',
                    backgroundColor: draft.keyword ? '#f0f6ff' : '#ffffff',
                  }}
                />
                {draft.keyword && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, keyword: '' }))}
                    title="Xóa từ khóa"
                    style={{
                      position: 'absolute',
                      right: 4,
                      top: 5,
                      width: 22,
                      height: 22,
                      border: 'none',
                      background: 'transparent',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <label
                htmlFor="stocktake-branch"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#475569',
                  whiteSpace: 'nowrap',
                }}
              >
                Chi nhánh:
              </label>
              <select
                id="stocktake-branch"
                className={`so-list-filter-select ${draft.branchId && !isBranchLocked ? 'so-list-filter-select--active' : ''}`}
                value={draft.branchId}
                disabled={isBranchLocked}
                onChange={(e) => {
                  const nextBranch = e.target.value;
                  setDraft((prev) => ({ ...prev, branchId: nextBranch, pageIndex: 1 }));
                  setApplied((prev) => ({ ...prev, branchId: nextBranch, pageIndex: 1 }));
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 32,
                  backgroundColor: isBranchLocked ? '#f1f5f9' : undefined,
                  cursor: isBranchLocked ? 'not-allowed' : 'pointer',
                }}
              >
                <option value="">Tất cả chi nhánh</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <label
                htmlFor="stocktake-status"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#475569',
                  whiteSpace: 'nowrap',
                }}
              >
                Trạng thái:
              </label>
              <select
                id="stocktake-status"
                className={`so-list-filter-select ${draft.status ? 'so-list-filter-select--active' : ''}`}
                value={draft.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as '' | StocktakeStatus;
                  setDraft((prev) => ({ ...prev, status: nextStatus, pageIndex: 1 }));
                  setApplied((prev) => ({ ...prev, status: nextStatus, pageIndex: 1 }));
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 32,
                  cursor: 'pointer',
                }}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value || 'ALL'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              className="so-list-filter-actions"
              style={{
                justifyContent: 'flex-end',
                alignItems: 'center',
                width: 'max-content',
                flexWrap: 'nowrap',
                gap: 8,
                marginLeft: 0,
              }}
            >
              <button
                type="button"
                className="so-list-filter-search"
                onClick={handleApplySearch}
                style={{ flexShrink: 0 }}
              >
                <Search size={14} />
                <span>Tìm kiếm</span>
              </button>
              <button
                type="button"
                className="so-list-filter-reset"
                onClick={handleReset}
                style={{ flexShrink: 0 }}
              >
                <RotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {loadError && (
        <div
          style={{
            flexShrink: 0,
            marginBottom: 8,
            padding: '8px 12px',
            borderRadius: 12,
            background: '#fff0f0',
            border: '1px solid #ffd6d6',
            color: '#b91c1c',
            fontSize: 12.5,
          }}
        >
          {loadError}
        </div>
      )}

      <div className="so-list-table-card so-list-table-card--dense">
        <div
          ref={headerRef}
          className="so-list-table-head"
          style={{ paddingRight: hasScrollY ? 6 : 0 }}
        >
          <table className="so-list-table" style={{ minWidth: 1120, tableLayout: 'fixed' }}>
            {tableColGroup}
            <thead>
              <tr>
                <th style={{ ...thStyle, textAlign: 'center' }}>STT</th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSort('code')}
                  title="Sắp xếp theo mã phiếu"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <span>Mã phiếu</span>
                    {sortIcon('code')}
                  </div>
                </th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSort('branchName')}
                  title="Sắp xếp theo chi nhánh"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <span>Chi nhánh</span>
                    {sortIcon('branchName')}
                  </div>
                </th>
                <th style={thStyle}>Phạm vi</th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSort('createdAt')}
                  title="Sắp xếp theo ngày lập"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <span>Ngày lập</span>
                    {sortIcon('createdAt')}
                  </div>
                </th>
                <th style={thStyle}>Người lập</th>
                <th
                  style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }}
                  onClick={() => handleSort('lineCount')}
                  title="Sắp xếp theo số dòng"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, justifyContent: 'flex-end' }}>
                    <span>Số dòng</span>
                    {sortIcon('lineCount')}
                  </div>
                </th>
                <th
                  style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }}
                  onClick={() => handleSort('discrepancyLines')}
                  title="Sắp xếp theo số dòng lệch"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, justifyContent: 'flex-end' }}>
                    <span>Dòng lệch</span>
                    {sortIcon('discrepancyLines')}
                  </div>
                </th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Tổng lệch SL</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Giá trị lệch</th>
                <th
                  style={{ ...thStyle, textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => handleSort('status')}
                  title="Sắp xếp theo trạng thái"
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <span>Trạng thái</span>
                    {sortIcon('status')}
                  </div>
                </th>
                <th style={{ ...thStyle, textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
          </table>
        </div>

        <div ref={bodyRef} className="so-list-table-body" onScroll={handleBodyScroll}>
          <table className="so-list-table" style={{ minWidth: 1120, tableLayout: 'fixed' }}>
            {tableColGroup}
            <tbody>
              {sortedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    style={{
                      padding: '48px 16px',
                      textAlign: 'center',
                      color: '#64748b',
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <ClipboardList size={36} color="#cbd5e1" />
                      <span style={{ fontWeight: 600, color: '#475569' }}>
                        Chưa có phiếu kiểm kê hàng hóa nào khớp bộ lọc
                      </span>
                      <button
                        type="button"
                        className="po-btn po-btn-primary"
                        style={{ marginTop: 4 }}
                        onClick={() => navigate(`${basePath}/create`)}
                      >
                        <Plus size={14} />
                        <span>Tạo phiếu kiểm kê</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedItems.map((item, idx) => {
                  const st = stocktakeStatusBadge(item.status);
                  const canEdit = item.status === 'DRAFT';
                  const isHighlighted = highlightId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="so-list-row"
                      style={isHighlighted ? { backgroundColor: '#f0f6ff' } : undefined}
                    >
                      <td style={{ ...tdStyle, textAlign: 'center', color: '#64748b' }}>
                        {(applied.pageIndex - 1) * applied.pageSize + idx + 1}
                      </td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          onClick={() => navigate(`${basePath}/${item.id}`)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                            maxWidth: '100%',
                          }}
                          title={item.code}
                        >
                          <span
                            style={{
                              fontWeight: 700,
                              color: '#0066ff',
                              fontSize: 12.5,
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                            }}
                          >
                            {item.code}
                          </span>
                        </button>
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            fontWeight: 600,
                            color: '#1e293b',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.branchName}
                        >
                          {item.branchName}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            fontSize: 12,
                            color: '#475569',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {SCOPE_TYPE_LABELS[item.scopeType] || item.scopeType}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
                        {new Date(item.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            fontWeight: 500,
                            color: '#334155',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.createdByName || 'Nhân viên'}
                        >
                          {item.createdByName || 'Nhân viên'}
                        </span>
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 600,
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {fmt(item.lineCount)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 700,
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          color: item.discrepancyLines > 0 ? '#ff9500' : '#64748b',
                        }}
                      >
                        {fmt(item.discrepancyLines)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 700,
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          color:
                            item.totalVarianceQty < 0
                              ? '#ff3b30'
                              : item.totalVarianceQty > 0
                                ? '#0066ff'
                                : '#008a38',
                        }}
                      >
                        {item.totalVarianceQty > 0
                          ? `+${fmt(item.totalVarianceQty)}`
                          : fmt(item.totalVarianceQty)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 700,
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          color:
                            item.totalVarianceValue < 0
                              ? '#ff3b30'
                              : item.totalVarianceValue > 0
                                ? '#0066ff'
                                : '#64748b',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.totalVarianceValue > 0
                          ? `+${fmtMoney(item.totalVarianceValue)} đ`
                          : `${fmtMoney(item.totalVarianceValue)} đ`}
                      </td>
                      <td className="so-list-td--status" style={{ ...tdStyle, textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 10px',
                            borderRadius: 9999,
                            fontSize: 11,
                            fontWeight: 700,
                            backgroundColor: st.bg,
                            color: st.color,
                            border: `1px solid ${st.border}`,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="so-list-td--actions" style={{ ...tdStyle, textAlign: 'center' }}>
                        <div className="so-list-actions" style={{ justifyContent: 'center' }}>
                          <button
                            type="button"
                            className="so-list-action-btn so-list-action-btn--icon"
                            onClick={() => navigate(`${basePath}/${item.id}`)}
                            title="Xem chi tiết phiếu kiểm kê"
                          >
                            <Eye size={13} />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              className="so-list-action-btn so-list-action-btn--icon"
                              onClick={() => navigate(`${basePath}/${item.id}/edit`)}
                              title="Chỉnh sửa phiếu nháp"
                            >
                              <Edit3 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={applied.pageIndex}
          pageSize={applied.pageSize}
          totalItems={totalCount}
          pageSizeOptions={[15, 25, 50]}
          onPageChange={(page) => setApplied((prev) => ({ ...prev, pageIndex: page }))}
          onPageSizeChange={(size) =>
            setApplied((prev) => ({ ...prev, pageSize: size, pageIndex: 1 }))
          }
          itemLabel="phiếu kiểm kê"
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};

export default StocktakeListPage;
