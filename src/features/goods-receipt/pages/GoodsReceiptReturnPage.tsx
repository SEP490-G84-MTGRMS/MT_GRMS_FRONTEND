import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, FC, ReactNode, SetStateAction } from 'react';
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
import {
  goodsReceiptApi,
  type BackendGoodsReceiptDto,
  type BackendGoodsReceiptUnitOption,
} from '../api/goodsReceiptApi';
import {
  goodsReceiptReturnApi,
  type ReturnRefundMethod,
} from '../api/goodsReceiptReturnApi';
import {
  computeEffectiveReturnUnitPrice,
  computeReturnLineAmount,
  formatDateVi,
  formatMoneyDecimal,
  formatMoneyInput,
  formatQuantity,
  formatVnd,
  normalizeGrnStatus,
  parseMoneyInput,
  parseQtyInput,
  roundQty3,
} from '../lib/grnDisplayUtils';
import { GrnDateTimePicker } from '../components/form/GrnDateTimePicker';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../purchase-order/purchase-order.css';

interface ReturnableLineState {
  detailId: string;
  productId: string;
  productCode: string;
  productName: string;
  baseUnit: string;
  originalUnitName: string;
  unitId?: string | null;
  unitName: string;
  conversionRate: number;
  availableUnits: BackendGoodsReceiptUnitOption[];
  hasBatches: boolean;
  sellRawByWeight: boolean;
  branchStockId?: string;
  batchCode?: string;
  expiryDate?: string;
  receivedQty: number;
  receivedBaseQty: number;
  returnableBaseQty: number;
  availableStockBaseQty: number | null;
  purchaseUnitCost: number;
  availableStockInUnit: number | null;
  maxReturnableQty: number;
  originalUnitPrice: number;
  returnUnitPrice: number;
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

const computeUnitMetrics = (
  returnableBaseQty: number,
  availableStockBaseQty: number | null,
  purchaseUnitCost: number,
  conversionRate: number,
  sellRawByWeight: boolean
) => {
  const rate = conversionRate > 0 ? conversionRate : 1;
  const floor3 = (v: number) => Math.floor(Math.max(0, v) * 1000) / 1000;
  const availableStockInUnit =
    availableStockBaseQty !== null ? floor3(availableStockBaseQty / rate) : null;
  const rawMax = floor3(returnableBaseQty / rate);
  return {
    availableStockInUnit,
    maxReturnableQty: sellRawByWeight ? rawMax : Math.floor(rawMax),
    originalUnitPrice: Math.round(purchaseUnitCost * rate * 10000) / 10000,
  };
};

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
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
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

      const initialLines: ReturnableLineState[] = (dto.lines ?? []).map((line) => {
        const originalRate = Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1;
        const receivedQty = Number(line.receivedQty) || 0;
        const receivedBaseQty = Number(line.baseQty) > 0 ? Number(line.baseQty) : receivedQty * originalRate;
        const returnedBaseQty =
          line.returnedBaseQty !== undefined && line.returnedBaseQty !== null
            ? Math.max(0, Number(line.returnedBaseQty))
            : Math.max(0, Number(line.returnedQty) || 0) * originalRate;
        const remainingReceiptBaseQty = Math.max(0, roundQty3(receivedBaseQty - returnedBaseQty));

        const availableStockBaseQty: number | null =
          line.availableStockBaseQty !== undefined && line.availableStockBaseQty !== null
            ? Math.max(0, Number(line.availableStockBaseQty))
            : null;
        const returnableBaseQty =
          availableStockBaseQty !== null
            ? roundQty3(Math.min(remainingReceiptBaseQty, availableStockBaseQty))
            : remainingReceiptBaseQty;

        const sellRawByWeight = Boolean(line.sellRawByWeight);
        const purchaseUnitCost =
          Number(line.purchaseUnitCost) > 0
            ? Number(line.purchaseUnitCost)
            : computeEffectiveReturnUnitPrice(line) / originalRate;

        const availableUnits: BackendGoodsReceiptUnitOption[] =
          line.availableUnits && line.availableUnits.length > 0
            ? line.availableUnits
            : [{ unitId: line.unitId ?? null, unitName: line.unitName, conversionRate: originalRate, isBaseUnit: originalRate === 1 }];

        // Mặc định theo ĐVT nhập gốc; nếu còn tồn trả nhưng < 1 đơn vị nhập (VD còn 31 hộp < 1 thùng 48) thì tự chọn ĐVT lớn nhất đủ trả
        const importedOption =
          availableUnits.find((u) => (line.unitId && u.unitId === line.unitId) || u.unitName === line.unitName) ??
          availableUnits[0];
        const fallbackSmaller =
          !sellRawByWeight && returnableBaseQty > 0 && Math.floor(returnableBaseQty / importedOption.conversionRate) < 1
            ? [...availableUnits]
                .sort((a, b) => b.conversionRate - a.conversionRate)
                .find((u) => Math.floor(returnableBaseQty / (u.conversionRate > 0 ? u.conversionRate : 1)) >= 1)
            : undefined;
        const activeUnit = fallbackSmaller ?? importedOption;
        const metrics = computeUnitMetrics(
          returnableBaseQty,
          availableStockBaseQty,
          purchaseUnitCost,
          activeUnit.conversionRate,
          sellRawByWeight
        );

        return {
          detailId: line.id,
          productId: line.productId,
          productCode: line.productCode,
          productName: line.productName,
          baseUnit: line.baseUnit || line.unitName,
          originalUnitName: line.unitName,
          unitId: activeUnit.unitId ?? null,
          unitName: activeUnit.unitName,
          conversionRate: activeUnit.conversionRate,
          availableUnits,
          hasBatches: Boolean(line.hasBatches || line.batchCode || line.expiryDate),
          sellRawByWeight,
          branchStockId: line.branchStockId,
          batchCode: line.batchCode,
          expiryDate: line.expiryDate,
          receivedQty,
          receivedBaseQty,
          returnableBaseQty,
          availableStockBaseQty,
          purchaseUnitCost,
          ...metrics,
          returnUnitPrice: metrics.originalUnitPrice,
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

  const clearDraft = (
    setter: Dispatch<SetStateAction<Record<string, string>>>,
    detailId: string
  ) =>
    setter((prev) => {
      if (!(detailId in prev)) return prev;
      const next = { ...prev };
      delete next[detailId];
      return next;
    });

  const handleToggleAll = () => {
    setSubmitError(null);
    resetIdempotencyKey();
    setQtyDrafts({});
    const selectable = lines.filter((l) => l.maxReturnableQty > 0);
    const allFilled = selectable.length > 0 && selectable.every((l) => l.returnQty > 0);
    setLines((prev) =>
      prev.map((line) => {
        if (line.maxReturnableQty <= 0) return line;
        return { ...line, returnQty: allFilled ? 0 : line.maxReturnableQty };
      })
    );
  };

  const handleUnitChange = (detailId: string, nextUnitName: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    clearDraft(setQtyDrafts, detailId);
    clearDraft(setPriceDrafts, detailId);
    setLines((prev) =>
      prev.map((line) => {
        if (line.detailId !== detailId) return line;
        const picked = line.availableUnits.find((u) => u.unitName === nextUnitName);
        if (!picked) return line;
        const oldRate = line.conversionRate > 0 ? line.conversionRate : 1;
        const nextRate = picked.conversionRate > 0 ? picked.conversionRate : 1;
        const metrics = computeUnitMetrics(
          line.returnableBaseQty,
          line.availableStockBaseQty,
          line.purchaseUnitCost,
          nextRate,
          line.sellRawByWeight
        );
        // Quy đổi giá trả & SL tương ứng theo tỷ lệ ĐVT để bảo toàn giá trị kinh tế
        const isUsingDefaultPrice = Math.abs(line.returnUnitPrice - line.originalUnitPrice) < 0.0001;
        const nextReturnUnitPrice = isUsingDefaultPrice
          ? metrics.originalUnitPrice
          : Math.round((line.returnUnitPrice / oldRate) * nextRate * 10000) / 10000;
        const scaledRawQty = (line.returnQty * oldRate) / nextRate;
        const scaledQty = line.sellRawByWeight
          ? roundQty3(scaledRawQty)
          : Math.floor(scaledRawQty + 1e-9);
        const nextQty = Math.min(scaledQty, metrics.maxReturnableQty);
        return {
          ...line,
          unitId: picked.unitId ?? null,
          unitName: picked.unitName,
          conversionRate: nextRate,
          ...metrics,
          returnUnitPrice: nextReturnUnitPrice,
          returnQty: nextQty,
        };
      })
    );
  };

  const handleReturnPriceChange = (detailId: string, rawInput: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    const res = parseQtyInput(rawInput, true, 4);
    if (!res) return;
    setPriceDrafts((prev) => ({ ...prev, [detailId]: res.display }));
    setLines((prev) =>
      prev.map((line) =>
        line.detailId === detailId ? { ...line, returnUnitPrice: res.value } : line
      )
    );
  };

  const handleReturnQtyChange = (detailId: string, rawInput: string) => {
    setSubmitError(null);
    resetIdempotencyKey();

    const target = lines.find((l) => l.detailId === detailId);
    const res = parseQtyInput(rawInput, Boolean(target?.sellRawByWeight));
    if (!res) return;

    setQtyDrafts((prev) => ({ ...prev, [detailId]: res.display }));
    setLines((prev) =>
      prev.map((line) =>
        line.detailId === detailId
          ? { ...line, returnQty: res.value }
          : line
      )
    );
  };

  const selectedLines = useMemo(
    () => lines.filter((l) => l.returnQty > 0),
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
        selectedLines.reduce((sum, l) => sum + computeReturnLineAmount(l.returnQty, l.returnUnitPrice), 0) * 100
      ) / 100,
    [selectedLines]
  );

  const effectiveRefundAmount = Math.min(totalReturnAmount, Math.max(0, refundAmount));
  const debtReductionAmount = Math.max(0, totalReturnAmount - effectiveRefundAmount);

  const selectableCount = lines.filter((l) => l.maxReturnableQty > 0).length;
  const allSelectableFilled =
    selectableCount > 0 && lines.filter((l) => l.maxReturnableQty > 0).every((l) => l.returnQty > 0);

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

    const invalidDecimalLine = selectedLines.find(
      (l) => !l.sellRawByWeight && !Number.isInteger(l.returnQty)
    );
    if (invalidDecimalLine) {
      showToast(
        `Sản phẩm "${invalidDecimalLine.productName}" không cho phép nhập số lượng thập phân.`,
        'error'
      );
      return;
    }

    const invalidPriceLine = selectedLines.find((l) => l.returnUnitPrice < 0);
    if (invalidPriceLine) {
      showToast(`Giá trả của "${invalidPriceLine.productName}" không được âm.`, 'error');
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

    if (!receipt.supplierId) {
      showToast('Phiếu nhập nhanh tại quầy POS không gắn nhà cung cấp nên không thể lập phiếu trả hàng nhà cung cấp.', 'error');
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
            unitName: l.unitName,
            conversionRate: l.conversionRate,
            branchStockId: l.branchStockId || null,
            batchCode: l.batchCode || null,
            expiryDate: l.expiryDate || null,
            returnQty: l.returnQty,
            returnUnitPrice: l.returnUnitPrice,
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
                  {allSelectableFilled ? 'Đặt lại số lượng trả' : 'Trả toàn bộ số lượng còn lại'}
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
                    <th style={{ padding: '9px 6px', width: '10%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Mã hàng
                    </th>
                    <th style={{ padding: '9px 6px', width: '24%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Tên sản phẩm / Lô
                    </th>
                    <th style={{ padding: '9px 4px', textAlign: 'center', width: '8%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      ĐVT
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '8%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Đã nhập
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '9%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Có thể trả
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '9%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      SL trả
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '10%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }} title="Giá nhập thực tế trên phiếu gốc quy đổi theo ĐVT trả đang chọn">
                      Giá nhập gốc
                    </th>
                    <th style={{ padding: '9px 6px', textAlign: 'right', width: '11%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }} title="Số tiền NCC đồng ý bù trên 1 đơn vị trả (mặc định bằng giá nhập gốc, cho phép bằng 0)">
                      Giá trả
                    </th>
                    <th style={{ padding: '9px 8px', textAlign: 'right', width: '11%', position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#f8fafc' }}>
                      Thành tiền
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {lines.map((row) => {
                    const isOverLimit = row.returnQty > row.maxReturnableQty;
                    const isDisabled = row.maxReturnableQty <= 0;
                    const lineReturnTotal = computeReturnLineAmount(row.returnQty, row.returnUnitPrice);

                    return (
                      <Fragment key={row.detailId}>
                        <tr
                          style={{
                            borderBottom: '1px solid #e2e8f0',
                            backgroundColor: isDisabled
                              ? '#f8fafc'
                              : row.returnQty > 0
                                ? '#f0fdfa'
                                : '#ffffff',
                            opacity: isDisabled ? 0.65 : 1,
                          }}
                        >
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
                                {row.returnableBaseQty > 0
                                  ? `Còn ${formatQuantity(row.returnableBaseQty)} ${row.baseUnit} — chọn ĐVT nhỏ hơn để trả`
                                  : 'Lô/sản phẩm không còn tồn kho khả dụng để trả'}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '6px 4px', textAlign: 'center', color: '#475569' }}>
                            {row.availableUnits.length > 1 && row.returnableBaseQty > 0 ? (
                              <select
                                value={row.unitName}
                                disabled={isSubmitting}
                                aria-label={`Đơn vị trả ${row.productName}`}
                                onChange={(e) => handleUnitChange(row.detailId, e.target.value)}
                                style={{
                                  maxWidth: '100%',
                                  height: 28,
                                  padding: '0 4px',
                                  borderRadius: 6,
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#f8fafc',
                                  color: '#0f172a',
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  outline: 'none',
                                }}
                              >
                                {row.availableUnits.map((u) => (
                                  <option key={u.unitName} value={u.unitName}>
                                    {u.unitName}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span>{row.unitName}</span>
                            )}
                          </td>

                          <td
                            style={{
                              padding: '9px 6px',
                              textAlign: 'right',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              color: '#475569',
                            }}
                          >
                            <div>{formatQuantity(row.receivedQty)}</div>
                            {row.originalUnitName !== row.baseUnit && (
                              <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                                {row.originalUnitName} ({formatQuantity(row.receivedBaseQty)} {row.baseUnit})
                              </div>
                            )}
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
                                ? `Tồn khả dụng tại kho: ${formatQuantity(row.availableStockBaseQty ?? 0)} ${row.baseUnit}`
                                : 'Tối đa theo số lượng phiếu nhập gốc'
                            }
                          >
                            <div>{formatQuantity(row.maxReturnableQty)}</div>
                            {row.conversionRate > 1 && row.returnableBaseQty > 0 && (
                              <div style={{ fontSize: 10.5, fontWeight: 500, color: '#64748b' }}>
                                ({formatQuantity(row.returnableBaseQty)} {row.baseUnit})
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '6px 6px', textAlign: 'right' }}>
                            <input
                              type="text"
                              inputMode={row.sellRawByWeight ? 'decimal' : 'numeric'}
                              disabled={isDisabled || isSubmitting}
                              value={
                                qtyDrafts[row.detailId] !== undefined
                                  ? qtyDrafts[row.detailId]
                                  : row.returnQty === 0
                                    ? ''
                                    : String(row.returnQty)
                              }
                              placeholder="0"
                              title={
                                row.sellRawByWeight
                                  ? 'Cho phép nhập số lượng thập phân (tối đa 3 chữ số lẻ)'
                                  : 'Chỉ nhập số nguyên (SP không bật số lượng thập phân)'
                              }
                              aria-label={`Số lượng trả ${row.productName}`}
                              onChange={(e) => handleReturnQtyChange(row.detailId, e.target.value)}
                              onBlur={() => clearDraft(setQtyDrafts, row.detailId)}
                              style={{
                                width: '100%',
                                maxWidth: 68,
                                height: 28,
                                padding: '0 8px',
                                textAlign: 'right',
                                borderRadius: 6,
                                border: isOverLimit
                                  ? '1.5px solid #dc2626'
                                  : row.returnQty > 0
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
                              color: '#64748b',
                              fontWeight: 600,
                            }}
                            title={`Giá nhập gốc chính xác: ${row.originalUnitPrice.toLocaleString('vi-VN', { maximumFractionDigits: 4 })} đ/${row.unitName}`}
                          >
                            {formatVnd(row.originalUnitPrice)}
                          </td>

                          <td style={{ padding: '6px 6px', textAlign: 'right' }}>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isDisabled || isSubmitting}
                              value={
                                priceDrafts[row.detailId] !== undefined
                                  ? priceDrafts[row.detailId]
                                  : formatMoneyDecimal(row.returnUnitPrice, 4)
                              }
                              aria-label={`Giá trả ${row.productName}`}
                              title="Số tiền NCC đồng ý bù trên 1 đơn vị trả (cho phép nhập 0 nếu không bù tiền)"
                              onFocus={() =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [row.detailId]: String(row.returnUnitPrice ?? 0),
                                }))
                              }
                              onChange={(e) => handleReturnPriceChange(row.detailId, e.target.value)}
                              onBlur={() => clearDraft(setPriceDrafts, row.detailId)}
                              style={{
                                width: '100%',
                                maxWidth: 104,
                                height: 28,
                                padding: '0 7px',
                                textAlign: 'right',
                                borderRadius: 6,
                                border:
                                  row.returnUnitPrice !== row.originalUnitPrice
                                    ? '1.5px solid #0d9488'
                                    : '1px solid #cbd5e1',
                                fontWeight: 700,
                                fontSize: 12,
                                fontFamily: "'JetBrains Mono', Consolas, monospace",
                                color: row.returnUnitPrice === 0 ? '#b45309' : '#0f172a',
                                backgroundColor: isDisabled ? '#f1f5f9' : '#ffffff',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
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
                  receipt.supplierName
                    ? (receipt.supplierCode
                      ? `${receipt.supplierName} (${receipt.supplierCode})`
                      : receipt.supplierName)
                    : 'Không có'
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
                  value={formatMoneyInput(effectiveRefundAmount)}
                  onChange={(e) => {
                    const val = parseMoneyInput(e.target.value);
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
