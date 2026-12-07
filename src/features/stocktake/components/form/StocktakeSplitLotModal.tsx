import { useEffect, useMemo, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { AlertCircle, Info, Split, X } from 'lucide-react';
import type { UpsertStocktakeLineInput } from '../../types/stocktake.types';
import { formatCountQty, toBaseQty, toCountQty } from '../../utils/stocktakeCountUnit';
import { formatStocktakeBatchCode } from '../../utils/stocktakeLotExpand';

export interface SplitLotConfirmPayload {
  sourceIndex: number;
  newExpiryDate: string; // YYYY-MM-DD
  splitBaseQty: number;
  note: string | null;
}

interface StocktakeSplitLotModalProps {
  isOpen: boolean;
  sourceIndex: number | null;
  sourceLine: UpsertStocktakeLineInput | null;
  siblingLines: Array<{ index: number; line: UpsertStocktakeLineInput }>;
  onClose: () => void;
  onConfirm: (payload: SplitLotConfirmPayload) => void;
}

const toDateKey = (value?: string | null): string => {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const formatDateVi = (dateKey: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '—';
  const [y, m, d] = dateKey.split('-');
  return `${Number(d)}/${Number(m)}/${y}`;
};

export const StocktakeSplitLotModal: FC<StocktakeSplitLotModalProps> = ({
  isOpen,
  sourceIndex,
  sourceLine,
  siblingLines,
  onClose,
  onConfirm,
}) => {
  const [expiryDate, setExpiryDate] = useState('');
  const [splitQtyInput, setSplitQtyInput] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const rate =
    sourceLine && Number(sourceLine.countToStockRate) > 0
      ? Number(sourceLine.countToStockRate)
      : 1;
  const countUnitLabel = sourceLine?.countUnit || sourceLine?.unit || 'Cái';
  const stockUnitLabel = sourceLine?.stockUnit || sourceLine?.unit || 'Cái';
  const sourceExpiryKey = toDateKey(sourceLine?.expiryDate);
  const sourceCode = sourceLine
    ? formatStocktakeBatchCode(sourceLine.batchCode, sourceLine.expiryDate)
    : '—';
  const sourceActualCount = sourceLine ? toCountQty(sourceLine.actualQty, rate) : 0;

  useEffect(() => {
    if (!isOpen || !sourceLine) return;
    setExpiryDate('');
    setSplitQtyInput('');
    setNote(sourceCode !== '—' ? `Tách từ lô ${sourceCode}` : 'Tách lô khi kiểm kê');
    setError('');
  }, [isOpen, sourceLine, sourceCode]);

  const matchingSibling = useMemo(() => {
    if (!expiryDate || sourceIndex === null) return null;
    return (
      siblingLines.find(
        (item) => item.index !== sourceIndex && toDateKey(item.line.expiryDate) === expiryDate
      ) || null
    );
  }, [expiryDate, siblingLines, sourceIndex]);

  if (!isOpen || !sourceLine || sourceIndex === null) return null;

  const parsedSplitCount = Number(splitQtyInput);
  const hasValidQty = Number.isFinite(parsedSplitCount) && parsedSplitCount > 0;
  const splitBaseQty = hasValidQty ? toBaseQty(parsedSplitCount, rate) : 0;
  const remainingCount = hasValidQty ? Math.max(0, sourceActualCount - parsedSplitCount) : sourceActualCount;
  const generatedBatchCode = /^\d{4}-\d{2}-\d{2}$/.test(expiryDate)
    ? expiryDate.replace(/-/g, '')
    : '—';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      setError('Vui lòng chọn hạn sử dụng cho lô mới.');
      return;
    }
    if (sourceExpiryKey && expiryDate === sourceExpiryKey) {
      setError('Hạn sử dụng lô mới phải khác hạn sử dụng của lô gốc.');
      return;
    }
    if (!hasValidQty || splitBaseQty <= 0) {
      setError('Số lượng tách phải lớn hơn 0.');
      return;
    }
    if (splitBaseQty > sourceLine.actualQty + 0.0005) {
      setError(
        `Số lượng tách không được vượt quá tồn thực tế hiện tại (${formatCountQty(sourceActualCount)} ${countUnitLabel}).`
      );
      return;
    }

    onConfirm({
      sourceIndex,
      newExpiryDate: expiryDate,
      splitBaseQty: Math.min(splitBaseQty, sourceLine.actualQty),
      note: note.trim() || null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stocktake-split-lot-title"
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
          maxWidth: 460,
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
              <Split size={18} strokeWidth={1.9} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                id="stocktake-split-lot-title"
                style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}
              >
                Tách lô kiểm kê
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
                {sourceLine.sku} · {sourceLine.productName}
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
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              backgroundColor: '#f7faff',
              border: '1px solid #dbe9fe',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8,
              fontSize: 12,
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600 }}>Lô gốc</div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontWeight: 700,
                  color: '#0f172a',
                  marginTop: 2,
                }}
              >
                {sourceCode}
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600 }}>Hạn SD gốc</div>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                {sourceExpiryKey ? formatDateVi(sourceExpiryKey) : 'Chưa có HSD'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ color: '#64748b', fontSize: 11, fontWeight: 600 }}>Đang đếm</div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: 800,
                  color: '#0066ff',
                  marginTop: 2,
                }}
              >
                {formatCountQty(sourceActualCount)} {countUnitLabel}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="split-lot-expiry"
              style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}
            >
              Hạn sử dụng lô mới <span style={{ color: '#ff3b30' }}>*</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                id="split-lot-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => {
                  setExpiryDate(e.target.value);
                  setError('');
                }}
                style={{
                  flex: 1,
                  height: 38,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  color: '#0f172a',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              <span
                style={{
                  padding: '0 12px',
                  height: 38,
                  borderRadius: 10,
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#334155',
                  whiteSpace: 'nowrap',
                }}
                title="Mã lô chuẩn hóa theo hạn sử dụng (yyyyMMdd)"
              >
                Mã: {generatedBatchCode}
              </span>
            </div>
          </div>

          {matchingSibling && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                backgroundColor: '#f0f6ff',
                border: '1px solid #dbe9fe',
                color: '#0052cc',
                fontSize: 12,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                lineHeight: 1.45,
              }}
            >
              <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Hạn SD <strong>{formatDateVi(expiryDate)}</strong> đã có trên phiếu (lô{' '}
                <strong>{generatedBatchCode}</strong>). Số lượng tách sẽ được cộng dồn vào lô này.
              </span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="split-lot-qty"
              style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}
            >
              Số lượng tách ({countUnitLabel}) <span style={{ color: '#ff3b30' }}>*</span>
            </label>
            <input
              id="split-lot-qty"
              type="number"
              min={0}
              max={sourceActualCount}
              step="any"
              value={splitQtyInput}
              onChange={(e) => {
                setSplitQtyInput(e.target.value);
                setError('');
              }}
              placeholder={`Tối đa ${formatCountQty(sourceActualCount)} ${countUnitLabel}`}
              style={{
                width: '100%',
                height: 38,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontVariantNumeric: 'tabular-nums',
                fontSize: 13.5,
                fontWeight: 700,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ fontSize: 11.5, color: '#64748b' }}>
              Lô gốc còn lại:{' '}
              <strong
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  color: '#0f172a',
                }}
              >
                {formatCountQty(remainingCount)} {countUnitLabel}
              </strong>
              {rate > 1 && hasValidQty ? (
                <span>
                  {' '}
                  (tách {formatCountQty(splitBaseQty)} {stockUnitLabel})
                </span>
              ) : null}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label
              htmlFor="split-lot-note"
              style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}
            >
              Ghi chú
            </label>
            <input
              id="split-lot-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Tách do phát hiện khác hạn sử dụng..."
              style={{
                width: '100%',
                height: 36,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                fontSize: 12.5,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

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
            style={{
              height: 38,
              padding: '0 20px',
              borderRadius: 9999,
              border: 'none',
              backgroundColor: '#0066ff',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Split size={14} />
            <span>{matchingSibling ? 'Tách & cộng dồn' : 'Xác nhận tách lô'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
