import { useState, useEffect, useRef } from 'react';
import type { FC } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../../stores/useAuthStore';
import type {
  SupplierSummary,
  SupplierApSummary,
} from '../types/supplier.types';
import { SupplierDetailHeader } from '../components/detail/SupplierDetailHeader';
import { SupplierGeneralProfileTab } from '../components/detail/SupplierGeneralProfileTab';
import { SupplierPayablesTab } from '../components/detail/SupplierPayablesTab';
import { SupplierHistoryTab } from '../components/detail/SupplierHistoryTab';
import { EditSupplierModal } from '../components/EditSupplierModal';
import { AdminToast, type ToastState } from '../../admin/components';
import { supplierApi } from '../api/supplierApi';
import { Loader2, AlertCircle } from 'lucide-react';
import '../supplier.css';

interface Props {
  embedded?: boolean;
  supplier?: SupplierSummary;
  onBack?: () => void;
  onEdit?: (supplier: SupplierSummary, initialTab?: 'basic' | 'terms' | 'bank') => void;
  onToggleStatus?: (supplier: SupplierSummary) => void;
  onDelete?: (supplier: SupplierSummary) => void;

  onSupplierUpdated?: (supplier: SupplierSummary) => void;
}

type TabKey = 'profile' | 'history' | 'payables';

const ALL_TABS: { key: TabKey; label: string }[] = [
  { key: 'profile', label: 'Hồ sơ' },
  { key: 'history', label: 'Lịch sử nhập/trả hàng' },
  { key: 'payables', label: 'Công nợ và thanh toán' },
];

/** Tải hồ sơ và lịch sử của NCC từ backend, điều phối các tab hồ sơ, lịch sử và công nợ theo quyền người dùng. */
export const SupplierDetailPage: FC<Props> = ({
  embedded = false,
  supplier: propSupplier,
  onBack: propOnBack,
  onEdit: propOnEdit,
  onToggleStatus: _propOnToggleStatus,
  onDelete: propOnDelete,

  onSupplierUpdated,
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const actorName = user?.fullName || user?.email || 'Chủ cửa hàng';
  const isStoreOwner = role === 'STORE_OWNER' || role === 'ADMIN' || !role;
  const tabs = isStoreOwner ? ALL_TABS : ALL_TABS.filter((t) => t.key !== 'payables');

  // Active Tab
  const [activeTab, setActiveTab] = useState<TabKey>('profile');

  // Modals state
  const [isEditGeneralModalOpen, setIsEditGeneralModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Supplier state from API
  const [currentSupplier, setCurrentSupplier] = useState<SupplierSummary | null>(propSupplier || null);
  const [isLoading, setIsLoading] = useState<boolean>(!propSupplier);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Hiển thị thông báo thành công/lỗi trên màn hình và tự ẩn sau thời gian chờ; không gọi API. */
  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now().toString(), message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  const [reloadCount, setReloadCount] = useState(0);
  const viewVersionRef = useRef(0);

  // Load real supplier from API if not provided in props
  /** Khi đổi ID NCC, tải hồ sơ từ backend; ngăn cập nhật state sau khi rời trang. */
  useEffect(() => {
    let isMounted = true;
    viewVersionRef.current++;
    const targetId = propSupplier?.id || id;

    if (!targetId) {
      setErrorMessage('Không tìm thấy thông tin định danh nhà cung cấp.');
      setIsLoading(false);
      return;
    }

    if (propSupplier) {
      setCurrentSupplier(propSupplier);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);

    supplierApi
      .getSupplierById(targetId)
      .then((data) => {
        if (!isMounted) return;
        if (data) {
          setCurrentSupplier(data);
        } else {
          setErrorMessage(`Không tìm thấy nhà cung cấp với mã: ${targetId}`);
        }
      })
      .catch((err: any) => {
        if (!isMounted) return;
        setErrorMessage(err.message || 'Không thể tải thông tin nhà cung cấp.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
      viewVersionRef.current++;
    };
  }, [id, propSupplier, reloadCount]);

  /** Gọi callback quay lại nếu trang được nhúng, hoặc điều hướng về danh sách NCC nếu mở trực tiếp bằng URL. */
  const handleBack = () => {
    if (propOnBack) {
      propOnBack();
    } else {
      navigate('/store-owner/suppliers');
    }
  };

  /** Backend kiểm tra điều kiện xóa; giữ nguyên hồ sơ và hiển thị lý do khi bị từ chối. */
  const handleDelete = async () => {
    if (!currentSupplier || isDeleting) return;
    const viewVersion = viewVersionRef.current;
    setIsDeleting(true);
    try {
      await supplierApi.deleteSupplier(currentSupplier.id);
      if (viewVersion !== viewVersionRef.current) return;
      setConfirmDelete(false);
      propOnDelete?.(currentSupplier);
      if (!propOnDelete) handleBack();
    } catch (error) {
      if (viewVersion !== viewVersionRef.current) return;
      showToast(error instanceof Error ? error.message : 'Không thể xóa nhà cung cấp.', 'error');
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  /** Gọi API sửa thông tin cơ bản, cập nhật hồ sơ trên trang/cha, báo thành công và đóng modal. */
  const handleSaveGeneralInfo = (updated: SupplierSummary) => {
    setCurrentSupplier(updated);
    onSupplierUpdated?.(updated);
    showToast(`Đã cập nhật thông tin chung nhà cung cấp ${updated.name} thành công!`, 'success');
  };

  /** Đồng bộ dư nợ từ tab công nợ vào hồ sơ hiện tại rồi tải lại chi tiết NCC từ backend để cập nhật dữ liệu mới nhất. */
  const handleApDebtChanged = async (summary: SupplierApSummary) => {
    setCurrentSupplier((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        currentDebt: summary.currentDebt,
        overdueDebt: summary.overdueDebt,
      };
      onSupplierUpdated?.(next);
      return next;
    });
    if (currentSupplier?.id) {
      try {
        const refreshed = await supplierApi.getSupplierById(currentSupplier.id);
        if (refreshed) {
          setCurrentSupplier(refreshed);
          onSupplierUpdated?.(refreshed);
        }
      } catch {
        // Keep optimistic summary values already synced above
      }
    }
  };


  if (isLoading) {
    return (
      <div className="supplier-detail-page" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: '#0066FF' }}>
          <Loader2 size={32} className="animate-spin" />
          <span style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>Đang tải thông tin nhà cung cấp...</span>
        </div>
      </div>
    );
  }

  if (errorMessage || !currentSupplier) {
    return (
      <div className="supplier-detail-page" style={{ padding: 24 }}>
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            color: '#b91c1c',
          }}
        >
          <AlertCircle size={22} />
          <button type="button" className="admin-btn" onClick={() => setReloadCount(count => count + 1)}>Thử lại</button>
          <div>
            <div style={{ fontWeight: 600 }}>Thông báo lỗi</div>
            <div style={{ fontSize: 13 }}>{errorMessage || 'Không tìm thấy hồ sơ nhà cung cấp.'}</div>
          </div>
          <button
            type="button"
            onClick={handleBack}
            style={{
              marginLeft: 'auto',
              padding: '6px 14px',
              borderRadius: 6,
              border: '1px solid #f87171',
              backgroundColor: '#ffffff',
              color: '#b91c1c',
              cursor: 'pointer',
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            Quay lại danh sách
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="supplier-detail-page">
      {/* Toast Notification */}
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div className="supplier-detail-container">
        {/* Header with back button, avatar, name (R2 & R3: Status badge & Edit button removed from shared header) */}
        <SupplierDetailHeader
          isPopup={embedded}
          supplier={currentSupplier}
          onBack={handleBack}
        />

        {/* Section Header */}
        <div className="supplier-detail-section-label">
          THÔNG TIN NHÀ CUNG CẤP
        </div>

        {/* Tab Navigation Pill Bar */}
        <div className="supplier-detail-tabs-bar">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              data-testid={`tab-btn-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={`supplier-detail-tab-pill ${activeTab === tab.key ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <div className="supplier-detail-tab-content">
          {activeTab === 'profile' && (
            <SupplierGeneralProfileTab
              supplier={currentSupplier}
              canEdit={isStoreOwner}

              onEditGeneral={() => {
                if (propOnEdit) {
                  propOnEdit(currentSupplier, 'basic');
                } else {
                  setIsEditGeneralModalOpen(true);
                }
              }}
            />
          )}

          {activeTab === 'history' && <SupplierHistoryTab supplier={currentSupplier} />}

          {activeTab === 'payables' && isStoreOwner && (
            <SupplierPayablesTab
              supplier={currentSupplier}
              actorName={actorName}
              onDebtChanged={handleApDebtChanged}
              onNotify={showToast}
            />
          )}
        </div>
      </div>

      {isStoreOwner && (
        <div style={{ padding: '12px 0', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="admin-btn admin-btn-secondary" style={{ color: '#b91c1c' }}
            onClick={() => setConfirmDelete(true)}>Xóa nhà cung cấp</button>
        </div>
      )}
      {confirmDelete && (
        <div className="modal-overlay" style={{ zIndex: 1100 }} role="alertdialog" aria-modal="true" aria-label="Xác nhận xóa nhà cung cấp">
          <div className="modal-box" style={{ maxWidth: 440, padding: 24 }}>
            <h2>Xóa nhà cung cấp?</h2>
            <p>Chỉ xóa hồ sơ chưa được sử dụng tại chi nhánh này. Nhà cung cấp đã có chứng từ cần chuyển sang Ngừng hoạt động.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="admin-btn admin-btn-secondary" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>Hủy</button>
              <button type="button" className="admin-btn admin-btn-primary" disabled={isDeleting} onClick={() => void handleDelete()}>{isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal cập nhật thông tin chung */}
      {isStoreOwner && currentSupplier && (
        <EditSupplierModal
          isOpen={isEditGeneralModalOpen}
          supplier={currentSupplier}
          onClose={() => setIsEditGeneralModalOpen(false)}
          onSaved={handleSaveGeneralInfo}
        />
      )}
    </div>
  );
};

export default SupplierDetailPage;
