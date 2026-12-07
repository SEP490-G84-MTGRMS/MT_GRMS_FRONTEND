import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC, ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { GrnBatchDetail, GrnItemDetail, UserRole } from '../types/grn.types';
import {
  goodsReceiptReturnApi,
  type CreateGoodsReceiptReturnLinePayload,
  type ReturnRefundMethod,
  type SupplierReturnableStockDto,
} from '../api/goodsReceiptReturnApi';
import {
  classifyBatchExpiry,
  computeReturnLineAmount,
  formatVnd,
  roundQty3,
} from '../lib/grnDisplayUtils';
import { branchApi } from '../../purchase-order/api/branchApi';
import { supplierApi } from '../../supplier/api/supplierApi';
import type { BatchStatus } from '../../batch/types/batch.types';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { GrnProductEntryTable } from '../components/form/GrnProductEntryTable';
import {
  getSelectableProductUnits,
  type GrnProductUnitChoice,
  type GrnSelectableProduct,
} from '../components/form/GrnAddProductModal';
import {
  getBatchSelectionKey,
  type GrnBatchOption,
} from '../components/form/GrnProductBatchPanel';
import {
  GrnSupplierCombobox,
  type GrnSupplierOption,
} from '../components/form/GrnSupplierCombobox';
import { GrnDateTimePicker } from '../components/form/GrnDateTimePicker';
import type {
  GrnBranchOption,
  GrnCashPaymentMethod,
} from '../components/form/GrnFormHeaderCard';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../purchase-order/purchase-order.css';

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

const toDateInput = (value?: string | null): string => {
  if (!value) return '';
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
};

const isoToViDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const computeBatchStatus = (
  expiryIso: string,
  nearExpiryThresholdDays?: number | null
): BatchStatus => {
  const state = classifyBatchExpiry(expiryIso, nearExpiryThresholdDays);
  return state === 'Expired' ? 'Expired' : state === 'NearExpiry' ? 'Warning' : 'Normal';
};

const sumBatchQty = (batches: Array<{ acceptedQty?: number }>): number =>
  roundQty3(batches.reduce((sum, b) => sum + Math.max(0, Number(b.acceptedQty) || 0), 0));

const toMaxUnitQty = (baseQty: number, rate: number, allowDecimal: boolean): number => {
  const safeRate = rate > 0 ? rate : 1;
  const raw = Math.floor((Math.max(0, baseQty) / safeRate) * 1000) / 1000;
  return allowDecimal ? raw : Math.floor(raw);
};

export const SupplierReturnCreatePage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const roleParam = searchParams.get('role') as UserRole | null;
  const role: UserRole = roleParam || defaultRole;
  const employeeBranchId = searchParams.get('branch') || '';
  const { scopedBranchIdOrAll } = useBranchScope(role);

  const listPath =
    role === 'employee'
      ? `/employee/goods-receipts?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
      : '/store-owner/supplier-returns';

  const [branches, setBranches] = useState<GrnBranchOption[]>([]);
  const [suppliers, setSuppliers] = useState<GrnSupplierOption[]>([]);
  const [returnableStocks, setReturnableStocks] = useState<SupplierReturnableStockDto[]>([]);
  const [isLoadingStocks, setIsLoadingStocks] = useState(false);
  const [controlledBatchRowId, setControlledBatchRowId] = useState<string | null>(null);

  const [branchId, setBranchId] = useState<string>(
    role === 'employee'
      ? employeeBranchId
      : scopedBranchIdOrAll !== 'ALL'
        ? scopedBranchIdOrAll
        : ''
  );
  const [supplierId, setSupplierId] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [returnTime, setReturnTime] = useState<string>(getNowDateTimeLocal);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<GrnCashPaymentMethod>('CASH');
  const [notes, setNotes] = useState<string>('');
  const [items, setItems] = useState<GrnItemDetail[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasStockConflict, setHasStockConflict] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const submitIdempotencyKeyRef = useRef<string | null>(null);

  const resetIdempotencyKey = () => {
    submitIdempotencyKeyRef.current = null;
  };

  const showToast = useCallback((message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Load branches & active suppliers once
  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [branchRes, supRes] = await Promise.all([
          branchApi.getBranches(
            { status: 'active', pageIndex: 1, pageSize: 100 },
            { includeSummaries: false }
          ),
          supplierApi.getSuppliers({ status: 'Active', pageIndex: 1, pageSize: 100 }),
        ]);

        const branchOpts = (branchRes.items ?? []).map((b) => ({
          id: b.id,
          label: `${b.code || ''} — ${b.name}`.trim(),
        }));
        setBranches(branchOpts);
        setBranchId((prev) => {
          if (prev) return prev;
          if (role === 'employee' && employeeBranchId) return employeeBranchId;
          if (scopedBranchIdOrAll !== 'ALL') return scopedBranchIdOrAll;
          return branchOpts[0]?.id || '';
        });

        setSuppliers(
          (supRes.items ?? []).map((s) => ({
            id: s.id,
            branchId: s.branchId,
            code: s.code,
            name: s.name,
            phone: s.phone,
          }))
        );
      } catch (err: any) {
        showToast(err?.message || 'Không thể tải danh mục chi nhánh / nhà cung cấp.', 'error');
      }
    };
    void loadInitial();
  }, [employeeBranchId, role, scopedBranchIdOrAll, showToast]);

  // Nạp đúng danh sách sản phẩm & lô đã từng nhập (COMPLETED) từ NCC đang chọn tại chi nhánh
  useEffect(() => {
    const targetBranch = branchId.trim();
    const targetSupplier = supplierId.trim();
    if (!targetBranch || !targetSupplier) {
      setReturnableStocks([]);
      setIsLoadingStocks(false);
      return;
    }

    let active = true;
    setIsLoadingStocks(true);
    void goodsReceiptReturnApi
      .getReturnableStocks(targetBranch, targetSupplier)
      .then((rows) => {
        if (!active) return;
        setReturnableStocks(rows);
      })
      .catch((err: any) => {
        if (!active) return;
        setReturnableStocks([]);
        showToast(
          err?.message || 'Không thể tải danh sách sản phẩm & lô đã nhập từ nhà cung cấp.',
          'error'
        );
      })
      .finally(() => {
        if (active) setIsLoadingStocks(false);
      });

    return () => {
      active = false;
    };
  }, [branchId, supplierId, showToast]);

  // Chuyển đổi returnableStocks của NCC sang catalogProducts, stockByProductId và productBatches cho GrnProductEntryTable
  const { catalogProducts, stockByProductId, productBatches } = useMemo(() => {
    const productMap = new Map<string, GrnSelectableProduct>();
    const stockMap: Record<string, number> = {};
    const batches: GrnBatchOption[] = [];

    for (const s of returnableStocks) {
      const maxBase = Math.max(0, Number(s.maxReturnableBaseQty) || 0);
      if (maxBase <= 0) continue;

      stockMap[s.productId] = roundQty3((stockMap[s.productId] ?? 0) + maxBase);

      if (!productMap.has(s.productId)) {
        const refBasePrice =
          Number(s.latestPurchaseUnitCost) > 0
            ? Number(s.latestPurchaseUnitCost)
            : Number(s.costPrice) || 0;
        productMap.set(s.productId, {
          id: s.productId,
          productCode: s.productCode,
          name: s.productName,
          barcode: s.barcode ?? null,
          baseUnit: s.baseUnit || 'Cái',
          costPrice: refBasePrice,
          hasBatches: s.hasBatches,
          sellRawByWeight: s.sellRawByWeight,
          nearExpiryThresholdDays: s.nearExpiryThresholdDays ?? null,
          unitPrices: (s.availableUnits ?? []).map((u) => ({
            id: u.unitId ?? undefined,
            unitName: u.unitName,
            conversionRate: Number(u.conversionRate) > 0 ? Number(u.conversionRate) : 1,
            isBaseUnit: Boolean(u.isBaseUnit),
          })),
        });
      }

      const expIso = toDateInput(s.expiryDate);
      batches.push({
        id: s.branchStockId,
        productId: s.productId,
        batchCode: s.batchCode || '—',
        expiryDateDisplay: isoToViDate(expIso),
        expiryDate: expIso,
        qtyCurrent: maxBase,
        unit: s.baseUnit || 'Cái',
        status: computeBatchStatus(expIso, s.nearExpiryThresholdDays),
      });
    }

    return {
      catalogProducts: Array.from(productMap.values()),
      stockByProductId: stockMap,
      productBatches: batches,
    };
  }, [returnableStocks]);

  const handleBranchChange = (nextBranchId: string) => {
    setBranchId(nextBranchId);
    setSubmitError(null);
    resetIdempotencyKey();
    setControlledBatchRowId(null);
    if (items.length > 0) {
      setItems([]);
      showToast('Đã đổi chi nhánh — danh sách hàng trả đã được làm mới.', 'info');
    }
    const selectedSup = suppliers.find((s) => s.id === supplierId);
    if (selectedSup?.branchId && selectedSup.branchId !== nextBranchId) {
      setSupplierId('');
      setSupplierName('');
    }
  };

  const handleSupplierSelect = (sup: GrnSupplierOption) => {
    setSubmitError(null);
    resetIdempotencyKey();
    setControlledBatchRowId(null);
    if (sup.id !== supplierId && items.length > 0) {
      setItems([]);
      showToast(
        `Đã đổi sang nhà cung cấp "${sup.name}" — danh sách hàng trả đã được làm mới theo lô đã nhập từ NCC này.`,
        'info'
      );
    }
    setSupplierId(sup.id);
    setSupplierName(sup.name);
  };

  const handleSelectCatalogProduct = (
    prod: GrnSelectableProduct,
    selectedUnit?: GrnProductUnitChoice
  ) => {
    setSubmitError(null);
    resetIdempotencyKey();

    if (!branchId) {
      showToast('Vui lòng chọn chi nhánh xuất trả trước khi thêm sản phẩm.', 'error');
      return;
    }
    if (!supplierId) {
      showToast('Vui lòng chọn nhà cung cấp trước để đối soát sản phẩm & lô đã nhập.', 'error');
      return;
    }

    const units = getSelectableProductUnits(prod);
    const chosenUnit = selectedUnit || units[0];
    const rate = Number(chosenUnit.conversionRate) > 0 ? Number(chosenUnit.conversionRate) : 1;
    const allowDecimal = Boolean(prod.sellRawByWeight);

    const batches = productBatches.filter((b) => b.productId === prod.id && b.qtyCurrent > 0);
    const totalBaseStock = batches.reduce((sum, b) => sum + b.qtyCurrent, 0);

    if (batches.length === 0 || totalBaseStock <= 0) {
      showToast(
        `Sản phẩm "${prod.name}" chưa từng được nhập hoặc không còn tồn khả dụng từ nhà cung cấp đang chọn.`,
        'error'
      );
      return;
    }

    const existingRow = items.find(
      (it) =>
        it.productId === prod.id &&
        it.unit.trim().toLowerCase() === chosenUnit.unitName.trim().toLowerCase()
    );
    if (existingRow) {
      const isBatch = Boolean(existingRow.hasBatches || batches.length > 1);
      if (isBatch) {
        setControlledBatchRowId(existingRow.id);
      } else {
        const maxQty = toMaxUnitQty(existingRow.availableBaseQty ?? totalBaseStock, rate, allowDecimal);
        const nextQty = Math.min(maxQty, roundQty3((Number(existingRow.receivedQty) || 0) + 1));
        handleItemChange(existingRow.id, 'receivedQty', nextQty);
      }
      return;
    }

    const defaultReturnPrice = Math.round((Number(prod.costPrice) || 0) * rate);
    const isBatchTracked = Boolean(prod.hasBatches) || batches.length > 1;
    const newRowId = `ret-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (isBatchTracked) {
      if (batches.length === 1) {
        const only = batches[0];
        const maxInUnit = toMaxUnitQty(only.qtyCurrent, rate, allowDecimal);
        const initQty = maxInUnit >= 1 ? 1 : maxInUnit;
        const initBatch: GrnBatchDetail = {
          id: only.id,
          branchStockId: only.id,
          batchCode: only.batchCode,
          expiryDate: only.expiryDate,
          acceptedQty: initQty,
          availableBaseQty: only.qtyCurrent,
        };
        const newRow: GrnItemDetail = {
          id: newRowId,
          productId: prod.id,
          unitId: chosenUnit.unitId,
          conversionRate: rate,
          productCode: prod.productCode || '',
          productName: prod.name,
          unit: chosenUnit.unitName,
          orderedQty: initQty,
          receivedQty: initQty,
          acceptedQty: initQty,
          differenceQty: 0,
          hasBatches: true,
          sellRawByWeight: allowDecimal,
          manageBatch: true,
          batches: [initBatch],
          availableBaseQty: totalBaseStock,
          unitPrice: defaultReturnPrice,
          discountAmount: 0,
          lineTotal: computeReturnLineAmount(initQty, defaultReturnPrice),
        };
        setItems((prev) => [...prev, newRow]);
      } else {
        // Sản phẩm có nhiều lô nhập từ NCC này → mở ngay panel chọn lô cho user chọn lô cần trả
        const newRow: GrnItemDetail = {
          id: newRowId,
          productId: prod.id,
          unitId: chosenUnit.unitId,
          conversionRate: rate,
          productCode: prod.productCode || '',
          productName: prod.name,
          unit: chosenUnit.unitName,
          orderedQty: 0,
          receivedQty: 0,
          acceptedQty: 0,
          differenceQty: 0,
          hasBatches: true,
          sellRawByWeight: allowDecimal,
          manageBatch: true,
          batches: [],
          availableBaseQty: totalBaseStock,
          unitPrice: defaultReturnPrice,
          discountAmount: 0,
          lineTotal: 0,
        };
        setItems((prev) => [...prev, newRow]);
        setControlledBatchRowId(newRowId);
      }
      return;
    }

    // Sản phẩm không quản lý theo lô
    const primaryStock = batches[0];
    const maxInUnit = toMaxUnitQty(primaryStock.qtyCurrent, rate, allowDecimal);
    const initQty = maxInUnit >= 1 ? 1 : maxInUnit;
    const newRow: GrnItemDetail = {
      id: newRowId,
      productId: prod.id,
      unitId: chosenUnit.unitId,
      conversionRate: rate,
      productCode: prod.productCode || '',
      productName: prod.name,
      unit: chosenUnit.unitName,
      orderedQty: initQty,
      receivedQty: initQty,
      acceptedQty: initQty,
      differenceQty: 0,
      hasBatches: false,
      sellRawByWeight: allowDecimal,
      manageBatch: false,
      branchStockId: primaryStock.id,
      availableBaseQty: primaryStock.qtyCurrent,
      unitPrice: defaultReturnPrice,
      discountAmount: 0,
      lineTotal: computeReturnLineAmount(initQty, defaultReturnPrice),
    };
    setItems((prev) => [...prev, newRow]);
  };

  const handleItemChange = (itemId: string, field: keyof GrnItemDetail, value: any) => {
    setSubmitError(null);
    resetIdempotencyKey();
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const updated = { ...it, [field]: value };
        if (field === 'receivedQty') {
          const qty = Number(value) || 0;
          updated.orderedQty = qty;
          updated.receivedQty = qty;
          updated.acceptedQty = qty;
          updated.lineTotal = computeReturnLineAmount(qty, Number(updated.unitPrice) || 0);
        } else if (field === 'unitPrice') {
          const price = Math.max(0, Number(value) || 0);
          updated.unitPrice = price;
          updated.lineTotal = computeReturnLineAmount(Number(updated.receivedQty) || 0, price);
        }
        return updated;
      })
    );
  };

  const handleChangeItemUnit = (itemId: string, nextUnit: GrnProductUnitChoice) => {
    setSubmitError(null);
    resetIdempotencyKey();
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const oldRate = Number(it.conversionRate) > 0 ? Number(it.conversionRate) : 1;
        const nextRate = Number(nextUnit.conversionRate) > 0 ? Number(nextUnit.conversionRate) : 1;
        const nextPrice = Math.round(((Number(it.unitPrice) || 0) / oldRate) * nextRate);
        const allowDecimal = Boolean(it.sellRawByWeight);

        if (it.batches && it.batches.length > 0) {
          const nextBatches = it.batches.map((b) => {
            const maxInNewUnit =
              b.availableBaseQty !== undefined
                ? toMaxUnitQty(b.availableBaseQty, nextRate, allowDecimal)
                : b.acceptedQty;
            const clampedQty = Math.min(b.acceptedQty, maxInNewUnit);
            return { ...b, acceptedQty: clampedQty };
          });
          const totalQty = sumBatchQty(nextBatches);
          return {
            ...it,
            unitId: nextUnit.unitId,
            unit: nextUnit.unitName,
            conversionRate: nextRate,
            unitPrice: nextPrice,
            batches: nextBatches,
            orderedQty: totalQty,
            receivedQty: totalQty,
            acceptedQty: totalQty,
            lineTotal: computeReturnLineAmount(totalQty, nextPrice),
          };
        }

        const maxInNewUnit =
          it.availableBaseQty !== undefined
            ? toMaxUnitQty(it.availableBaseQty, nextRate, allowDecimal)
            : Number(it.receivedQty) || 0;
        const nextQty = Math.min(Number(it.receivedQty) || 0, maxInNewUnit);
        return {
          ...it,
          unitId: nextUnit.unitId,
          unit: nextUnit.unitName,
          conversionRate: nextRate,
          unitPrice: nextPrice,
          orderedQty: nextQty,
          receivedQty: nextQty,
          acceptedQty: nextQty,
          lineTotal: computeReturnLineAmount(nextQty, nextPrice),
        };
      })
    );
  };

  const handleToggleBatch = (
    itemId: string,
    batch: { id?: string; batchCode: string; expiryDate: string; qtyCurrent?: number }
  ) => {
    setSubmitError(null);
    resetIdempotencyKey();
    const targetKey = getBatchSelectionKey(batch.batchCode, batch.expiryDate);

    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const currentBatches = it.batches ?? [];
        const existsIdx = currentBatches.findIndex(
          (b) =>
            (batch.id && b.branchStockId === batch.id) ||
            getBatchSelectionKey(b.batchCode, b.expiryDate) === targetKey
        );

        let nextBatches: GrnBatchDetail[];
        if (existsIdx >= 0) {
          nextBatches = currentBatches.filter((_, idx) => idx !== existsIdx);
        } else {
          const rate = Number(it.conversionRate) > 0 ? Number(it.conversionRate) : 1;
          const allowDecimal = Boolean(it.sellRawByWeight);
          const matchedOption = productBatches.find(
            (pb) =>
              pb.productId === it.productId &&
              ((batch.id && pb.id === batch.id) ||
                getBatchSelectionKey(pb.batchCode, pb.expiryDate) === targetKey)
          );
          const availableBase = batch.qtyCurrent ?? matchedOption?.qtyCurrent ?? 0;
          const maxInUnit = toMaxUnitQty(availableBase, rate, allowDecimal);
          const initQty = maxInUnit >= 1 ? 1 : maxInUnit;

          nextBatches = [
            ...currentBatches,
            {
              id: batch.id || matchedOption?.id || `${it.id}-${targetKey}`,
              branchStockId: batch.id || matchedOption?.id,
              batchCode: batch.batchCode,
              expiryDate: batch.expiryDate,
              acceptedQty: initQty,
              availableBaseQty: availableBase,
            },
          ];
        }

        const totalQty = sumBatchQty(nextBatches);
        return {
          ...it,
          manageBatch: true,
          batches: nextBatches,
          orderedQty: totalQty,
          receivedQty: totalQty,
          acceptedQty: totalQty,
          lineTotal: computeReturnLineAmount(totalQty, Number(it.unitPrice) || 0),
        };
      })
    );
  };

  const handleUpdateBatchQty = (
    itemId: string,
    batchCode: string,
    qty: number,
    expiryDate?: string
  ) => {
    setSubmitError(null);
    resetIdempotencyKey();
    const targetKey = getBatchSelectionKey(batchCode, expiryDate);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const nextBatches = (it.batches ?? []).map((b) => {
          const match = expiryDate !== undefined
            ? getBatchSelectionKey(b.batchCode, b.expiryDate) === targetKey
            : b.batchCode === batchCode;
          return match ? { ...b, acceptedQty: Math.max(0, qty) } : b;
        });
        const totalQty = sumBatchQty(nextBatches);
        return {
          ...it,
          batches: nextBatches,
          orderedQty: totalQty,
          receivedQty: totalQty,
          acceptedQty: totalQty,
          lineTotal: computeReturnLineAmount(totalQty, Number(it.unitPrice) || 0),
        };
      })
    );
  };

  const handleRemoveBatch = (itemId: string, batchCode: string, expiryDate?: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    const targetKey = getBatchSelectionKey(batchCode, expiryDate);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const nextBatches = (it.batches ?? []).filter((b) =>
          expiryDate !== undefined
            ? getBatchSelectionKey(b.batchCode, b.expiryDate) !== targetKey
            : b.batchCode !== batchCode
        );
        const totalQty = sumBatchQty(nextBatches);
        return {
          ...it,
          batches: nextBatches,
          orderedQty: totalQty,
          receivedQty: totalQty,
          acceptedQty: totalQty,
          lineTotal: computeReturnLineAmount(totalQty, Number(it.unitPrice) || 0),
        };
      })
    );
  };

  const handleRemoveRow = (itemId: string) => {
    setSubmitError(null);
    resetIdempotencyKey();
    if (controlledBatchRowId === itemId) setControlledBatchRowId(null);
    setItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const totalReturnAmount = useMemo(
    () =>
      Math.round(
        items.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0) * 100
      ) / 100,
    [items]
  );

  const effectiveRefundAmount = Math.min(totalReturnAmount, Math.max(0, refundAmount));
  const debtReductionAmount = Math.max(0, totalReturnAmount - effectiveRefundAmount);
  const filteredSuppliers = useMemo(
    () => suppliers.filter((s) => !s.branchId || s.branchId === branchId),
    [suppliers, branchId]
  );
  const isBranchLocked = role === 'employee' && Boolean(employeeBranchId);

  const validateAndBuildLines = (): CreateGoodsReceiptReturnLinePayload[] | null => {
    if (!branchId) {
      showToast('Vui lòng chọn chi nhánh xuất trả.', 'error');
      return null;
    }
    if (!supplierId) {
      showToast('Vui lòng chọn nhà cung cấp nhận lại hàng.', 'error');
      return null;
    }
    if (items.length === 0) {
      showToast('Vui lòng thêm ít nhất 1 sản phẩm cần trả.', 'error');
      return null;
    }

    const allowedStockIds = new Set(returnableStocks.map((s) => s.branchStockId));
    const lines: CreateGoodsReceiptReturnLinePayload[] = [];
    const baseUsedByStockId = new Map<string, { used: number; available: number }>();

    for (const it of items) {
      if (!it.productId) continue;
      const rate = Number(it.conversionRate) > 0 ? Number(it.conversionRate) : 1;
      const allowDecimal = Boolean(it.sellRawByWeight);
      const returnUnitPrice = Number(it.unitPrice) || 0;

      if (returnUnitPrice < 0) {
        showToast(`Giá trả của "${it.productName}" không được âm.`, 'error');
        return null;
      }

      if (it.hasBatches) {
        const selectedBatches = it.batches ?? [];
        if (selectedBatches.length === 0) {
          showToast(
            `${it.productCode} (${it.productName}): vui lòng bấm "Chọn lô" để chọn ít nhất 1 lô cần trả.`,
            'error'
          );
          setControlledBatchRowId(it.id);
          return null;
        }

        for (const b of selectedBatches) {
          const qty = Number(b.acceptedQty) || 0;
          if (qty <= 0) {
            showToast(
              `${it.productCode}: số lượng trả của lô ${b.batchCode} phải lớn hơn 0.`,
              'error'
            );
            return null;
          }
          if (!allowDecimal && !Number.isInteger(qty)) {
            showToast(
              `${it.productCode}: lô ${b.batchCode} không cho phép nhập số lượng thập phân.`,
              'error'
            );
            return null;
          }
          if (!b.branchStockId || !allowedStockIds.has(b.branchStockId)) {
            showToast(
              `Lô ${b.batchCode} của "${it.productName}" không có lịch sử nhập từ nhà cung cấp đang chọn.`,
              'error'
            );
            return null;
          }

          const requiredBase = qty * rate;
          const availBase = Number(b.availableBaseQty ?? 0);
          const prev = baseUsedByStockId.get(b.branchStockId) ?? {
            used: 0,
            available: availBase,
          };
          prev.used += requiredBase;
          baseUsedByStockId.set(b.branchStockId, prev);

          if (prev.used > prev.available + 0.0005) {
            const maxUnit = toMaxUnitQty(prev.available, rate, allowDecimal);
            showToast(
              `Lô ${b.batchCode} của "${it.productName}" chỉ còn có thể trả tối đa ${maxUnit} ${it.unit} cho nhà cung cấp này.`,
              'error'
            );
            return null;
          }

          lines.push({
            goodsReceiptDetailId: null,
            productId: it.productId,
            unitId: it.unitId || null,
            unitName: it.unit,
            conversionRate: rate,
            branchStockId: b.branchStockId,
            batchCode: b.batchCode || null,
            expiryDate: b.expiryDate ? new Date(b.expiryDate).toISOString() : null,
            returnQty: qty,
            returnUnitPrice,
          });
        }
      } else {
        const qty = Number(it.receivedQty) || 0;
        if (qty <= 0) {
          showToast(`${it.productCode} (${it.productName}): số lượng trả phải lớn hơn 0.`, 'error');
          return null;
        }
        if (!allowDecimal && !Number.isInteger(qty)) {
          showToast(
            `${it.productCode} (${it.productName}): không cho phép nhập số lượng thập phân.`,
            'error'
          );
          return null;
        }
        if (!it.branchStockId || !allowedStockIds.has(it.branchStockId)) {
          showToast(
            `Sản phẩm "${it.productName}" không có lịch sử nhập từ nhà cung cấp đang chọn.`,
            'error'
          );
          return null;
        }

        const requiredBase = qty * rate;
        const availBase = Number(it.availableBaseQty ?? stockByProductId[it.productId] ?? 0);
        const prev = baseUsedByStockId.get(it.branchStockId) ?? {
          used: 0,
          available: availBase,
        };
        prev.used += requiredBase;
        baseUsedByStockId.set(it.branchStockId, prev);

        if (prev.used > prev.available + 0.0005) {
          const maxUnit = toMaxUnitQty(prev.available, rate, allowDecimal);
          showToast(
            `"${it.productName}" chỉ còn có thể trả tối đa ${maxUnit} ${it.unit} cho nhà cung cấp này.`,
            'error'
          );
          return null;
        }

        lines.push({
          goodsReceiptDetailId: null,
          productId: it.productId,
          unitId: it.unitId || null,
          unitName: it.unit,
          conversionRate: rate,
          branchStockId: it.branchStockId,
          batchCode: null,
          expiryDate: null,
          returnQty: qty,
          returnUnitPrice,
        });
      }
    }

    if (lines.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 dòng hàng hóa/lô có số lượng trả > 0.', 'error');
      return null;
    }

    return lines;
  };

  const syncLatestStocksKeepingForm = useCallback(async () => {
    const targetBranch = branchId.trim();
    const targetSupplier = supplierId.trim();
    if (!targetBranch || !targetSupplier) return;

    setIsLoadingStocks(true);
    try {
      const freshRows = await goodsReceiptReturnApi.getReturnableStocks(
        targetBranch,
        targetSupplier
      );
      setReturnableStocks(freshRows);

      const maxBaseByStockId = new Map<string, number>();
      const totalBaseByProductId = new Map<string, number>();
      for (const s of freshRows) {
        const maxBase = Math.max(0, Number(s.maxReturnableBaseQty) || 0);
        maxBaseByStockId.set(s.branchStockId, maxBase);
        totalBaseByProductId.set(
          s.productId,
          roundQty3((totalBaseByProductId.get(s.productId) ?? 0) + maxBase)
        );
      }

      setItems((prev) =>
        prev.map((it) => {
          const updatedProductBase = it.productId
            ? (totalBaseByProductId.get(it.productId) ?? 0)
            : 0;
          if (it.hasBatches) {
            const nextBatches = (it.batches ?? []).map((b) => ({
              ...b,
              availableBaseQty: b.branchStockId
                ? (maxBaseByStockId.get(b.branchStockId) ?? 0)
                : 0,
            }));
            return {
              ...it,
              availableBaseQty: updatedProductBase,
              batches: nextBatches,
            };
          }
          const updatedStockBase = it.branchStockId
            ? (maxBaseByStockId.get(it.branchStockId) ?? 0)
            : updatedProductBase;
          return {
            ...it,
            availableBaseQty: updatedStockBase,
          };
        })
      );
    } catch {
      // Giữ nguyên dữ liệu hiện tại nếu không tải lại được tồn mới
    } finally {
      setIsLoadingStocks(false);
    }
  }, [branchId, supplierId]);

  const handleAutoAdjustToLatestStock = () => {
    resetIdempotencyKey();
    let adjustedCount = 0;
    let removedCount = 0;

    setItems((prev) => {
      const nextItems: GrnItemDetail[] = [];

      for (const it of prev) {
        const rate = Number(it.conversionRate) > 0 ? Number(it.conversionRate) : 1;
        const allowDecimal = Boolean(it.sellRawByWeight);
        const unitPrice = Number(it.unitPrice) || 0;

        if (it.hasBatches) {
          const adjustedBatches: GrnBatchDetail[] = [];
          for (const b of it.batches ?? []) {
            const maxQty = toMaxUnitQty(Number(b.availableBaseQty ?? 0), rate, allowDecimal);
            if (maxQty <= 0) {
              removedCount++;
              continue;
            }
            const curQty = Number(b.acceptedQty) || 0;
            const nextQty = Math.min(curQty, maxQty);
            if (nextQty < curQty) adjustedCount++;
            adjustedBatches.push({ ...b, acceptedQty: nextQty });
          }

          if (adjustedBatches.length === 0) {
            if ((it.batches ?? []).length === 0) removedCount++;
            continue;
          }

          const totalQty = sumBatchQty(adjustedBatches);
          nextItems.push({
            ...it,
            batches: adjustedBatches,
            orderedQty: totalQty,
            receivedQty: totalQty,
            acceptedQty: totalQty,
            lineTotal: computeReturnLineAmount(totalQty, unitPrice),
          });
        } else {
          const maxQty = toMaxUnitQty(Number(it.availableBaseQty ?? 0), rate, allowDecimal);
          if (maxQty <= 0) {
            removedCount++;
            continue;
          }
          const curQty = Number(it.receivedQty) || 0;
          const nextQty = Math.min(curQty, maxQty);
          if (nextQty < curQty) adjustedCount++;
          nextItems.push({
            ...it,
            orderedQty: nextQty,
            receivedQty: nextQty,
            acceptedQty: nextQty,
            lineTotal: computeReturnLineAmount(nextQty, unitPrice),
          });
        }
      }

      return nextItems;
    });

    setSubmitError(null);
    setHasStockConflict(false);
    showToast(
      `Đã đồng bộ tồn kho mới${adjustedCount > 0 ? ` (giảm ${adjustedCount} lô)` : ''}${removedCount > 0 ? ` (gỡ ${removedCount} dòng/lô đã hết tồn)` : ''
      }. Bạn có thể bấm Hoàn tất trả hàng lại.`,
      'success'
    );
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    setHasStockConflict(false);
    const lines = validateAndBuildLines();
    if (!lines) return;

    setIsSaving(true);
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
          goodsReceiptId: null,
          branchId,
          supplierId,
          returnDate: new Date(returnTime).toISOString(),
          refundAmount: effectiveRefundAmount,
          refundMethod: effectiveMethod,
          note: notes.trim() || null,
          lines,
        },
        submitIdempotencyKeyRef.current
      );

      resetIdempotencyKey();
      showToast(`Đã lập phiếu trả hàng ${created.code} thành công. Tồn kho & công nợ đã được cập nhật.`, 'success');
      setTimeout(() => navigate(listPath), 750);
    } catch (err: any) {
      const errorCode = err?.errorCode;
      const msg = err?.message || 'Không thể lập phiếu trả hàng nhà cung cấp.';
      resetIdempotencyKey();
      setSubmitError(msg);
      showToast(msg, 'error');

      if (
        errorCode === 'INSUFFICIENT_STOCK_FOR_RETURN' ||
        errorCode === 'RETURN_QTY_EXCEEDS_SUPPLIER_IMPORT'
      ) {
        setHasStockConflict(true);
        void syncLatestStocksKeepingForm();
      }
    } finally {
      setIsSaving(false);
    }
  };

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

      {/* Top Title Bar — chuẩn layout /store-owner/goods-receipts/create */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => navigate(listPath)}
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
          title="Quay lại danh sách phiếu trả hàng nhà cung cấp"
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
            <span>Lập phiếu trả hàng nhà cung cấp</span>
            {(isSaving || isLoadingStocks) && (
              <Loader2 size={16} className="animate-spin" color="#0d9488" />
            )}
          </h1>
        </div>
      </div>

      {/* Bố cục 2 cột tỷ lệ 2/3 Trái (Chọn sản phẩm & lô trả) — 1/3 Phải (Thông tin NCC, thanh toán, ghi chú & hành động) */}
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
        {/* Cột trái (2/3): Tái sử dụng GrnProductEntryTable + GrnProductBatchPanel ở mode="return" */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            gap: 8,
            overflow: 'hidden',
          }}
        >
          {supplierId && !isLoadingStocks && catalogProducts.length === 0 && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#b45309',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexShrink: 0,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>
                Nhà cung cấp <strong>{supplierName}</strong> hiện chưa có sản phẩm/lô hàng nào còn tồn có thể xuất trả tại chi nhánh này.
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                backgroundColor: '#fef2f2',
                border: '1px solid #fca5a5',
                color: '#b91c1c',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1, minWidth: 220 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{submitError}</span>
              </div>
              {hasStockConflict && (
                <button
                  type="button"
                  onClick={handleAutoAdjustToLatestStock}
                  disabled={isLoadingStocks}
                  style={{
                    height: 28,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: '1px solid #dc2626',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: isLoadingStocks ? 'not-allowed' : 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {isLoadingStocks ? 'Đang đồng bộ tồn...' : 'Điều chỉnh theo tồn mới'}
                </button>
              )}
            </div>
          )}

          <GrnProductEntryTable
            mode="return"
            items={items}
            catalogProducts={catalogProducts}
            productBatches={productBatches}
            stockByProductId={stockByProductId}
            isLoadingBatches={isLoadingStocks}
            controlledBatchRowId={controlledBatchRowId}
            onControlledBatchRowIdChange={setControlledBatchRowId}
            onItemChange={handleItemChange}
            onChangeItemUnit={handleChangeItemUnit}
            onToggleBatch={handleToggleBatch}
            onUpdateBatchQty={handleUpdateBatchQty}
            onRemoveBatch={handleRemoveBatch}
            onRemoveRow={handleRemoveRow}
            onSelectCatalogProduct={handleSelectCatalogProduct}
          />
        </div>

        {/* Cột phải (1/3): Thông tin phiếu trả hàng, hoàn tiền/công nợ, ghi chú & hành động */}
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
          {/* Card thông tin chứng từ & tài chính — chuẩn style GrnFormHeaderCard */}
          <div
            style={{
              padding: '10px 14px',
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
                fontSize: 12,
                fontWeight: 700,
                color: '#0f172a',
                textTransform: 'uppercase',
                letterSpacing: 0.3,
                paddingBottom: 8,
                marginBottom: 8,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <span>Thông tin phiếu trả hàng</span>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#0f766e',
                  backgroundColor: '#f0fdfa',
                  border: '1px solid #ccfbf1',
                  borderRadius: 6,
                  padding: '2px 7px',
                  textTransform: 'none',
                }}
              >
                Tự sinh mã
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <InlineFieldRow label="Chi nhánh trả">
                <select
                  value={branchId}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  disabled={isBranchLocked || isSaving}
                  style={{
                    ...controlBase,
                    fontWeight: 600,
                    color: '#0f172a',
                    backgroundColor: isBranchLocked ? '#f8fafc' : '#ffffff',
                    cursor: isBranchLocked ? 'default' : 'pointer',
                  }}
                >
                  {branches.length === 0 && <option value="">Đang tải...</option>}
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </InlineFieldRow>

              <InlineFieldRow label="Nhà cung cấp">
                <GrnSupplierCombobox
                  suppliers={filteredSuppliers}
                  selectedId={supplierId}
                  selectedName={supplierName}
                  readOnly={isSaving}
                  onSelect={handleSupplierSelect}
                />
              </InlineFieldRow>

              <InlineFieldRow label="Ngày / giờ trả">
                <GrnDateTimePicker
                  value={returnTime}
                  onChange={(next) => {
                    resetIdempotencyKey();
                    setReturnTime(next);
                  }}
                  disabled={isSaving}
                />
              </InlineFieldRow>

              <div style={{ borderTop: '1px dashed #e2e8f0', margin: '2px 0' }} />

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  minHeight: 22,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>
                  Tổng tiền NCC bù
                </span>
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

              <InlineFieldRow label="NCC hoàn ngay">
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={isSaving}
                      value={String(effectiveRefundAmount)}
                      aria-label="Số tiền NCC hoàn ngay"
                      placeholder="0"
                      onChange={(e) => {
                        resetIdempotencyKey();
                        const cleaned = e.target.value
                          .replace(/\D/g, '')
                          .replace(/^0+(?=\d)/, '');
                        const raw = cleaned === '' ? 0 : Number(cleaned);
                        const clamped = totalReturnAmount > 0 ? Math.min(totalReturnAmount, raw) : 0;
                        setRefundAmount(clamped);
                      }}
                      style={{
                        ...controlBase,
                        paddingRight: 24,
                        textAlign: 'right',
                        fontFamily: "'JetBrains Mono', Consolas, monospace",
                        fontWeight: 700,
                        color: '#0066FF',
                        backgroundColor: '#ffffff',
                      }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#64748b',
                        pointerEvents: 'none',
                      }}
                    >
                      đ
                    </span>
                  </div>
                  {totalReturnAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        resetIdempotencyKey();
                        setRefundAmount(
                          effectiveRefundAmount === totalReturnAmount ? 0 : totalReturnAmount
                        );
                      }}
                      style={{
                        height: 30,
                        padding: '0 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        backgroundColor:
                          effectiveRefundAmount === totalReturnAmount ? '#f8fafc' : '#eff6ff',
                        color:
                          effectiveRefundAmount === totalReturnAmount ? '#475569' : '#0052cc',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                      title={
                        effectiveRefundAmount === totalReturnAmount
                          ? 'Chuyển sang cấn trừ toàn bộ công nợ'
                          : 'NCC hoàn tiền đủ ngay'
                      }
                    >
                      {effectiveRefundAmount === totalReturnAmount ? 'Trừ nợ' : 'Hoàn đủ'}
                    </button>
                  )}
                </div>
              </InlineFieldRow>

              {effectiveRefundAmount > 0 && (
                <InlineFieldRow label="Hình thức nhận">
                  <select
                    value={refundMethod}
                    onChange={(e) => {
                      resetIdempotencyKey();
                      setRefundMethod(e.target.value as GrnCashPaymentMethod);
                    }}
                    disabled={isSaving}
                    style={{
                      ...controlBase,
                      fontWeight: 500,
                      backgroundColor: '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <option value="CASH">Tiền mặt</option>
                    <option value="BANK_TRANSFER">Chuyển khoản</option>
                  </select>
                </InlineFieldRow>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  minHeight: 22,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>
                  Cấn trừ công nợ NCC
                </span>
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', Consolas, monospace",
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: debtReductionAmount > 0 ? '#15803d' : '#64748b',
                  }}
                >
                  {formatVnd(debtReductionAmount)} đ
                </span>
              </div>
            </div>
          </div>

          {/* Ghi chú — tự giãn lấp khoảng trắng cột phải */}
          <div
            style={{
              flex: 1,
              minHeight: 120,
              padding: '10px 14px',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              backgroundColor: '#ffffff',
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              boxSizing: 'border-box',
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: 0.3,
                flexShrink: 0,
              }}
            >
              Lý do / Ghi chú trả hàng
            </span>
            <textarea
              value={notes}
              onChange={(e) => {
                resetIdempotencyKey();
                setNotes(e.target.value);
              }}
              disabled={isSaving}
              placeholder="VD: Hàng cận hạn, lỗi bao bì, NCC đồng ý nhận lại..."
              rows={4}
              style={{
                width: '100%',
                flex: 1,
                minHeight: 88,
                padding: '8px 10px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                fontSize: 12,
                color: '#0f172a',
                backgroundColor: '#ffffff',
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                lineHeight: 1.45,
              }}
            />
          </div>

          {/* Tóm tắt & Hành động */}
          <div
            style={{
              flexShrink: 0,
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
                  Tổng tiền NCC bù
                </span>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  {items.length} mặt hàng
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
                disabled={isSaving || items.length === 0}
                onClick={() => void handleSubmit()}
                style={{
                  width: '100%',
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor:
                    isSaving || items.length === 0
                      ? '#94a3b8'
                      : 'var(--blue-primary, #0f766e)',
                  color: '#ffffff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: isSaving || items.length === 0 ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow:
                    isSaving || items.length === 0
                      ? 'none'
                      : '0 2px 6px rgba(15, 118, 110, 0.25)',
                }}
                title="Xác nhận trả hàng, trừ tồn kho từng lô và cập nhật công nợ NCC"
              >
                {isSaving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                <span>HOÀN TẤT TRẢ HÀNG</span>
              </button>

              <button
                type="button"
                onClick={() => navigate(listPath)}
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
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <ArrowLeft size={13} />
                <span>Hủy bỏ</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default SupplierReturnCreatePage;
