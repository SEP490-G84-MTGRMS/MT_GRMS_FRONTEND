import { useEffect, useMemo, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { AlertCircle, Info, Merge, X } from 'lucide-react';
import type { UpsertStocktakeLineInput } from '../../types/stocktake.types';
import { formatCountQty } from '../../utils/stocktakeCountUnit';
import { formatStocktakeBatchCode } from '../../utils/stocktakeLotExpand';

export interface MergeLotsConfirmPayload {
  targetIndex: number;
  sourceIndices: number[];
}

interface StocktakeMergeLotModalProps {
  isOpen: boolean;
  productLabel: string;
  groupLines: Array<{ index: number; line: UpsertStocktakeLineInput }>;
  onClose: () => void;
  onConfirm: (payload: MergeLotsConfirmPayload) => void;
}

const formatExpiry = (iso?: string | null): string => {
  if (!iso) return 'Chưa có HSD';
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split('-');
    return `${Number(d)}/${Number(m)}/${y}`;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

export const StocktakeMergeLotModal: FC<StocktakeMergeLotModalProps> = ({
  isOpen,
  productLabel,
  groupLines,
  onClose,
  onConfirm,
}) => {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || groupLines.length < 2) return;
    const positive = groupLines.filter((g) => g.line.actualQty > 0).map((g) => g.index);
    const initialSelected =
      positive.length >= 2 ? positive : groupLines.slice(0, 2).map((g) => g.index);
    setSelectedIndices(initialSelected);
    setTargetIndex(initialSelected[0] ?? null);
    setError('');
  }, [isOpen, groupLines]);

  const selectedItems = useMemo(
    () => groupLines.filter((g) => selectedIndices.includes(g.index)),
    [groupLines, selectedIndices]
  );

  if (!isOpen || groupLines.length < 2) return null;

  const baseUnit = groupLines[0].line.stockUnit || groupLines[0].line.unit || 'Cái';
  const targetItem = selectedItems.find((g) => g.index === targetIndex) || null;
  const sourceItems = selectedItems.filter((g) => g.index !== targetIndex);
  const mergedActualTotal = selectedItems.reduce((sum, g) => sum + (Number(g.line.actualQty) || 0), 0);
  const hasPersistedSource = sourceItems.some((g) => Boolean(g.line.branchStockId));

  const toggleIndex = (idx: number) => {
    setError('');
    setSelectedIndices((prev) => {
      const exists = prev.includes(idx);
      const next = exists ? prev.filter((x) => x !== idx) : [...prev, idx];
      if (targetIndex === idx && exists) {
        setTargetIndex(next[0] ?? null);
      } else if (targetIndex === null && next.length > 0) {
        setTargetIndex(next[0]);
      }
      return next;
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (selectedIndices.length < 2) {
      setError('Vui lòng chọn ít nhất 2 lô để gộp.');
      return;
    }
    if (targetIndex === null || !selectedIndices.includes(targetIndex)) {
      setError('Vui lòng chọn 1 lô đích để giữ lại.');
      return;
    }

    onConfirm({
      targetIndex,
      sourceIndices: selectedIndices.filter((idx) => idx !== targetIndex),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stocktake-merge-lot-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 540,
          backgroundColor: '#ffffff',
          borderRadius: 24,
          border: '1px solid #e5edf8',
          boxShadow: '0 20px 50px rgba(0, 30, 90, 0.18)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid #edf2f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 9999,
                backgroundColor: '#f1f5f9',
                color: '#334155',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Merge size={18} strokeWidth={1.9} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                id="stocktake-merge-lot-title"
                style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}
              >
                Gộp lô kiểm kê
              </h3>
              <div
                style={{
                  fontSize: 12,
                  color: '#64748b',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {productLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            style={{
              width: 32,
              height: 32,
              borderRadius: 9999,
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 12.5, color: '#475569' }}>
            Tick chọn ít nhất <strong>2 lô</strong> cần gộp và chọn <strong>1 lô đích</strong> giữ lại hạn sử dụng.
          </div>

          <div
            style={{
              maxHeight: 260,
              overflowY: 'auto',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr
                  style={{
                    backgroundColor: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    color: '#475569',
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}
                >
                  <th style={{ padding: '8px', textAlign: 'center', width: 44 }}>Gộp</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>Mã lô / HSD</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Tồn HT</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Thực tế</th>
                  <th style={{ padding: '8px', textAlign: 'center', width: 78 }}>Lô đích</th>
                </tr>
              </thead>
              <tbody>
                {groupLines.map(({ index, line }) => {
                  const isChecked = selectedIndices.includes(index);
                  const isTarget = targetIndex === index && isChecked;
                  const codeLabel = formatStocktakeBatchCode(line.batchCode, line.expiryDate);
                  return (
                    <tr
                      key={`${line.branchStockId || 'new'}_${index}`}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: isTarget ? '#f0f6ff' : '#ffffff',
                      }}
                    >
                      <td style={{ padding: '9px 8px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleIndex(index)}
                          aria-label={`Chọn gộp lô ${codeLabel}`}
                          style={{ cursor: 'pointer', width: 15, height: 15, accentColor: '#0066ff' }}
                        />
                      </td>
                      <td style={{ padding: '9px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              fontWeight: 700,
                              color: '#0f172a',
                            }}
                          >
                            {codeLabel}
                          </span>
                          {!line.branchStockId && (
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 9999,
                                backgroundColor: '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                color: '#475569',
                                fontSize: 10,
                                fontWeight: 700,
                              }}
                            >
                              Mới
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          HSD: {formatExpiry(line.expiryDate)}
                        </div>
                      </td>
                      <td
                        style={{
                          padding: '9px 8px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          color: '#475569',
                        }}
                      >
                        {formatCountQty(line.systemQty)}
                      </td>
                      <td
                        style={{
                          padding: '9px 8px',
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 700,
                          color: '#0f172a',
                        }}
                      >
                        {formatCountQty(line.actualQty)} {baseUnit}
                      </td>
                      <td style={{ padding: '9px 8px', textAlign: 'center' }}>
                        <input
                          type="radio"
                          name="stocktake-merge-target"
                          disabled={!isChecked}
                          checked={isTarget}
                          onChange={() => {
                            setTargetIndex(index);
                            setError('');
                          }}
                          aria-label={`Giữ lại lô ${codeLabel} làm lô đích`}
                          style={{
                            cursor: isChecked ? 'pointer' : 'not-allowed',
                            width: 15,
                            height: 15,
                            accentColor: '#0066ff',
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {targetItem && sourceItems.length > 0 && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                backgroundColor: '#f7faff',
                border: '1px solid #dbe9fe',
                fontSize: 12,
                color: '#1e293b',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div>
                Sau khi gộp, lô đích{' '}
                <strong style={{ fontFamily: "'JetBrains Mono', Consolas, monospace" }}>
                  {formatStocktakeBatchCode(targetItem.line.batchCode, targetItem.line.expiryDate)}
                </strong>{' '}
                (HSD {formatExpiry(targetItem.line.expiryDate)}) sẽ có tồn thực tế:{' '}
                <strong
                  style={{
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                    color: '#0066ff',
                  }}
                >
                  {formatCountQty(mergedActualTotal)} {baseUnit}
                </strong>
                .
              </div>
              {hasPersistedSource && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, color: '#475569', fontSize: 11.5 }}>
                  <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    Lô nguồn đã tồn tại trong kho sẽ được đưa tồn thực tế về <strong>0</strong> (giữ lại trên phiếu để cân bằng kho khi hoàn tất); lô mới tách sẽ được xóa khỏi phiếu.
                  </span>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                backgroundColor: '#fff0f0',
                border: '1px solid #ffd6d6',
                color: '#dc2626',
                fontSize: 12,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div
          style={{
            padding: '14px 22px',
            borderTop: '1px solid #edf2f9',
            backgroundColor: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              height: 38,
              padding: '0 18px',
              borderRadius: 9999,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={selectedIndices.length < 2 || targetIndex === null}
            style={{
              height: 38,
              padding: '0 20px',
              borderRadius: 9999,
              border: 'none',
              backgroundColor: '#0066ff',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 700,
              opacity: selectedIndices.length < 2 || targetIndex === null ? 0.55 : 1,
              cursor:
                selectedIndices.length < 2 || targetIndex === null ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Merge size={14} />
            <span>Xác nhận gộp lô</span>
          </button>
        </div>
      </form>
    </div>
  );
};
