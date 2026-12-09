import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Truck, RotateCcw, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import type { Branch, TransferOrder, TransferStatus } from '../types';
import { getTransferErrorMessage, transferService } from '../services/transferService';
import { TransferDetailModal } from '../components/TransferDetailModal';
import { TransferListFilterBar } from '../components/TransferListFilterBar';
import { TransferListTable } from '../components/TransferListTable';
import { AppToast, type SelectDropdownOption, type ToastState } from '../../../components/common';
import '../../../styles/so-list-page.css';
import '../transfer.css';

const ALL_TRANSFER_STATUSES: TransferStatus[] = ['Pending', 'InTransit', 'Completed', 'Cancelled', 'Returned'];

export const TransferListPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const querySearch =
    searchParams.get('search') || searchParams.get('code') || searchParams.get('transferCode') || '';
  const queryStatus = searchParams.get('status') || 'ALL';
  const queryFromBranch = searchParams.get('fromBranchId') || '';
  const queryToBranch = searchParams.get('toBranchId') || '';
  const queryDetailId = searchParams.get('id') || searchParams.get('detailId');

  const [transfers, setTransfers] = useState<TransferOrder[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const user = useAuthStore((state) => state.user);
  const isStoreOwner = user?.role === 'STORE_OWNER';
  const userBranchId = user?.branchId ?? '';
  const transferBasePath = isStoreOwner ? '/store-owner/transfers' : '/employee/transfers';

  const [searchInput, setSearchInput] = useState<string>(() => querySearch);
  const [appliedSearch, setAppliedSearch] = useState<string>(() => querySearch);
  const [fromBranchId, setFromBranchId] = useState<string>(() => queryFromBranch);
  const [toBranchId, setToBranchId] = useState<string>(() => queryToBranch);
  const [selectedStatuses, setSelectedStatuses] = useState<TransferStatus[]>(() => {
    if (queryStatus === 'Pending' || queryStatus === 'InTransit' || queryStatus === 'Cancelled' || queryStatus === 'Returned') {
      return [queryStatus];
    }
    if (queryStatus === 'Completed' || queryStatus === 'Completed_Discrepancy') {
      return ['Completed'];
    }
    if (queryStatus === 'Completed_Returned') {
      return ['Returned'];
    }
    return [...ALL_TRANSFER_STATUSES];
  });
  const [statusDropdown, setStatusDropdown] = useState<string>(() =>
    queryStatus === 'Completed_Returned' ? 'Returned' : queryStatus,
  );
  const [timeRange, setTimeRange] = useState<'all' | 'this_month' | 'custom'>('this_month');
  const [customDate, setCustomDate] = useState<string>('');
  const [recvStatus, setRecvStatus] = useState<'all' | 'match' | 'mismatch'>(() =>
    queryStatus === 'Completed_Discrepancy' ? 'mismatch' : 'all',
  );
  const [dateField, setDateField] = useState<'transfer' | 'receive'>('transfer');

  const [selectedTransfer, setSelectedTransfer] = useState<TransferOrder | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [pageIndex, setPageIndex] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);

  const requestSeqRef = useRef<number>(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
  }, []);

  useEffect(() => {
    if (!queryDetailId) return;
    transferService
      .get(queryDetailId)
      .then((detail) => {
        setSelectedTransfer(detail);
        setIsDetailModalOpen(true);
      })
      .catch(() => {
        // non-blocking deep link lookup
      });
  }, [queryDetailId]);

  const buildListQueryParams = useCallback(
    (page: number, size: number) => {
      const today = new Date();
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
      const date =
        timeRange === 'this_month'
          ? monthStart
          : timeRange === 'custom' && customDate
            ? new Date(`${customDate}T00:00:00`).toISOString()
            : undefined;

      return {
        page,
        pageSize: size,
        search: appliedSearch.trim() || undefined,
        fromBranchId: fromBranchId || undefined,
        toBranchId: toBranchId || undefined,
        statuses: selectedStatuses.length ? selectedStatuses : undefined,
        receiveStatus: recvStatus,
        fromDate: date,
        toDate:
          timeRange === 'custom' && customDate
            ? `${customDate}T00:00:00+07:00`
            : undefined,
        dateField,
      };
    },
    [appliedSearch, fromBranchId, toBranchId, selectedStatuses, recvStatus, timeRange, customDate, dateField],
  );

  useEffect(() => {
    if (selectedStatuses.length === 0) return;
    const seq = ++requestSeqRef.current;

    transferService
      .list(buildListQueryParams(pageIndex, pageSize))
      .then((result) => {
        if (seq !== requestSeqRef.current) return;
        setTransfers(result.items);
        setTotalItems(result.totalItems);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (seq !== requestSeqRef.current) return;
        const message = getTransferErrorMessage(error);
        setLoadError(message);
        showToast(message, 'warning');
      })
      .finally(() => {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      });
  }, [pageIndex, pageSize, selectedStatuses.length, buildListQueryParams, reloadTick, showToast]);

  useEffect(() => {
    transferService
      .branches()
      .then((data) => setBranches(data))
      .catch((error: unknown) => showToast(getTransferErrorMessage(error), 'warning'));
  }, [showToast]);

  const triggerReload = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((tick) => tick + 1);
  };

  const handleApplySearch = () => {
    const nextSearch = searchInput.trim();
    setIsLoading(true);
    setLoadError(null);
    if (nextSearch !== appliedSearch) {
      setPageIndex(1);
      setAppliedSearch(nextSearch);
    } else {
      setReloadTick((tick) => tick + 1);
    }
  };

  const handleFromBranchChange = (value: string) => {
    setIsLoading(true);
    setPageIndex(1);
    setFromBranchId(value);
  };

  const handleToBranchChange = (value: string) => {
    setIsLoading(true);
    setPageIndex(1);
    setToBranchId(value);
  };

  const handleStatusDropdownChange = (value: string) => {
    setIsLoading(true);
    setPageIndex(1);
    setStatusDropdown(value);
    if (value === 'ALL') {
      setSelectedStatuses([...ALL_TRANSFER_STATUSES]);
      setRecvStatus('all');
    } else if (value === 'Completed_Discrepancy') {
      setSelectedStatuses(['Completed']);
      setRecvStatus('mismatch');
    } else {
      setSelectedStatuses([value as TransferStatus]);
      if (value !== 'Completed') setRecvStatus('all');
    }
  };

  const handleRecvStatusChange = (value: 'all' | 'match' | 'mismatch') => {
    setIsLoading(true);
    setPageIndex(1);
    setRecvStatus(value);
  };

  const handleTimeRangeChange = (value: 'all' | 'this_month' | 'custom') => {
    setIsLoading(true);
    setPageIndex(1);
    setTimeRange(value);
  };

  const handleCustomDateChange = (value: string) => {
    setIsLoading(true);
    setPageIndex(1);
    setCustomDate(value);
  };

  const handleDateFieldChange = (value: 'transfer' | 'receive') => {
    setIsLoading(true);
    setPageIndex(1);
    setDateField(value);
  };

  const handleResetFilters = () => {
    setIsLoading(true);
    setLoadError(null);
    setPageIndex(1);
    setSearchInput('');
    setAppliedSearch('');
    setFromBranchId('');
    setToBranchId('');
    setStatusDropdown('ALL');
    setSelectedStatuses([...ALL_TRANSFER_STATUSES]);
    setTimeRange('this_month');
    setCustomDate('');
    setRecvStatus('all');
    setDateField('transfer');
    setReloadTick((tick) => tick + 1);
  };

  const filteredTransfers = useMemo(() => {
    return transfers.filter((t) => {
      if (!isStoreOwner && userBranchId) {
        const isRelated = t.fromBranchId === userBranchId || t.toBranchId === userBranchId;
        if (!isRelated) return false;
      }
      if (fromBranchId && t.fromBranchId !== fromBranchId) return false;
      if (toBranchId && t.toBranchId !== toBranchId) return false;
      if (!selectedStatuses.includes(t.status)) return false;

      if (recvStatus === 'match') {
        const isAllMatch = t.items.every((it) => it.receivedQty === it.sentQty);
        if (!isAllMatch || t.status !== 'Completed') return false;
      } else if (recvStatus === 'mismatch') {
        const hasMismatch = t.items.some((it) => (it.receivedQty ?? it.sentQty) < it.sentQty);
        if (!hasMismatch || t.status !== 'Completed') return false;
      }

      return true;
    });
  }, [transfers, isStoreOwner, userBranchId, fromBranchId, toBranchId, selectedStatuses, recvStatus]);

  const fromBranchOptions = useMemo<SelectDropdownOption[]>(
    () => [{ value: '', label: 'Tất cả kho gửi' }, ...branches.map((b) => ({ value: b.id, label: b.name }))],
    [branches],
  );

  const toBranchOptions = useMemo<SelectDropdownOption[]>(
    () => [{ value: '', label: 'Tất cả kho nhận' }, ...branches.map((b) => ({ value: b.id, label: b.name }))],
    [branches],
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
      <AppToast toast={toast} onClose={() => setToast(null)} durationMs={3500} />

      <div className="so-list-header" style={{ minHeight: 44 }}>
        <div>
          <h1 className="so-list-title">
            <Truck size={22} color="var(--blue-primary, #0f766e)" />
            <span>Điều Chuyển Hàng Liên Chi Nhánh</span>
            <span className="so-list-filter-badge">{totalItems} phiếu</span>
            {isLoading && (
              <Loader2 size={16} className="animate-spin" style={{ color: 'var(--blue-primary, #0f766e)' }} />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          {isStoreOwner && (
            <button
              type="button"
              className="trf-btn trf-btn--primary"
              onClick={() => navigate(`${transferBasePath}/create`)}
              title="Tạo phiếu chuyển kho mới"
            >
              <Plus size={15} />
              <span>Tạo phiếu chuyển kho</span>
            </button>
          )}
        </div>
      </div>

      <TransferListFilterBar
        searchInput={searchInput}
        fromBranchId={fromBranchId}
        toBranchId={toBranchId}
        statusDropdown={statusDropdown}
        recvStatus={recvStatus}
        timeRange={timeRange}
        customDate={customDate}
        dateField={dateField}
        fromBranchOptions={fromBranchOptions}
        toBranchOptions={toBranchOptions}
        onSearchInputChange={setSearchInput}
        onApplySearch={handleApplySearch}
        onFromBranchChange={handleFromBranchChange}
        onToBranchChange={handleToBranchChange}
        onStatusDropdownChange={handleStatusDropdownChange}
        onRecvStatusChange={handleRecvStatusChange}
        onTimeRangeChange={handleTimeRangeChange}
        onCustomDateChange={handleCustomDateChange}
        onDateFieldChange={handleDateFieldChange}
        onResetFilters={handleResetFilters}
      />

      {loadError && (
        <div role="alert" className="trf-error-banner" style={{ marginBottom: 8 }}>
          <span>Không tải được danh sách điều chuyển: {loadError}</span>
          <button type="button" className="trf-btn trf-btn--secondary trf-btn--sm" onClick={triggerReload}>
            <RotateCcw size={13} /> Thử lại
          </button>
        </div>
      )}

      <TransferListTable
        transfers={filteredTransfers}
        isLoading={isLoading}
        isStoreOwner={isStoreOwner}
        userBranchId={userBranchId}
        pageIndex={pageIndex}
        pageSize={pageSize}
        totalItems={totalItems}
        onSelectTransfer={(t) => {
          setSelectedTransfer(t);
          setIsDetailModalOpen(true);
        }}
        onNavigateReceive={(id) => navigate(`${transferBasePath}/${id}/receive`)}
        onPageChange={(page) => {
          setIsLoading(true);
          setPageIndex(page);
        }}
        onPageSizeChange={(size) => {
          setIsLoading(true);
          setPageSize(size);
          setPageIndex(1);
        }}
      />

      <TransferDetailModal
        isOpen={isDetailModalOpen}
        transfer={selectedTransfer}
        onClose={() => setIsDetailModalOpen(false)}
        onUpdateTransfer={(updated) => {
          setTransfers((current) => current.map((t) => (t.id === updated.id ? updated : t)));
          setSelectedTransfer(updated);
        }}
      />
    </div>
  );
};

export default TransferListPage;
