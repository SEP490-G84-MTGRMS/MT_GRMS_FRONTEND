import { useEffect, useMemo, useRef, useState } from 'react';
import type { FC } from 'react';
import { AlertTriangle, Search, Trash2, X } from 'lucide-react';
import type { InvoiceDTO, InvoiceItemDTO, InvoiceStockAllocation } from '../../types/inventory.types';
import type { PosBankAccountOption, Product } from '../../types/pos.types';
import { PosProductSearchInput } from '../PosProductSearchInput';
import { extractPosApiError, posOrderApi, resolveItemConversionRate } from '../../api/posOrderApi';
import { generateUuidV7 } from '../../../../utils/uuid';
import { buildVietQrUrl, formatPosBankOptionLabel, resolveBankDisplayName } from '../../../../utils/vietQrHelper';
import './return-exchange-modal.css';

export interface ReturnExchangeSavedResult {
  invoiceId: string;
  returnOrderCode?: string;
}

interface ReturnExchangeModalProps {
  isOpen: boolean;
  invoice: InvoiceDTO | null;
  availableProducts: Product[];
  currentDrawerCash?: number;
  isStoreOwner?: boolean;
  cashFundSource?: 'SHIFT' | 'SAFE';
  refundSourceLabel?: string;
  onClose: () => void;
  onSaved: (result: ReturnExchangeSavedResult) => void;
}

interface ExchangeNewItem {
  product: Product;
  quantity: number;
  selectedUnitName: string;
  unitPrice: number;
  unitId?: string;
}

const RETURN_REASON_OPTIONS = [
  { value: 'DEFECTIVE', label: 'Lỗi do nhà sản xuất' },
  { value: 'WRONG_ITEM', label: 'Khách / Thu ngân chọn nhầm sản phẩm hoặc đơn vị tính' },
  { value: 'CHANGE_MIND', label: 'Khách đổi ý (chỉ áp dụng Đổi sang sản phẩm khác)' },
  { value: 'EXPIRED_NEAR_DATE', label: 'Sản phẩm cận hạn hoặc quá hạn sử dụng trên kệ' },
  { value: 'OTHER', label: 'Lý do khác (bắt buộc nhập ghi chú chi tiết bên dưới)' },
];

const TECHNICAL_UUID_PATTERN = /^[0-9a-f]{32}$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tạo khóa định danh ổn định cho từng dòng hàng trên hóa đơn gốc (phân biệt hàng mua và hàng tặng). */
const getInvoiceLineKey = (item: InvoiceItemDTO, idx: number): string =>
  item.itemId || `${item.productId}_${item.isGift ? 'gift' : 'paid'}_${idx}`;

/** Làm tròn số lượng tối đa 3 chữ số thập phân (chuẩn kho) và kẹp trong khoảng [0, maxQty]. */
const roundQty3 = (val: number): number => Math.round(val * 1000) / 1000;
const clampReturnQty = (val: number, maxQty: number): number => {
  if (!Number.isFinite(val)) return 0;
  return roundQty3(Math.max(0, Math.min(roundQty3(maxQty), val)));
};

/** Định dạng hạn sử dụng lô hàng từ ISO YYYY-MM-DD sang dd/MM/yyyy. */
const formatLotExpiryDate = (rawIso?: string): string =>
  rawIso ? rawIso.slice(0, 10).split('-').reverse().join('/') || 'Không có' : 'Không có';

/** Chuẩn hóa nhãn hiển thị lô hàng: ẩn chuỗi UUID kỹ thuật ở sản phẩm không quản lý lô/HSD. */
const formatReturnLotLabel = (batchCode?: string | null, branchStockId?: string | null, rawExpiry?: string): string => {
  const trimmedCode = (batchCode || '').trim();
  if (trimmedCode) {
    return !TECHNICAL_UUID_PATTERN.test(trimmedCode) || Boolean(rawExpiry) ? trimmedCode : 'Không quản lý lô';
  }
  const trimmedId = (branchStockId || '').trim();
  if (trimmedId && !TECHNICAL_UUID_PATTERN.test(trimmedId)) {
    return trimmedId;
  }
  return 'Không quản lý lô';
};

/** Lấy danh sách đơn vị tính hợp lệ của sản phẩm đổi mới (không bịa ĐVT giả). */
const getEffectiveUnitPrices = (product: Product) => {
  if (product.unitPrices && product.unitPrices.length > 0) return product.unitPrices;
  const baseName = product.baseUnit || 'Cái';
  return [{ unitId: `${product.id}-base`, unitName: baseName, conversionRate: 1, price: product.basePrice, isBaseUnit: true }];
};

/** Modal Đổi / Trả hàng: chọn hàng trả theo lô đã bán, chọn hàng đổi mới và xác nhận bù trừ. */
export const ReturnExchangeModal: FC<ReturnExchangeModalProps> = ({
  isOpen,
  invoice,
  availableProducts,
  currentDrawerCash,
  isStoreOwner = false,
  cashFundSource,
  refundSourceLabel,
  onClose,
  onSaved,
}) => {
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [returnLotQtys, setReturnLotQtys] = useState<Record<string, number>>({});
  const [returnConditions, setReturnConditions] = useState<Record<string, 'Restock' | 'Damaged'>>({});
  const [returnSearchQuery, setReturnSearchQuery] = useState('');
  const [showOnlySelectedReturns, setShowOnlySelectedReturns] = useState(false);
  const [lotExpiryDates, setLotExpiryDates] = useState<Record<string, string>>({});
  const [newItems, setNewItems] = useState<ExchangeNewItem[]>([]);
  const [settlementMethod, setSettlementMethod] = useState('CASH');
  const [bankAccounts, setBankAccounts] = useState<PosBankAccountOption[]>([]);
  const [isLoadingBankAccounts, setIsLoadingBankAccounts] = useState(false);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState('');
  const [returnReason, setReturnReason] = useState('DEFECTIVE');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isQrZoomed, setIsQrZoomed] = useState(false);
  const isSubmittingRef = useRef(false);

  // Reset form & idempotency key khi mở modal với hóa đơn khác
  useEffect(() => {
    if (!isOpen || !invoice) return;
    isSubmittingRef.current = false;
    idempotencyRef.current = null;
    setReturnQtys({});
    setReturnLotQtys({});
    setReturnConditions({});
    setReturnSearchQuery('');
    setShowOnlySelectedReturns(false);
    setNewItems([]);
    setSettlementMethod('CASH');
    setSelectedBankAccountId('');
    setReturnReason('DEFECTIVE');
    setNote('');
    setFormError(null);
    setIsSubmitting(false);
    setIsQrZoomed(false);
  }, [isOpen, invoice]);

  // Nạp hạn sử dụng các lô đã bán thuộc hóa đơn gốc để chặn Restock lô hết hạn
  useEffect(() => {
    setLotExpiryDates({});
    if (!isOpen || !invoice?.branchId) return;
    const soldLotIds = new Set((invoice.items || []).flatMap((item) => (item.stockAllocations || []).map((a) => a.branchStockId)));
    const soldProductIds = new Set((invoice.items || []).map((item) => item.productId).filter(Boolean));
    if (soldLotIds.size === 0) return;

    const controller = new AbortController();
    posOrderApi
      .getBranchBatchExpiryMap(invoice.branchId, soldLotIds, soldProductIds, controller.signal)
      .then((expiryMap) => { if (!controller.signal.aborted) setLotExpiryDates(expiryMap); })
      .catch(() => { if (!controller.signal.aborted) setLotExpiryDates({}); });
    return () => controller.abort();
  }, [isOpen, invoice]);

  // Nạp danh sách TK ngân hàng đang hoạt động (chi nhánh hóa đơn + toàn cửa hàng) để nhận chuyển khoản chênh lệch
  useEffect(() => {
    setBankAccounts([]);
    setSelectedBankAccountId('');
    if (!isOpen || !invoice?.branchId) return;

    const controller = new AbortController();
    setIsLoadingBankAccounts(true);
    posOrderApi
      .getPosBankAccounts(invoice.branchId, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        const safeList = list || [];
        setBankAccounts(safeList);
        if (safeList.length > 0) setSelectedBankAccountId(safeList[0].id);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBankAccounts([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingBankAccounts(false);
      });
    return () => controller.abort();
  }, [isOpen, invoice?.branchId]);

  const indexedReturnItems = useMemo(
    () => (invoice?.items || []).map((item, idx) => ({ item, idx, lineKey: getInvoiceLineKey(item, idx) })),
    [invoice?.items]
  );

  const selectedReturnCount = useMemo(
    () => indexedReturnItems.filter(({ lineKey }) => (returnQtys[lineKey] || 0) > 0).length,
    [indexedReturnItems, returnQtys]
  );

  const visibleReturnItems = useMemo(() => {
    const q = returnSearchQuery.trim().toLowerCase();
    return indexedReturnItems.filter(({ item, lineKey }) => {
      if (showOnlySelectedReturns && (returnQtys[lineKey] || 0) <= 0) return false;
      if (!q) return true;
      const allocText = (item.stockAllocations || []).map((a) => `${a.batchCode || ''} ${a.branchStockId || ''}`).join(' ');
      return `${item.productName || ''} ${item.sku || ''} ${item.unitName || ''} ${item.batchId || ''} ${allocText}`.toLowerCase().includes(q);
    });
  }, [indexedReturnItems, returnSearchQuery, showOnlySelectedReturns, returnQtys]);

  if (!isOpen || !invoice) return null;

  // Bù trừ đổi/trả: hàng quà tặng hoàn 0đ; netAmount = tổng hàng mới - tổng hàng trả (> 0 thu thêm, < 0 hoàn tiền/trừ nợ).
  // Với đơn có ghi nợ (CREDIT/DEBT/MIXED): trừ tối đa phần nợ gốc của đơn trước, phần dư vượt nợ hoàn bằng tiền mặt từ két.
  const getLineRefund = (item: InvoiceItemDTO, lineKey: string): number => {
    const price = item.isGift ? 0 : (item.actualPrice ?? item.unitPrice);
    const allocations = item.stockAllocations || [];
    if (allocations.length === 0) return (returnQtys[lineKey] || 0) * price;
    const rate = resolveItemConversionRate(allocations, item.quantity, item.conversionRate);
    const baseQty = allocations.reduce((sum, allocation) => {
      const qty = returnLotQtys[`${lineKey}:${allocation.branchStockId}`] || 0;
      const remainingBase = allocation.quantityBase - allocation.returnedBase;
      return sum + (qty > 0 && qty === roundQty3(remainingBase / rate) ? remainingBase : qty * rate);
    }, 0);
    return baseQty * price / rate;
  };
  const totalReturnAmount = indexedReturnItems.reduce(
    (sum, { item, lineKey }) => sum + getLineRefund(item, lineKey), 0
  );
  const totalNewAmount = newItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const netAmount = totalNewAmount - totalReturnAmount;
  const refundAmount = Math.max(0, -netAmount);
  // Công thức bù trừ khi trả hàng cho đơn ghi nợ / kết hợp:
  // ưu tiên trừ trực tiếp vào phần công nợ chưa trả (orderDebtCap), chỉ phần hoàn vượt nợ (cashRefundOverflow) mới chi tiền mặt từ Két sắt/Két ca.
  const isCreditReturn =
    invoice.paymentMethod === 'CREDIT' ||
    invoice.paymentMethod === 'DEBT' ||
    (invoice.debtAmount || 0) > 0;
  let orderDebtCap = 0;
  if ((invoice.debtAmount || 0) > 0) {
    orderDebtCap = Math.max(0, invoice.debtAmount || 0);
  } else if (isCreditReturn && !(invoice.finalPaidAmount > 0)) {
    orderDebtCap = refundAmount;
  }
  const plannedDebtOffset = isCreditReturn ? Math.min(refundAmount, orderDebtCap) : 0;
  const cashRefundOverflow = Math.max(0, refundAmount - plannedDebtOffset);
  const isSafeFundSource = (cashFundSource ?? (isStoreOwner ? 'SAFE' : 'SHIFT')) === 'SAFE';
  const fundBalanceLabel = isSafeFundSource ? 'Số dư két sắt:' : 'Số dư két ca:';
  const isDrawerCashInsufficient =
    cashRefundOverflow > 0 && currentDrawerCash !== undefined && cashRefundOverflow > currentDrawerCash;
  const isVietQrExtraSelected = netAmount > 0 && settlementMethod === 'VIETQR';
  const effectiveSelectedBank =
    bankAccounts.find((b) => b.id === selectedBankAccountId) ?? bankAccounts[0] ?? null;
  const isBankMissingForVietQr =
    isVietQrExtraSelected && Boolean(invoice.branchId) && !isLoadingBankAccounts && !effectiveSelectedBank;

  let confirmButtonTitle: string | undefined;
  if (isDrawerCashInsufficient) {
    confirmButtonTitle = isSafeFundSource
      ? 'Tiền trong két sắt chi nhánh không đủ để hoàn tiền'
      : 'Tiền két quầy không đủ để hoàn tiền';
  } else if (isBankMissingForVietQr) {
    confirmButtonTitle = 'Chưa có tài khoản ngân hàng nhận VietQR';
  }
  const exchangeQrTransferContent = `DOI TRA ${invoice.invoiceId}`;
  const exchangeQrUrl =
    isVietQrExtraSelected && effectiveSelectedBank
      ? buildVietQrUrl({
        bankCode: effectiveSelectedBank.bankCode,
        accountNumber: effectiveSelectedBank.accountNumber,
        accountHolderName: effectiveSelectedBank.accountHolderName,
        amount: Math.round(netAmount),
        description: exchangeQrTransferContent,
      })
      : null;
  const showQrZoom = isQrZoomed && isVietQrExtraSelected && Boolean(exchangeQrUrl && effectiveSelectedBank);
  const hasAnySelection = Object.values(returnQtys).some((q) => q > 0) || newItems.length > 0;
  const isConfirmDisabled = isSubmitting || !hasAnySelection || isDrawerCashInsufficient || isBankMissingForVietQr;
  const showReturnFilterBar = indexedReturnItems.length > 3 || Boolean(returnSearchQuery) || selectedReturnCount > 0;

  /** Đóng modal an toàn (chặn đóng khi đang gửi yêu cầu Đổi/Trả lên server). */
  const handleSafeClose = () => { if (!isSubmitting) onClose(); };

  /** Cập nhật số lượng trả cho dòng hàng đơn lô hoặc không phân bổ lô (hỗ trợ số thập phân chuẩn 3 chữ số). */
  const handleReturnQtyChange = (lineKey: string, maxQty: number, val: number, item: InvoiceItemDTO) => {
    setFormError(null);
    const validQty = clampReturnQty(val, maxQty);
    setReturnQtys((prev) => ({ ...prev, [lineKey]: validQty }));

    const allocations = item.stockAllocations || [];
    if (allocations.length === 1) {
      setReturnLotQtys((prev) => ({ ...prev, [`${lineKey}:${allocations[0].branchStockId}`]: validQty }));
    } else if (allocations.length > 1) {
      const rate = resolveItemConversionRate(allocations, item.quantity, item.conversionRate);
      let remaining = validQty;
      const nextLotQtys: Record<string, number> = {};
      for (const a of allocations) {
        const allocQty = clampReturnQty(remaining, (a.quantityBase - a.returnedBase) / rate);
        nextLotQtys[`${lineKey}:${a.branchStockId}`] = allocQty;
        remaining = roundQty3(Math.max(0, remaining - allocQty));
      }
      setReturnLotQtys((prev) => ({ ...prev, ...nextLotQtys }));
    }

    if (validQty > 0 && !returnConditions[lineKey]) {
      setReturnConditions((prev) => ({ ...prev, [lineKey]: 'Restock' }));
    }
  };

  /** Cập nhật số lượng trả trên từng lô khi dòng hàng xuất từ nhiều lô FEFO. */
  const handleReturnLotQtyChange = (
    lineKey: string,
    branchStockId: string,
    maxQty: number,
    value: number,
    allocations: InvoiceStockAllocation[]
  ) => {
    setFormError(null);
    const validQty = clampReturnQty(value, maxQty);
    const nextLotQtys = { ...returnLotQtys, [`${lineKey}:${branchStockId}`]: validQty };
    const totalLineQty = roundQty3(
      allocations.reduce((sum, a) => sum + (nextLotQtys[`${lineKey}:${a.branchStockId}`] || 0), 0)
    );

    setReturnLotQtys(nextLotQtys);
    setReturnQtys((prev) => ({ ...prev, [lineKey]: totalLineQty }));
    if (validQty > 0 && !returnConditions[lineKey]) {
      setReturnConditions((prev) => ({ ...prev, [lineKey]: 'Restock' }));
    }
  };

  /** Thêm sản phẩm đổi mới hoặc tăng số lượng nếu đã có cùng ĐVT. */
  const handleSelectNewProduct = (prod: Product) => {
    setFormError(null);
    const units = getEffectiveUnitPrices(prod);
    const chosenUnit = units.find((u) => u.isBaseUnit) || units[0];
    const unitName = chosenUnit?.unitName || prod.baseUnit || 'Cái';
    const unitPrice = chosenUnit?.price ?? prod.basePrice;

    setNewItems((prev) => {
      const exists = prev.some((i) => i.product.id === prod.id && i.selectedUnitName === unitName);
      if (exists) {
        return prev.map((i) => i.product.id === prod.id && i.selectedUnitName === unitName ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { product: { ...prod, unitPrices: units }, quantity: 1, selectedUnitName: unitName, unitPrice, unitId: chosenUnit?.unitId }];
    });
  };

  /** Xóa một dòng sản phẩm khỏi danh sách hàng khách đổi mới. */
  const handleRemoveNewItem = (productId: string, unitName: string) => {
    setFormError(null);
    setNewItems((prev) => prev.filter((i) => !(i.product.id === productId && i.selectedUnitName === unitName)));
  };

  /** Cập nhật số lượng sản phẩm đổi mới (xóa dòng nếu số lượng <= 0). */
  const handleUpdateNewItemQty = (productId: string, unitName: string, qty: number) => {
    setFormError(null);
    if (qty <= 0) { handleRemoveNewItem(productId, unitName); return; }
    setNewItems((prev) => prev.map((i) => (i.product.id === productId && i.selectedUnitName === unitName ? { ...i, quantity: qty } : i)));
  };

  /** Đổi đơn vị tính của dòng sản phẩm đổi mới và tính lại đơn giá tương ứng. */
  const handleUpdateNewItemUnit = (productId: string, oldUnitName: string, newUnitName: string) => {
    setFormError(null);
    setNewItems((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId || item.selectedUnitName !== oldUnitName) return item;
        const matched = getEffectiveUnitPrices(item.product).find((u) => u.unitName === newUnitName);
        return {
          ...item,
          selectedUnitName: newUnitName,
          unitPrice: matched?.price ?? item.product.basePrice * (matched?.conversionRate ?? 1),
          unitId: matched?.unitId,
        };
      })
    );
  };

  /** Validate biểu mẫu và gửi yêu cầu Đổi/Trả lên Backend kèm Idempotency-Key. */
  const handleSubmit = async () => {
    if (isSubmittingRef.current || isSubmitting) return;
    setFormError(null);

    if (note.trim().length > 500) { setFormError('Ghi chú tối đa 500 ký tự.'); return; }
    const hasInvalidReturn = indexedReturnItems.some(({ item, lineKey }) => {
      const q = returnQtys[lineKey] ?? 0;
      return !Number.isFinite(q) || q < 0 || q > item.quantity;
    });
    const hasInvalidNew = newItems.some((i) => !Number.isFinite(i.quantity) || i.quantity <= 0 || !Number.isFinite(i.unitPrice) || i.unitPrice < 0);
    if (hasInvalidReturn || hasInvalidNew) {
      setFormError('Số lượng đổi/trả hoặc đơn giá không hợp lệ; số lượng trả không được vượt quá hóa đơn gốc.');
      return;
    }

    const returnedItemsList = indexedReturnItems.flatMap(({ item: orig, lineKey }) => {
      const qty = returnQtys[lineKey] || 0;
      if (qty <= 0) return [];
      const baseItem = {
        productId: orig.productId,
        unitPrice: orig.isGift ? 0 : (orig.actualPrice ?? orig.unitPrice),
        unitName: orig.unitName,
        condition: returnConditions[lineKey] || ('Restock' as const),
        orderDetailId: orig.itemId || undefined,
        isGift: Boolean(orig.isGift),
      };
      const allocs = orig.stockAllocations || [];
      if (allocs.length > 0) {
        return allocs.flatMap((a) => {
          const lotQty = returnLotQtys[`${lineKey}:${a.branchStockId}`] || 0;
          const rate = resolveItemConversionRate(allocs, orig.quantity, orig.conversionRate);
          const maxLotQty = roundQty3((a.quantityBase - a.returnedBase) / rate);
          return lotQty > 0 ? [{
            ...baseItem,
            quantity: lotQty,
            batchId: a.branchStockId,
            returnEntireBatch: lotQty === maxLotQty,
          }] : [];
        });
      }
      return [{ ...baseItem, quantity: qty, batchId: orig.batchId || undefined }];
    });

    const newItemsList = newItems.map((item) => {
      const selectedUnit = getEffectiveUnitPrices(item.product).find((u) => u.unitName === item.selectedUnitName);
      return {
        productId: item.product.id,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitName: item.selectedUnitName,
        conversionRate: selectedUnit?.conversionRate ?? 1,
        unitId: item.unitId || selectedUnit?.unitId,
      };
    });

    if (returnedItemsList.length === 0 && newItemsList.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 sản phẩm để trả hoặc 1 sản phẩm để đổi mới!');
      return;
    }
    if (returnReason === 'OTHER' && !note.trim()) {
      setFormError('Vui lòng nhập chi tiết lý do đổi/trả hàng vào ô ghi chú!');
      return;
    }
    const startOfTodayMs = new Date().setHours(0, 0, 0, 0);
    const hasExpiredRestock = returnedItemsList.some(
      (i) => i.condition === 'Restock' && i.batchId && lotExpiryDates[i.batchId] && new Date(lotExpiryDates[i.batchId]).getTime() < startOfTodayMs
    );
    if (hasExpiredRestock) {
      setFormError('Lô đã hết hạn sử dụng, không thể nhập lại kho bán. Vui lòng chọn tình trạng Hàng lỗi/hỏng.');
      return;
    }
    if (isDrawerCashInsufficient) {
      setFormError(
        isSafeFundSource
          ? `Két sắt chi nhánh hiện có ${currentDrawerCash?.toLocaleString('vi-VN')} đ, không đủ để hoàn ${refundAmount.toLocaleString('vi-VN')} đ. Vui lòng nạp thêm tiền vào két sắt trên Sổ quỹ.`
          : `Tiền mặt trong két quầy (${currentDrawerCash?.toLocaleString('vi-VN')} đ) không đủ để hoàn ${refundAmount.toLocaleString('vi-VN')} đ. Vui lòng nạp thêm tiền vào két ca.`
      );
      return;
    }
    if (isBankMissingForVietQr) {
      setFormError('Chi nhánh chưa có tài khoản ngân hàng đang hoạt động để nhận chuyển khoản VietQR.');
      return;
    }

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      const targetOrderId = invoice.orderUuid || invoice.invoiceId;
      const payload = {
        returnedItems: returnedItemsList,
        newItems: newItemsList,
        settlementMethod: netAmount < 0 ? (isCreditReturn ? 'REDUCE_DEBT' : 'CASH') : settlementMethod,
        reason: returnReason,
        note,
        cashFundSource: cashFundSource ?? (isStoreOwner ? 'SAFE' : 'SHIFT'),
        ...(isVietQrExtraSelected && effectiveSelectedBank ? { financeAccountId: effectiveSelectedBank.id } : {}),
      };
      const signature = JSON.stringify({ targetOrderId, payload });
      if (idempotencyRef.current?.signature !== signature) {
        idempotencyRef.current = { signature, key: generateUuidV7() };
      }
      const res = await posOrderApi.returnExchangeOrder(targetOrderId, payload, idempotencyRef.current.key);
      idempotencyRef.current = null;
      onSaved({ invoiceId: invoice.invoiceId, returnOrderCode: res?.data?.orderCode ?? res?.orderCode });
      onClose();
    } catch (err: unknown) {
      setFormError(`Lỗi khi xử lý đổi/trả hàng: ${extractPosApiError(err, 'Không thể kết nối máy chủ')}`);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  /** Render ô hiển thị hoặc nhập số lượng theo từng lô đã xuất. */
  const renderReturnLotCell = (item: InvoiceItemDTO, lineKey: string) => {
    const allocations = item.stockAllocations || [];
    if (allocations.length === 0) {
      const rawExpiry = item.batchId ? lotExpiryDates[item.batchId] : undefined;
      return (
        <span className="ret-ex-lot-fallback">
          {item.batchId
            ? `${formatReturnLotLabel(null, item.batchId, rawExpiry)} · HSD: ${formatLotExpiryDate(rawExpiry)}`
            : '—'}
        </span>
      );
    }

    const rate = resolveItemConversionRate(allocations, item.quantity, item.conversionRate);
    if (allocations.length === 1) {
      const alloc = allocations[0];
      const maxQty = roundQty3((alloc.quantityBase - alloc.returnedBase) / rate);
      const rawExpiry = lotExpiryDates[alloc.branchStockId];
      return (
        <div className="ret-ex-lot-single">
          <div className="ret-ex-lot-code">{formatReturnLotLabel(alloc.batchCode, alloc.branchStockId, rawExpiry)}</div>
          <div className="ret-ex-lot-meta">HSD: {formatLotExpiryDate(rawExpiry)} · Còn {maxQty} {item.unitName || 'cái'}</div>
        </div>
      );
    }

    return (
      <div className="ret-ex-lot-grid">
        {allocations.map((alloc) => {
          const maxQty = roundQty3((alloc.quantityBase - alloc.returnedBase) / rate);
          const lotQty = returnLotQtys[`${lineKey}:${alloc.branchStockId}`] || 0;
          const rawExpiry = lotExpiryDates[alloc.branchStockId];
          const lotLabel = formatReturnLotLabel(alloc.batchCode, alloc.branchStockId, rawExpiry);
          return (
            <label key={alloc.branchStockId} className="ret-ex-lot-row">
              <span className="ret-ex-lot-row-info">
                <span className="ret-ex-lot-code">{lotLabel}</span>
                <br />
                <span className="ret-ex-text-muted">HSD: {formatLotExpiryDate(rawExpiry)} · Còn {maxQty} {item.unitName || 'cái'}</span>
              </span>
              <input
                type="number"
                min={0}
                max={maxQty}
                step="any"
                aria-label={`Số lượng hoàn lô ${lotLabel}`}
                value={lotQty}
                onChange={(e) => handleReturnLotQtyChange(lineKey, alloc.branchStockId, maxQty, Number(e.target.value), allocations)}
                className={`ret-ex-qty-input ret-ex-lot-qty-input ${lotQty > 0 ? 'has-val' : ''}`}
              />
            </label>
          );
        })}
      </div>
    );
  };

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && handleSafeClose()}>
      <div className="pos-modal-dialog ret-ex-modal">
        <div className="ret-ex-header">
          <div>
            <div className="ret-ex-title-row">
              <h3 className="ret-ex-title">Đổi / trả hàng</h3>
            </div>
            <div className="ret-ex-meta">
              Hóa đơn <strong>{invoice.invoiceId}</strong> · Khách hàng: <strong>{invoice.customerName || 'Khách lẻ'}</strong>
              {currentDrawerCash !== undefined && <> · {fundBalanceLabel} <strong>{currentDrawerCash.toLocaleString('vi-VN')} đ</strong></>}
            </div>
          </div>
          <button type="button" className="ret-ex-close" onClick={handleSafeClose} disabled={isSubmitting} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        <div className="ret-ex-body">
          {formError && (
            <div role="alert" className="ret-ex-error-box">
              <AlertTriangle size={16} className="ret-ex-alert-icon" />
              <div>{formError}</div>
            </div>
          )}

          {/* KHỐI 1: Hàng khách trả */}
          <div className="ret-ex-section">
            <div className="ret-ex-section-head">
              <span className="ret-ex-section-title">
                Hàng khách trả
                <span className="ret-ex-section-sub">({indexedReturnItems.length} dòng)</span>
              </span>
              <span className="ret-ex-section-total">
                Tổng tiền trả:
                <strong className={totalReturnAmount > 0 ? 'is-return' : undefined}>{totalReturnAmount.toLocaleString('vi-VN')} đ</strong>
              </span>
            </div>

            {showReturnFilterBar && (
              <div className="ret-ex-filter-bar">
                {indexedReturnItems.length > 3 && (
                  <div className="ret-ex-search-wrap">
                    <Search size={14} className="ret-ex-search-icon" />
                    <input
                      type="text"
                      data-testid="return-items-search-input"
                      aria-label="Tìm sản phẩm trong đơn gốc"
                      value={returnSearchQuery}
                      onChange={(e) => setReturnSearchQuery(e.target.value)}
                      placeholder="Tìm sản phẩm, SKU, mã lô trong đơn..."
                      className={`ret-ex-control ret-ex-search-input ${returnSearchQuery ? 'has-clear' : ''}`}
                    />
                    {returnSearchQuery && (
                      <button type="button" aria-label="Xóa tìm kiếm sản phẩm trả" onClick={() => setReturnSearchQuery('')} className="ret-ex-search-clear-btn">
                        <X size={13} />
                      </button>
                    )}
                  </div>
                )}

                <div className="ret-ex-filter-right">
                  {(returnSearchQuery || showOnlySelectedReturns) && (
                    <span className="ret-ex-filter-count">Hiển thị <b>{visibleReturnItems.length}</b>/{indexedReturnItems.length}</span>
                  )}
                  {selectedReturnCount > 0 && indexedReturnItems.length > 1 && (
                    <button
                      type="button"
                      data-testid="return-items-selected-filter"
                      onClick={() => setShowOnlySelectedReturns((prev) => !prev)}
                      className={`ret-ex-selected-filter-btn ${showOnlySelectedReturns ? 'is-active' : ''}`}
                    >
                      Đã chọn trả ({selectedReturnCount})
                    </button>
                  )}
                </div>
              </div>
            )}

            <div data-testid="return-items-scroll-box" className="ret-ex-table-wrap">
              <table className="ret-ex-table ret-ex-table--wide">
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th className="ret-ex-center ret-ex-w-76">ĐVT</th>
                    <th className="ret-ex-right ret-ex-w-92">Đơn giá</th>
                    <th className="ret-ex-center ret-ex-w-64">Đã mua</th>
                    <th className="ret-ex-center ret-ex-w-82">SL trả</th>
                    <th scope="col" className="ret-ex-minw-175">Lô hàng</th>
                    <th scope="col" className="ret-ex-w-128">Tình trạng</th>
                    <th scope="col" className="ret-ex-right ret-ex-nowrap ret-ex-w-100">Tiền hoàn</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReturnItems.length === 0 ? (
                    <tr><td colSpan={8} className="ret-ex-empty-row">Không tìm thấy sản phẩm phù hợp trong đơn hàng này.</td></tr>
                  ) : visibleReturnItems.map(({ item, lineKey }) => {
                    const currentQty = returnQtys[lineKey] || 0;
                    const condition = returnConditions[lineKey] || 'Restock';
                    const refundableUnit = item.isGift ? 0 : (item.actualPrice ?? item.unitPrice);
                    const allocations = item.stockAllocations || [];
                    const singleAlloc = allocations.length === 1 ? allocations[0] : null;
                    const rate = resolveItemConversionRate(allocations, item.quantity, item.conversionRate);
                    const maxQty = roundQty3(
                      singleAlloc
                        ? Math.min(item.quantity, (singleAlloc.quantityBase - singleAlloc.returnedBase) / rate)
                        : item.quantity
                    );
                    const singleLotLabel = singleAlloc
                      ? formatReturnLotLabel(singleAlloc.batchCode, singleAlloc.branchStockId, lotExpiryDates[singleAlloc.branchStockId])
                      : '';

                    return (
                      <tr key={lineKey} className={item.isGift ? 'ret-ex-row-gift' : undefined}>
                        <td className="ret-ex-prod-cell">
                          {item.productName}
                          {item.isGift && <span className="ret-ex-gift-badge">Quà tặng</span>}
                        </td>
                        <td className="ret-ex-center ret-ex-text-slate">{item.unitName || 'Cái'}</td>
                        <td className="ret-ex-right ret-ex-text-slate">{item.isGift ? '0 đ' : `${refundableUnit.toLocaleString('vi-VN')} đ`}</td>
                        <td className="ret-ex-center ret-ex-text-muted">{item.quantity}</td>
                        <td className="ret-ex-center">
                          <input
                            type="number"
                            min={0}
                            max={maxQty}
                            step="any"
                            value={currentQty}
                            disabled={allocations.length > 1}
                            aria-label={singleAlloc ? `Số lượng hoàn lô ${singleLotLabel}` : `Số lượng trả ${item.productName}`}
                            onChange={(e) => handleReturnQtyChange(lineKey, maxQty, parseFloat(e.target.value), item)}
                            className={`ret-ex-qty-input ${currentQty > 0 ? 'has-val' : ''}`}
                          />
                        </td>
                        <td>{renderReturnLotCell(item, lineKey)}</td>
                        <td>
                          <select
                            aria-label={`Tình trạng hàng trả ${item.productName}`}
                            value={condition}
                            onChange={(e) => {
                              setFormError(null);
                              setReturnConditions((prev) => ({ ...prev, [lineKey]: e.target.value as 'Restock' | 'Damaged' }));
                            }}
                            className={`ret-ex-select ret-ex-w-full ${condition === 'Damaged' ? 'is-damaged' : ''}`}
                          >
                            <option value="Restock">Nguyên vẹn</option>
                            <option value="Damaged">Lỗi / hỏng</option>
                          </select>
                        </td>
                        <td className={`ret-ex-right ret-ex-nowrap ${currentQty > 0 ? 'ret-ex-refund-active' : 'ret-ex-refund-zero'} ${item.isGift ? 'is-gift' : ''}`}>
                          {item.isGift ? '0 đ' : `${getLineRefund(item, lineKey).toLocaleString('vi-VN')} đ`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* KHỐI 2: Hàng khách đổi mới */}
          <div className="ret-ex-section">
            <div className="ret-ex-section-head">
              <span className="ret-ex-section-title">Hàng đổi mới<span className="ret-ex-section-sub">(nếu có)</span></span>
              <span className="ret-ex-section-total">
                Tổng tiền đổi:<strong className={totalNewAmount > 0 ? 'is-new' : undefined}>{totalNewAmount.toLocaleString('vi-VN')} đ</strong>
              </span>
            </div>

            <PosProductSearchInput
              products={availableProducts}
              onSelectProduct={handleSelectNewProduct}
              placeholder="Quét barcode, nhập SKU hoặc tên sản phẩm cần đổi..."
              ariaLabel="Quét Barcode hoặc tìm sản phẩm đổi mới"
              buttonLabel="Thêm"
              resetTrigger={isOpen ? invoice.invoiceId : false}
            />

            {newItems.length > 0 && (
              <div className="ret-ex-table-wrap">
                <table className="ret-ex-table">
                  <thead>
                    <tr>
                      <th>Sản phẩm mới</th>
                      <th className="ret-ex-center ret-ex-w-140">ĐVT</th>
                      <th className="ret-ex-right ret-ex-w-100">Đơn giá</th>
                      <th className="ret-ex-center ret-ex-w-86">SL</th>
                      <th className="ret-ex-right ret-ex-w-110">Thành tiền</th>
                      <th className="ret-ex-center ret-ex-w-44"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {newItems.map((item) => {
                      const units = getEffectiveUnitPrices(item.product);
                      return (
                        <tr key={`${item.product.id}-${item.selectedUnitName}`}>
                          <td className="ret-ex-prod-cell">{item.product.name}</td>
                          <td className="ret-ex-center">
                            <select
                              value={item.selectedUnitName}
                              onChange={(e) => handleUpdateNewItemUnit(item.product.id, item.selectedUnitName, e.target.value)}
                              className="ret-ex-select"
                            >
                              {units.map((u) => (
                                <option key={u.unitName} value={u.unitName}>{u.unitName} {u.conversionRate > 1 ? `(x${u.conversionRate})` : ''}</option>
                              ))}
                            </select>
                          </td>
                          <td className="ret-ex-right ret-ex-text-slate">{item.unitPrice.toLocaleString('vi-VN')} đ</td>
                          <td className="ret-ex-center">
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => handleUpdateNewItemQty(item.product.id, item.selectedUnitName, parseInt(e.target.value, 10) || 1)}
                              className="ret-ex-qty-input"
                            />
                          </td>
                          <td className="ret-ex-right ret-ex-total-cell">{(item.quantity * item.unitPrice).toLocaleString('vi-VN')} đ</td>
                          <td className="ret-ex-center">
                            <button type="button" onClick={() => handleRemoveNewItem(item.product.id, item.selectedUnitName)} aria-label={`Xóa ${item.product.name}`} className="ret-ex-remove-btn">
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* KHỐI 3: Lý do, ghi chú & phương thức xử lý chênh lệch */}
          <div className="ret-ex-form-block">
            <div className="ret-ex-form-grid">
              <div className="ret-ex-field">
                <label className="ret-ex-label">Lý do đổi / trả <span className="ret-ex-required">*</span></label>
                <select value={returnReason} onChange={(e) => { setFormError(null); setReturnReason(e.target.value); }} className="ret-ex-control">
                  {RETURN_REASON_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>
              <div className="ret-ex-field">
                <label className="ret-ex-label">Ghi chú {returnReason === 'OTHER' && <span className="ret-ex-required">*</span>}</label>
                <input
                  type="text"
                  placeholder={returnReason === 'OTHER' ? 'Nhập chi tiết lý do đổi trả...' : 'Tình trạng hàng hoặc yêu cầu của khách (nếu có)...'}
                  value={note}
                  onChange={(e) => { setFormError(null); setNote(e.target.value); }}
                  className={`ret-ex-control ${returnReason === 'OTHER' && !note.trim() ? 'is-invalid' : ''}`}
                />
              </div>
            </div>

            {netAmount > 0 && (
              <div className="ret-ex-settlement-bar">
                <span className="ret-ex-settlement-title">Phương thức thu thêm:</span>
                <div className="ret-ex-radios">
                  <label className="ret-ex-radio-label">
                    <input type="radio" name="settlementMethod" value="CASH" checked={settlementMethod === 'CASH'} onChange={() => setSettlementMethod('CASH')} />
                    Tiền mặt
                  </label>
                  <label className="ret-ex-radio-label">
                    <input type="radio" name="settlementMethod" value="VIETQR" checked={settlementMethod === 'VIETQR'} onChange={() => setSettlementMethod('VIETQR')} />
                    Chuyển khoản / VietQR
                  </label>
                  {isStoreOwner && invoice.customerName && invoice.customerName !== 'Khách lẻ' && (
                    <label className="ret-ex-radio-label">
                      <input type="radio" name="settlementMethod" value="DEBT" checked={settlementMethod === 'DEBT'} onChange={() => setSettlementMethod('DEBT')} />
                      Ghi nợ
                    </label>
                  )}
                </div>
              </div>
            )}

            {isVietQrExtraSelected && (
              <div className="ret-ex-vietqr-panel">
                <div className="ret-ex-vietqr-bank-row">
                  <label htmlFor="ret-ex-bank-select" className="ret-ex-label">
                    Tài khoản nhận chuyển khoản
                  </label>
                  {isLoadingBankAccounts ? (
                    <div className="ret-ex-vietqr-hint">Đang tải danh sách tài khoản ngân hàng...</div>
                  ) : bankAccounts.length > 0 ? (
                    <select
                      id="ret-ex-bank-select"
                      aria-label="Tài khoản nhận chuyển khoản đổi trả"
                      className="ret-ex-control"
                      value={effectiveSelectedBank?.id ?? ''}
                      onChange={(e) => setSelectedBankAccountId(e.target.value)}
                    >
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {formatPosBankOptionLabel(acc)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="ret-ex-vietqr-warn">
                      Chi nhánh chưa có tài khoản ngân hàng đang hoạt động để nhận VietQR.
                    </div>
                  )}
                </div>

                {effectiveSelectedBank && (
                  <div className="ret-ex-vietqr-preview">
                    {exchangeQrUrl && (
                      <button
                        type="button"
                        className="ret-ex-vietqr-trigger"
                        onClick={() => setIsQrZoomed(true)}
                        title="Bấm để phóng to mã VietQR"
                      >
                        <img
                          src={exchangeQrUrl}
                          alt={`Mã VietQR thu thêm ${Math.round(netAmount).toLocaleString('vi-VN')} đ`}
                          className="ret-ex-vietqr-img"
                        />
                        <span className="ret-ex-vietqr-zoom-hint">Bấm ảnh để phóng to</span>
                      </button>
                    )}
                    <div className="ret-ex-vietqr-meta">
                      <div>
                        Ngân hàng:{' '}
                        <strong>
                          {resolveBankDisplayName(effectiveSelectedBank.bankCode, effectiveSelectedBank.bankName)}
                        </strong>
                      </div>
                      <div>
                        Số tài khoản: <strong>{effectiveSelectedBank.accountNumber}</strong>
                      </div>
                      {effectiveSelectedBank.accountHolderName && (
                        <div>
                          Chủ tài khoản: <strong>{effectiveSelectedBank.accountHolderName}</strong>
                        </div>
                      )}
                      <div>
                        Số tiền thu thêm:{' '}
                        <strong className="ret-ex-vietqr-amount">
                          {Math.round(netAmount).toLocaleString('vi-VN')} đ
                        </strong>
                      </div>
                      <div>
                        Nội dung CK: <strong>{exchangeQrTransferContent}</strong>
                      </div>
                      <div className="ret-ex-vietqr-note">
                        Kiểm tra tiền đã vào tài khoản ngân hàng trước khi bấm &quot;Xác Nhận Đổi / Trả Hàng&quot;.
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {netAmount < 0 && (
              <div className="ret-ex-settlement-bar">
                <span>
                  {isCreditReturn
                    ? <><strong>Trừ công nợ khách hàng</strong> · Phần dư vượt nợ (nếu có) hoàn từ {refundSourceLabel || (isSafeFundSource ? 'Két sắt chi nhánh' : 'Két ca hiện tại')}</>
                    : <>Nguồn chi hoàn: <strong>{refundSourceLabel || (isSafeFundSource ? 'Két sắt chi nhánh' : 'Két ca hiện tại')}</strong></>}
                </span>
                {cashRefundOverflow > 0 && currentDrawerCash !== undefined && (
                  <span className={`ret-ex-drawer-balance ${isDrawerCashInsufficient ? 'is-insufficient' : ''}`}>
                    {fundBalanceLabel} <strong>{currentDrawerCash.toLocaleString('vi-VN')} đ</strong>
                  </span>
                )}
              </div>
            )}

            {netAmount === 0 && hasAnySelection && (
              <div className="ret-ex-settlement-bar"><span>Đổi ngang giá — không phát sinh thu thêm hoặc hoàn tiền.</span></div>
            )}

            {isDrawerCashInsufficient && (
              <div className="ret-ex-error-box">
                <AlertTriangle size={16} className="ret-ex-alert-icon" />
                <div>
                  {isSafeFundSource ? (
                    <>
                      Két sắt chi nhánh hiện có <strong>{currentDrawerCash?.toLocaleString('vi-VN')} đ</strong>, không đủ để hoàn{' '}
                      <strong>{cashRefundOverflow.toLocaleString('vi-VN')} đ</strong>. Vui lòng nạp thêm tiền vào két sắt trên Sổ quỹ trước khi hoàn tiền.
                    </>
                  ) : (
                    <>
                      Két ca hiện có <strong>{currentDrawerCash?.toLocaleString('vi-VN')} đ</strong>, không đủ để hoàn{' '}
                      <strong>{cashRefundOverflow.toLocaleString('vi-VN')} đ</strong>. Vui lòng nạp thêm tiền vào két ca trước khi hoàn tiền.
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="ret-ex-footer">
          <div className="ret-ex-footer-summary">
            {netAmount > 0 ? (
              <><span>Khách trả thêm:</span><strong className="is-collect">+{netAmount.toLocaleString('vi-VN')} đ</strong></>
            ) : netAmount < 0 ? (
              plannedDebtOffset > 0 && cashRefundOverflow > 0 ? (
                <>
                  <span>Giảm công nợ:</span>
                  <strong className="is-refund">{plannedDebtOffset.toLocaleString('vi-VN')} đ</strong>
                  <span>· Hoàn tiền mặt:</span>
                  <strong className="is-refund">{cashRefundOverflow.toLocaleString('vi-VN')} đ</strong>
                </>
              ) : plannedDebtOffset > 0 ? (
                <><span>Giảm công nợ:</span><strong className="is-refund">{plannedDebtOffset.toLocaleString('vi-VN')} đ</strong></>
              ) : (
                <><span>Hoàn lại khách:</span><strong className="is-refund">{cashRefundOverflow.toLocaleString('vi-VN')} đ</strong></>
              )
            ) : (
              <><span>Chênh lệch:</span><strong>0 đ</strong></>
            )}
          </div>

          <div className="ret-ex-footer-actions">
            <button type="button" className="ret-ex-btn-cancel" onClick={handleSafeClose} disabled={isSubmitting}>Đóng</button>
            <button
              type="button"
              className="ret-ex-btn-confirm"
              onClick={handleSubmit}
              disabled={isConfirmDisabled}
              title={confirmButtonTitle}
            >
              {isSubmitting ? 'Đang xử lý...' : 'Xác Nhận Đổi / Trả Hàng'}
            </button>
          </div>
        </div>
      </div>

      {showQrZoom && exchangeQrUrl && effectiveSelectedBank && (
        <div
          className="ret-ex-qr-zoom-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to mã VietQR thu thêm đổi trả"
          onClick={(e) => e.target === e.currentTarget && setIsQrZoomed(false)}
        >
          <div className="ret-ex-qr-zoom-card">
            <div className="ret-ex-qr-zoom-head">
              <strong>Quét mã VietQR thanh toán chênh lệch</strong>
              <button type="button" className="ret-ex-close" onClick={() => setIsQrZoomed(false)} aria-label="Đóng phóng to QR">
                <X size={18} />
              </button>
            </div>
            <img
              src={exchangeQrUrl}
              alt={`Phóng to mã VietQR thu thêm ${Math.round(netAmount).toLocaleString('vi-VN')} đ`}
              className="ret-ex-qr-zoom-img"
            />
            <div className="ret-ex-qr-zoom-meta">
              <div>
                <strong>{resolveBankDisplayName(effectiveSelectedBank.bankCode, effectiveSelectedBank.bankName)}</strong> ·{' '}
                <strong>{effectiveSelectedBank.accountNumber}</strong>
                {effectiveSelectedBank.accountHolderName ? ` (${effectiveSelectedBank.accountHolderName})` : ''}
              </div>
              <div>
                Số tiền: <strong className="ret-ex-vietqr-amount">{Math.round(netAmount).toLocaleString('vi-VN')} đ</strong> ·
                Nội dung: <strong>{exchangeQrTransferContent}</strong>
              </div>
            </div>
            <button type="button" className="ret-ex-btn-cancel" onClick={() => setIsQrZoomed(false)}>
              Đóng phóng to
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
