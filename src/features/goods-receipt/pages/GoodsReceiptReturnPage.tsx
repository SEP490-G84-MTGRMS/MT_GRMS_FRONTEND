import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC, ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  Layers,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { UserRole } from '../types/grn.types';
import { goodsReceiptApi, type BackendGoodsReceiptDto } from '../api/goodsReceiptApi';
import {
  goodsReceiptReturnApi,
  type ReturnRefundMethod,
} from '../api/goodsReceiptReturnApi';
import { batchApi } from '../../batch/api/batchApi';
import {
  computeEffectiveReturnUnitPrice,
  computeReturnLineAmount,
  formatDateVi,
  formatQuantity,
  formatVnd,
  normalizeGrnStatus,
} from '../lib/grnDisplayUtils';
import { GrnDateTimePicker } from '../components/form/GrnDateTimePicker';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../purchase-order/purchase-order.css';

interface ReturnableLineState {
  detailId: string;
  productId: string;
  productCode: string;
  productName: string;
  unitId?: string;
  unitName: string;
  conversionRate: number;
  hasBatches: boolean;
  branchStockId?: string;
  batchCode?: string;
  expiryDate?: string;
  receivedQty: number;
  availableStockInUnit: number | null;
  maxReturnableQty: number;
  unitPrice: number;
  selected: boolean;
  returnQty: number;
}

const controlBase: CSSProperties = {
  width: '100%',
  height: 30,
  padding: '0 8px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  boxSizing: 'border-box',
  outline: 'none',
  minWidth: 0,
};

const InlineFieldRow: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '118px minmax(0, 1fr)',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <span
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: '#475569',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
      title={label}
    >
      {label}
    </span>
    <div style={{ minWidth: 0 }}>{children}</div>
  </div>
);

const getNowDateTimeLocal = (): string => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
};

const roundQty3 = (val: number): number => Math.floor(Math.max(0, val) * 1000) / 1000;

export const GoodsReceiptReturnPage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const roleParam = searchParams.get('role') as UserRole | null;
  const role: UserRole = roleParam || defaultRole;
  const employeeBranchId = searchParams.get('branch') || '';

  const basePath = role === 'employee' ? '/employee/goods-receipts' : '/store-owner/goods-receipts';
  const roleQuery =
    role === 'employee'
      ? `?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
      : '';

  const [receipt, setReceipt] = useState<BackendGoodsReceiptDto | null>(null);
  const [lines, setLines] = useState<ReturnableLineState[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [returnTime, setReturnTime] = useState<string>(getNowDateTimeLocal);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [note, setNote] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const submitIdempotencyKeyRef = useRef<string | null>(null);

  const resetIdempotencyKey = () => {
    submitIdempotencyKeyRef.current = null;
  };

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadSourceReceipt = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const dto = await goodsReceiptApi.getGoodsReceiptById(id);
      if (!dto) {
        showToast('Không tìm thấy phiếu nhập gốc.', 'error');
        navigate(`${basePath}${roleQuery}`);
        return;
      }

      if (normalizeGrnStatus(dto.status) !== 'COMPLETED') {
        showToast('Chỉ có thể lập phiếu trả hàng từ phiếu nhập đã hoàn thành.', 'error');
        navigate(`${basePath}/${dto.id}${roleQuery}`);
        return;
      }

      // Tải tồn khả dụng thực tế theo chi nhánh để chặn trả vượt tồn kho
      const stockById = new Map<string, number>();
      const stockByComposite = new Map<string, number>();
      try {
        const batchRes = await batchApi.getBatches({
          keyword: '',
          productName: '',
          sku: '',
          batchCode: '',
          supplierName: '',
          branchId: dto.branchId,
          status: 'ALL',
          pageIndex: 1,
          pageSize: 500,
        });
        for (const b of batchRes.items ?? []) {
          const avail = Math.max(0, Number(b.qtyAvailable ?? b.qtyCurrent ?? 0));
          stockById.set(b.id, avail);
          const compKey = `${b.productId}::${(b.batchCode || '').trim().toLowerCase()}::${(b.rawExpiryDate || '').slice(0, 10)}`;
          stockByComposite.set(compKey, (stockByComposite.get(compKey) || 0) + avail);
        }
      } catch {
        // Non-blocking: nếu endpoint batches tạm lỗi vẫn giữ trần theo số lượng phiếu gốc
      }

      const initialLines: ReturnableLineState[] = (dto.lines ?? []).map((line) => {
        const rate = Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1;
        const receivedQty = Number(line.receivedQty) || 0;
        const alreadyReturnedQty = Math.max(0, Number(line.returnedQty) || 0);
        const remainingReceiptQty = Math.max(0, roundQty3(receivedQty - alreadyReturnedQty));
        const compKey = `${line.productId}::${(line.batchCode || '').trim().toLowerCase()}::${(line.expiryDate || '').slice(0, 10)}`;

        // Ưu tiên tồn khả dụng trực tiếp từ Backend (chuẩn cho cả SP không quản lý lô & chi nhánh > 500 lô)
        let availableBase: number | null =
          line.availableStockBaseQty !== undefined && line.availableStockBaseQty !== null
            ? Math.max(0, Number(line.availableStockBaseQty))
            : null;
        if (availableBase === null && line.branchStockId && stockById.has(line.branchStockId)) {
          availableBase = stockById.get(line.branchStockId)!;
        } else if (availableBase === null && line.hasBatches && stockByComposite.has(compKey)) {
          availableBase = stockByComposite.get(compKey)!;
        }

        const availableStockInUnit =
          availableBase !== null ? roundQty3(availableBase / rate) : null;
        const maxReturnableQty =
          availableStockInUnit !== null
            ? roundQty3(Math.min(remainingReceiptQty, availableStockInUnit))
            : remainingReceiptQty;

        return {
          detailId: line.id,
          productId: line.productId,
          productCode: line.productCode,
          productName: line.productName,
          unitId: line.unitId,
          unitName: line.unitName,
          conversionRate: rate,
          hasBatches: Boolean(line.hasBatches || line.batchCode || line.expiryDate),
          branchStockId: line.branchStockId,
          batchCode: line.batchCode,
          expiryDate: line.expiryDate,
          receivedQty,
          availableStockInUnit,
          maxReturnableQty,
          unitPrice: computeEffectiveReturnUnitPrice(line),
          selected: false,
          returnQty: 0,
        };
      });

      setReceipt(dto);
      setLines(initialLines);
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải dữ liệu phiếu nhập gốc.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [id, basePath, roleQuery, navigate]);

  useEffect(() => {
    void loadSourceReceipt();
  }, [loadSourceReceipt]);

  const handleToggleLine = (detailId: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    setLines((prev) =>
      prev.map((line) => {
        if (line.detailId !== detailId) return line;
        if (line.maxReturnableQty <= 0) return line;
        const nextSelected = !line.selected;
        const nextQty = nextSelected
          ? line.returnQty > 0
            ? Math.min(line.returnQty, line.maxReturnableQty)
            : Math.min(1, line.maxReturnableQty)
          : 0;
        return { ...line, selected: nextSelected, returnQty: nextQty };
      })
    );
  };

  const handleToggleAll = () => {
    setSubmitError(null);
    resetIdempotencyKey();
    const selectable = lines.filter((l) => l.maxReturnableQty > 0);
    const allSelected = selectable.length > 0 && selectable.every((l) => l.selected);
    setLines((prev) =>
      prev.map((line) => {
        if (line.maxReturnableQty <= 0) return line;
        if (allSelected) {
          return { ...line, selected: false, returnQty: 0 };
        }
        return {
          ...line,
          selected: true,
          returnQty: line.returnQty > 0 ? Math.min(line.returnQty, line.maxReturnableQty) : line.maxReturnableQty,
        };
      })
    );
  };

  const handleReturnQtyChange = (detailId: string, rawInput: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    const sanitized = rawInput.replace(/[^0-9.]/g, '');
    const parsed = sanitized === '' ? 0 : Number(sanitized);
    if (Number.isNaN(parsed)) return;

    setLines((prev) =>
      prev.map((line) => {
        if (line.detailId !== detailId) return line;
        const clamped = Math.max(0, parsed);
        return {
          ...line,
          returnQty: clamped,
          selected: clamped > 0,
        };
      })
    );
  };

  const selectedLines = useMemo(
    () => lines.filter((l) => l.selected && l.returnQty > 0),
    [lines]
  );

  const hasOverLimitLine = useMemo(
    () => lines.some((l) => l.returnQty > l.maxReturnableQty),
    [lines]
  );

  const totalReturnQty = useMemo(
    () => selectedLines.reduce((sum, l) => sum + l.returnQty, 0),
    [selectedLines]
  );

  const totalReturnAmount = useMemo(
    () =>
      Math.round(
        selectedLines.reduce((sum, l) => sum + computeReturnLineAmount(l.returnQty, l.unitPrice), 0) * 100
      ) / 100,
    [selectedLines]
  );

  const effectiveRefundAmount = Math.min(totalReturnAmount, Math.max(0, refundAmount));
  const debtReductionAmount = Math.max(0, totalReturnAmount - effectiveRefundAmount);

  const selectableCount = lines.filter((l) => l.maxReturnableQty > 0).length;
  const allSelectableChecked =
    selectableCount > 0 && lines.filter((l) => l.maxReturnableQty > 0).every((l) => l.selected);

  const handleBackToDetail = () => {
    if (!receipt) {
      navigate(`${basePath}${roleQuery}`);
      return;
    }
    navigate(`${basePath}/${receipt.id}${roleQuery}`);
  };

  const handleSubmitReturn = async () => {
    if (!receipt) return;
    setSubmitError(null);

    if (selectedLines.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 sản phẩm/lô và nhập số lượng cần trả > 0.', 'error');
      return;
    }

    const invalidLine = selectedLines.find((l) => l.returnQty > l.maxReturnableQty);
    if (invalidLine) {
      showToast(
        `Sản phẩm "${invalidLine.productName}" không được trả vượt quá ${formatQuantity(invalidLine.maxReturnableQty)} ${invalidLine.unitName}.`,
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const effectiveMethod: ReturnRefundMethod =
        effectiveRefundAmount > 0 ? refundMethod : null;

      if (!submitIdempotencyKeyRef.current) {
        submitIdempotencyKeyRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `grr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }

      const created = await goodsReceiptReturnApi.createReturn(
        {
          goodsReceiptId: receipt.id,
          branchId: receipt.branchId,
          supplierId: receipt.supplierId,
          returnDate: new Date(returnTime).toISOString(),
          refundAmount: effectiveRefundAmount,
          refundMethod: effectiveMethod,
          note: note.trim() || null,
          lines: selectedLines.map((l) => ({
            goodsReceiptDetailId: l.detailId,
            productId: l.productId,
            unitId: l.unitId || null,
            conversionRate: l.conversionRate,
            branchStockId: l.branchStockId || null,
            batchCode: l.batchCode || null,
            expiryDate: l.expiryDate || null,
            returnQty: l.returnQty,
            unitPrice: l.unitPrice,
          })),
        },
        submitIdempotencyKeyRef.current
      );

      resetIdempotencyKey();
      showToast(`Đã lập phiếu trả hàng nhập ${created.code} thành công.`, 'success');
      setTimeout(() => navigate(`${basePath}/${receipt.id}${roleQuery}`), 500);
    } catch (err: any) {
      const msg = err?.message || 'Không thể lập phiếu trả hàng nhập.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading || !receipt) {
    return (
      <div style={{ padding: 48, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, color: '#64748b' }}>
        <Loader2 size={18} className="animate-spin" />
        <span>Đang tải dữ liệu phiếu nhập gốc...</span>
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

      {/* Top Title Bar — kế thừa layout /goods-receipts/create */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <button
          type="button"
          onClick={handleBackToDetail}
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          title="Quay lại chi tiết phiếu nhập hàng"
        >
          <ArrowLeft size={16} />
        </button>

        <div>
          <h1
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: '#0f172a',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <RotateCcw size={20} color="#0d9488" />
            <span>Trả hàng nhập</span>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 6,
                backgroundColor: '#f0fdfa',
                border: '1px solid #99f6e4',
                color: '#0f766e',
                fontSize: 12.5,
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontWeight: 700,
              }}
            >
              Từ phiếu {receipt.code}
            </span>
            {isSubmitting && <Loader2 size={16} className="animate-spin" color="#0d9488" />}
          </h1>
        </div>
      </div>

      {/* Bố cục 2 cột tỷ lệ 2/3 Trái (Danh sách mặt hàng trả) — 1/3 Phải (Thông tin trả hàng & Hành động) */}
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
        {/* Cột trái (2/3) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              flex: 1,
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 10,
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Boxes size={16} color="#0d9488" />
                <h2
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#0f172a',
                    textTransform: 'uppercase',
                    letterSpacing: 0.3,
                    margin: 0,
                  }}
                >
                  Chọn hàng hóa & lô cần trả nhà cung cấp
                </h2>
                <span
                  style={{
                    padding: '1px 8px',
                    borderRadius: 12,
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    fontSize: 11.5,
                    fontWeight: 700,
                  }}
                >
                  Đã chọn {selectedLines.length}/{lines.length} dòng
                </span>
              </div>

              {selectableCount > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAll}
                  style={{
                    height: 28,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {allSelectableChecked ? 'Bỏ chọn tất cả' : 'Trả toàn bộ số lượng còn lại'}
                </button>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                style={{
                  marginBottom: 10,
                  padding: '8px 12px',
                  borderRadius: 8,
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fca5a5',
                  color: '#b91c1c',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  flexShrink: 0,
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{submitError}</span>
              </div>
            )}

            <div
              style={{
                width: '100%',
                flex: 1,
                minHeight: 0,
                overflowX: 'hidden',
                overflowY: 'auto',
                border: '1px solid #e2e8f0',
                borderRadius: '6px 6px 0 0',
                borderBottom: 'none',
              }}
            >
              <table
                style={{
                  width: '100%',
                  tableLayout: 'fixed',
                  borderCollapse: 'collapse',
                  fontSize: 12,
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: '#f8fafc',
                      borderBottom: '1px solid #cbd5e1',
                      color: '#475569',
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: 0.3,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <th style={{ padding: '9px 4px', textAlign: 'center', width: '4%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      <input
                        type="checkbox"
                        checked={allSelectableChecked}
                        disabled={selectableCount === 0}
                        onChange={handleToggleAll}
                        aria-label="Chọn tất cả dòng trả hàng"
                        style={{ cursor: selectableCount === 0 ? 'not-allowed' : 'pointer' }}
                      />
                    </th>
                    <th style={{ padding: '9px 6px', width: '11%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Mã hàng
                    </th>
                    <th style={{ padding: '9px 6px', width: '25%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Tên sản phẩm / Lô
                    </th>
                    <th style={{ padding: '9px 4px', textAlign: 'center', width: '8%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      ĐVT
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '9%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Đã nhập
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '10%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Có thể trả
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '10%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      SL trả
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '11%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }} title="Giá nhập thực tế sau khi đã trừ giảm giá dòng và giảm giá toàn phiếu">
                      Giá trả
                    </th>
                    <th style={{ padding: '9px 8px', textAlign: 'right', width: '12%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Thành tiền
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {lines.map((row) => {
                    const isOverLimit = row.returnQty > row.maxReturnableQty;
                    const isDisabled = row.maxReturnableQty <= 0;
                    const lineReturnTotal = Math.round(row.returnQty * row.unitPrice);

                    return (
                      <Fragment key={row.detailId}>
                        <tr
                          style={{
                            borderBottom: '1px solid #e2e8f0',
                            backgroundColor: isDisabled
                              ? '#f8fafc'
                              : row.selected
                                ? '#f0fdfa'
                                : '#ffffff',
                            opacity: isDisabled ? 0.65 : 1,
                          }}
                        >
                          <td style={{ padding: '9px 4px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={isDisabled}
                              onChange={() => handleToggleLine(row.detailId)}
                              aria-label={`Chọn trả ${row.productName}`}
                              style={{ cursor: isDisabled ? 'not-allowed' : 'pointer' }}
                            />
                          </td>

                          <td
                            style={{
                              padding: '9px 6px',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              fontWeight: 700,
                              color: '#0d9488',
                              wordBreak: 'break-word',
                            }}
                          >
                            {row.productCode}
                          </td>

                          <td style={{ padding: '9px 6px', whiteSpace: 'normal', wordBreak: 'break-word' }}>
                            <div style={{ fontWeight: 600, color: '#0f172a', lineHeight: 1.35 }}>
                              {row.productName}
                            </div>
                            {row.hasBatches && (row.batchCode || row.expiryDate) && (
                              <div
                                style={{
                                  marginTop: 4,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: 6,
                                  padding: '2px 7px',
                                  borderRadius: 5,
                                  backgroundColor: '#f0f6ff',
                                  border: '1px solid #dbe9fe',
                                  fontSize: 11,
                                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                                  color: '#003d99',
                                }}
                              >
                                <Layers size={11} color="#0066FF" />
                                <span>{row.batchCode || '—'}</span>
                                <span>· HSD: {formatDateVi(row.expiryDate)}</span>
                              </div>
                            )}
                            {isOverLimit && (
                              <div style={{ marginTop: 3, fontSize: 11, color: '#dc2626', fontWeight: 600 }}>
                                Vượt quá số lượng được phép trả ({formatQuantity(row.maxReturnableQty)} {row.unitName})
                              </div>
                            )}
                            {isDisabled && (
                              <div style={{ marginTop: 3, fontSize: 11, color: '#b45309' }}>
                                Lô/sản phẩm không còn tồn kho khả dụng để trả
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '9px 4px', textAlign: 'center', color: '#475569' }}>
                            {row.unitName}
                          </td>

                          <td
                            style={{
                              padding: '9px 6px',
                              textAlign: 'right',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              color: '#475569',
                            }}
                          >
                            {formatQuantity(row.receivedQty)}
                          </td>

                          <td
                            style={{
                              padding: '9px 6px',
                              textAlign: 'right',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              fontWeight: 700,
                              color: row.maxReturnableQty > 0 ? '#0f766e' : '#dc2626',
                            }}
                            title={
                              row.availableStockInUnit !== null
                                ? `Tồn khả dụng tại kho: ${formatQuantity(row.availableStockInUnit)} ${row.unitName}`
                                : 'Tối đa theo số lượng phiếu nhập gốc'
                            }
                          >
                            {formatQuantity(row.maxReturnableQty)}
                          </td>

                          <td style={{ padding: '6px 6px', textAlign: 'right' }}>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isDisabled || isSubmitting}
                              value={row.returnQty === 0 ? '' : String(row.returnQty)}
                              placeholder="0"
                              aria-label={`Số lượng trả ${row.productName}`}
                              onChange={(e) => handleReturnQtyChange(row.detailId, e.target.value)}
                              style={{
                                width: '100%',
                                maxWidth: 68,
                                height: 28,
                                padding: '0 8px',
                                textAlign: 'right',
                                borderRadius: 6,
                                border: isOverLimit
                                  ? '1.5px solid #dc2626'
                                  : row.selected
                                    ? '1.5px solid #0066FF'
                                    : '1px solid #cbd5e1',
                                fontWeight: 700,
                                fontSize: 12.5,
                                fontFamily: "'JetBrains Mono', Consolas, monospace",
                                color: isOverLimit ? '#dc2626' : '#0f172a',
                                backgroundColor: isDisabled ? '#f1f5f9' : '#ffffff',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
                          </td>

                          <td
                            style={{
                              padding: '9px 6px',
                              textAlign: 'right',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              color: '#334155',
                              fontWeight: 600,
                            }}
                            title="Giá nhập gốc sau giảm giá"
                          >
                            {formatVnd(row.unitPrice)}
                          </td>

                          <td
                            style={{
                              padding: '9px 8px',
                              textAlign: 'right',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              fontWeight: 700,
                              color: lineReturnTotal > 0 ? '#0f172a' : '#94a3b8',
                            }}
                          >
                            {formatVnd(lineReturnTotal)}
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer tổng cộng bảng */}
            <div
              style={{
                flexShrink: 0,
                borderTop: '2px solid #cbd5e1',
                backgroundColor: '#f8fafc',
                borderBottomLeftRadius: 6,
                borderBottomRightRadius: 6,
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
                fontSize: 12,
                fontWeight: 700,
                color: '#0f172a',
              }}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
                <span>TỔNG CỘNG TRẢ:</span>
                <span style={{ color: '#0066FF', fontWeight: 600 }}>
                  Tổng SL trả <strong>{formatQuantity(totalReturnQty)}</strong>
                </span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Tiền hàng trả</span>
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                    fontSize: 13.5,
                    color: '#0d9488',
                  }}
                >
                  {formatVnd(totalReturnAmount)} đ
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Cột phải (1/3) — Kế thừa chính xác cấu trúc Sidebar của /goods-receipts/create */}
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
          {/* Card 1: Thông tin phiếu trả hàng */}
          <div
            style={{
              padding: '10px 14px',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 6,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  letterSpacing: 0.3,
                }}
              >
                Thông tin phiếu trả hàng
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 6,
                  backgroundColor: '#f0fdfa',
                  color: '#0f766e',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                (Tự sinh khi lưu)
              </span>
            </div>

            <InlineFieldRow label="Phiếu nhập gốc">
              <input
                type="text"
                readOnly
                value={receipt.code}
                style={{
                  ...controlBase,
                  backgroundColor: '#f8fafc',
                  color: '#0d9488',
                  fontWeight: 700,
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                }}
              />
            </InlineFieldRow>

            <InlineFieldRow label="Chi nhánh trả">
              <input
                type="text"
                readOnly
                value={receipt.branchName || '—'}
                style={{ ...controlBase, backgroundColor: '#f8fafc', color: '#334155', fontWeight: 600 }}
              />
            </InlineFieldRow>

            <InlineFieldRow label="Nhà cung cấp">
              <input
                type="text"
                readOnly
                value={
                  receipt.supplierCode
                    ? `${receipt.supplierName} (${receipt.supplierCode})`
                    : receipt.supplierName
                }
                style={{ ...controlBase, backgroundColor: '#f8fafc', color: '#334155', fontWeight: 600 }}
              />
            </InlineFieldRow>

            <InlineFieldRow label="Ngày / giờ trả">
              <GrnDateTimePicker value={returnTime} onChange={setReturnTime} disabled={isSubmitting} />
            </InlineFieldRow>

            <div style={{ borderTop: '1px solid #f1f5f9', margin: '2px 0' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>Tổng tiền hàng trả</span>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#0f172a',
                }}
              >
                {formatVnd(totalReturnAmount)} đ
              </span>
            </div>

            <InlineFieldRow label="NCC hoàn tiền">
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={isSubmitting || totalReturnAmount === 0}
                  value={String(effectiveRefundAmount)}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                    const val = cleaned === '' ? 0 : Number(cleaned);
                    setRefundAmount(Math.min(totalReturnAmount, Math.max(0, val)));
                  }}
                  style={{
                    ...controlBase,
                    textAlign: 'right',
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                    fontWeight: 700,
                    color: '#0066FF',
                  }}
                />
                <button
                  type="button"
                  disabled={isSubmitting || totalReturnAmount === 0}
                  onClick={() => setRefundAmount(totalReturnAmount)}
                  style={{
                    height: 30,
                    padding: '0 8px',
                    borderRadius: 6,
                    border: '1px solid #dbe9fe',
                    backgroundColor: '#f0f6ff',
                    color: '#0066FF',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: totalReturnAmount === 0 ? 'not-allowed' : 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  Hoàn đủ
                </button>
              </div>
            </InlineFieldRow>

            {effectiveRefundAmount > 0 && (
              <InlineFieldRow label="Phương thức nhận">
                <select
                  value={refundMethod}
                  disabled={isSubmitting}
                  onChange={(e) => setRefundMethod(e.target.value as 'CASH' | 'BANK_TRANSFER')}
                  style={{ ...controlBase, backgroundColor: '#ffffff', fontWeight: 600 }}
                >
                  <option value="CASH">Tiền mặt</option>
                  <option value="BANK_TRANSFER">Chuyển khoản</option>
                </select>
              </InlineFieldRow>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>Giảm trừ công nợ NCC</span>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#b45309',
                }}
              >
                {formatVnd(debtReductionAmount)} đ
              </span>
            </div>
          </div>

          {/* Card 2: Ghi chú / Lý do trả hàng */}
          <div
            style={{
              padding: '10px 14px',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: 0.3,
              }}
            >
              Ghi chú / Lý do trả hàng
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={isSubmitting}
              placeholder="VD: Hàng móp méo khi giao, cận hạn sử dụng, sai quy cách..."
              rows={2}
              style={{
                width: '100%',
                minHeight: 48,
                padding: '6px 9px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                fontSize: 12,
                color: '#0f172a',
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                lineHeight: 1.4,
              }}
            />
          </div>

          {/* Card 3: Tổng hợp & Nút hành động */}
          <div
            style={{
              padding: '10px 14px',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                paddingBottom: 8,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                  Tổng tiền NCC cần trả
                </span>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  {selectedLines.length} dòng hàng · SL: {formatQuantity(totalReturnQty)}
                </span>
              </div>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 17,
                  fontWeight: 800,
                  color: '#0f766e',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatVnd(totalReturnAmount)} đ
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                type="button"
                disabled={isSubmitting || selectedLines.length === 0 || hasOverLimitLine}
                onClick={handleSubmitReturn}
                style={{
                  width: '100%',
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor:
                    isSubmitting || selectedLines.length === 0 || hasOverLimitLine
                      ? '#94a3b8'
                      : 'var(--blue-primary, #0f766e)',
                  color: '#ffffff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor:
                    isSubmitting || selectedLines.length === 0 || hasOverLimitLine
                      ? 'not-allowed'
                      : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <CheckCircle2 size={15} />
                <span>HOÀN TẤT TRẢ HÀNG NHẬP</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleBackToDetail}
                style={{
                  width: '100%',
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 7,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <ArrowLeft size={13} />
                <span>Quay lại phiếu nhập gốc</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default GoodsReceiptReturnPage;
