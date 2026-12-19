import { useState, useEffect, useCallback, useRef } from 'react';
import type { FC } from 'react';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import {
  PackageCheck,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import type {
  GrnItemDetail,
  UserRole,
} from '../types/grn.types';
import { goodsReceiptApi, type BackendGoodsReceiptDto } from '../api/goodsReceiptApi';
import { useGoodsReceiptAccess } from '../hooks/useGoodsReceiptAccess';
import { classifyBatchExpiry, roundQty3 } from '../lib/grnDisplayUtils';
import { branchApi } from '../../purchase-order/api/branchApi';
import {
  GrnFormHeaderCard,
  type GrnBranchOption,
  type GrnCashPaymentMethod,
} from '../components/form/GrnFormHeaderCard';
import type { GrnSupplierOption } from '../components/form/GrnSupplierCombobox';
import { GrnProductEntryTable } from '../components/form/GrnProductEntryTable';
import {
  getBatchSelectionKey,
  type GrnBatchOption,
} from '../components/form/GrnProductBatchPanel';
import { GrnCreateBatchModal } from '../components/form/GrnCreateBatchModal';
import { GrnFormFooter } from '../components/form/GrnFormFooter';
import {
  type GrnProductUnitChoice,
  type GrnSelectableProduct,
} from '../components/form/GrnAddProductModal';
import { ProductFormModal } from '../../product/components/ProductFormModal';
import { CategoryModal } from '../../product/components/CategoryModal';
import { productApi } from '../../product/api/productApi';
import { categoryApi } from '../../product/api/categoryApi';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { BatchStatus } from '../../batch/types/batch.types';
import type { Category, ProductItem } from '../../product/types';
import { supplierApi } from '../../supplier/api/supplierApi';
import { CreateSupplierModal } from '../../supplier/components/CreateSupplierModal';
import type { SupplierSummary } from '../../supplier/types/supplier.types';
import { cashbookService } from '../../cashbook/services/cashbookService';
import type { CashAccount } from '../../cashbook/types/cashbook.types';
import { AdminToast, type ToastState } from '../../admin/components';
import '../../purchase-order/purchase-order.css';

/** Select the best default bank disbursement account for a goods receipt branch and amount. */
function selectDefaultGrnBankAccount(
  accounts: CashAccount[],
  targetBranchId: string,
  requiredAmount: number
): CashAccount | null {
  if (accounts.length === 0) return null;
  const inBranch = accounts.filter((acc) => acc.branchId === targetBranchId);
  const sufficientInBranch = inBranch.filter((acc) => acc.currentBalance >= requiredAmount);
  const sufficientAny = accounts.filter((acc) => acc.currentBalance >= requiredAmount);

  return (
    sufficientInBranch.find((acc) => acc.isDefault) ||
    sufficientInBranch[0] ||
    sufficientAny.find((acc) => acc.isDefault) ||
    sufficientAny[0] ||
    inBranch.find((acc) => acc.isDefault) ||
    inBranch[0] ||
    accounts[0]
  );
}

const computeLineTotal = (qty: number, unitPrice: number, discountAmount = 0): number => {
  const gross = Math.max(0, qty) * Math.max(0, unitPrice);
  const safeDiscount = Math.min(gross, Math.max(0, discountAmount));
  return Math.max(0, gross - safeDiscount);
};

const sumBatchQty = (batches: Array<{ acceptedQty?: number }>): number =>
  roundQty3(batches.reduce((sum, b) => sum + Math.max(0, Number(b.acceptedQty) || 0), 0));

const toDateInput = (value?: string | null): string => {
  if (!value) return '';
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
};

const viDateToIso = (vi?: string | null): string => {
  if (!vi || vi === '—') return '';
  const parts = String(vi).trim().split('/');
  if (parts.length !== 3) return '';
  const [d, m, y] = parts;
  if (!y || !m || !d) return '';
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};

const isoToViDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const computeBatchStatus = (expiryIso: string, nearExpiryThresholdDays?: number | null): BatchStatus => {
  const state = classifyBatchExpiry(expiryIso, nearExpiryThresholdDays);
  return state === 'Expired' ? 'Expired' : state === 'NearExpiry' ? 'Warning' : 'Normal';
};

/** Tự sinh mã lô: BAT-{SKU}-{YYYYMMDD}[-n] · đổi hàng dùng BAT-EX-… để không trùng lô trả */
const generateBatchCode = (productCode: string, lotIndex = 1, isExchange = false): string => {
  const now = new Date();
  const ymd = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const sku = (productCode || 'SKU').replace(/\s+/g, '').slice(0, 12).toUpperCase() || 'SKU';
  const base = isExchange ? `BAT-EX-${sku}-${ymd}` : `BAT-${sku}-${ymd}`;
  return lotIndex > 1 ? `${base}-${lotIndex}` : base;
};

const mapDtoToItems = (dto: BackendGoodsReceiptDto): GrnItemDetail[] =>
  (dto.lines ?? []).map((l) => {
    const hasBatches = Boolean(l.hasBatches);
    return {
      id: l.id,
      productId: l.productId,
      unitId: l.unitId,
      conversionRate: l.conversionRate ?? 1,
      productCode: l.productCode,
      productName: l.productName,
      unit: l.unitName,
      orderedQty: l.receivedQty,
      receivedQty: l.receivedQty,
      acceptedQty: l.receivedQty,
      differenceQty: 0,
      unitPrice: l.unitPrice,
      discountAmount: l.discountAmount ?? 0,
      lineTotal: l.lineAmount,
      batchCode: hasBatches ? l.batchCode || '' : '',
      expiryDate: hasBatches ? toDateInput(l.expiryDate) : '',
      hasBatches,
      sellRawByWeight: Boolean(l.sellRawByWeight),
      manageBatch: hasBatches,
      isSplitLine: false,
      note: l.note,
    };
  });

export const GoodsReceiptFormPage: FC<{ defaultRole?: UserRole }> = ({
  defaultRole = 'store_owner',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const { isStaff, role, employeeBranchId } = useGoodsReceiptAccess(defaultRole, searchParams);

  const isCreateMode = !id || id === 'create';
  const isConfirmMode = location.pathname.endsWith('/confirm');
  const isEditMode = location.pathname.includes('/edit');
  const [receiptStatus, setReceiptStatus] = useState<string>('');

  const listPath =
    role === 'employee'
      ? `/employee/goods-receipts?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
      : '/store-owner/goods-receipts';

  const [branches, setBranches] = useState<GrnBranchOption[]>([]);
  const [suppliers, setSuppliers] = useState<GrnSupplierOption[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<GrnSelectableProduct[]>([]);
  const [productBatches, setProductBatches] = useState<GrnBatchOption[]>([]);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);
  const loadedBatchKeysRef = useRef<Set<string>>(new Set());
  const [isCreateSupplierOpen, setIsCreateSupplierOpen] = useState(false);
  const [isCreateProductOpen, setIsCreateProductOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [createBatchTarget, setCreateBatchTarget] = useState<{
    itemId: string;
    productId: string;
    productCode: string;
    productName: string;
  } | null>(null);
  const [supplierId, setSupplierId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  /** Khóa khi lưu, khi xem chi tiết (:id mà không phải confirm/edit), hoặc khi phiếu đã COMPLETED/CANCELLED */
  const isReadOnly =
    isSaving ||
    (!isCreateMode && !isConfirmMode && !isEditMode) ||
    (!isCreateMode && !!receiptStatus && receiptStatus !== 'DRAFT');

  const [grnNo, setGrnNo] = useState<string>('(Tự sinh khi lưu)');
  const [branchId, setBranchId] = useState<string>(employeeBranchId || '');
  const [supplierName, setSupplierName] = useState('');
  const [receiptTime, setReceiptTime] = useState<string>(() => {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d}T${hh}:${mm}`;
  });
  const [invoiceNo, setInvoiceNo] = useState('');
  const [rowVersion, setRowVersion] = useState<number>(1);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<GrnCashPaymentMethod>('CASH');
  const [bankAccounts, setBankAccounts] = useState<CashAccount[]>([]);
  const [cashbookAccountId, setCashbookAccountId] = useState<string>('');
  const [isLoadingBankAccounts, setIsLoadingBankAccounts] = useState<boolean>(false);
  const [bankAccountLoadError, setBankAccountLoadError] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<GrnItemDetail[]>([]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, type: ToastState['type'] = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadBankAccountsForBranch = useCallback(async (targetBranchId: string) => {
    if (role === 'employee' || !targetBranchId) {
      setBankAccounts([]);
      setCashbookAccountId('');
      setBankAccountLoadError(null);
      return;
    }

    setIsLoadingBankAccounts(true);
    setBankAccountLoadError(null);
    try {
      const accounts = await cashbookService.getCashAccounts(targetBranchId);
      const activeBanks = accounts.filter(
        (acc) => acc.accountType === 'BANK' && acc.isActive
      );
      setBankAccounts(activeBanks);
    } catch (err: any) {
      setBankAccounts([]);
      setBankAccountLoadError(
        err?.message || 'Không thể tải danh sách tài khoản ngân hàng.'
      );
    } finally {
      setIsLoadingBankAccounts(false);
    }
  }, [role]);

  useEffect(() => {
    void loadBankAccountsForBranch(branchId);
  }, [branchId, loadBankAccountsForBranch]);

  useEffect(() => {
    if (role === 'employee') return;
    if (bankAccounts.length === 0) {
      setCashbookAccountId('');
      return;
    }
    const stillValid = bankAccounts.some((acc) => acc.id === cashbookAccountId);
    if (!stillValid) {
      const preferred = selectDefaultGrnBankAccount(bankAccounts, branchId, paidAmount);
      setCashbookAccountId(preferred?.id || '');
    }
  }, [role, bankAccounts, branchId, paidAmount, cashbookAccountId]);

  const loadExisting = useCallback(async () => {
    if (!id || id === 'create') return;
    setIsLoading(true);
    try {
      const dto = await goodsReceiptApi.getGoodsReceiptById(id);
      if (!dto) {
        showToast('Không tìm thấy phiếu nhập kho.', 'error');
        navigate(listPath);
        return;
      }
      setReceiptStatus(dto.status || '');
      setGrnNo(dto.code);
      setBranchId(dto.branchId);
      setSupplierId(dto.supplierId || '');
      setSupplierName(dto.supplierName || '');
      setInvoiceNo(dto.invoiceNo || '');
      setRowVersion(dto.rowVersion ?? 1);
      setDiscountAmount(Number(dto.discountAmount) || 0);
      setPaidAmount(Number(dto.paidAmount) || 0);
      setNotes(dto.note || '');
      if (dto.createdAt) {
        const d = new Date(dto.createdAt);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        setReceiptTime(`${year}-${month}-${day}T${hh}:${mm}`);
      }
      if (dto.paymentMethod === 'BANK_TRANSFER' || dto.paymentMethod === 'BANK') {
        setPaymentMethod('BANK_TRANSFER');
      } else {
        setPaymentMethod('CASH');
      }
      setItems(mapDtoToItems(dto));
      if (dto.status && dto.status !== 'DRAFT' && (isConfirmMode || isEditMode)) {
        showToast('Phiếu này không còn ở trạng thái nháp — chuyển sang xem chi tiết.', 'info');
        navigate(
          role === 'employee'
            ? `/employee/goods-receipts/${id}?branch=${encodeURIComponent(employeeBranchId)}&role=employee`
            : `/store-owner/goods-receipts/${id}`
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Không thể tải phiếu nhập kho.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [id, listPath, navigate, isConfirmMode, isEditMode, role, employeeBranchId]);

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const res = await branchApi.getBranches(
          { status: 'active', pageIndex: 1, pageSize: 100 },
          { includeSummaries: false }
        );
        const options = (res.items ?? []).map((b) => ({
          id: b.id,
          label: `${b.code || ''} — ${b.name}`.trim(),
        }));
        setBranches(isStaff ? options.filter((branch) => branch.id === employeeBranchId) : options);
        if (!branchId && options[0] && role !== 'employee') {
          setBranchId(options[0].id);
        }
      } catch (err: any) {
        showToast(err.message || 'Không thể tải danh sách chi nhánh.', 'error');
      }
    };
    const loadSuppliersAndProducts = async () => {
      try {
        const [supRes, prodRes] = await Promise.all([
          supplierApi.getSuppliers({ status: 'Active', pageIndex: 1, pageSize: 100 }),
          productApi.getProductsPaged({ pageIndex: 1, pageSize: 200 }),
        ]);
        setSuppliers(
          (supRes.items ?? []).map((s) => ({
            id: s.id,
            branchId: s.branchId,
            code: s.code,
            name: s.name,
            phone: s.phone,
          }))
        );
        setCatalogProducts(prodRes.items ?? []);
      } catch {
        // non-blocking
      }
    };
    void loadBranches();
    void loadSuppliersAndProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isCreateProductOpen || categories.length > 0) return;
    const loadCategoriesLazy = async () => {
      try {
        const catList = await categoryApi.getCategories();
        setCategories(
          (catList ?? []).map((c) => ({
            id: c.id,
            code: c.code || '',
            name: c.name,
            description: c.description || undefined,
            productCount: c.productCount ?? 0,
          }))
        );
      } catch {
        // non-blocking
      }
    };
    void loadCategoriesLazy();
  }, [isCreateProductOpen, categories.length]);

  useEffect(() => {
    void loadExisting();
  }, [loadExisting]);

  const loadExistingBatchesLazy = useCallback(
    async (targetProductId?: string) => {
      const targetBranch = branchId?.trim();
      if (!targetBranch) return;

      const productIdsToLoad = targetProductId
        ? [targetProductId]
        : Array.from(new Set(items.map((it) => it.productId).filter((id): id is string => Boolean(id))));

      const pendingProductIds = productIdsToLoad.filter(
        (pid) => !loadedBatchKeysRef.current.has(`${targetBranch}::${pid}`)
      );
      if (pendingProductIds.length === 0) return;

      setIsLoadingBatches(true);
      try {
        const results = await Promise.all(
          pendingProductIds.map(async (pid) => {
            try {
              const rows = await inventoryApi.getProductBatches(pid, targetBranch);
              return { pid, rows };
            } catch {
              return { pid, rows: [] };
            }
          })
        );

        const loadedSet = new Set<string>(pendingProductIds);
        const fetchedOptions: GrnBatchOption[] = [];

        for (const { pid, rows } of results) {
          const catalogProd = catalogProducts.find((p) => p.id === pid);
          const itemRow = items.find((it) => it.productId === pid);
          const baseUnit = catalogProd?.baseUnit || itemRow?.unit || 'Cái';

          const grouped = new Map<string, GrnBatchOption>();
          for (const b of rows) {
            const expIso = toDateInput(b.expiryDate) || viDateToIso(b.expiryDate);
            const key = getBatchSelectionKey(b.batchCode, expIso);
            const qty = Number(b.quantityOnHand ?? b.availableQty ?? 0) || 0;
            const normalizedStatus: BatchStatus =
              b.status === 'Expired' ||
              b.status === 'Critical' ||
              b.status === 'Warning' ||
              b.status === 'Normal'
                ? b.status
                : computeBatchStatus(expIso, catalogProd?.nearExpiryThresholdDays);

            const existing = grouped.get(key);
            if (existing) {
              existing.qtyCurrent += qty;
            } else {
              grouped.set(key, {
                id: b.id || `${pid}-${key}`,
                productId: pid,
                batchCode: b.batchCode,
                expiryDateDisplay: isoToViDate(expIso),
                expiryDate: expIso,
                qtyCurrent: qty,
                unit: baseUnit,
                status: normalizedStatus,
              });
            }
          }

          fetchedOptions.push(...grouped.values());
          loadedBatchKeysRef.current.add(`${targetBranch}::${pid}`);
        }

        setProductBatches((prev) => {
          const untouched = prev.filter(
            (x) => !loadedSet.has(x.productId) || x.id.startsWith('new-batch-')
          );
          const fetchedKeys = new Set(
            fetchedOptions.map(
              (x) => `${x.productId}::${getBatchSelectionKey(x.batchCode, x.expiryDate)}`
            )
          );
          return [
            ...untouched.filter(
              (x) => !fetchedKeys.has(`${x.productId}::${getBatchSelectionKey(x.batchCode, x.expiryDate)}`)
            ),
            ...fetchedOptions,
          ];
        });
      } finally {
        setIsLoadingBatches(false);
      }
    },
    [branchId, catalogProducts, items]
  );

  const handleItemChange = (itemId: string, field: keyof GrnItemDetail, value: any) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const updated = { ...it, [field]: value };
        if (field === 'receivedQty') {
          const received = Number(value) || 0;
          const gross = received * updated.unitPrice;
          const safeDiscount = Math.min(gross, Math.max(0, Number(updated.discountAmount) || 0));
          updated.orderedQty = received;
          updated.receivedQty = received;
          updated.acceptedQty = received;
          updated.differenceQty = 0;
          updated.discountAmount = safeDiscount;
          updated.lineTotal = computeLineTotal(received, updated.unitPrice, safeDiscount);
        }
        if (field === 'unitPrice') {
          const nextPrice = Math.max(0, Number(value) || 0);
          const gross = (updated.receivedQty || 0) * nextPrice;
          const safeDiscount = Math.min(gross, Math.max(0, Number(updated.discountAmount) || 0));
          updated.unitPrice = nextPrice;
          updated.discountAmount = safeDiscount;
          updated.lineTotal = computeLineTotal(updated.receivedQty || 0, nextPrice, safeDiscount);
        }
        if (field === 'discountAmount') {
          const gross = (updated.receivedQty || 0) * (updated.unitPrice || 0);
          const nextDiscount = Math.min(gross, Math.max(0, Number(value) || 0));
          updated.discountAmount = nextDiscount;
          updated.lineTotal = computeLineTotal(updated.receivedQty || 0, updated.unitPrice || 0, nextDiscount);
        }
        if (field === 'manageBatch') {
          if (value) {
            if (!updated.batchCode?.trim()) {
              const lotIndex =
                prev.filter(
                  (x) =>
                    String(x.productId) === String(updated.productId) &&
                    !!x.manageBatch
                ).length + 1;
              updated.batchCode = generateBatchCode(updated.productCode, lotIndex);
            }
          } else {
            updated.batchCode = '';
            updated.expiryDate = '';
          }
        }
        return updated;
      })
    );
  };

  const handleAddProduct = (
    prod: GrnSelectableProduct,
    selectedUnit?: GrnProductUnitChoice
  ) => {
    const unitName = (selectedUnit?.unitName || prod.baseUnit || 'Cái').trim() || 'Cái';
    const unitId = selectedUnit?.unitId;
    const conversionRate = selectedUnit?.conversionRate ?? 1;
    const unitPrice = 0;

    let blockedByBatches = false;

    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) =>
          it.productId === prod.id &&
          it.unit.trim().toLowerCase() === unitName.toLowerCase()
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        const cur = next[existingIdx];
        if (cur.batches && cur.batches.length > 0) {
          blockedByBatches = true;
          return prev;
        }
        const nextQty = (cur.receivedQty || 0) + 1;
        next[existingIdx] = {
          ...cur,
          orderedQty: nextQty,
          receivedQty: nextQty,
          acceptedQty: nextQty,
          lineTotal: computeLineTotal(nextQty, cur.unitPrice, cur.discountAmount),
        };
        return next;
      }

      const isBatchTracked = Boolean(prod.hasBatches);
      const newRow: GrnItemDetail = {
        id: `grn-manual-${prod.id}-${unitName}-${Date.now()}`,
        productId: prod.id,
        unitId,
        conversionRate,
        productCode: prod.productCode || '',
        productName: prod.name || '',
        unit: unitName,
        orderedQty: 1,
        receivedQty: 1,
        acceptedQty: 1,
        differenceQty: 0,
        unitPrice,
        discountAmount: 0,
        lineTotal: unitPrice,
        hasBatches: isBatchTracked,
        sellRawByWeight: Boolean(prod.sellRawByWeight),
        manageBatch: isBatchTracked,
        batchCode: '',
        expiryDate: '',
      };
      return [...prev, newRow];
    });

    if (blockedByBatches) {
      showToast(
        `"${prod.name} (${unitName})" đã có lô hàng — vui lòng điều chỉnh số lượng trực tiếp trên từng lô.`,
        'info'
      );
    } else {
      showToast(`Đã thêm "${prod.name} (${unitName})" vào danh sách nhập hàng.`, 'success');
    }
  };

  const handleChangeItemUnit = (itemId: string, nextUnit: GrnProductUnitChoice) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const qty = it.receivedQty || 0;
        const nextGross = qty * it.unitPrice;
        const safeDiscount = Math.min(nextGross, Math.max(0, Number(it.discountAmount) || 0));
        return {
          ...it,
          unitId: nextUnit.unitId,
          conversionRate: nextUnit.conversionRate,
          unit: nextUnit.unitName,
          discountAmount: safeDiscount,
          lineTotal: computeLineTotal(qty, it.unitPrice, safeDiscount),
        };
      })
    );
  };

  const handleToggleBatch = (
    itemId: string,
    batch: { batchCode: string; expiryDate: string }
  ) => {
    let added = true;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const current =
          it.batches && it.batches.length > 0
            ? it.batches
            : it.manageBatch && it.batchCode?.trim()
              ? [
                {
                  id: `${it.id}-b0`,
                  batchCode: it.batchCode,
                  expiryDate: it.expiryDate || '',
                  acceptedQty: Math.max(1, it.receivedQty || 1),
                },
              ]
              : [];
        const targetKey = getBatchSelectionKey(batch.batchCode, batch.expiryDate);
        const exists = current.some(
          (b) => getBatchSelectionKey(b.batchCode, b.expiryDate) === targetKey
        );
        const nextBatches = exists
          ? current.filter(
            (b) => getBatchSelectionKey(b.batchCode, b.expiryDate) !== targetKey
          )
          : [
            ...current,
            {
              id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              batchCode: batch.batchCode,
              expiryDate: batch.expiryDate,
              acceptedQty: current.length === 0 ? Math.max(1, it.receivedQty || 1) : 1,
            },
          ];
        added = !exists;
        const first = nextBatches[0];
        const nextTotalQty = nextBatches.length > 0 ? sumBatchQty(nextBatches) : it.receivedQty;
        return {
          ...it,
          batches: nextBatches,
          hasBatches: Boolean(it.hasBatches),
          manageBatch: Boolean(it.hasBatches) || nextBatches.length > 0,
          batchCode: first?.batchCode || '',
          expiryDate: first?.expiryDate || '',
          orderedQty: nextTotalQty,
          receivedQty: nextTotalQty,
          acceptedQty: nextTotalQty,
          lineTotal: computeLineTotal(nextTotalQty, it.unitPrice, it.discountAmount),
        };
      })
    );
    showToast(
      added
        ? `Đã thêm lô ${batch.batchCode} cho sản phẩm.`
        : `Đã bỏ chọn lô ${batch.batchCode}.`,
      'success'
    );
  };

  const handleUpdateBatchQty = (
    itemId: string,
    batchCode: string,
    qty: number,
    expiryDate?: string
  ) => {
    const targetKey = getBatchSelectionKey(batchCode, expiryDate);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const catalogProd = catalogProducts.find((p) => p.id === it.productId);
        const allowDecimal = Boolean(it.sellRawByWeight ?? catalogProd?.sellRawByWeight);
        const safeQty = allowDecimal
          ? roundQty3(qty)
          : Math.max(0, Math.floor(Number(qty) || 0));
        const current =
          it.batches && it.batches.length > 0
            ? it.batches
            : it.manageBatch && it.batchCode?.trim()
              ? [
                {
                  id: `${it.id}-b0`,
                  batchCode: it.batchCode,
                  expiryDate: it.expiryDate || '',
                  acceptedQty: Math.max(0, it.receivedQty || 0),
                },
              ]
              : [];
        const nextBatches = current.map((b) =>
          getBatchSelectionKey(b.batchCode, b.expiryDate) === targetKey
            ? { ...b, acceptedQty: safeQty }
            : b
        );
        const totalQty = sumBatchQty(nextBatches);
        return {
          ...it,
          batches: nextBatches,
          orderedQty: totalQty,
          receivedQty: totalQty,
          acceptedQty: totalQty,
          lineTotal: computeLineTotal(totalQty, it.unitPrice, it.discountAmount),
        };
      })
    );
  };

  const handleRemoveBatch = (itemId: string, batchCode: string, expiryDate?: string) => {
    const targetKey = getBatchSelectionKey(batchCode, expiryDate);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const current =
          it.batches && it.batches.length > 0
            ? it.batches
            : it.manageBatch && it.batchCode?.trim()
              ? [
                {
                  id: `${it.id}-b0`,
                  batchCode: it.batchCode,
                  expiryDate: it.expiryDate || '',
                  acceptedQty: Math.max(1, it.receivedQty || 1),
                },
              ]
              : [];
        const nextBatches = current.filter(
          (b) => getBatchSelectionKey(b.batchCode, b.expiryDate) !== targetKey
        );
        const first = nextBatches[0];
        const nextTotalQty = nextBatches.length > 0 ? sumBatchQty(nextBatches) : it.receivedQty;
        return {
          ...it,
          batches: nextBatches,
          hasBatches: Boolean(it.hasBatches),
          manageBatch: Boolean(it.hasBatches) || nextBatches.length > 0,
          batchCode: first?.batchCode || '',
          expiryDate: first?.expiryDate || '',
          orderedQty: nextTotalQty,
          receivedQty: nextTotalQty,
          acceptedQty: nextTotalQty,
          lineTotal: computeLineTotal(nextTotalQty, it.unitPrice, it.discountAmount),
        };
      })
    );
  };

  const handleCreateBatchForProduct = (batch: {
    batchCode: string;
    expiryDate: string;
  }) => {
    if (!createBatchTarget) return;
    const { itemId, productId } = createBatchTarget;
    const targetItem = items.find((it) => it.id === itemId);
    const newOption: GrnBatchOption = {
      id: `new-batch-${Date.now()}`,
      productId,
      batchCode: batch.batchCode,
      expiryDateDisplay: isoToViDate(batch.expiryDate),
      expiryDate: batch.expiryDate,
      qtyCurrent: 0,
      unit: targetItem?.unit || 'Cái',
      status: computeBatchStatus(
        batch.expiryDate,
        catalogProducts.find((p) => p.id === productId)?.nearExpiryThresholdDays
      ),
    };
    setProductBatches((prev) => [newOption, ...prev]);
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const current =
          it.batches && it.batches.length > 0
            ? it.batches
            : it.manageBatch && it.batchCode?.trim()
              ? [
                {
                  id: `${it.id}-b0`,
                  batchCode: it.batchCode,
                  expiryDate: it.expiryDate || '',
                  acceptedQty: Math.max(1, it.receivedQty || 1),
                },
              ]
              : [];
        const nextBatches = [
          ...current,
          {
            id: `b-${Date.now()}`,
            batchCode: batch.batchCode,
            expiryDate: batch.expiryDate,
            acceptedQty: current.length === 0 ? Math.max(1, it.receivedQty || 1) : 1,
          },
        ];
        const first = nextBatches[0];
        const totalQty = sumBatchQty(nextBatches);
        return {
          ...it,
          batches: nextBatches,
          hasBatches: true,
          manageBatch: true,
          batchCode: first.batchCode,
          expiryDate: first.expiryDate,
          orderedQty: totalQty,
          receivedQty: totalQty,
          acceptedQty: totalQty,
          lineTotal: computeLineTotal(totalQty, it.unitPrice, it.discountAmount),
        };
      })
    );
    setCreateBatchTarget(null);
    showToast(`Đã tạo và thêm lô mới ${batch.batchCode}.`, 'success');
  };

  const handleRemoveRow = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleCreateSupplier = (created: SupplierSummary) => {
    const opt: GrnSupplierOption = {
      id: created.id,
      branchId: created.branchId,
      code: created.code,
      name: created.name,
      phone: created.phone,
    };
    setSuppliers((prev) => [opt, ...prev.filter((s) => s.id !== opt.id)]);
    setSupplierId(opt.id);
    setSupplierName(opt.name);
    setIsCreateSupplierOpen(false);
    showToast(`Đã thêm và chọn nhà cung cấp "${opt.name}".`, 'success');
  };

  const handleCreateCategory = async (name: string) => {
    const created = await categoryApi.createCategory({ name });
    setCategories((prev) => [
      ...prev,
      {
        id: created.id,
        code: created.code || '',
        name: created.name,
        description: created.description || undefined,
        productCount: created.productCount ?? 0,
      },
    ]);
    setIsCategoryModalOpen(false);
    showToast(`Đã tạo nhóm hàng "${created.name}".`, 'success');
  };

  const handleCreateMasterProduct = async (
    data: Partial<ProductItem>,
    saveAndAddNew?: boolean
  ) => {
    const created = await productApi.createProduct({
      name: data.productName!,
      categoryId: data.categoryId!,
      sellingPrice: data.sellingPrice || 0,
      productCode: data.productCode?.trim() || undefined,
      barcode: data.barcode?.trim() || undefined,
      baseUnit: data.baseUnit?.trim() || 'Cái',
      costPrice: data.costPrice,
      vatRate: data.vatRate ?? 0,
      imageUrl: data.imageUrl,
      imageUrls: data.imageUrls || (data.imageUrl ? [data.imageUrl] : []),
      description: data.description,
      internalNote: data.internalNote,
      isFavorite: data.isFavorite ?? false,
      status: data.status || 'Active',
      hasBatches: data.hasBatches ?? false,
      nearExpiryThresholdDays: data.nearExpiryThresholdDays ?? null,
      eligibleForVatReduction: data.eligibleForVatReduction ?? false,
      taxCategory: data.taxCategory ?? 'STANDARD_1PCT',
      sellRawByWeight: data.sellRawByWeight ?? true,
      isBaseUnitPurchaseUnit: data.isBaseUnitPurchaseUnit ?? true,
    });

    for (const unit of data.uomConversions || []) {
      await productApi.createProductUnit(created.id, {
        unitName: unit.unitName,
        conversionRate: unit.conversionRate,
        price: unit.price,
        barcode: unit.barcode || undefined,
        isPurchaseUnit: Boolean(unit.isPurchaseUnit),
      });
    }

    const createdSelectable: GrnSelectableProduct = {
      id: created.id,
      productCode: created.productCode,
      name: created.name,
      barcode: created.barcode,
      baseUnit: created.baseUnit,
      costPrice: created.costPrice,
      sellingPrice: created.sellingPrice,
      hasBatches: Boolean(created.hasBatches ?? data.hasBatches),
      nearExpiryThresholdDays: created.nearExpiryThresholdDays ?? data.nearExpiryThresholdDays ?? null,
      sellRawByWeight: Boolean(created.sellRawByWeight ?? data.sellRawByWeight),
      unitPrices: (data.uomConversions || []).map((u) => ({
        id: u.id,
        unitName: u.unitName,
        conversionRate: u.conversionRate,
        price: u.price,
        barcode: u.barcode,
        isBaseUnit: false,
      })),
    };
    setCatalogProducts((prev) => [createdSelectable, ...prev.filter((p) => p.id !== created.id)]);
    handleAddProduct(createdSelectable);

    if (!saveAndAddNew) {
      setIsCreateProductOpen(false);
    }
  };

  const subTotal = items.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0);
  const effectiveDiscount = Math.min(subTotal, Math.max(0, discountAmount));
  const grandTotal = Math.max(0, subTotal - effectiveDiscount);
  const effectivePaidAmount = Math.min(grandTotal, Math.max(0, paidAmount));

  const validateForm = (isDraft: boolean): boolean => {
    if (!branchId) {
      showToast('Vui lòng chọn chi nhánh nhận hàng!', 'error');
      return false;
    }
    if (!supplierId) {
      showToast('Vui lòng chọn nhà cung cấp!', 'error');
      return false;
    }
    if (items.length === 0) {
      showToast('Danh sách hàng nhập không được để trống!', 'error');
      return false;
    }

    const todayVn = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

    for (const it of items) {
      const qty = Number(it.receivedQty) || 0;
      if (qty <= 0) {
        showToast(`${it.productCode || it.productName}: số lượng nhập phải lớn hơn 0.`, 'error');
        return false;
      }
      const catalogProd = catalogProducts.find((p) => p.id === it.productId);
      const allowDecimal = Boolean(it.sellRawByWeight ?? catalogProd?.sellRawByWeight);
      if (!allowDecimal && !Number.isInteger(qty)) {
        showToast(
          `${it.productCode || it.productName}: sản phẩm không cho phép nhập số lượng thập phân (${qty}).`,
          'error'
        );
        return false;
      }
      const batchTracked = Boolean(it.hasBatches ?? catalogProd?.hasBatches);
      if (!batchTracked) continue;

      const hasBatchList = Boolean(it.batches && it.batches.length > 0);
      if (hasBatchList) {
        const zeroLot = it.batches!.find((b) => (Number(b.acceptedQty) || 0) <= 0);
        if (zeroLot) {
          showToast(
            `${it.productCode}: số lượng của lô ${zeroLot.batchCode || ''} phải lớn hơn 0.`,
            'error'
          );
          return false;
        }
        if (!allowDecimal) {
          const decLot = it.batches!.find((b) => !Number.isInteger(Number(b.acceptedQty) || 0));
          if (decLot) {
            showToast(
              `${it.productCode}: lô ${decLot.batchCode || ''} không cho phép nhập số lượng thập phân.`,
              'error'
            );
            return false;
          }
        }
      }
      if (hasBatchList) {
        const pastLot = it.batches!.find(
          (b) => b.expiryDate?.trim() && toDateInput(b.expiryDate) < todayVn
        );
        if (pastLot) {
          showToast(
            `${it.productCode}: lô ${pastLot.batchCode || ''} có hạn sử dụng ở trong quá khứ (${isoToViDate(pastLot.expiryDate)}).`,
            'error'
          );
          return false;
        }
      } else if (it.expiryDate?.trim() && toDateInput(it.expiryDate) < todayVn) {
        showToast(
          `${it.productCode}: hạn sử dụng không được nằm trong quá khứ (${isoToViDate(it.expiryDate)}).`,
          'error'
        );
        return false;
      }

      if (!isDraft) {
        if (hasBatchList) {
          const invalidLot = it.batches!.find((b) => !b.batchCode?.trim() || !b.expiryDate?.trim());
          if (invalidLot) {
            showToast(`${it.productCode}: mỗi lô phải có mã lô và hạn sử dụng.`, 'error');
            return false;
          }
        } else if (!it.batchCode?.trim() || !it.expiryDate?.trim()) {
          showToast(
            `${it.productCode} (${it.productName}): sản phẩm quản lý theo lô — vui lòng bấm "+ Thêm lô" để nhập mã lô và hạn sử dụng.`,
            'error'
          );
          return false;
        }
      }
    }

    if (
      !isDraft &&
      effectivePaidAmount > 0 &&
      paymentMethod === 'BANK_TRANSFER' &&
      role !== 'employee'
    ) {
      if (isLoadingBankAccounts) {
        showToast('Đang tải danh sách tài khoản ngân hàng, vui lòng đợi giây lát.', 'error');
        return false;
      }
      if (!cashbookAccountId) {
        showToast('Vui lòng chọn tài khoản ngân hàng chi tiền cho phiếu nhập.', 'error');
        return false;
      }
    }

    return true;
  };

  const buildCreateCommand = (isDraft: boolean) => {
    // Tách phẳng mỗi lô hàng thành 1 dòng GoodsReceiptDetail để map 1-1 với BranchStockId
    const flattenedLines = items.flatMap((it) => {
      const lineDiscount = Math.max(0, Number(it.discountAmount) || 0);
      const batchTracked = Boolean(
        it.hasBatches ?? catalogProducts.find((p) => p.id === it.productId)?.hasBatches
      );
      const validBatches = batchTracked
        ? (it.batches ?? []).filter((b) => (Number(b.acceptedQty) || 0) > 0)
        : [];

      if (validBatches.length > 0) {
        const totalBatchQty = validBatches.reduce((sum, b) => sum + (Number(b.acceptedQty) || 0), 0);
        let allocatedDiscount = 0;

        return validBatches.map((b, idx) => {
          const batchQty = Number(b.acceptedQty) || 0;
          const isLast = idx === validBatches.length - 1;
          const shareDiscount =
            lineDiscount > 0 && totalBatchQty > 0
              ? isLast
                ? Math.max(0, lineDiscount - allocatedDiscount)
                : Math.round((lineDiscount * batchQty) / totalBatchQty)
              : 0;
          allocatedDiscount += shareDiscount;

          return {
            productId: it.productId,
            unitId: it.unitId || null,
            receivedQty: batchQty,
            unitPrice: Number(it.unitPrice) || 0,
            discountAmount: shareDiscount,
            batchCode: b.batchCode?.trim() || null,
            expiryDate: b.expiryDate ? new Date(b.expiryDate).toISOString() : null,
            note: it.note?.trim() || null,
          };
        });
      }

      return [
        {
          productId: it.productId,
          unitId: it.unitId || null,
          receivedQty: Number(it.receivedQty) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          discountAmount: lineDiscount,
          batchCode: batchTracked ? it.batchCode?.trim() || null : null,
          expiryDate: batchTracked && it.expiryDate ? new Date(it.expiryDate).toISOString() : null,
          note: it.note?.trim() || null,
        },
      ];
    });

    const resolvedCashbookAccountId =
      effectivePaidAmount > 0 &&
      paymentMethod === 'BANK_TRANSFER' &&
      role !== 'employee' &&
      cashbookAccountId
        ? cashbookAccountId
        : null;

    return {
      branchId,
      supplierId,
      invoiceNo: invoiceNo.trim() || null,
      discountAmount: effectiveDiscount,
      paidAmount: effectivePaidAmount,
      paymentMethod: effectivePaidAmount > 0 ? paymentMethod : null,
      cashbookAccountId: resolvedCashbookAccountId,
      note: notes.trim() || null,
      isDraft,
      lines: flattenedLines,
    };
  };

  const submitReceipt = async (autoComplete: boolean) => {
    const isDraft = !autoComplete;
    if (!validateForm(isDraft)) return;
    setIsSaving(true);
    try {
      let saved: BackendGoodsReceiptDto;

      if (!isCreateMode && id && receiptStatus === 'DRAFT') {
        const draftPayload = { ...buildCreateCommand(true), rowVersion };
        saved = await goodsReceiptApi.updateDraftGoodsReceipt(id, draftPayload);
        if (autoComplete) {
          saved = await goodsReceiptApi.completeGoodsReceipt(saved.id, {
            rowVersion: saved.rowVersion,
            paidAmount: effectivePaidAmount,
            paymentMethod: effectivePaidAmount > 0 ? paymentMethod : null,
            cashbookAccountId:
              effectivePaidAmount > 0 &&
              paymentMethod === 'BANK_TRANSFER' &&
              role !== 'employee' &&
              cashbookAccountId
                ? cashbookAccountId
                : null,
            note: notes.trim() || undefined,
          });
        }
      } else {
        saved = await goodsReceiptApi.createGoodsReceipt(buildCreateCommand(isDraft));
      }

      showToast(
        autoComplete
          ? `Hoàn tất nhập kho ${saved.code}. Tồn kho đã được cập nhật.`
          : `Đã lưu nháp phiếu ${saved.code}.`,
        'success'
      );
      setTimeout(() => {
        navigate(listPath);
      }, 950);
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'Lưu phiếu nhập kho thất bại.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraft = () => {
    void submitReceipt(false);
  };

    const handleComplete = () => {
      void submitReceipt(true);
    };

    if (isLoading) {
      return (
        <div style={{ padding: 48, display: 'flex', justifyContent: 'center', gap: 8, color: '#64748b' }}>
          <Loader2 size={18} className="animate-spin" />
          Đang tải phiếu nhập kho...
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
            title="Quay lại danh sách phiếu nhập kho"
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
              <PackageCheck size={20} color="#0d9488" />
              <span>
                {isConfirmMode
                  ? `Xác nhận nhập hàng — ${grnNo}`
                  : isEditMode
                    ? `Sửa phiếu nhập hàng ${grnNo}`
                    : isCreateMode
                      ? 'Lập phiếu nhập hàng'
                      : `Chi tiết phiếu nhập hàng ${grnNo}`}
              </span>
              {isSaving && <Loader2 size={16} className="animate-spin" color="#0d9488" />}
            </h1>
          </div>
        </div>

        {/* Bố cục 2 cột tỷ lệ 2/3 Trái (Danh sách mặt hàng) — 1/3 Phải (Thông tin phiếu nhập, ghi chú & hành động) */}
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
          {/* Cột trái (2/3): Danh sách mặt hàng kiểm đếm thực tế */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <GrnProductEntryTable
              items={items}
              catalogProducts={catalogProducts}
              productBatches={productBatches}
              isLoadingBatches={isLoadingBatches}
              readOnly={isReadOnly}
              onItemChange={handleItemChange}
              onChangeItemUnit={handleChangeItemUnit}
              onToggleBatch={handleToggleBatch}
              onUpdateBatchQty={handleUpdateBatchQty}
              onRemoveBatch={handleRemoveBatch}
              onOpenBatchPanel={(productId) => {
                void loadExistingBatchesLazy(productId);
              }}
              onOpenCreateBatchModal={setCreateBatchTarget}
              onRemoveRow={handleRemoveRow}
              onSelectCatalogProduct={handleAddProduct}
              onCreateNewProduct={isStaff ? undefined : () => setIsCreateProductOpen(true)}
            />
          </div>

          {/* Cột phải (1/3): Thông tin nhập hàng, cảnh báo thuế, ghi chú & nút hành động */}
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
            <GrnFormHeaderCard
              grnNo={grnNo}
              branchId={branchId}
              branches={branches}
              suppliers={suppliers.filter(supplier => !supplier.branchId || supplier.branchId === branchId)}
              supplierId={supplierId}
              supplierName={supplierName}
              receiptTime={receiptTime}
              invoiceNo={invoiceNo}
              subTotal={subTotal}
              discountAmount={effectiveDiscount}
              grandTotal={grandTotal}
              paidAmount={effectivePaidAmount}
              paymentMethod={paymentMethod}
              bankAccounts={bankAccounts}
              cashbookAccountId={cashbookAccountId}
              isLoadingBankAccounts={isLoadingBankAccounts}
              bankAccountLoadError={bankAccountLoadError}
              role={role}
              employeeBranchId={employeeBranchId}
              readOnly={isReadOnly || !isCreateMode}
              onBranchChange={(nextBranchId) => {
                setBranchId(nextBranchId);
                setCashbookAccountId('');
                loadedBatchKeysRef.current.clear();
                setProductBatches([]);
                const selectedSupplier = suppliers.find(supplier => supplier.id === supplierId);
                if (selectedSupplier?.branchId && selectedSupplier.branchId !== nextBranchId) {
                  setSupplierId('');
                  setSupplierName('');
                }
              }}
              onSupplierSelect={(sup) => {
                setSupplierId(sup.id);
                setSupplierName(sup.name);
              }}
              onOpenCreateSupplier={isStaff ? undefined : () => setIsCreateSupplierOpen(true)}
              onReceiptTimeChange={setReceiptTime}
              onInvoiceNoChange={setInvoiceNo}
              onDiscountAmountChange={setDiscountAmount}
              onPaidAmountChange={setPaidAmount}
              onPaymentMethodChange={setPaymentMethod}
              onCashbookAccountChange={setCashbookAccountId}
              onRetryLoadBankAccounts={() => {
                void loadBankAccountsForBranch(branchId);
              }}
            />

            <GrnFormFooter
              notes={notes}
              totalAmount={grandTotal}
              totalItemsCount={items.length}
              readOnly={isReadOnly}
              isSaving={isSaving}
              onNotesChange={setNotes}
              onCancel={() => navigate(listPath)}
              onSaveDraft={handleSaveDraft}
              onComplete={handleComplete}
            />
          </aside>
        </div>

        <CreateSupplierModal
          initialBranchId={branchId}
          isOpen={isCreateSupplierOpen}
          onClose={() => setIsCreateSupplierOpen(false)}
          onSaved={handleCreateSupplier}
        />

        <ProductFormModal
          isOpen={isCreateProductOpen}
          productToEdit={null}
          categories={categories}
          onClose={() => setIsCreateProductOpen(false)}
          onSave={handleCreateMasterProduct}
          onOpenCreateCategoryModal={() => setIsCategoryModalOpen(true)}
          userRole={role === 'employee' ? 'Cashier' : 'StoreOwner'}
        />

        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          onSave={handleCreateCategory}
        />

        <GrnCreateBatchModal
          isOpen={Boolean(createBatchTarget)}
          productCode={createBatchTarget?.productCode || ''}
          productName={createBatchTarget?.productName || ''}
          existingCount={
            createBatchTarget
              ? productBatches.filter((b) => b.productId === createBatchTarget.productId).length
              : 0
          }
          minExpiryDate={toDateInput(receiptTime)}
          onClose={() => setCreateBatchTarget(null)}
          onSubmit={handleCreateBatchForProduct}
        />
      </div>
    );
  };

  export default GoodsReceiptFormPage;
