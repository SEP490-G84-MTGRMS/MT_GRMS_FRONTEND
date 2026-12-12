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
import { SelectDropdown, TablePagination } from '../../../components/common';
import { stocktakeApi } from '../api/stocktakeApi';
import {
  STOCKTAKE_REASON_FILTER_OPTIONS,
  getStocktakeReasonMeta,
} from '../utils/stocktakeReasonTypes';
import type {
  StocktakeListItem,
  StocktakeFilterState,
  StocktakeReasonType,
  StocktakeStatus,
} from '../types/stocktake.types';
import '../../purchase-order/purchase-order.css';
import '../../supplier/supplier.css';
import '../../../styles/so-list-page.css';

const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
const fmtMoney = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));

export const stocktakeStatusBadge = (status: StocktakeStatus | string) => {
  if (status === 'DRAFT') {
    return { label: 'Bản nháp', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  }
  if (status === 'COMPLETED') {
    return { label: 'Đã cân bằng kho', bg: '#e8f9ee', color: '#008a38', border: '#bbf7d0' };
  }
  return { label: status, bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
};

const getStocktakeSortValue = (item: StocktakeListItem, field: SortField): string | number => {
  if (field === 'code') return item.code.toLowerCase();
  if (field === 'createdAt') return new Date(item.createdAt).getTime();
  if (field === 'lineCount') return item.lineCount;
  if (field === 'discrepancyLines') return item.discrepancyLines;
  return item.status;
};

const STATUS_OPTIONS: { value: '' | StocktakeStatus; label: string }[] = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'DRAFT', label: 'Bản nháp' },
  { value: 'COMPLETED', label: 'Đã cân bằng kho' },
];

type SortField = 'code' | 'createdAt' | 'lineCount' | 'discrepancyLines' | 'status';
type SortDirection = 'asc' | 'desc';

export const StocktakeListPage: FC<{ defaultRole?: 'store_owner' | 'employee' }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isEmployee, scopedBranchId } = useBranchScope(defaultRole);
  const showCost = !isEmployee;
  const basePath = isEmployee ? '/employee/stocktakes' : '/store-owner/stocktakes';
  const batchPath = isEmployee ? '/employee/inventory' : '/store-owner/inventory';

  const [draft, setDraft] = useState<StocktakeFilterState>(() => ({
    keyword: '',
    branchId: scopedBranchId,
    status: '',
    reasonType: '',
    pageIndex: 1,
    pageSize: 20,
  }));
  const [applied, setApplied] = useState<StocktakeFilterState>(() => ({
    keyword: '',
    branchId: scopedBranchId,
    status: '',
    reasonType: '',
    pageIndex: 1,
    pageSize: 20,
  }));
  const [searchTick, setSearchTick] = useState(0);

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
  }, [applied, searchTick, showToast]);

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
      const valA = getStocktakeSortValue(a, sortField);
      const valB = getStocktakeSortValue(b, sortField);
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
    setApplied({
      ...draft,
      keyword: draft.keyword.trim(),
      branchId: scopedBranchId,
      pageIndex: 1,
    });
    setSearchTick((t) => t + 1);
  };

  const handleReset = () => {
    const reset: StocktakeFilterState = {
      keyword: '',
      branchId: scopedBranchId,
      status: '',
      reasonType: '',
      pageIndex: 1,
      pageSize: applied.pageSize,
    };
    setDraft(reset);
    setApplied(reset);
  };

  const tableColGroup = showCost ? (
    <colgroup>
      <col style={{ width: '3.5%' }} />
      <col style={{ width: '12%' }} />
      <col style={{ width: '14%' }} />
      <col style={{ width: '12%' }} />
      <col style={{ width: '11.5%' }} />
      <col style={{ width: '6.5%' }} />
      <col style={{ width: '7.5%' }} />
      <col style={{ width: '8.5%' }} />
      <col style={{ width: '10%' }} />
      <col style={{ width: '8.5%' }} />
      <col style={{ width: '6%' }} />
    </colgroup>
  ) : (
    <colgroup>
      <col style={{ width: '3.5%' }} />
      <col style={{ width: '14%' }} />
      <col style={{ width: '16%' }} />
      <col style={{ width: '14%' }} />
      <col style={{ width: '13.5%' }} />
      <col style={{ width: '7%' }} />
      <col style={{ width: '8%' }} />
      <col style={{ width: '9%' }} />
      <col style={{ width: '9%' }} />
      <col style={{ width: '6%' }} />
    </colgroup>
  );

  const tableStyle: CSSProperties = {
    width: '100%',
    minWidth: 0,
    tableLayout: 'fixed',
    borderCollapse: 'separate',
    borderSpacing: 0,
    textAlign: 'left',
    fontSize: 13,
  };

  const thStyle: CSSProperties = {
    backgroundColor: '#f8fafc',
    padding: '10px 10px',
    fontSize: 12,
    fontWeight: 700,
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: '0.02em',
    whiteSpace: 'nowrap',
    lineHeight: 1.25,
    verticalAlign: 'middle',
    boxSizing: 'border-box',
    borderBottom: '1px solid #cbd5e1',
    userSelect: 'none',
  };

  const tdStyle: CSSProperties = {
    padding: '8px 10px',
    height: 44,
    fontSize: 13,
    borderBottom: '1px solid #f1f5f9',
    color: '#1e293b',
    boxSizing: 'border-box',
    verticalAlign: 'middle',
    lineHeight: 1.35,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  };

  const sortIcon = (field: SortField) => (
    <ArrowUpDown
      size={11}
      style={{ color: sortField === field ? '#0f766e' : '#94a3b8', flexShrink: 0 }}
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
            style={{ borderRadius: 8 }}
            onClick={() => navigate(batchPath)}
            title="Xem danh sách tồn kho & lô hàng"
          >
            <Package size={14} />
            <span>Tồn kho &amp; Lô hàng</span>
          </button>
          <button
            type="button"
            className="po-btn po-btn-primary"
            style={{ borderRadius: 8 }}
            onClick={() => navigate(`${basePath}/create`)}
          >
            <Plus size={14} />
            <span>Tạo phiếu kiểm kê</span>
          </button>
        </div>
      </div>

      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <form
          className="so-list-filter"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplySearch();
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(220px, 1.4fr) minmax(180px, 1fr) minmax(170px, 0.9fr) auto',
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
                  style={{
                    width: '100%',
                    height: 32,
                    paddingRight: draft.keyword ? 28 : 10,
                    fontWeight: 500,
                    borderColor: draft.keyword ? '#0d9488' : '#cbd5e1',
                    backgroundColor: draft.keyword ? '#f0fdfa' : '#ffffff',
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
                htmlFor="stocktake-reason-filter"
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#475569',
                  whiteSpace: 'nowrap',
                }}
              >
                Loại phiếu:
              </label>
              <div style={{ flex: 1, minWidth: 0 }}>
                <SelectDropdown
                  id="stocktake-reason-filter"
                  ariaLabel="Loại phiếu kiểm kê"
                  value={draft.reasonType || ''}
                  options={STOCKTAKE_REASON_FILTER_OPTIONS}
                  fullWidth
                  onChange={(value) => {
                    const nextReason = value as '' | StocktakeReasonType;
                    setDraft((prev) => ({ ...prev, reasonType: nextReason, pageIndex: 1 }));
                  }}
                />
              </div>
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
              <div style={{ flex: 1, minWidth: 0 }}>
                <SelectDropdown
                  id="stocktake-status"
                  ariaLabel="Trạng thái phiếu kiểm kê"
                  value={draft.status}
                  options={STATUS_OPTIONS}
                  fullWidth
                  onChange={(value) => {
                    const nextStatus = value as '' | StocktakeStatus;
                    setDraft((prev) => ({ ...prev, status: nextStatus, pageIndex: 1 }));
                  }}
                />
              </div>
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
                type="submit"
                className="so-list-filter-search"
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
        </form>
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

      <div className="so-list-table-card so-list-table-card--fit">
        <div
          ref={headerRef}
          className="so-list-table-head"
          style={{ paddingRight: hasScrollY ? 6 : 0 }}
        >
          <table className="so-list-table" style={tableStyle}>
            {tableColGroup}
            <thead>
              <tr>
                <th style={{ ...thStyle, textAlign: 'center' }}>#</th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSort('code')}
                  title="Sắp xếp theo mã phiếu"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>Mã phiếu</span>
                    {sortIcon('code')}
                  </div>
                </th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSort('createdAt')}
                  title="Sắp xếp theo ngày lập"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>Ngày lập</span>
                    {sortIcon('createdAt')}
                  </div>
                </th>
                <th style={thStyle}>Loại phiếu</th>
                <th style={thStyle}>Người lập</th>
                <th
                  style={{ ...thStyle, textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => handleSort('lineCount')}
                  title="Sắp xếp theo số dòng"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <span>Số dòng</span>
                    {sortIcon('lineCount')}
                  </div>
                </th>
                <th
                  style={{ ...thStyle, textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => handleSort('discrepancyLines')}
                  title="Sắp xếp theo số dòng lệch"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <span>Dòng lệch</span>
                    {sortIcon('discrepancyLines')}
                  </div>
                </th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Tổng lệch SL</th>
                {showCost && <th style={{ ...thStyle, textAlign: 'right' }}>Giá trị lệch</th>}
                <th
                  style={{ ...thStyle, textAlign: 'center', cursor: 'pointer' }}
                  onClick={() => handleSort('status')}
                  title="Sắp xếp theo trạng thái"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <span>Trạng thái</span>
                    {sortIcon('status')}
                  </div>
                </th>
                <th style={{ ...thStyle, textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
          </table>
        </div>

        <div
          ref={bodyRef}
          className="so-list-table-body supplier-table-scroll-container"
          onScroll={handleBodyScroll}
          style={
            sortedItems.length === 0
              ? { display: 'flex', flexDirection: 'column' }
              : undefined
          }
        >
          {sortedItems.length === 0 ? (
            <div
              style={{
                flex: 1,
                width: '100%',
                minHeight: 280,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: '32px 16px',
                color: '#64748b',
                fontSize: 14,
                textAlign: 'center',
              }}
            >
              <ClipboardList size={44} color="#cbd5e1" />
              <span style={{ fontWeight: 600, color: '#475569', fontSize: 15 }}>
                Chưa có phiếu kiểm kê hàng hóa nào khớp bộ lọc
              </span>
              <button
                type="button"
                className="po-btn po-btn-primary"
                style={{
                  marginTop: 4,
                  height: 36,
                  padding: '0 16px',
                  borderRadius: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                }}
                onClick={() => navigate(`${basePath}/create`)}
              >
                <Plus size={15} />
                <span>Tạo phiếu kiểm kê</span>
              </button>
            </div>
          ) : (
            <table className="so-list-table" style={tableStyle}>
              {tableColGroup}
              <tbody>
                {sortedItems.map((item, idx) => {
                  const st = stocktakeStatusBadge(item.status);
                  const reasonMeta = getStocktakeReasonMeta(item.reasonType);
                  const canEdit = item.status === 'DRAFT' && item.reasonType !== 'CUSTOMER_RETURN';
                  const isHighlighted = highlightId === item.id;
                  const defaultRowBg = isHighlighted ? '#f0fdfa' : '#ffffff';

                  return (
                    <tr
                      key={item.id}
                      className="so-list-row"
                      style={{
                        backgroundColor: defaultRowBg,
                        transition: 'background-color 0.12s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#f8fafc';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = defaultRowBg;
                      }}
                    >
                      <td style={{ ...tdStyle, textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                        {(applied.pageIndex - 1) * applied.pageSize + idx + 1}
                      </td>
                      <td style={tdStyle} title={item.code}>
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
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'block',
                          }}
                          title={item.code}
                        >
                          <span
                            style={{
                              fontWeight: 600,
                              color: '#0f766e',
                              fontSize: 13,
                              fontFamily: 'var(--font-mono, monospace)',
                            }}
                          >
                            {item.code}
                          </span>
                        </button>
                      </td>
                      <td
                        style={{ ...tdStyle, color: '#475569' }}
                        title={new Date(item.createdAt).toLocaleString('vi-VN')}
                      >
                        {new Date(item.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td style={tdStyle} title={reasonMeta.label}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: 9999,
                            fontSize: 11.5,
                            fontWeight: 600,
                            backgroundColor: reasonMeta.bg,
                            color: reasonMeta.color,
                            border: `1px solid ${reasonMeta.border}`,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            verticalAlign: 'middle',
                          }}
                        >
                          {reasonMeta.label}
                        </span>
                      </td>
                      <td style={tdStyle} title={item.createdByName || 'Nhân viên'}>
                        <span
                          style={{
                            fontWeight: 500,
                            color: '#1e293b',
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.createdByName || 'Nhân viên'}
                        </span>
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'center',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {fmt(item.lineCount)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'center',
                          fontWeight: item.discrepancyLines > 0 ? 700 : 400,
                          fontVariantNumeric: 'tabular-nums',
                          color: item.discrepancyLines > 0 ? '#c2410c' : '#94a3b8',
                        }}
                      >
                        {fmt(item.discrepancyLines)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 700,
                          fontVariantNumeric: 'tabular-nums',
                          color:
                            item.totalVarianceQty < 0
                              ? '#dc2626'
                              : item.totalVarianceQty > 0
                                ? '#0f766e'
                                : '#15803d',
                        }}
                      >
                        {item.totalVarianceQty > 0
                          ? `+${fmt(item.totalVarianceQty)}`
                          : fmt(item.totalVarianceQty)}
                      </td>
                      {showCost && (
                        <td
                          style={{
                            ...tdStyle,
                            textAlign: 'right',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                            color:
                              item.totalVarianceValue < 0
                                ? '#dc2626'
                                : item.totalVarianceValue > 0
                                  ? '#0f766e'
                                  : '#64748b',
                          }}
                          title={
                            item.totalVarianceValue > 0
                              ? `+${fmtMoney(item.totalVarianceValue)} đ`
                              : `${fmtMoney(item.totalVarianceValue)} đ`
                          }
                        >
                          {item.totalVarianceValue > 0
                            ? `+${fmtMoney(item.totalVarianceValue)} đ`
                            : `${fmtMoney(item.totalVarianceValue)} đ`}
                        </td>
                      )}
                      <td className="so-list-td--status" style={{ ...tdStyle, textAlign: 'center' }}>
                        <span
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: st.color,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td
                        className="so-list-td--actions"
                        style={{ ...tdStyle, textAlign: 'center', overflow: 'visible' }}
                      >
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
                })}
              </tbody>
            </table>
          )}
        </div>

        <TablePagination
          currentPage={applied.pageIndex}
          pageSize={applied.pageSize}
          totalItems={totalCount}
          pageSizeOptions={[20, 30, 50, 100]}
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
