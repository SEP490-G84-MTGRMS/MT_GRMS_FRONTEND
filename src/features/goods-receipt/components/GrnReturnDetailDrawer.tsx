import { useEffect } from 'react';
import type { FC } from 'react';
import {
  X,
  RotateCcw,
  ExternalLink,
  Store,
  Building2,
  User,
  FileText,
  Loader2,
} from 'lucide-react';
import type { GoodsReceiptReturnDto } from '../api/goodsReceiptReturnApi';
import {
  formatDateTimeVi,
  formatDateVi,
  formatPaymentMethodLabel,
  formatQuantity,
  formatVnd,
} from '../lib/grnDisplayUtils';

interface GrnReturnDetailDrawerProps {
  item: GoodsReceiptReturnDto | null;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onOpenGoodsReceipt: (goodsReceiptId: string) => void;
}

export const GrnReturnDetailDrawer: FC<GrnReturnDetailDrawerProps> = ({
  item,
  isOpen,
  isLoading = false,
  onClose,
  onOpenGoodsReceipt,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const lines = item?.lines ?? [];
  const totalReturnAmount = Number(item?.totalReturnAmount ?? 0);
  const refundAmount = Number(item?.refundAmount ?? 0);
  const debtAdjustmentAmount = Number(
    item?.debtAdjustmentAmount ?? Math.max(0, totalReturnAmount - refundAmount)
  );
  const totalInventoryOutValue = Number(item?.totalInventoryOutValue ?? 0);
  const totalLossAmount = Number(
    item?.totalLossAmount ?? (totalInventoryOutValue > 0 ? totalInventoryOutValue - totalReturnAmount : 0)
  );

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.45)',
          backdropFilter: 'blur(2px)',
        }}
      />

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 820,
          height: '100%',
          backgroundColor: '#ffffff',
          boxShadow: '-4px 0 24px rgba(0, 0, 0, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1001,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                backgroundColor: '#f0fdfa',
                color: '#0f766e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid #99f6e4',
              }}
            >
              <RotateCcw size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0, fontFamily: 'monospace' }}>
                  {item?.code || 'Chi tiết phiếu trả hàng'}
                </h2>
                {item && (
                  <span
                    style={{
                      padding: '2px 8px',
                      fontSize: 11,
                      fontWeight: 700,
                      borderRadius: 6,
                      backgroundColor: '#f0fdf4',
                      color: '#15803d',
                      border: '1px solid #bbf7d0',
                    }}
                  >
                    Đã hoàn tất
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {item ? `Thời điểm trả: ${formatDateTimeVi(item.createdAt)}` : 'Đang tải thông tin phiếu...'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: 32,
              height: 32,
              borderRadius: 6,
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#475569',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="Đóng (ESC)"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isLoading ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '48px 16px',
                color: '#64748b',
                fontSize: 13,
              }}
            >
              <Loader2 size={18} className="animate-spin" color="#0f766e" />
              <span>Đang tải chi tiết phiếu trả hàng...</span>
            </div>
          ) : !item ? (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: '#64748b', fontSize: 13 }}>
              Không tìm thấy dữ liệu phiếu trả hàng.
            </div>
          ) : (
            <>
              {/* Thông tin chứng từ */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 12,
                  padding: 14,
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  fontSize: 12.5,
                }}
              >
                <div>
                  <div style={{ color: '#64748b', fontSize: 11.5, marginBottom: 3 }}>Phiếu nhập gốc</div>
                  {item.goodsReceiptId ? (
                    <button
                      type="button"
                      onClick={() => onOpenGoodsReceipt(item.goodsReceiptId!)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        color: '#0d9488',
                        fontWeight: 700,
                        fontFamily: 'monospace',
                        fontSize: 13,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        textDecoration: 'underline',
                        textUnderlineOffset: 3,
                      }}
                    >
                      <span>{item.goodsReceiptCode || 'Xem phiếu nhập gốc'}</span>
                      <ExternalLink size={12} />
                    </button>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: '#f1f5f9',
                        color: '#475569',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      Trả trực tiếp theo tồn kho / lô
                    </span>
                  )}
                </div>

                <div>
                  <div style={{ color: '#64748b', fontSize: 11.5, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Building2 size={12} />
                    <span>Nhà cung cấp</span>
                  </div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>
                    {item.supplierName || '—'}
                    {item.supplierCode ? <span style={{ color: '#64748b', fontWeight: 500 }}> ({item.supplierCode})</span> : null}
                  </div>
                </div>

                <div>
                  <div style={{ color: '#64748b', fontSize: 11.5, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Store size={12} />
                    <span>Chi nhánh</span>
                  </div>
                  <div style={{ fontWeight: 600, color: '#1e293b' }}>{item.branchName || '—'}</div>
                </div>

                <div>
                  <div style={{ color: '#64748b', fontSize: 11.5, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <User size={12} />
                    <span>Người lập phiếu</span>
                  </div>
                  <div style={{ fontWeight: 600, color: '#1e293b' }}>{item.createdByName?.trim() || '—'}</div>
                </div>

                {item.note && (
                  <div style={{ gridColumn: '1 / -1', borderTop: '1px dashed #cbd5e1', paddingTop: 10 }}>
                    <div style={{ color: '#64748b', fontSize: 11.5, marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <FileText size={12} />
                      <span>Lý do / Ghi chú</span>
                    </div>
                    <div style={{ color: '#334155', whiteSpace: 'pre-wrap' }}>{item.note}</div>
                  </div>
                )}
              </div>

              {/* Tóm tắt tài chính */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 10,
                }}
              >
                <div style={{ padding: 12, borderRadius: 8, border: '1px solid #99f6e4', backgroundColor: '#f0fdfa' }}>
                  <div style={{ fontSize: 11.5, color: '#0f766e', fontWeight: 600 }}>Tổng tiền NCC bù</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#0f766e', fontFamily: 'monospace', marginTop: 4 }}>
                    {formatVnd(totalReturnAmount)} đ
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                  <div style={{ fontSize: 11.5, color: '#475569', fontWeight: 600 }}>Hoàn tiền về quỹ</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', fontFamily: 'monospace', marginTop: 4 }}>
                    {formatVnd(refundAmount)} đ
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {refundAmount > 0
                      ? formatPaymentMethodLabel(item.refundMethod, refundAmount)
                      : 'Không hoàn tiền trực tiếp'}
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                  <div style={{ fontSize: 11.5, color: '#475569', fontWeight: 600 }}>Cấn trừ công nợ NCC</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#15803d', fontFamily: 'monospace', marginTop: 4 }}>
                    {formatVnd(debtAdjustmentAmount)} đ
                  </div>
                  {Math.abs(totalLossAmount) >= 1 && (
                    <div
                      style={{
                        fontSize: 11,
                        color: totalLossAmount > 0 ? '#dc2626' : '#0369a1',
                        marginTop: 2,
                      }}
                    >
                      {totalLossAmount > 0 ? 'Tổn thất P&L: ' : 'Chênh lệch P&L: '}
                      {formatVnd(Math.abs(totalLossAmount))} đ
                    </div>
                  )}
                </div>
              </div>

              {/* Danh sách hàng hóa xuất trả */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
                <div
                  style={{
                    padding: '10px 14px',
                    backgroundColor: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: '#1e293b',
                  }}
                >
                  Danh sách hàng hóa xuất trả ({lines.length} dòng)
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700 }}>Sản phẩm</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700 }}>Lô / HSD</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700 }}>ĐVT</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>SL trả</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>Giá NCC bù</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '20px 12px', textAlign: 'center', color: '#94a3b8' }}>
                            Không có dòng hàng chi tiết.
                          </td>
                        </tr>
                      ) : (
                        lines.map((line) => (
                          <tr key={line.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '9px 10px' }}>
                              <div style={{ fontWeight: 600, color: '#0f172a' }}>{line.productName}</div>
                              <div style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace' }}>
                                {line.productCode}
                              </div>
                            </td>
                            <td style={{ padding: '9px 10px', color: '#475569' }}>
                              {line.batchCode ? (
                                <>
                                  <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>{line.batchCode}</div>
                                  {line.expiryDate && (
                                    <div style={{ fontSize: 11, color: '#64748b' }}>
                                      HSD: {formatDateVi(line.expiryDate)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'center', color: '#334155' }}>
                              {line.unitName || '—'}
                            </td>
                            <td
                              style={{
                                padding: '9px 10px',
                                textAlign: 'right',
                                fontFamily: 'monospace',
                                fontWeight: 600,
                                color: '#0f172a',
                              }}
                            >
                              {formatQuantity(line.returnQty)}
                            </td>
                            <td
                              style={{
                                padding: '9px 10px',
                                textAlign: 'right',
                                fontFamily: 'monospace',
                                color: '#334155',
                              }}
                            >
                              {formatVnd(line.returnUnitPrice)}
                            </td>
                            <td
                              style={{
                                padding: '9px 10px',
                                textAlign: 'right',
                                fontFamily: 'monospace',
                                fontWeight: 700,
                                color: '#0f766e',
                              }}
                            >
                              {formatVnd(line.lineAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          {item?.goodsReceiptId ? (
            <button
              type="button"
              onClick={() => onOpenGoodsReceipt(item.goodsReceiptId!)}
              className="po-btn po-btn-secondary"
              style={{ height: 34, padding: '0 14px' }}
            >
              <ExternalLink size={14} />
              <span>Mở phiếu nhập gốc</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="po-btn po-btn-primary"
            style={{ height: 34, padding: '0 16px' }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
