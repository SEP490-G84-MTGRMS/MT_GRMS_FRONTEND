import type { FC } from 'react';
import { Check, Layers, Plus, X } from 'lucide-react';
import type { BatchStatus } from '../../../batch/types/batch.types';
import { classifyBatchExpiry } from '../../lib/grnDisplayUtils';

export interface GrnBatchOption {
  id: string;
  productId: string;
  batchCode: string;
  expiryDateDisplay: string;
  expiryDate: string; // YYYY-MM-DD
  qtyCurrent: number;
  unit: string;
  status: BatchStatus;
}

export const getBatchSelectionKey = (batchCode?: string | null, expiryDate?: string | null): string =>
  `${(batchCode || '').trim().toLowerCase()}::${(expiryDate || '').slice(0, 10)}`;

interface GrnProductBatchPanelProps {
  isOpen: boolean;
  isLoading?: boolean;
  productCode?: string;
  productName: string;
  unit: string;
  existingBatches: GrnBatchOption[];
  nearExpiryThresholdDays?: number | null;
  selectedBatchKeys?: string[];
  readOnly?: boolean;
  allowExpiredSelection?: boolean;
  allowCreateBatch?: boolean;
  emptyMessage?: string;
  onSelectBatch: (batch: {
    id?: string;
    batchCode: string;
    expiryDate: string;
    qtyCurrent?: number;
  }) => void;
  onOpenCreateModal?: () => void;
  onClose: () => void;
}

export const GrnProductBatchPanel: FC<GrnProductBatchPanelProps> = ({
  isOpen,
  isLoading = false,
  productCode,
  productName,
  unit,
  existingBatches,
  nearExpiryThresholdDays,
  selectedBatchKeys = [],
  readOnly = false,
  allowExpiredSelection = false,
  allowCreateBatch = true,
  emptyMessage,
  onSelectBatch,
  onOpenCreateModal,
  onClose,
}) => {
  if (!isOpen) return null;

  const normalizedSelected = new Set(
    selectedBatchKeys.map((k) => k.trim().toLowerCase()).filter(Boolean)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="grn-batch-select-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1050,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 680,
          backgroundColor: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid #EDF2F9',
          boxShadow: '0 20px 50px rgba(0, 30, 90, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid #EDF2F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            backgroundColor: '#F7FAFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 6,
                backgroundColor: '#E8F1FF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Layers size={16} color="#0066FF" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3
                  id="grn-batch-select-modal-title"
                  style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  Lô hàng hiện có — {productName}
                </h3>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 6,
                    backgroundColor: '#E8F1FF',
                    color: '#0066FF',
                    fontSize: 11,
                    fontWeight: 700,
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                  }}
                >
                  {existingBatches.length} lô
                </span>
              </div>
              {productCode && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: '#64748b',
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                    marginTop: 2,
                  }}
                >
                  SKU: {productCode}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!readOnly && allowCreateBatch && onOpenCreateModal && existingBatches.length > 0 && (
              <button
                type="button"
                onClick={onOpenCreateModal}
                style={{
                  height: 32,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: '1px solid #0066FF',
                  backgroundColor: '#0066FF',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Plus size={14} />
                <span>Tạo lô mới</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body — Table 1 lô / dòng, hiển thị khoảng 4 dòng rồi cuộn dọc */}
        <div style={{ padding: '14px 20px' }}>
          {isLoading && existingBatches.length === 0 ? (
            <div
              style={{
                backgroundColor: '#F7FAFF',
                border: '1px dashed #CBD5E1',
                borderRadius: 8,
                padding: '24px 20px',
                textAlign: 'center',
                fontSize: 13,
                color: '#64748b',
              }}
            >
              Đang tải danh sách lô hàng hiện có...
            </div>
          ) : existingBatches.length === 0 ? (
            <div
              style={{
                backgroundColor: '#F7FAFF',
                border: '1px dashed #CBD5E1',
                borderRadius: 8,
                padding: '24px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 13, color: '#64748b' }}>
                {emptyMessage || 'Sản phẩm này chưa có lô hàng nào trong kho.'}
              </span>
              {!readOnly && allowCreateBatch && onOpenCreateModal && (
                <button
                  type="button"
                  onClick={onOpenCreateModal}
                  style={{
                    height: 34,
                    padding: '0 16px',
                    borderRadius: 6,
                    border: '1px solid #0066FF',
                    backgroundColor: '#0066FF',
                    color: '#FFFFFF',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Plus size={14} />
                  <span>Tạo lô mới</span>
                </button>
              )}
            </div>
          ) : (
            <div
              style={{
                maxHeight: 224,
                overflowY: 'auto',
                border: '1px solid #E5EDF8',
                borderRadius: 14,
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 12.5,
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: '#F8FAFC',
                      borderBottom: '1px solid #E2E8F0',
                      color: '#475569',
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    <th style={{ padding: '9px 12px', textAlign: 'left', position: 'sticky', top: 0, backgroundColor: '#F8FAFC', zIndex: 1 }}>
                      Mã lô
                    </th>
                    <th style={{ padding: '9px 12px', textAlign: 'center', position: 'sticky', top: 0, backgroundColor: '#F8FAFC', zIndex: 1 }}>
                      Hạn sử dụng
                    </th>
                    <th style={{ padding: '9px 12px', textAlign: 'center', position: 'sticky', top: 0, backgroundColor: '#F8FAFC', zIndex: 1 }}>
                      Trạng thái
                    </th>
                    <th style={{ padding: '9px 12px', textAlign: 'right', position: 'sticky', top: 0, backgroundColor: '#F8FAFC', zIndex: 1 }}>
                      Tồn kho
                    </th>
                    {!readOnly && (
                      <th style={{ padding: '9px 12px', textAlign: 'center', width: 120, position: 'sticky', top: 0, backgroundColor: '#F8FAFC', zIndex: 1 }}>
                        Thao tác
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {existingBatches.map((batch) => {
                    const isSelected = normalizedSelected.has(
                      getBatchSelectionKey(batch.batchCode, batch.expiryDate)
                    );
                    const expiryState =
                      batch.status === 'Expired'
                        ? 'Expired'
                        : classifyBatchExpiry(batch.expiryDate, nearExpiryThresholdDays);
                    const isExpired = expiryState === 'Expired';
                    const badge =
                      expiryState === 'Expired'
                        ? { label: 'Đã hết hạn', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' }
                        : expiryState === 'NearExpiry'
                          ? { label: 'Cận hạn', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' }
                          : { label: 'Bình thường', bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0' };
                    return (
                      <tr
                        key={batch.id}
                        style={{
                          backgroundColor: isExpired ? '#FFF5F5' : isSelected ? '#F0F6FF' : '#FFFFFF',
                          borderBottom: '1px solid #F1F5F9',
                        }}
                      >
                        <td
                          style={{
                            padding: '9px 12px',
                            verticalAlign: 'middle',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 700,
                            color: isExpired ? '#991B1B' : '#0f172a',
                          }}
                        >
                          {batch.batchCode}
                        </td>
                        <td
                          style={{
                            padding: '9px 12px',
                            verticalAlign: 'middle',
                            textAlign: 'center',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            color: isExpired ? '#DC2626' : '#334155',
                            fontWeight: 600,
                          }}
                        >
                          {batch.expiryDateDisplay || '—'}
                        </td>
                        <td style={{ padding: '9px 12px', verticalAlign: 'middle', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: 999,
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              fontSize: 11,
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: '9px 12px',
                            verticalAlign: 'middle',
                            textAlign: 'right',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            color: '#475569',
                          }}
                        >
                          <strong style={{ color: '#0f172a' }}>{batch.qtyCurrent}</strong>{' '}
                          {batch.unit || unit}
                        </td>
                        {!readOnly && (
                          <td
                            style={{
                              padding: '7px 12px',
                              verticalAlign: 'middle',
                              textAlign: 'center',
                            }}
                          >
                            <button
                              type="button"
                              disabled={isExpired && !allowExpiredSelection && !isSelected}
                              title={
                                isExpired && !allowExpiredSelection && !isSelected
                                  ? 'Lô đã hết hạn sử dụng, không thể nhập kho'
                                  : undefined
                              }
                              onClick={() =>
                                onSelectBatch({
                                  id: batch.id,
                                  batchCode: batch.batchCode,
                                  expiryDate: batch.expiryDate,
                                  qtyCurrent: batch.qtyCurrent,
                                })
                              }
                              style={{
                                height: 28,
                                padding: '0 12px',
                                borderRadius: 6,
                                border:
                                  isExpired && !allowExpiredSelection && !isSelected
                                    ? '1px solid #FECACA'
                                    : isSelected
                                      ? '1px solid #0066FF'
                                      : '1px solid #DBE9FE',
                                backgroundColor:
                                  isExpired && !allowExpiredSelection && !isSelected
                                    ? '#FEF2F2'
                                    : isSelected
                                      ? '#0066FF'
                                      : '#F0F6FF',
                                color:
                                  isExpired && !allowExpiredSelection && !isSelected
                                    ? '#DC2626'
                                    : isSelected
                                      ? '#FFFFFF'
                                      : '#0066FF',
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor:
                                  isExpired && !allowExpiredSelection && !isSelected
                                    ? 'not-allowed'
                                    : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isSelected && <Check size={12} />}
                              <span>
                                {isExpired && !allowExpiredSelection && !isSelected
                                  ? 'Đã hết hạn'
                                  : isSelected
                                    ? 'Đã chọn'
                                    : 'Chọn lô này'}
                              </span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 22px',
            borderTop: '1px solid #EDF2F9',
            display: 'flex',
            justifyContent: 'flex-end',
            backgroundColor: '#FFFFFF',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              height: 34,
              padding: '0 18px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
