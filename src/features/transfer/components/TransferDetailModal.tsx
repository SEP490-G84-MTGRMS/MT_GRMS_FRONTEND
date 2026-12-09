import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Copy,
  Trash2,
  ExternalLink,
  Printer,
  Search,
  CheckCircle,
  Truck,
  Clock,
  Ban,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import type { TransferOrder } from '../types';
import { CancelTransferModal } from './CancelTransferModal';
import { TransferDetailItemsTable } from './TransferDetailItemsTable';
import { getTransferErrorMessage, transferService } from '../services/transferService';
import { formatDateTimeVN } from '../utils/transferDate';
import {
  getTransferStatusDisplayLabel,
  printTransferA4,
} from '../utils/transferExport';
import { useAuthStore } from '../../../stores/useAuthStore';

interface TransferDetailModalProps {
  isOpen: boolean;
  transfer: TransferOrder | null;
  onClose: () => void;
  onUpdateTransfer?: (updated: TransferOrder) => void;
}

const formatVnd = (amount: number): string => `${amount.toLocaleString('vi-VN')} đ`;

const TransferDetailModalContent: React.FC<{
  initialTransfer: TransferOrder;
  onClose: () => void;
  onUpdateTransfer?: (updated: TransferOrder) => void;
}> = ({ initialTransfer, onClose, onUpdateTransfer }) => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isOwner = user?.role === 'STORE_OWNER';
  const transferBasePath = window.location.pathname.startsWith('/employee')
    ? '/employee/transfers'
    : '/store-owner/transfers';

  const dialogRef = useRef<HTMLDivElement>(null);
  const [currentTransfer, setCurrentTransfer] = useState<TransferOrder>(initialTransfer);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [filterCode, setFilterCode] = useState('');
  const [filterName, setFilterName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [isReturnPromptOpen, setIsReturnPromptOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');

  useEffect(() => {
    const previousActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (isCancelModalOpen) return;
      if (event.key === 'Escape' && !isSubmittingAction) {
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', onKeyDown);
      previousActive?.focus?.();
    };
  }, [isSubmittingAction, isCancelModalOpen, onClose]);

  const isReturned = currentTransfer.status === 'Returned';
  const isDiscrepancy = currentTransfer.status === 'Completed' && Boolean(currentTransfer.hasDiscrepancy);
  const showReconciliationColumns =
    currentTransfer.status === 'Completed' ||
    currentTransfer.items.some((it) => (it.receivedQty ?? 0) > 0 || Boolean(it.note));

  const handleConfirmCancel = async (reason: string) => {
    if (isSubmittingAction) return;
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      const updated = await transferService.cancel(currentTransfer.id, reason, currentTransfer.rowVersion);
      setCurrentTransfer(updated);
      onUpdateTransfer?.(updated);
    } catch (error) {
      setActionError(getTransferErrorMessage(error));
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleDispatch = async () => {
    if (isSubmittingAction) return;
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      const updated = await transferService.dispatch(currentTransfer.id, currentTransfer.rowVersion);
      setCurrentTransfer(updated);
      onUpdateTransfer?.(updated);
    } catch (error) {
      setActionError(getTransferErrorMessage(error));
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleReturnToSource = () => {
    setActionError(null);
    setReturnReason('');
    setIsReturnPromptOpen(true);
  };

  const handleConfirmReturnToSource = async () => {
    if (isSubmittingAction) return;
    const trimmed = returnReason.trim();
    if (!trimmed) {
      setActionError('Vui lòng nhập lý do hoàn trả hàng về kho nguồn.');
      return;
    }
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      const updated = await transferService.returnToSource(
        currentTransfer.id,
        trimmed,
        currentTransfer.rowVersion
      );
      setCurrentTransfer(updated);
      onUpdateTransfer?.(updated);
      setIsReturnPromptOpen(false);
      setReturnReason('');
    } catch (error) {
      setActionError(getTransferErrorMessage(error));
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleDuplicate = () => {
    onClose();
    navigate(`${transferBasePath}/create`, { state: { duplicateFrom: currentTransfer } });
  };

  const handlePrint = () => {
    printTransferA4(currentTransfer, {
      tenantTitle: user?.tenantName?.trim() || 'Cửa hàng THViet',
      isOwner,
      showReconciliationColumns,
    });
  };

  const isTransit = currentTransfer.status === 'InTransit';
  const canOperateSource = isOwner || (Boolean(user?.branchId) && user?.branchId === currentTransfer.fromBranchId);
  const canOperateDestination = isOwner || (Boolean(user?.branchId) && user?.branchId === currentTransfer.toBranchId);
  const canCancelTransfer = currentTransfer.status === 'Pending' && canOperateSource;

  const filteredItems = currentTransfer.items.filter((item) => {
    if (filterCode.trim() && !item.productCode.toLowerCase().includes(filterCode.toLowerCase())) {
      return false;
    }
    if (filterName.trim() && !item.productName.toLowerCase().includes(filterName.toLowerCase())) {
      return false;
    }
    return true;
  });

  const totalSent = currentTransfer.items.reduce((sum, it) => sum + it.sentQty, 0);
  const totalReceivedGood = currentTransfer.items.reduce((sum, it) => sum + (it.receivedQty ?? 0), 0);
  const totalShortage = currentTransfer.items.reduce(
    (sum, it) => sum + Math.max(0, Number((it.sentQty - (it.receivedQty ?? 0)).toFixed(3))),
    0
  );

  const renderStatus = (transfer: TransferOrder) => {
    switch (transfer.status) {
      case 'Returned':
        return (
          <span className="trf-status-badge trf-status-badge--returned">
            <RotateCcw size={13} /> Đã hoàn trả kho nguồn
          </span>
        );
      case 'Completed':
        return transfer.hasDiscrepancy ? (
          <span className="trf-status-badge trf-status-badge--discrepancy">
            <AlertTriangle size={13} /> Hoàn tất có chênh lệch
          </span>
        ) : (
          <span className="trf-status-badge trf-status-badge--completed">
            <CheckCircle size={13} /> Hoàn tất
          </span>
        );
      case 'Pending':
        return (
          <span className="trf-status-badge trf-status-badge--pending">
            <Clock size={13} /> Chờ xuất kho
          </span>
        );
      case 'InTransit':
        return (
          <span className="trf-status-badge trf-status-badge--transit">
            <Truck size={13} /> Đang chuyển
          </span>
        );
      default:
        return (
          <span className="trf-status-badge trf-status-badge--cancelled">
            <Ban size={13} /> Đã hủy
          </span>
        );
    }
  };

  const safeCreator =
    currentTransfer.createdBy &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentTransfer.createdBy.trim())
      ? currentTransfer.createdBy
      : '—';

  return (
    <>
      <div
        className="custom-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết phiếu chuyển ${currentTransfer.transferCode}`}
        style={{
          zIndex: 1040,
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.45)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSubmittingAction) onClose();
        }}
      >
        <div ref={dialogRef} className="trf-modal-dialog" style={{ maxWidth: 1080 }}>
          {/* 1. Header */}
          <div className="trf-modal-header" style={{ gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 12px', minWidth: 0, flex: 1 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#0f766e' }}>
                {currentTransfer.transferCode}
              </span>
              <span style={{ fontSize: 13, color: '#64748b' }}>{currentTransfer.transferDate}</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1e293b' }}>
                {currentTransfer.fromBranchName}
              </span>
              <span style={{ fontSize: 13, color: '#94a3b8' }}>&rarr;</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1e293b' }}>
                {currentTransfer.toBranchName}
              </span>
              {isOwner && (
                <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                  {formatVnd(currentTransfer.totalAmount)}
                </span>
              )}
              {renderStatus(currentTransfer)}
            </div>

            <button
              type="button"
              className="trf-btn trf-btn--secondary trf-btn--sm"
              style={{ padding: '0 8px' }}
              onClick={onClose}
              title="Đóng (Esc)"
              aria-label="Đóng"
            >
              <X size={16} />
            </button>
          </div>

          {/* 2. Scrollable Body */}
          <div className="trf-modal-body">
            {actionError && (
              <div
                role="alert"
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {actionError}
              </div>
            )}

            {isReturnPromptOpen && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#92400e' }}>
                  Xác nhận hoàn trả hàng về kho nguồn
                </div>
                <input
                  type="text"
                  className="filter-input"
                  style={{ borderRadius: 6 }}
                  placeholder="Nhập lý do hoàn trả (bắt buộc)..."
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="trf-btn trf-btn--secondary trf-btn--sm"
                    disabled={isSubmittingAction}
                    onClick={() => setIsReturnPromptOpen(false)}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="trf-btn trf-btn--primary trf-btn--sm"
                    disabled={isSubmittingAction}
                    onClick={() => void handleConfirmReturnToSource()}
                  >
                    Xác nhận hoàn trả
                  </button>
                </div>
              </div>
            )}

            {/* Header thông tin & 3 mốc truy vết */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  {currentTransfer.transferCode}
                </h2>
                <span
                  style={{
                    color: isReturned ? '#6d28d9' : isDiscrepancy ? '#c2410c' : '#0f766e',
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  [{getTransferStatusDisplayLabel(currentTransfer)}]
                </span>
              </div>
              <div style={{ fontSize: 13, color: '#64748b' }}>
                Người tạo: <b style={{ color: '#0f172a' }}>{safeCreator}</b>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid #e2e8f0',
                paddingTop: 12,
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 12,
                fontSize: 12.5,
              }}
            >
              <div>
                <div style={{ color: '#64748b' }}>Lập phiếu (Chờ xuất)</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>{currentTransfer.transferDate}</div>
                <div style={{ color: '#475569' }}>{safeCreator}</div>
              </div>
              <div>
                <div style={{ color: '#64748b' }}>Xuất kho nguồn</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>
                  {currentTransfer.dispatchedAt ? formatDateTimeVN(currentTransfer.dispatchedAt) : 'Chưa xuất'}
                </div>
                <div style={{ color: '#475569' }}>{currentTransfer.dispatchedByName || '—'}</div>
              </div>
              <div>
                <div style={{ color: '#64748b' }}>{isReturned ? 'Hoàn trả kho nguồn' : 'Nhận kho đích'}</div>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>
                  {currentTransfer.completedAt ? formatDateTimeVN(currentTransfer.completedAt) : 'Chưa nhận'}
                </div>
                <div style={{ color: '#475569' }}>{currentTransfer.receivedByName || '—'}</div>
              </div>
            </div>

            {/* Chuyển từ -> Chuyển đến */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 16,
                padding: '12px 16px',
                backgroundColor: '#f8fafc',
                borderRadius: 8,
                border: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Chuyển từ:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                  {currentTransfer.fromBranchName}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Chuyển đến:</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                  {currentTransfer.toBranchName}
                </div>
              </div>
            </div>

            {isDiscrepancy && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: '10px 14px',
                  backgroundColor: '#fff7ed',
                  border: '1px solid #fed7aa',
                  borderRadius: 8,
                  fontSize: 13,
                  color: '#9a3412',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <AlertTriangle size={15} />
                  <span>Tổng kết chênh lệch kiểm nhận</span>
                </div>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  <span>SL gửi: <b>{totalSent}</b></span>
                  <span>SL nhận đạt: <b style={{ color: '#15803d' }}>{totalReceivedGood}</b></span>
                  <span>Chênh lệch (hỏng/thiếu): <b style={{ color: '#c2410c' }}>{totalShortage}</b></span>
                </div>
              </div>
            )}

            {/* Lọc nhanh dòng hàng */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', width: 200 }}>
                <input
                  type="text"
                  className="filter-input"
                  style={{ paddingLeft: 30, borderRadius: 6, height: 32 }}
                  placeholder="Tìm mã hàng"
                  value={filterCode}
                  onChange={(e) => setFilterCode(e.target.value)}
                />
                <Search size={14} style={{ position: 'absolute', left: 10, top: 9, color: '#94a3b8' }} />
              </div>
              <div style={{ position: 'relative', width: 240 }}>
                <input
                  type="text"
                  className="filter-input"
                  style={{ paddingLeft: 30, borderRadius: 6, height: 32 }}
                  placeholder="Tìm tên hàng"
                  value={filterName}
                  onChange={(e) => setFilterName(e.target.value)}
                />
                <Search size={14} style={{ position: 'absolute', left: 10, top: 9, color: '#94a3b8' }} />
              </div>
            </div>

            {/* Bảng chi tiết hàng hóa (có đầy đủ cột ĐVT, không bị nén) */}
            <TransferDetailItemsTable
              items={filteredItems}
              showReconciliationColumns={showReconciliationColumns}
              isOwner={isOwner}
            />

            {/* Ghi chú & Tổng kết */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20, alignItems: 'start' }}>
              <div style={{ fontSize: 13, color: '#64748b' }}>
                {currentTransfer.note ? `Ghi chú: ${currentTransfer.note}` : 'Chưa có ghi chú'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#334155', textAlign: 'right' }}>
                <div>Tổng số mặt hàng: <b>{currentTransfer.items.length}</b></div>
                <div>Tổng SL gửi: <b style={{ fontSize: 14 }}>{totalSent}</b></div>
                {showReconciliationColumns && (
                  <>
                    <div>Tổng SL nhận đạt: <b style={{ color: '#15803d' }}>{totalReceivedGood}</b></div>
                    {totalShortage > 0 && (
                      <div>Tổng chênh lệch (hỏng/thiếu): <b style={{ color: '#c2410c' }}>{totalShortage}</b></div>
                    )}
                  </>
                )}
                {isOwner && (
                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 6, marginTop: 2 }}>
                    Tổng giá trị chuyển:&nbsp;
                    <b style={{ fontSize: 16, color: '#0f766e', whiteSpace: 'nowrap' }}>
                      {formatVnd(currentTransfer.totalAmount)}
                    </b>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. Footer Toolbar */}
          <div className="trf-modal-footer">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {currentTransfer.status === 'Pending' && canCancelTransfer && (
                <button
                  type="button"
                  className="trf-btn trf-btn--danger-outline"
                  disabled={isSubmittingAction}
                  onClick={() => setIsCancelModalOpen(true)}
                >
                  <Trash2 size={14} /> Hủy
                </button>
              )}

              {isOwner && (
                <button type="button" className="trf-btn trf-btn--secondary" onClick={handleDuplicate}>
                  <Copy size={14} /> Sao chép
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {currentTransfer.status === 'Pending' && canOperateSource ? (
                <button
                  type="button"
                  className="trf-btn trf-btn--primary"
                  disabled={isSubmittingAction}
                  onClick={() => void handleDispatch()}
                >
                  <Truck size={14} /> Xác nhận xuất
                </button>
              ) : isTransit ? (
                <>
                  {canOperateSource && (
                    <button
                      type="button"
                      className="trf-btn trf-btn--secondary"
                      disabled={isSubmittingAction}
                      onClick={handleReturnToSource}
                    >
                      <Truck size={14} /> Hàng đã về kho nguồn
                    </button>
                  )}
                  {canOperateDestination && (
                    <button
                      type="button"
                      className="trf-btn trf-btn--primary"
                      onClick={() => {
                        onClose();
                        navigate(`${transferBasePath}/${currentTransfer.id}/receive`);
                      }}
                    >
                      <CheckCircle size={14} /> Nhận hàng
                    </button>
                  )}
                </>
              ) : (
                <button type="button" className="trf-btn trf-btn--secondary" onClick={onClose}>
                  <ExternalLink size={14} /> Đóng
                </button>
              )}

              <button type="button" className="trf-btn trf-btn--secondary" onClick={handlePrint}>
                <Printer size={14} /> In
              </button>
            </div>
          </div>
        </div>
      </div>

      <CancelTransferModal
        isOpen={isCancelModalOpen}
        transferCode={currentTransfer.transferCode}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirmCancel={handleConfirmCancel}
      />
    </>
  );
};

export const TransferDetailModal: React.FC<TransferDetailModalProps> = ({
  isOpen,
  transfer,
  onClose,
  onUpdateTransfer,
}) => {
  if (!isOpen || !transfer) return null;
  return (
    <TransferDetailModalContent
      key={`${transfer.id}-${transfer.rowVersion}`}
      initialTransfer={transfer}
      onClose={onClose}
      onUpdateTransfer={onUpdateTransfer}
    />
  );
};
