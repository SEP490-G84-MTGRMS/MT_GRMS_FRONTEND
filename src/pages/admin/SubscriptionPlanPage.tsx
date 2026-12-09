import './adminPlans.css';
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SubscriptionPlan, PlanStatus } from '../../features/admin/types/plan.types';
import { planApi, mapBackendPlanToFrontend } from '../../features/admin/api';
import { PlanFilterToolbar, PlanDataTable } from '../../features/admin/components/subscriptions';
import { CheckCircle2, AlertCircle, Loader2, Plus, RefreshCw } from 'lucide-react';

interface AppliedPlanFilter {
  keyword: string;
  status: 'all' | PlanStatus;
}

export const SubscriptionPlanPage: React.FC = () => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Giá trị trên thanh lọc (gọi API khi bấm Tìm kiếm)
  const [keywordInput, setKeywordInput] = useState('');
  const [statusInput, setStatusInput] = useState<'all' | PlanStatus>('all');
  const [appliedFilter, setAppliedFilter] = useState<AppliedPlanFilter>({
    keyword: '',
    status: 'all',
  });

  const [toast, setToast] = useState<{
    type: 'success' | 'warning';
    message: string;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'warning' = 'success') => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  const fetchPlans = useCallback(async (filter: AppliedPlanFilter) => {
    try {
      setIsLoading(true);

      let keywordParam: string | undefined = undefined;
      if (filter.keyword.trim() !== '') {
        keywordParam = filter.keyword.trim();
      }

      let statusParam: string | undefined = undefined;
      if (filter.status === 'Active') {
        statusParam = 'active';
      } else if (filter.status === 'Inactive') {
        statusParam = 'inactive';
      }

      const res = await planApi.getPlans({
        keyword: keywordParam,
        status: statusParam,
      });

      if (res.success && res.data) {
        setPlans(res.data.map(mapBackendPlanToFrontend));
      } else {
        showToast(res.message || 'Không thể tải danh sách gói dịch vụ', 'warning');
      }
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(errorMsg || 'Lỗi khi kết nối với máy chủ Backend', 'warning');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPlans(appliedFilter);
  }, [appliedFilter, fetchPlans]);

  const handleSubmitSearch = () => {
    setAppliedFilter({
      keyword: keywordInput.trim(),
      status: statusInput,
    });
  };

  const handleToggleStatus = async (targetPlan: SubscriptionPlan) => {
    try {
      const res = await planApi.toggleStatus(targetPlan.id);
      if (res.success) {
        const nextStatus: PlanStatus = targetPlan.status === 'Active' ? 'Inactive' : 'Active';
        const statusText = nextStatus === 'Active' ? 'Đang mở bán' : 'Tạm ngừng';
        showToast(`Đã chuyển gói "${targetPlan.name}" sang: ${statusText}`);
        void fetchPlans(appliedFilter);
      } else {
        showToast(res.message || 'Không thể đổi trạng thái gói dịch vụ', 'warning');
      }
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(errorMsg || 'Lỗi khi cập nhật trạng thái gói dịch vụ', 'warning');
    }
  };

  return (
    <div
      className="admin-plans admin-plans-list"
      style={{ width: '100%', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%' }}
    >
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 28,
            right: 28,
            zIndex: 9999,
            backgroundColor: toast.type === 'success' ? '#065f46' : '#92400e',
            color: '#ffffff',
            padding: '12px 20px',
            borderRadius: 8,
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
            fontWeight: 500,
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      <header className="plans-hero">
        <div>
          <p className="plans-eyebrow">GÓI DỊCH VỤ</p>
          <h1>Quản lý gói dịch vụ</h1>
          <p>Biểu phí, hạn mức và tính năng dành cho cửa hàng</p>
        </div>
        <div className="plans-toolbar-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-btn-square"
            onClick={() => void fetchPlans(appliedFilter)}
            disabled={isLoading}
          >
            <RefreshCw size={15} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary admin-btn-square"
            onClick={() => navigate('/admin/subscriptions/create')}
          >
            <Plus size={15} />
            <span>Tạo gói mới</span>
          </button>
        </div>
      </header>

      <PlanFilterToolbar
        keyword={keywordInput}
        onKeywordChange={setKeywordInput}
        statusFilter={statusInput}
        onStatusFilterChange={setStatusInput}
        onSubmitSearch={handleSubmitSearch}
        isLoading={isLoading}
      />

      {isLoading ? (
        <div
          style={{
            background: '#ffffff',
            padding: 40,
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
          <span style={{ fontSize: 14, fontWeight: 500 }}>Đang tải danh sách gói dịch vụ...</span>
        </div>
      ) : (
        <PlanDataTable
          plans={plans}
          onDetail={(plan) => navigate(`/admin/subscriptions/${plan.id}`)}
          onToggleStatus={handleToggleStatus}
        />
      )}
    </div>
  );
};
