import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { SelectDropdown } from '../../../components/common';
import type { TransferItem } from '../types';
import { formatDateVN } from '../utils/transferDate';

export interface TransferCreateItemsTableProps {
  items: TransferItem[];
  receiverStockMap: Record<string, number> | null;
  receiverStockError?: string | null;
  totalQty: number;
  totalAmount: number;
  getItemMaxAvailable: (item: TransferItem) => number;
  onRemoveItem: (id: string) => void;
  onOpenBatchModal: (item: TransferItem) => void;
  onChangeUnit: (id: string, unitName: string) => void;
  onUpdateQty: (id: string, qty: number) => void;
}

/**
 * Editable transfer line-item table on CreateTransferPage with portal-based
 * unit conversion dropdown (SelectDropdown) and batch selector trigger.
 */
export const TransferCreateItemsTable: React.FC<TransferCreateItemsTableProps> = ({
  items,
  receiverStockMap,
  receiverStockError,
  totalQty,
  totalAmount,
  getItemMaxAvailable,
  onRemoveItem,
  onOpenBatchModal,
  onChangeUnit,
  onUpdateQty,
}) => {
  const [draftQtyById, setDraftQtyById] = useState<Record<string, string>>({});

  return (
  <div
    className="trf-card"
    style={{
      padding: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      minWidth: 0,
    }}
  >
    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
      <table className="transfer-table">
        <thead>
          <tr>
            <th style={{ width: 40, textAlign: 'center' }}>
              <Trash2 size={14} style={{ opacity: 0.6 }} />
            </th>
            <th style={{ width: 40, textAlign: 'center' }}>STT</th>
            <th style={{ width: 110 }}>Mã hàng</th>
            <th>Tên hàng</th>
            <th style={{ width: 110, textAlign: 'center' }}>ĐVT</th>
            <th style={{ width: 80, textAlign: 'right' }}>Tồn kho</th>
            <th style={{ width: 90, textAlign: 'right' }}>Tồn kho nhận</th>
            <th style={{ width: 100, textAlign: 'center' }}>SL chuyển</th>
            <th style={{ width: 110, textAlign: 'right' }}>Giá chuyển</th>
            <th style={{ width: 120, textAlign: 'right' }}>Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, idx) => {
            const maxAvailable = getItemMaxAvailable(it);
            const hasReceiverError = Boolean(receiverStockError) || receiverStockMap === null;
            const receiverStock = hasReceiverError
              ? null
              : (receiverStockMap[it.productCode.toLowerCase()] ?? it.onHandReceiver ?? 0);
            const unitOptions = (it.units ?? []).map((u) => ({
              value: u.unitName,
              label: u.conversionRate > 1 ? `${u.unitName} (×${u.conversionRate})` : u.unitName,
            }));

            return (
              <tr key={it.id}>
                <td style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(it.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#ef4444',
                      padding: 4,
                    }}
                    title="Xóa hàng khỏi phiếu"
                    aria-label={`Xóa ${it.productName}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>

                <td style={{ textAlign: 'center', color: '#64748b' }}>{idx + 1}</td>

                <td>
                  <span className="transfer-link">{it.productCode}</span>
                </td>

                <td>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{it.productName}</div>

                  {(it.hasBatchManagement || Boolean(it.batches?.length)) && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                      {it.batchNumber ? (
                        <span
                          style={{
                            fontSize: 11,
                            backgroundColor: '#e0f2fe',
                            color: '#0369a1',
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontWeight: 600,
                          }}
                        >
                          {it.batchNumber} - HSD: {formatDateVN(it.expiryDate, 'Không HSD')} (SL: {it.sentQty})
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: 11,
                            backgroundColor: '#fef3c7',
                            color: '#92400e',
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontWeight: 600,
                          }}
                        >
                          Chưa chọn lô
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenBatchModal(it)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#0F766E',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        [+ Chọn lô khác]
                      </button>
                    </div>
                  )}
                </td>

                <td style={{ textAlign: 'center' }}>
                  {unitOptions.length > 1 ? (
                    <SelectDropdown
                      ariaLabel={`Đơn vị tính ${it.productName}`}
                      value={it.unitName}
                      options={unitOptions}
                      onChange={(val) => onChangeUnit(it.id, val)}
                      compact
                      portal
                      minWidth={86}
                      menuMinWidth={130}
                    />
                  ) : (
                    it.unitName
                  )}
                </td>

                <td style={{ textAlign: 'right', fontWeight: 600 }}>{it.onHandSender}</td>

                <td style={{ textAlign: 'right', color: hasReceiverError ? '#dc2626' : '#64748b' }} title={receiverStockError ?? undefined}>
                  {hasReceiverError ? 'Lỗi tải' : receiverStock}
                </td>

                <td style={{ textAlign: 'center' }}>
                  <input
                    type="number"
                    className="filter-input"
                    style={{ width: 68, textAlign: 'center', padding: '4px', borderRadius: 6 }}
                    value={draftQtyById[it.id] ?? String(it.sentQty)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDraftQtyById((prev) => ({ ...prev, [it.id]: raw }));
                      if (raw === '' || raw.endsWith('.') || raw.endsWith(',')) {
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        onUpdateQty(it.id, parsed);
                      }
                    }}
                    onBlur={() => {
                      const raw = draftQtyById[it.id];
                      if (raw !== undefined) {
                        const parsed = Number(raw);
                        if (!Number.isFinite(parsed) || parsed <= 0) {
                          onUpdateQty(it.id, parsed);
                        }
                        setDraftQtyById((prev) => {
                          const next = { ...prev };
                          delete next[it.id];
                          return next;
                        });
                      }
                    }}
                    min={0}
                    step="any"
                    max={Math.floor((maxAvailable / (it.conversionRate ?? 1)) * 1000) / 1000}
                  />
                  {(it.conversionRate ?? 1) > 1 && (
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, whiteSpace: 'nowrap' }}>
                      = {Number((it.sentQty * (it.conversionRate ?? 1)).toFixed(3))} {it.baseUnitName || 'đv'}
                    </div>
                  )}
                </td>

                <td style={{ textAlign: 'right' }}>{it.unitPrice.toLocaleString('vi-VN')}</td>

                <td style={{ textAlign: 'right', fontWeight: 700, color: '#0F766E' }}>
                  {it.amount.toLocaleString('vi-VN')}
                </td>
              </tr>
            );
          })}

          <tr style={{ backgroundColor: '#f8fafc', fontWeight: 700 }}>
            <td colSpan={7} style={{ textAlign: 'right', padding: 12 }}>
              Tổng cộng:
            </td>
            <td style={{ textAlign: 'center', fontSize: 15, color: '#0f172a' }}>
              {totalQty}
            </td>
            <td />
            <td style={{ textAlign: 'right', fontSize: 15, color: '#0F766E' }}>
              {totalAmount.toLocaleString('vi-VN')} đ
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  );
};
