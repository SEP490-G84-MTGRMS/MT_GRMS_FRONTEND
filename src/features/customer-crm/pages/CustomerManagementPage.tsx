import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { FC } from 'react';
import { Users, Plus, Loader2 } from 'lucide-react';
import { AppToast, type ToastState } from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useCustomerCrm } from '../hooks/useCustomerCrm';
import { CustomerFilterBar } from '../components/CustomerFilterBar';
import { CustomerTable } from '../components/CustomerTable';
import { CustomerDrawerDetail } from '../components/CustomerDrawerDetail';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { DebtCollectionModal } from '../components/DebtCollectionModal';
import type { CollectDebtInput, CreateCustomerInput, UpdateCustomerInput, DebtFilterStatus } from '../types/customer.types';
import '../../../styles/so-list-page.css';
import '../customer-crm.css';

const extractCustomerErrorMessage = (err: unknown, fallback: string): string => {
  if (err && typeof err === 'object') {
    const record = err as {
      vietnameseMessage?: string;
      message?: string;
      response?: { data?: { message?: string } };
    };
    if (record.vietnameseMessage) return record.vietnameseMessage;
    if (record.response?.data?.message) return record.response.data.message;
    if (record.message) return record.message;
  }
  return fallback;
};

export const CustomerManagementPage: FC = () => {
  const canManageDebt = useAuthStore((state) => state.user?.role === 'STORE_OWNER');
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || '';
  const {
    customers,
    isLoading,
    error,
    refetch,

    searchTerm,
    setSearchTerm,
    selectedDebtStatus,
    setSelectedDebtStatus,

    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,

    selectedCustomer,
    isFormModalOpen,
    setIsFormModalOpen,
    editingCustomer,
    collectingCustomer,
    setCollectingCustomer,

    handleOpenCreateModal,
    handleOpenEditModal,
    handleOpenCollectModal,
    handleSelectCustomer,
    handleCloseDrawer,

    createMutation,
    updateMutation,
    collectDebtMutation,
  } = useCustomerCrm();

  const [sortOrder, setSortOrder] = useState<string>('name_asc');
  const [timeRange, setTimeRange] = useState<string>('ALL');

  const prevUrlSearchRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevUrlSearchRef.current === urlSearch) {
      return;
    }
    prevUrlSearchRef.current = urlSearch;
    setSearchTerm(urlSearch);
  }, [urlSearch, setSearchTerm]);

  const handleSearchChange = useCallback(
    (term: string) => {
      setSearchTerm(term);
      setCurrentPage(1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (term) {
            next.set('search', term);
          } else {
            next.delete('search');
            next.delete('keyword');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchTerm, setCurrentPage, setSearchParams]
  );

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: String(Date.now()), message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  const handleFormSubmit = async (data: any) => {
    try {
      if (editingCustomer) {
        await updateMutation.mutateAsync({
          id: editingCustomer.id,
          input: data as UpdateCustomerInput,
        });
        showToast(`Cập nhật thông tin khách hàng ${data.fullName} thành công!`);
      } else {
        await createMutation.mutateAsync(data as CreateCustomerInput);
        showToast(`Thêm mới khách hàng ${data.fullName} thành công!`);
      }
    } catch (err: unknown) {
      showToast(extractCustomerErrorMessage(err, 'Lỗi xử lý dữ liệu khách hàng'), 'error');
      throw err;
    }
  };

  const handleCollectDebtConfirm = async (data: CollectDebtInput) => {
    try {
      await collectDebtMutation.mutateAsync(data);
      showToast(
        `Đã lập phiếu thu nợ ${data.amount.toLocaleString('vi-VN')} đ qua ${
          data.method === 'VietQR' ? 'VietQR' : 'Tiền mặt'
        } và đồng bộ Sổ quỹ thành công!`
      );
    } catch (err: unknown) {
      showToast(extractCustomerErrorMessage(err, 'Lỗi khi thu nợ'), 'error');
    }
  };

  // Filter handlers with page reset
  const handleDebtStatusChange = (status: DebtFilterStatus) => {
    setSelectedDebtStatus(status);
    setCurrentPage(1);
  };

  const handleSortOrderChange = (sort: string) => {
    setSortOrder(sort);
    setCurrentPage(1);
  };

  const handleTimeRangeChange = (range: string) => {
    setTimeRange(range);
    setCurrentPage(1);
  };

  // Filter & sort customers
  const processedCustomers = useMemo(() => {
    let result = [...customers];

    // Filter by time range if specified
    if (timeRange !== 'ALL') {
      const now = new Date();
      if (timeRange === 'this_month') {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        result = result.filter((c) => c.createdAt >= monthStart);
      } else if (timeRange === 'last_month') {
        const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
        const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).toISOString();
        result = result.filter((c) => c.createdAt >= prevMonthStart && c.createdAt <= prevMonthEnd);
      } else if (timeRange === 'this_year') {
        const yearStart = new Date(now.getFullYear(), 0, 1).toISOString();
        result = result.filter((c) => c.createdAt >= yearStart);
      }
    }

    // Sort customers
    result.sort((a, b) => {
      switch (sortOrder) {
        case 'name_desc':
          return (b.fullName || '').localeCompare(a.fullName || '', 'vi');
        case 'debt_desc':
          return (Number(b.currentDebtAR) || 0) - (Number(a.currentDebtAR) || 0);
        case 'debt_asc':
          return (Number(a.currentDebtAR) || 0) - (Number(b.currentDebtAR) || 0);
        case 'points_desc':
          return (b.loyaltyPoints || 0) - (a.loyaltyPoints || 0);
        case 'created_desc':
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        case 'name_asc':
        default:
          return (a.fullName || '').localeCompare(b.fullName || '', 'vi');
      }
    });

    return result;
  }, [customers, sortOrder, timeRange]);

  const handleResetAllFilters = () => {
    handleSearchChange('');
    setSelectedDebtStatus('ALL');
    setSortOrder('name_asc');
    setTimeRange('ALL');
    setCurrentPage(1);
  };

  return (
    <div
      className="crm-page-shell"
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
      {/* Toast Notification */}
      <AppToast
        toast={toast}
        durationMs={3500}
        onClose={() => {
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          setToast(null);
        }}
      />

      {/* ── 1. Page Header: Fixed Height ~44px Standard Store-Owner Header ── */}
      <div className="so-list-header" style={{ minHeight: 44 }}>
        <div>
          <h1 className="so-list-title">
            <Users size={22} color="var(--blue-primary, #0f766e)" />
            <span>Quản Lý Khách Hàng &amp; Nợ Khách</span>
            <span className="so-list-filter-badge">{processedCustomers.length} khách hàng</span>
            {isLoading && (
              <Loader2 size={16} className="animate-spin" style={{ color: 'var(--blue-primary, #0f766e)' }} />
            )}
          </h1>
        </div>

        <div className="so-list-header-actions">
          <button
            type="button"
            className="crm-header-btn crm-header-btn--primary"
            onClick={handleOpenCreateModal}
            title="Thêm mới khách hàng"
          >
            <Plus size={14} />
            <span>Thêm khách hàng</span>
          </button>
        </div>
      </div>

      {/* ── 2. Standardized Filter Bar (CSS Grid 3x2) ── */}
      <CustomerFilterBar
        searchTerm={searchTerm}
        onSearchChange={handleSearchChange}
        selectedDebtStatus={selectedDebtStatus}
        onDebtStatusChange={handleDebtStatusChange}
        sortOrder={sortOrder}
        onSortOrderChange={handleSortOrderChange}
        timeRange={timeRange}
        onTimeRangeChange={handleTimeRangeChange}
        onResetFilters={handleResetAllFilters}
      />

      {error && (
        <div role="alert" className="crm-load-error-banner">
          <span>{extractCustomerErrorMessage(error, 'Không thể tải danh sách khách hàng.')}</span>
          <button
            type="button"
            className="crm-header-btn crm-header-btn--secondary"
            disabled={isLoading}
            onClick={() => void refetch()}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── 3. Standardized Customer Table (.so-list-table-card with pinned pagination) ── */}
      <CustomerTable
        customers={processedCustomers}
        isLoading={isLoading}
        onSelect={handleSelectCustomer}
        onEdit={handleOpenEditModal}
        onCollect={canManageDebt ? handleOpenCollectModal : undefined}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />

      {/* ── 4. Customer Drawer Detail ── */}
      <CustomerDrawerDetail
        customer={selectedCustomer}
        onClose={handleCloseDrawer}
        onOpenEdit={handleOpenEditModal}
        onOpenCollect={canManageDebt ? handleOpenCollectModal : undefined}
      />

      {/* ── 5. Create / Edit Modal ── */}
      <CustomerFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={editingCustomer}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
      />

      {/* ── 6. Collect Debt Modal (VietQR & Cash) ── */}
      <DebtCollectionModal
        isOpen={canManageDebt && Boolean(collectingCustomer)}
        onClose={() => setCollectingCustomer(null)}
        customer={collectingCustomer}
        onConfirm={handleCollectDebtConfirm}
        isSubmitting={collectDebtMutation.isPending}
      />
    </div>
  );
};

export default CustomerManagementPage;

