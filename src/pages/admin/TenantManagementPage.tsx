import { useState, useRef, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TenantSearchToolbar,
  TenantDataTable,
  ExtendGraceModal,
  ApplyLockModal,
  AdminToast,
  type ToastState,
} from '../../features/admin/components';
import type { FilterStatusType } from '../../features/admin/components/tenants/TenantSearchToolbar';
import type { Tenant, LockType } from '../../features/admin/types/admin.types';
import {
  tenantApi,
  planApi,
  mapBackendTenantToFrontend,
} from '../../features/admin/api';
import type { SelectDropdownOption } from '../../components/common/SelectDropdown';
import { Loader2, Plus, RefreshCw } from 'lucide-react';
import { CreateTenantModal } from '../../features/admin/components/tenants/CreateTenantModal';
import './adminPlans.css';

interface AppliedFilter {
  keyword: string;
  status: FilterStatusType;
  planCode: string;
  page: number;
  pageSize: number;
}

export const TenantManagementPage: FC = () => {
  const navigate = useNavigate();

  // Danh sách khách hàng phân trang từ API
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  // Danh sách gói dịch vụ thật từ Backend (dùng cho dropdown lọc & modal cấp gói)
  const [planOptions, setPlanOptions] = useState<SelectDropdownOption[]>([]);

  // Giá trị đang nhập trên thanh bộ lọc (chỉ gọi API khi bấm "Tìm kiếm")
  const [keywordInput, setKeywordInput] = useState('');
  const [statusInput, setStatusInput] = useState<FilterStatusType>('all');
  const [planInput, setPlanInput] = useState<string>('all');

  // Bộ lọc đang áp dụng để gọi API
  const [appliedFilter, setAppliedFilter] = useState<AppliedFilter>({
    keyword: '',
    status: 'all',
    planCode: 'all',
    page: 1,
    pageSize: 10,
  });

  // Modals
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [isGraceOpen, setIsGraceOpen] = useState(false);
  const [isLockOpen, setIsLockOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [unlockingTenantId, setUnlockingTenantId] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const getApiErrorMessage = (err: unknown, fallback: string): string => {
    const data = (err as { response?: { data?: { message?: string; detail?: string; title?: string } } })
      ?.response?.data;
    return data?.message || data?.detail || data?.title || fallback;
  };

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now().toString(), message, type });
    const durationMs = type === 'success' ? 3000 : 4500;
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, durationMs);
  };

  // Tải danh sách gói dịch vụ 1 lần để nạp vào dropdown lọc và modal cấp gói
  useEffect(() => {
    let active = true;
    const loadPlans = async () => {
      try {
        const res = await planApi.getPlans();
        if (!active) return;
        if (res.success && res.data) {
          const opts: SelectDropdownOption[] = res.data.map((p) => ({
            value: p.code,
            label: p.name,
          }));
          setPlanOptions(opts);
        }
      } catch {
        // Giữ rỗng nếu chưa tải được
      }
    };
    void loadPlans();
    return () => {
      active = false;
    };
  }, []);

  const fetchTenants = useCallback(async (filter: AppliedFilter) => {
    const reqId = ++requestIdRef.current;
    try {
      setIsLoading(true);

      let keywordParam: string | undefined = undefined;
      if (filter.keyword.trim() !== '') {
        keywordParam = filter.keyword.trim();
      }

      let statusParam: string | undefined = undefined;
      if (filter.status !== 'all') {
        statusParam = filter.status.toUpperCase();
      }

      let planCodeParam: string | undefined = undefined;
      if (filter.planCode !== 'all') {
        planCodeParam = filter.planCode;
      }

      const res = await tenantApi.getTenants({
        keyword: keywordParam,
        status: statusParam,
        planCode: planCodeParam,
        page: filter.page,
        pageSize: filter.pageSize,
      });

      if (reqId !== requestIdRef.current) return;

      if (res.success && res.data) {
        const mapped = (res.data.items ?? []).map(mapBackendTenantToFrontend);
        setTenants(mapped);
        setTotalItems(res.data.totalItems ?? mapped.length);
      } else {
        showToast(res.message || 'Không thể tải danh sách khách thuê', 'warning');
      }
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(errorMsg || 'Lỗi khi kết nối với máy chủ Backend', 'warning');
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchTenants(appliedFilter);
  }, [appliedFilter, fetchTenants]);

  const handleSubmitSearch = () => {
    setAppliedFilter({
      keyword: keywordInput.trim(),
      status: statusInput,
      planCode: planInput,
      page: 1,
      pageSize: appliedFilter.pageSize,
    });
  };

  const handlePageChange = (nextPage: number) => {
    setAppliedFilter((prev) => ({ ...prev, page: nextPage }));
  };

  const handlePageSizeChange = (nextSize: number) => {
    setAppliedFilter((prev) => ({ ...prev, page: 1, pageSize: nextSize }));
  };

  const handleDetail = (tenant: Tenant) => {
    navigate(`/admin/tenants/${tenant.id}`);
  };

  const handleLock = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setIsLockOpen(true);
  };

  const handleUnlock = async (tenant: Tenant) => {
    if (unlockingTenantId === tenant.id) return;
    setUnlockingTenantId(tenant.id);
    try {
      const res = await tenantApi.unlock(tenant.id);
      if (res.success) {
        showToast(`Đã mở khóa cho cửa hàng ${tenant.name}.`, 'success');
        void fetchTenants(appliedFilter);
      } else {
        showToast(res.message || 'Không thể mở khóa gian hàng', 'warning');
      }
    } catch (err: unknown) {
      showToast(getApiErrorMessage(err, 'Lỗi khi mở khóa gian hàng'), 'warning');
    } finally {
      setUnlockingTenantId((prev) => (prev === tenant.id ? null : prev));
    }
  };

  const handleExtendGrace = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setIsGraceOpen(true);
  };

  const handleExtendGraceSubmit = async (
    tenant: Tenant,
    days: number,
    reason: string,
    planCode?: string,
  ): Promise<string | null> => {
    try {
      const res = await tenantApi.extendGrace(tenant.id, {
        additionalDays: days,
        reason: reason.trim() || 'Gia hạn từ Admin Portal',
        planCode,
      });

      if (res.success) {
        if (planCode) {
          showToast(`Đã cấp gói ${planCode} (${days} ngày) cho ${tenant.name}.`, 'success');
        } else {
          showToast(`Đã gia hạn thêm ${days} ngày cho ${tenant.name}.`, 'success');
        }
        void fetchTenants(appliedFilter);
        return null;
      }

      const message = res.message || 'Không thể cấp gói / gia hạn.';
      showToast(message, 'warning');
      return message;
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Lỗi khi cấp gói / gia hạn.');
      showToast(message, 'warning');
      return message;
    }
  };

  const handleApplyLockSubmit = async (
    tenant: Tenant,
    lockType: LockType,
    reason: string,
  ): Promise<string | null> => {
    try {
      const res = await tenantApi.lock(tenant.id, {
        lockType: lockType.toUpperCase() as 'SOFT' | 'HARD',
        reason: reason.trim() || 'Khóa từ Admin Portal',
      });

      if (res.success) {
        const lockLabel = lockType === 'hard' ? 'Khóa cứng' : 'Khóa mềm';
        showToast(`Đã áp dụng ${lockLabel} cho ${tenant.name}.`, 'warning');
        void fetchTenants(appliedFilter);
        return null;
      }

      const message = res.message || 'Không thể áp dụng khóa gian hàng.';
      showToast(message, 'warning');
      return message;
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Lỗi khi áp dụng khóa gian hàng.');
      showToast(message, 'warning');
      return message;
    }
  };

  return (
    <div
      className="admin-plans admin-tenant-list"
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%' }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <header className="plans-hero">
        <div>
          <p className="plans-eyebrow">KHÁCH HÀNG THUÊ</p>
          <h1>Quản lý khách hàng thuê</h1>
          <p>Cửa hàng, gói dịch vụ và thời hạn hợp đồng</p>
        </div>
        <div className="plans-toolbar-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-btn-square"
            onClick={() => void fetchTenants(appliedFilter)}
            disabled={isLoading}
          >
            <RefreshCw size={15} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary admin-btn-square"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus size={15} />
            <span>Tạo cửa hàng mới</span>
          </button>
        </div>
      </header>

      <div style={{ flexShrink: 0 }}>
        <TenantSearchToolbar
          searchQuery={keywordInput}
          onSearchChange={setKeywordInput}
          selectedStatus={statusInput}
          onStatusChange={setStatusInput}
          selectedPlan={planInput}
          onPlanChange={setPlanInput}
          planOptions={planOptions}
          onSubmitSearch={handleSubmitSearch}
          isLoading={isLoading}
        />
      </div>

      {isLoading ? (
        <div
          style={{
            background: '#ffffff',
            padding: 48,
            borderRadius: 12,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            color: 'var(--text-muted)',
            border: '1px solid #e2e8f0',
          }}
        >
          <Loader2 className="animate-spin" size={32} color="#0f766e" />
          <span style={{ fontSize: 14, fontWeight: 500 }}>Đang tải danh sách khách hàng...</span>
        </div>
      ) : (
        <TenantDataTable
          tenants={tenants}
          currentPage={appliedFilter.page}
          pageSize={appliedFilter.pageSize}
          totalItems={totalItems}
          unlockingTenantId={unlockingTenantId}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          onDetail={handleDetail}
          onLock={handleLock}
          onUnlock={handleUnlock}
          onExtendGrace={handleExtendGrace}
        />
      )}

      <ExtendGraceModal
        tenant={selectedTenant}
        isOpen={isGraceOpen}
        planOptions={planOptions}
        onClose={() => setIsGraceOpen(false)}
        onSubmit={handleExtendGraceSubmit}
      />

      <ApplyLockModal
        tenant={selectedTenant}
        isOpen={isLockOpen}
        onClose={() => setIsLockOpen(false)}
        onSubmit={handleApplyLockSubmit}
      />

      {isCreateOpen && (
        <CreateTenantModal
          onClose={() => setIsCreateOpen(false)}
          onCreated={(id) => {
            setIsCreateOpen(false);
            navigate(`/admin/tenants/${id}`);
          }}
        />
      )}
    </div>
  );
};
