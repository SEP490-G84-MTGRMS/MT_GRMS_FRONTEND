import { useState, useEffect, useRef } from 'react';
import type { FC } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import type { SupplierSummary, SupplierApSummary } from '../types/supplier.types';
import { SupplierDetailHeader } from '../components/detail/SupplierDetailHeader';
import { SupplierGeneralProfileTab } from '../components/detail/SupplierGeneralProfileTab';
import { SupplierPayablesTab } from '../components/detail/SupplierPayablesTab';
import { SupplierHistoryTab } from '../components/detail/SupplierHistoryTab';
import { EditSupplierModal } from '../components/EditSupplierModal';
import { AdminToast, type ToastState } from '../../admin/components';
import { supplierApi } from '../api/supplierApi';
import '../supplier.css';

interface Props {
  supplier?: SupplierSummary;
  onBack?: () => void;
  onEdit?: (supplier: SupplierSummary, initialTab?: 'basic' | 'terms' | 'bank') => void;
  onDelete?: (supplier: SupplierSummary) => void;
  onSupplierUpdated?: (supplier: SupplierSummary) => void;
}

type TabKey = 'profile' | 'history' | 'payables';

const ALL_TABS: { key: TabKey; label: string }[] = [
  { key: 'profile', label: 'Hồ sơ' },
  { key: 'history', label: 'Lịch sử nhập/trả hàng' },
  { key: 'payables', label: 'Công nợ và thanh toán' },
];

const resolveInitialTab = (raw: string | null, isStoreOwner: boolean): TabKey => {
  if (raw === 'history') return 'history';
  if (raw === 'payables' && isStoreOwner) return 'payables';
  return 'profile';
};

/** Màn hình Chi tiết Nhà cung cấp (full-page): hồ sơ, lịch sử nhập/trả hàng và sổ công nợ. */
export const SupplierDetailPage: FC<Props> = ({
  supplier: propSupplier,
  onBack: propOnBack,
  onEdit: propOnEdit,
  onDelete: propOnDelete,
  onSupplierUpdated,
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const actorName = user?.fullName || user?.email || 'Chủ cửa hàng';
  const isStoreOwner = role === 'STORE_OWNER' || role === 'ADMIN' || !role;
  const tabs = isStoreOwner ? ALL_TABS : ALL_TABS.filter((t) => t.key !== 'payables');

  const listPath = location.pathname.startsWith('/employee')
    ? '/employee/suppliers'
    : '/store-owner/suppliers';

  const activeTab = resolveInitialTab(searchParams.get('tab'), isStoreOwner);

  const handleTabChange = (tab: TabKey) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'profile') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const [isEditGeneralModalOpen, setIsEditGeneralModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentSupplier, setCurrentSupplier] = useState<SupplierSummary | null>(propSupplier || null);
  const [isLoading, setIsLoading] = useState<boolean>(!propSupplier);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewVersionRef = useRef(0);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now().toString(), message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    let isMounted = true;
    viewVersionRef.current++;
    const targetId = propSupplier?.id || id;

    if (!targetId) {
      setErrorMessage('Không tìm thấy thông tin định danh nhà cung cấp.');
      setIsLoading(false);
      return;
    }

    if (propSupplier) setCurrentSupplier(propSupplier);
    else setIsLoading(true);
    setErrorMessage(null);

    supplierApi
      .getSupplierById(targetId)
      .then((data) => {
        if (!isMounted) return;
        if (data) setCurrentSupplier(data);
        else setErrorMessage(`Không tìm thấy nhà cung cấp với mã: ${targetId}`);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setErrorMessage(err instanceof Error ? err.message : 'Không thể tải thông tin nhà cung cấp.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
      viewVersionRef.current++;
    };
  }, [id, propSupplier, reloadCount]);

  const handleBack = () => {
    if (propOnBack) propOnBack();
    else navigate(listPath);
  };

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

  const handleSaveGeneralInfo = (updated: SupplierSummary) => {
    setCurrentSupplier(updated);
    onSupplierUpdated?.(updated);
    showToast(`Đã cập nhật thông tin chung nhà cung cấp ${updated.name} thành công!`, 'success');
  };

  const handleApDebtChanged = async (summary: SupplierApSummary) => {
    setCurrentSupplier((prev) => {
      if (!prev) return prev;
      const next = { ...prev, currentDebt: summary.currentDebt, overdueDebt: summary.overdueDebt };
      onSupplierUpdated?.(next);
      return next;
    });
    if (!currentSupplier?.id) return;
    try {
      const refreshed = await supplierApi.getSupplierById(currentSupplier.id);
      if (refreshed) {
        setCurrentSupplier(refreshed);
        onSupplierUpdated?.(refreshed);
      }
    } catch {
      // Giữ số liệu lạc quan đã đồng bộ từ summary
    }
  };

  if (isLoading) {
    return (
      <div className="supplier-detail-page" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: '#0f766e' }}>
          <Loader2 size={28} className="animate-spin" />
          <span style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>Đang tải thông tin nhà cung cấp...</span>
        </div>
      </div>
    );
  }

  if (errorMessage || !currentSupplier) {
    return (
      <div className="supplier-detail-page">
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            color: '#b91c1c',
          }}
        >
          <AlertCircle size={20} />
          <div>
            <div style={{ fontWeight: 600 }}>Thông báo lỗi</div>
            <div style={{ fontSize: 13 }}>{errorMessage || 'Không tìm thấy hồ sơ nhà cung cấp.'}</div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setReloadCount((c) => c + 1)}>
              Thử lại
            </button>
            <button type="button" className="admin-btn admin-btn-secondary" onClick={handleBack}>
              Quay lại danh sách
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="supplier-detail-page">
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      <div className="supplier-detail-container">
        <SupplierDetailHeader
          supplier={currentSupplier}
          onBack={handleBack}
          actions={
            isStoreOwner ? (
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                style={{ height: 34, padding: '0 12px', fontSize: 12.5, gap: 6, color: '#b91c1c', borderColor: '#fecaca' }}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} />
                <span>Xóa nhà cung cấp</span>
              </button>
            ) : undefined
          }
        />

        <div className="supplier-detail-section-label">THÔNG TIN NHÀ CUNG CẤP</div>

        <div className="supplier-detail-tabs-bar">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              data-testid={`tab-btn-${tab.key}`}
              onClick={() => handleTabChange(tab.key)}
              className={`supplier-detail-tab-pill ${activeTab === tab.key ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="supplier-detail-tab-content">
          {activeTab === 'profile' && (
            <div className="supplier-detail-profile-scroll">
              <SupplierGeneralProfileTab
                supplier={currentSupplier}
                canEdit={isStoreOwner}
                onEditGeneral={() => {
                  if (propOnEdit) propOnEdit(currentSupplier, 'basic');
                  else setIsEditGeneralModalOpen(true);
                }}
              />
            </div>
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

      {confirmDelete && (
        <div className="modal-overlay" style={{ zIndex: 1100 }} role="alertdialog" aria-modal="true" aria-label="Xác nhận xóa nhà cung cấp">
          <div className="modal-box" style={{ maxWidth: 440, padding: 24 }}>
            <h2>Xóa nhà cung cấp?</h2>
            <p>Chỉ xóa hồ sơ chưa được sử dụng tại chi nhánh này. Nhà cung cấp đã có chứng từ cần chuyển sang Ngừng hoạt động.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="admin-btn admin-btn-secondary" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>
                Hủy
              </button>
              <button type="button" className="admin-btn admin-btn-primary" disabled={isDeleting} onClick={() => void handleDelete()}>
                {isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isStoreOwner && (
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
