import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { FC, CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  RotateCcw,
  Plus,
  Loader2,
  ArrowUpDown,
  PackageOpen,
  Eye,
} from 'lucide-react';
import type { GrnFilterState, UserRole } from '../types/grn.types';
import {
  goodsReceiptReturnApi,
  type GoodsReceiptReturnDto,
  type GoodsReceiptReturnQueryFilter,
} from '../api/goodsReceiptReturnApi';
import { supplierApi } from '../../supplier/api/supplierApi';
import { GrnFilterBar, type GrnFilterOption } from '../components/GrnFilterBar';
import { GrnReturnDetailDrawer } from '../components/GrnReturnDetailDrawer';
import { formatDateTimeVi, formatDateVi, formatVnd } from '../lib/grnDisplayUtils';
import { TablePagination } from '../../../components/common';
import { AdminToast, type ToastState } from '../../admin/components';
import { useBranchScope } from '../../../hooks/useBranchScope';
import '../../purchase-order/purchase-order.css';

const DEFAULT_FILTERS: GrnFilterState = {
  keyword: '',
  branchId: 'ALL',
  supplierId: 'ALL',
  status: 'ALL',
  dateFrom: '',
  dateTo: '',
  tab: 'ALL',
  pageIndex: 1,
  pageSize: 20,
};

type SortField = 'code' | 'goodsReceiptCode' | 'createdAt' | 'supplierName' | 'totalReturnAmount';
type SortOrder = 'asc' | 'desc';

const toLocalDayBoundaryIso = (dateStr: string, endOfDay: boolean): string | undefined => {
  if (!dateStr) return undefined;
  const d = new Date(`${dateStr}${endOfDay ? 'T23:59:59.999' : 'T00:00:00.000'}`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

export const GoodsReceiptReturnListPage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const { id: routeReturnId } = useParams<{ id?: string }>();
  const { isEmployee, scopedBranchIdOrAll, lockedBranchId } = useBranchScope(defaultRole);
  const portalPath = isEmployee ? '/employee' : '/store-owner';
  const listPath = `${portalPath}/supplier-returns`;

  const [suppliers, setSuppliers] = useState<GrnFilterOption[]>([]);
  const [returns, setReturns] = useState<GoodsReceiptReturnDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [filterInputs, setFilterInputs] = useState<GrnFilterState>(() => ({
    ...DEFAULT_FILTERS,
    branchId: scopedBranchIdOrAll,
  }));
  const [appliedFilters, setAppliedFilters] = useState<GrnFilterState>(() => ({
    ...DEFAULT_FILTERS,
    branchId: scopedBranchIdOrAll,
  }));

  useEffect(() => {
    setFilterInputs((prev) =>
      prev.branchId === scopedBranchIdOrAll ? prev : { ...prev, branchId: scopedBranchIdOrAll, pageIndex: 1 }
    );
    setAppliedFilters((prev) =>
      prev.branchId === scopedBranchIdOrAll ? prev : { ...prev, branchId: scopedBranchIdOrAll, pageIndex: 1 }
    );
  }, [scopedBranchIdOrAll]);

  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const [selectedReturn, setSelectedReturn] = useState<GoodsReceiptReturnDto | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDrawerLoading, setIsDrawerLoading] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasScrollY, setHasScrollY] = useState(false);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now().toString(), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    const loadSuppliers = async () => {
      try {
        const supplierRes = await supplierApi.getSuppliers({ status: 'Active', pageIndex: 1, pageSize: 100 });
        setSuppliers(
          (supplierRes.items ?? []).map((s) => ({
            id: s.id,
            label: `${s.code} — ${s.name}`,
          }))
        );
      } catch (err: any) {
        showToast(err?.message || 'Không thể tải danh mục nhà cung cấp.', 'error');
      }
    };
    void loadSuppliers();
  }, [showToast]);

  const fetchReturns = useCallback(async () => {
    setIsLoading(true);
    try {
      const query: GoodsReceiptReturnQueryFilter = {
        pageIndex: appliedFilters.pageIndex,
        pageSize: appliedFilters.pageSize,
      };
      if (appliedFilters.branchId && appliedFilters.branchId !== 'ALL') {
        query.branchId = appliedFilters.branchId;
      }
      if (isEmployee) query.branchId = lockedBranchId;
      if (appliedFilters.supplierId && appliedFilters.supplierId !== 'ALL') {
        query.supplierId = appliedFilters.supplierId;
      }
      if (appliedFilters.keyword.trim()) {
        query.keyword = appliedFilters.keyword.trim();
      }
      const fromIso = toLocalDayBoundaryIso(appliedFilters.dateFrom, false);
      const toIso = toLocalDayBoundaryIso(appliedFilters.dateTo, true);
      if (fromIso) query.fromDate = fromIso;
      if (toIso) query.toDate = toIso;

      const res = await goodsReceiptReturnApi.getReturns(query);
      setReturns(res.items ?? []);
      setTotalCount(res.totalItems ?? 0);
    } catch (err: any) {
      setReturns([]);
      setTotalCount(0);
      showToast(err?.message || 'Không thể tải danh sách trả hàng nhà cung cấp.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [appliedFilters, isEmployee, lockedBranchId, showToast]);

  useEffect(() => {
    void fetchReturns();
  }, [fetchReturns]);

  useEffect(() => {
    if (!routeReturnId) return;
    let active = true;
    setIsDrawerOpen(true);
    setIsDrawerLoading(true);
    goodsReceiptReturnApi
      .getReturnById(routeReturnId)
      .then((dto) => {
        if (!active) return;
        if (!dto) {
          showToast('Không tìm thấy phiếu trả hàng nhà cung cấp.', 'error');
          setIsDrawerOpen(false);
          return;
        }
        setSelectedReturn(dto);
      })
      .catch((err: any) => {
        if (!active) return;
        showToast(err?.message || 'Không thể tải chi tiết phiếu trả hàng.', 'error');
        setIsDrawerOpen(false);
      })
      .finally(() => {
        if (active) setIsDrawerLoading(false);
      });
    return () => {
      active = false;
    };
  }, [routeReturnId, showToast]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortOrder === 'asc') {
        setSortOrder('desc');
      } else {
        setSortField(null);
        setSortOrder('asc');
      }
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedReturns = useMemo(() => {
    if (!sortField) return returns;
    return [...returns].sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';
      switch (sortField) {
        case 'code':
          valA = a.code;
          valB = b.code;
          break;
        case 'goodsReceiptCode':
          valA = a.goodsReceiptCode || '';
          valB = b.goodsReceiptCode || '';
          break;
        case 'createdAt':
          valA = a.createdAt || '';
          valB = b.createdAt || '';
          break;
        case 'supplierName':
          valA = (a.supplierName || '').toLowerCase();
          valB = (b.supplierName || '').toLowerCase();
          break;
        case 'totalReturnAmount':
          valA = Number(a.totalReturnAmount || 0);
          valB = Number(b.totalReturnAmount || 0);
          break;
      }
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [returns, sortField, sortOrder]);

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
      if (observer) observer.disconnect();
    };
  }, [sortedReturns, appliedFilters.pageSize, isLoading]);

  const handleBodyScroll = () => {
    if (headerRef.current && bodyRef.current) {
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
    }
  };

  const handleFilterChange = <K extends keyof GrnFilterState>(key: K, value: GrnFilterState[K]) => {
    setFilterInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSearch = () => {
    setAppliedFilters({ ...filterInputs, pageIndex: 1, tab: 'ALL' });
  };

  const handleReset = () => {
    const resetState: GrnFilterState = {
      ...DEFAULT_FILTERS,
      branchId: scopedBranchIdOrAll,
    };
    setFilterInputs(resetState);
    setAppliedFilters(resetState);
  };

  const handleOpenDetail = (row: GoodsReceiptReturnDto) => {
    setSelectedReturn(row);
    setIsDrawerOpen(true);
    setIsDrawerLoading(false);
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    if (routeReturnId) {
      navigate(listPath, { replace: true });
    }
  };

  const handleOpenGoodsReceipt = (goodsReceiptId: string) => {
    navigate(`${portalPath}/goods-receipts/${goodsReceiptId}`);
  };

  const tableColGroup = (
    <colgroup>
      <col style={{ width: '15%' }} />
      <col style={{ width: '14%' }} />
      <col style={{ width: '11%' }} />
      <col style={{ width: '19%' }} />
      <col style={{ width: '13%' }} />
      <col style={{ width: '10%' }} />
      <col style={{ width: '10%' }} />
      <col style={{ width: '8%' }} />
    </colgroup>
  );

  const tableFitStyle: CSSProperties = {
    width: '100%',
    minWidth: 0,
    tableLayout: 'fixed',
  };

  const thBaseStyle: CSSProperties = {
    backgroundColor: '#f8fafc',
    padding: '8px 8px',
    fontSize: 11.5,
    fontWeight: 700,
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: '0.02em',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
  };

  const cellEllipsis: CSSProperties = {
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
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
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div className="so-list-header">
        <div>
          <h1 className="so-list-title">
            <RotateCcw size={22} color="var(--blue-primary, #0f766e)" />
            <span>Trả hàng nhà cung cấp</span>
            {isLoading && (
              <Loader2 size={16} className="animate-spin" style={{ color: 'var(--blue-primary, #0f766e)' }} />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          <button
            type="button"
            onClick={() => navigate(`${listPath}/create`)}
            className="po-btn po-btn-primary"
            title="Lập phiếu trả hàng nhà cung cấp mới (chọn sản phẩm và lô cần trả)"
          >
            <Plus size={14} />
            <span>Lập phiếu trả hàng</span>
          </button>
        </div>
      </div>

      <div style={{ flexShrink: 0, marginBottom: 8 }}>
        <GrnFilterBar
          filterInputs={filterInputs}
          suppliers={suppliers}
          onFilterChange={handleFilterChange}
          onSearch={handleSearch}
          onReset={handleReset}
          searchPlaceholder="Tìm theo Mã phiếu trả, Mã GRN, Nhà cung cấp, Ghi chú..."
          showStatusFilter={false}
        />
      </div>

      <div className="so-list-table-card">
        <div
          ref={headerRef}
          className="so-list-table-head"
          style={{ paddingRight: hasScrollY ? 6 : 0, overflowX: 'hidden' }}
        >
          <table className="so-list-table" style={tableFitStyle}>
            {tableColGroup}
            <thead>
              <tr>
                {(
                  [
                    ['code', 'Mã phiếu trả'],
                    ['goodsReceiptCode', 'Phiếu nhập gốc'],
                    ['createdAt', 'Ngày trả'],
                    ['supplierName', 'Nhà cung cấp'],
                  ] as Array<[SortField, string]>
                ).map(([field, label]) => (
                  <th
                    key={field}
                    onClick={() => handleSort(field)}
                    style={{ ...thBaseStyle, cursor: 'pointer', userSelect: 'none' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>{label}</span>
                      <ArrowUpDown size={11} color={sortField === field ? '#0f766e' : '#94a3b8'} />
                    </div>
                  </th>
                ))}

                <th
                  onClick={() => handleSort('totalReturnAmount')}
                  style={{ ...thBaseStyle, cursor: 'pointer', userSelect: 'none', textAlign: 'right' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                    <span>Tiền NCC bù</span>
                    <ArrowUpDown size={11} color={sortField === 'totalReturnAmount' ? '#0f766e' : '#94a3b8'} />
                  </div>
                </th>

                <th style={{ ...thBaseStyle, textAlign: 'center' }}>Trạng thái</th>
                <th style={thBaseStyle}>Người lập</th>
                <th style={{ ...thBaseStyle, textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
          </table>
        </div>

        <div
          ref={bodyRef}
          className="so-list-table-body supplier-table-scroll-container"
          onScroll={handleBodyScroll}
          style={{ overflowX: 'hidden' }}
        >
          <table className="so-list-table" style={tableFitStyle}>
            {tableColGroup}
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '48px 16px', color: '#64748b' }}>
                    Đang tải danh sách phiếu trả hàng nhà cung cấp...
                  </td>
                </tr>
              ) : sortedReturns.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    style={{
                      textAlign: 'center',
                      padding: '48px 16px',
                      color: '#64748b',
                      fontSize: 13,
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <PackageOpen size={36} color="#cbd5e1" />
                      <span style={{ fontWeight: 600, color: '#475569' }}>
                        Không có phiếu trả hàng nhà cung cấp phù hợp bộ lọc
                      </span>
                      <span style={{ fontSize: 12, color: '#94a3b8' }}>
                        Thử đổi điều kiện lọc hoặc bấm &quot;Lập phiếu trả hàng&quot; để tạo phiếu trả mới.
                      </span>
                      <button
                        type="button"
                        onClick={handleReset}
                        className="po-btn po-btn-secondary"
                        style={{ marginTop: 8, height: 32, padding: '0 14px' }}
                      >
                        Đặt lại bộ lọc
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedReturns.map((row) => (
                  <tr key={row.id} className="so-list-row">
                    <td style={cellEllipsis} title={row.code}>
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(row)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: '#0d9488',
                          fontWeight: 700,
                          fontSize: 12.5,
                          fontFamily: 'monospace',
                          textDecoration: 'underline',
                          textUnderlineOffset: 3,
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={`Xem chi tiết ${row.code}`}
                      >
                        {row.code}
                      </button>
                    </td>

                    <td style={cellEllipsis} title={row.goodsReceiptCode || 'Trả trực tiếp theo tồn kho'}>
                      {row.goodsReceiptId ? (
                        <button
                          type="button"
                          onClick={() => handleOpenGoodsReceipt(row.goodsReceiptId!)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            color: '#334155',
                            fontWeight: 600,
                            fontSize: 12,
                            fontFamily: 'monospace',
                            textDecoration: 'underline',
                            textUnderlineOffset: 3,
                          }}
                          title={`Mở phiếu nhập gốc ${row.goodsReceiptCode || ''}`}
                        >
                          {row.goodsReceiptCode || '—'}
                        </button>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 7px',
                            borderRadius: 5,
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            fontSize: 11,
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Trả trực tiếp
                        </span>
                      )}
                    </td>

                    <td
                      style={{ ...cellEllipsis, fontSize: 12, fontWeight: 500, color: '#1e293b' }}
                      title={formatDateTimeVi(row.createdAt)}
                    >
                      {formatDateVi(row.createdAt)}
                    </td>

                    <td style={{ ...cellEllipsis, fontSize: 12.5, fontWeight: 600 }} title={row.supplierName || ''}>
                      {row.supplierName || '—'}
                    </td>

                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        fontSize: 12.5,
                        fontFamily: 'monospace',
                        ...cellEllipsis,
                      }}
                      title={`Tiền NCC bù: ${formatVnd(row.totalReturnAmount)} đ${
                        row.refundAmount > 0 ? ` • Hoàn quỹ: ${formatVnd(row.refundAmount)} đ` : ''
                      }`}
                    >
                      <div>{formatVnd(row.totalReturnAmount)}</div>
                      {row.refundAmount > 0 && (
                        <div style={{ fontSize: 10.5, fontWeight: 500, color: '#0f766e' }}>
                          Hoàn: {formatVnd(row.refundAmount)}
                        </div>
                      )}
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '3px 10px',
                          borderRadius: 6,
                          fontSize: 11.5,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          color: '#15803d',
                          backgroundColor: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                        }}
                      >
                        Đã hoàn tất
                      </span>
                    </td>

                    <td style={{ ...cellEllipsis, fontSize: 12, color: '#475569' }} title={row.createdByName || ''}>
                      {row.createdByName?.trim() || '—'}
                    </td>

                    <td style={{ textAlign: 'center', overflow: 'visible' }}>
                      <div className="so-list-actions" style={{ justifyContent: 'center', flexWrap: 'nowrap' }}>
                        <button
                          type="button"
                          className="so-list-action-btn"
                          onClick={() => handleOpenDetail(row)}
                          style={{
                            height: 28,
                            padding: '0 10px',
                            fontSize: 12,
                            fontWeight: 600,
                            borderRadius: 6,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            whiteSpace: 'nowrap',
                            color: '#0f766e',
                            borderColor: '#cbd5e1',
                            backgroundColor: '#ffffff',
                          }}
                          title={`Xem chi tiết phiếu ${row.code}`}
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={appliedFilters.pageIndex}
          pageSize={appliedFilters.pageSize}
          totalItems={totalCount}
          pageSizeOptions={[10, 15, 20, 30, 50]}
          onPageChange={(page) => setAppliedFilters((prev) => ({ ...prev, pageIndex: page }))}
          onPageSizeChange={(size) => setAppliedFilters((prev) => ({ ...prev, pageSize: size, pageIndex: 1 }))}
          itemLabel="phiếu"
          isLoading={isLoading}
        />
      </div>

      <GrnReturnDetailDrawer
        item={selectedReturn}
        isOpen={isDrawerOpen}
        isLoading={isDrawerLoading}
        onClose={handleCloseDrawer}
        onOpenGoodsReceipt={handleOpenGoodsReceipt}
      />
    </div>
  );
};
