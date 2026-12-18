import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FC } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  Loader2,
  PackageCheck,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { UserRole } from '../types/grn.types';
import { goodsReceiptApi, type BackendGoodsReceiptDto } from '../api/goodsReceiptApi';
import { useGoodsReceiptAccess } from '../hooks/useGoodsReceiptAccess';
import {
  getGrnStatusBadgeMeta,
  groupReceiptLinesForDisplay,
  normalizeGrnStatus,
} from '../lib/grnDisplayUtils';
import { GrnDetailItemsTable } from '../components/detail/GrnDetailItemsTable';
import { GrnDetailSidebar } from '../components/detail/GrnDetailSidebar';
import { GrnCancelModal } from '../components/detail/GrnCancelModal';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../purchase-order/purchase-order.css';

export const GoodsReceiptDetailPage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const { isStaff, role, employeeBranchId } = useGoodsReceiptAccess(defaultRole, searchParams);

  const basePath = role === 'employee' ? '/employee/goods-receipts' : '/store-owner/goods-receipts';
  const roleQuery =
    role === 'employee'
      ? `?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
      : '';

  const [receipt, setReceipt] = useState<BackendGoodsReceiptDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadReceipt = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const dto = await goodsReceiptApi.getGoodsReceiptById(id);
      if (!dto) {
        showToast('Không tìm thấy phiếu nhập hàng.', 'error');
        navigate(`${basePath}${roleQuery}`);
        return;
      }
      setReceipt(dto);
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải chi tiết phiếu nhập hàng.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [id, basePath, roleQuery, navigate]);

  useEffect(() => {
    void loadReceipt();
  }, [loadReceipt]);

  const groupedItems = useMemo(
    () => groupReceiptLinesForDisplay(receipt?.lines ?? []),
    [receipt?.lines]
  );

  const canonicalStatus = normalizeGrnStatus(receipt?.status);
  const statusBadge = getGrnStatusBadgeMeta(canonicalStatus);

  const handleBackToList = () => {
    navigate(`${basePath}${roleQuery}`);
  };

  const handleContinueDraft = () => {
    if (!receipt) return;
    navigate(`${basePath}/${receipt.id}/edit${roleQuery}`);
  };

  const handleOpenReturn = () => {
    if (!receipt) return;
    navigate(`${basePath}/${receipt.id}/return${roleQuery}`);
  };

  const handleConfirmCancel = async (reason: string, refundToCashbook: boolean) => {
    if (!receipt) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      const updated = await goodsReceiptApi.cancelGoodsReceipt(
        receipt.id,
        reason,
        receipt.rowVersion,
        refundToCashbook
      );
      setReceipt(updated);
      setIsCancelModalOpen(false);
      showToast(`Đã hủy phiếu nhập ${updated.code}.`, 'success');
    } catch (err: any) {
      setCancelError(err?.message || 'Không thể hủy phiếu nhập hàng.');
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: 48, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, color: '#64748b' }}>
        <Loader2 size={18} className="animate-spin" />
        <span>Đang tải chi tiết phiếu nhập hàng...</span>
      </div>
    );
  }

  if (!receipt) {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
        <p style={{ marginBottom: 12 }}>Không tìm thấy phiếu nhập hàng.</p>
        <button type="button" onClick={handleBackToList} className="po-btn po-btn-secondary">
          Quay lại danh sách
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '8px 12px 10px',
        backgroundColor: '#ffffff',
        height: 'calc(100vh - 60px)',
        maxHeight: 'calc(100vh - 60px)',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        overflow: 'hidden',
      }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            onClick={handleBackToList}
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            title="Quay lại danh sách nhập hàng"
          >
            <ArrowLeft size={16} />
          </button>

          <h1
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: '#0f172a',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <PackageCheck size={20} color="#0d9488" />
            <span>Chi tiết phiếu nhập hàng</span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontSize: 15,
                color: '#0d9488',
              }}
            >
              {receipt.code}
            </span>
            <span
              style={{
                padding: '2px 10px',
                borderRadius: 6,
                fontSize: 11.5,
                fontWeight: 700,
                color: statusBadge.color,
                backgroundColor: statusBadge.bg,
                border: `1px solid ${statusBadge.border}`,
              }}
            >
              {statusBadge.label}
            </span>
          </h1>
        </div>
      </div>

      {/* Main 2-column content (2/3 Left Table — 1/3 Right General & Payment Info) */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(320px, 1fr)',
          gap: 14,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <GrnDetailItemsTable items={groupedItems} subTotal={receipt.subTotal} />
        </div>

        <aside
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            gap: 10,
            overflowY: 'auto',
            paddingRight: 2,
          }}
        >
          <GrnDetailSidebar receipt={receipt} />

          {/* Khu vực thao tác nằm ngay dưới Thông tin thanh toán (đồng bộ layout /goods-receipts/create) */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              flexShrink: 0,
            }}
          >
            {canonicalStatus === 'COMPLETED' && (
              <>
                {!isStaff && Boolean(receipt.supplierId) && (
                  <button
                    type="button"
                    onClick={handleOpenReturn}
                    style={{
                      width: '100%',
                      height: 36,
                      padding: '0 14px',
                      borderRadius: 8,
                      border: 'none',
                      backgroundColor: 'var(--blue-primary, #0f766e)',
                      color: '#ffffff',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      boxShadow: '0 2px 6px rgba(15, 118, 110, 0.25)',
                    }}
                  >
                    <RotateCcw size={15} />
                    <span>Trả hàng nhập</span>
                  </button>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCancelError(null);
                      setIsCancelModalOpen(true);
                    }}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #dc2626',
                      backgroundColor: '#ffffff',
                      color: '#dc2626',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <XCircle size={14} />
                    <span>Hủy phiếu nhập</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBackToList}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#334155',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại</span>
                  </button>
                </div>
              </>
            )}

            {canonicalStatus === 'DRAFT' && (
              <>
                <button
                  type="button"
                  onClick={handleContinueDraft}
                  style={{
                    width: '100%',
                    height: 36,
                    padding: '0 14px',
                    borderRadius: 8,
                    border: 'none',
                    backgroundColor: 'var(--blue-primary, #0f766e)',
                    color: '#ffffff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: '0 2px 6px rgba(15, 118, 110, 0.25)',
                  }}
                >
                  <Edit3 size={15} />
                  <span>Tiếp tục nhập hàng</span>
                </button>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCancelError(null);
                      setIsCancelModalOpen(true);
                    }}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #dc2626',
                      backgroundColor: '#ffffff',
                      color: '#dc2626',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <XCircle size={14} />
                    <span>Hủy phiếu nhập</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBackToList}
                    style={{
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#334155',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại</span>
                  </button>
                </div>
              </>
            )}

            {canonicalStatus === 'CANCELLED' && (
              <button
                type="button"
                onClick={handleBackToList}
                style={{
                  width: '100%',
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <ArrowLeft size={15} />
                <span>Quay lại</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Cancel Confirmation Modal */}
      <GrnCancelModal
        isOpen={isCancelModalOpen}
        grnCode={receipt.code}
        status={canonicalStatus}
        paidAmount={Number(receipt.paidAmount) || 0}
        isSubmitting={isCancelling}
        serverError={cancelError}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
};

export default GoodsReceiptDetailPage;
