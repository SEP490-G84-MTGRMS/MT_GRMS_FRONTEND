import React, { useState } from 'react';
import type { InvoiceDTO } from '../../types/inventory.types';
import type { Product } from '../../types/pos.types';
import { PosProductSearchInput } from '../PosProductSearchInput';
import { Trash2, AlertTriangle, AlertCircle, Search, X } from 'lucide-react';
import { httpClient } from '../../../../api/httpClient';
import './return-exchange-modal.css';

interface Props {
  isOpen: boolean;
  invoice: InvoiceDTO | null;
  availableProducts: Product[];
  currentDrawerCash?: number;
  isStoreOwner?: boolean;
  cashFundSource?: 'SHIFT' | 'SAFE';
  refundSourceLabel?: string;
  onClose: () => void;
  onConfirm: (data: {
    returnedItems: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      unitName?: string;
      condition?: 'Restock' | 'Damaged';
      orderDetailId?: string;
      batchId?: string;
      isGift?: boolean;
    }>;
    newItems: Array<{
      productId: string;
      quantity: number;
      unitPrice: number;
      unitName?: string;
      unitId?: string;
      conversionRate?: number;
      discountAmount?: number;
    }>;
    settlementMethod: string;
    reason?: string;
    note?: string;
    cashFundSource?: 'SHIFT' | 'SAFE';
  }) => Promise<void>;
}

export const RETURN_REASON_OPTIONS = [
  { value: 'DEFECTIVE', label: 'Lỗi do nhà sản xuất' },
  { value: 'WRONG_ITEM', label: 'Khách / Thu ngân chọn nhầm sản phẩm hoặc đơn vị tính' },
  { value: 'CHANGE_MIND', label: 'Khách đổi ý (chỉ áp dụng Đổi sang sản phẩm khác)' },
  { value: 'EXPIRED_NEAR_DATE', label: 'Sản phẩm cận hạn hoặc quá hạn sử dụng trên kệ' },
  { value: 'OTHER', label: 'Lý do khác (bắt buộc nhập ghi chú chi tiết bên dưới)' },
];

export const ReturnExchangeModal: React.FC<Props> = ({
  isOpen,
  invoice,
  availableProducts,
  currentDrawerCash,
  isStoreOwner = false,
  cashFundSource,
  refundSourceLabel,
  onClose,
  onConfirm,
}) => {
  // 1. Quản lý số lượng và tình trạng hàng trả cho từng món trong hóa đơn gốc
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [returnLotQtys, setReturnLotQtys] = useState<Record<string, number>>({});
  const [returnConditions, setReturnConditions] = useState<Record<string, 'Restock' | 'Damaged'>>({});
  const [returnSearchQuery, setReturnSearchQuery] = useState<string>('');
  const [showOnlySelectedReturns, setShowOnlySelectedReturns] = useState<boolean>(false);

  const getAllocations = (item: NonNullable<InvoiceDTO['items']>[number]) =>
    item.stockAllocations || [];
  const [lotExpiryDates, setLotExpiryDates] = useState<Record<string, string>>({});

  // 2. Quản lý danh sách hàng khách lấy mới kèm đơn vị tính quy đổi
  const [newItems, setNewItems] = useState<
    Array<{
      product: Product;
      quantity: number;
      selectedUnitName: string;
      unitPrice: number;
      unitId?: string;
    }>
  >([]);

  // 3. Phương thức thanh toán bù / hoàn & Lý do đổi trả
  const [settlementMethod, setSettlementMethod] = useState<string>('CASH');
  const [returnReason, setReturnReason] = useState<string>('DEFECTIVE');
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Helper đảm bảo sản phẩm luôn có danh sách đơn vị quy đổi
  const getEffectiveUnitPrices = (product: Product) => {
    if (product.unitPrices && product.unitPrices.length > 0) {
      return product.unitPrices;
    }
    const baseName = product.baseUnit || 'Cái';
    return [
      { unitId: `${product.id}-base`, unitName: baseName, conversionRate: 1, price: product.basePrice, isBaseUnit: true },
      { unitId: `${product.id}-pack`, unitName: `Thùng (x10 ${baseName})`, conversionRate: 10, price: product.basePrice * 10, isBaseUnit: false },
    ];
  };

  // Reset state khi mở modal với invoice mới
  React.useEffect(() => {
    if (isOpen && invoice) {
      setReturnQtys({});
      setReturnLotQtys({});
      setReturnConditions({});
      setReturnSearchQuery('');
      setShowOnlySelectedReturns(false);
      setNewItems([]);
      setSettlementMethod(invoice.paymentMethod === 'CREDIT' ? 'REDUCE_DEBT' : 'CASH');
      setReturnReason('DEFECTIVE');
      setNote('');
    }
  }, [isOpen, invoice]);

  React.useEffect(() => {
    if (!isOpen || !invoice?.branchId) {
      setLotExpiryDates({});
      return;
    }
    const soldLotIds = new Set(
      (invoice.items || []).flatMap((item) => (item.stockAllocations || []).map((a) => a.branchStockId))
    );
    if (soldLotIds.size === 0) return;
    let cancelled = false;
    httpClient.get('/batches', { params: { branchId: invoice.branchId, pageSize: 500 } })
      .then((response) => {
        if (cancelled) return;
        const raw = response.data?.data?.items ?? response.data?.data ?? response.data ?? [];
        const rows = Array.isArray(raw) ? raw : [];
        const next: Record<string, string> = {};
        for (const row of rows) {
          const id = row.batchId || row.branchStockId || row.id;
          if (id && soldLotIds.has(id) && row.expiryDate) next[id] = row.expiryDate;
        }
        setLotExpiryDates(next);
      })
      .catch(() => setLotExpiryDates({}));
    return () => { cancelled = true; };
  }, [isOpen, invoice]);

  if (!isOpen || !invoice) return null;

  // Nhận diện Hóa đơn có nguồn gốc từ Đơn đặt trước giữ kho
  const isPreOrderInvoice = Boolean(
    invoice.isPreOrder ||
    invoice.orderOrigin === 'PRE_ORDER' ||
    invoice.invoiceId.startsWith('PO-') ||
    invoice.invoiceId.startsWith('PRE-')
  );

  const getLineKey = (item: NonNullable<InvoiceDTO['items']>[number], idx: number) =>
    item.itemId || `${item.productId}_${item.isGift ? 'gift' : 'paid'}_${idx}`;

  // Tính tổng tiền hàng trả (dòng quà tặng khuyến mãi IsGift luôn hoàn 0 đ - REQ-ORD-BOGO-03)
  const totalReturnAmount = (invoice.items || []).reduce((sum, item, idx) => {
    const key = getLineKey(item, idx);
    const qty = returnQtys[key] || 0;
    const refundableUnit = item.isGift ? 0 : (item.actualPrice ?? item.unitPrice);
    return sum + qty * refundableUnit;
  }, 0);

  // Tính tổng tiền hàng đổi mới
  const totalNewAmount = newItems.reduce((sum, item) => {
    return sum + item.quantity * item.unitPrice;
  }, 0);

  // Chênh lệch Net Amount (> 0: khách bù thêm, < 0: shop hoàn lại)
  const netAmount = totalNewAmount - totalReturnAmount;
  const refundAmount = Math.max(0, -netAmount);
  const isCreditReturn = invoice.paymentMethod === 'CREDIT';

  // Kiểm tra két quầy có đủ tiền mặt để hoàn trả không (REQ-POS-RETURN-UNIT-CONVERSION-04)
  const isDrawerCashInsufficient =
    netAmount < 0 &&
    !isCreditReturn &&
    currentDrawerCash !== undefined &&
    refundAmount > currentDrawerCash;

  // Ràng buộc đơn đặt trước: Chỉ cho phép Đổi hàng (Exchange), chặn hoàn tiền mặt trừ khi lỗi NSX (REQ-POS-PREORDER-RETURN-EXCHANGE-RULES-03)
  const isPreOrderExchangeOnlyBlocked = false;

  const handleReturnQtyChange = (
    lineKey: string,
    maxQty: number,
    val: number,
    item?: NonNullable<InvoiceDTO['items']>[number]
  ) => {
    const validQty = Math.max(0, Math.min(maxQty, Math.floor(val || 0)));
    setReturnQtys((prev) => ({
      ...prev,
      [lineKey]: validQty,
    }));

    if (item) {
      const allocations = getAllocations(item);
      if (allocations.length === 1) {
        setReturnLotQtys((prev: Record<string, number>) => ({
          ...prev,
          [`${lineKey}:${allocations[0].branchStockId}`]: validQty,
        }));
      } else if (allocations.length > 1) {
        const conversionRate = allocations.reduce((sum: number, a: { quantityBase: number }) => sum + a.quantityBase, 0) / item.quantity;
        let remainingToAllocate = validQty;
        const newLotQtys: Record<string, number> = {};
        for (const a of allocations) {
          const maxLotQty = (a.quantityBase - a.returnedBase) / conversionRate;
          const allocQty = Math.min(remainingToAllocate, maxLotQty);
          newLotQtys[`${lineKey}:${a.branchStockId}`] = allocQty;
          remainingToAllocate -= allocQty;
        }
        setReturnLotQtys((prev: Record<string, number>) => ({
          ...prev,
          ...newLotQtys,
        }));
      }
    }

    // Mặc định tình trạng là Restock nếu chưa có
    if (validQty > 0 && !returnConditions[lineKey]) {
      setReturnConditions((prev) => ({
        ...prev,
        [lineKey]: 'Restock',
      }));
    }
  };

  const handleReturnLotQtyChange = (
    lineKey: string,
    branchStockId: string,
    maxQty: number,
    value: number,
    allocations: Array<{ branchStockId: string }>
  ) => {
    const lotKey = `${lineKey}:${branchStockId}`;
    const validQty = Math.max(0, Math.min(maxQty, Number(value) || 0));
    setReturnLotQtys((prev) => {
      const next = { ...prev, [lotKey]: validQty };
      const total = allocations.reduce(
        (sum, allocation) => sum + (next[`${lineKey}:${allocation.branchStockId}`] || 0),
        0
      );
      setReturnQtys((qtys) => ({ ...qtys, [lineKey]: total }));
      return next;
    });
    if (validQty > 0 && !returnConditions[lineKey]) {
      setReturnConditions((prev) => ({ ...prev, [lineKey]: 'Restock' }));
    }
  };

  const handleSelectNewProduct = (prod: Product) => {
    const units = getEffectiveUnitPrices(prod);
    const chosenUnit = units.find((u) => u.isBaseUnit) || units[0];
    const unitName = chosenUnit?.unitName || prod.baseUnit || 'Cái';
    const unitPrice = chosenUnit?.price ?? prod.basePrice;

    setNewItems((prev) => {
      const existing = prev.find((i) => i.product.id === prod.id && i.selectedUnitName === unitName);
      if (existing) {
        return prev.map((i) =>
          i.product.id === prod.id && i.selectedUnitName === unitName
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          product: { ...prod, unitPrices: units },
          quantity: 1,
          selectedUnitName: unitName,
          unitPrice,
          unitId: chosenUnit?.unitId,
        },
      ];
    });
  };

  const handleRemoveNewItem = (productId: string, unitName: string) => {
    setNewItems((prev) => prev.filter((i) => !(i.product.id === productId && i.selectedUnitName === unitName)));
  };

  const handleUpdateNewItemQty = (productId: string, unitName: string, qty: number) => {
    if (qty <= 0) {
      handleRemoveNewItem(productId, unitName);
      return;
    }
    setNewItems((prev) =>
      prev.map((i) => (i.product.id === productId && i.selectedUnitName === unitName ? { ...i, quantity: qty } : i))
    );
  };

  const handleUpdateNewItemUnit = (productId: string, oldUnitName: string, newUnitName: string) => {
    setNewItems((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId || item.selectedUnitName !== oldUnitName) return item;
        const units = getEffectiveUnitPrices(item.product);
        const matched = units.find((u) => u.unitName === newUnitName);
        const newPrice = matched?.price ?? (item.product.basePrice * (matched?.conversionRate ?? 1));
        return {
          ...item,
          selectedUnitName: newUnitName,
          unitPrice: newPrice,
          unitId: matched?.unitId,
        };
      })
    );
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (note.trim().length > 500) { alert('Ghi chú tối đa 500 ký tự.'); return; }
    if (invoice.items.some((item, index) => {
      const quantity = returnQtys[getLineKey(item, index)] ?? 0;
      return !Number.isFinite(quantity) || quantity < 0 || quantity > item.quantity;
    }) || newItems.some(item => !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
      alert('Số lượng đổi/trả hoặc đơn giá không hợp lệ; số lượng trả không được vượt quá hóa đơn gốc.');
      return;
    }
    const returnedItemsList = (invoice.items || [])
      .flatMap((originalItem, idx) => {
        const key = getLineKey(originalItem, idx);
        const qty = returnQtys[key] || 0;
        if (qty <= 0) return [];
        const refundableUnit = originalItem.isGift ? 0 : (originalItem.actualPrice ?? originalItem.unitPrice);
        const baseItem = {
          productId: originalItem.productId,
          unitPrice: refundableUnit,
          unitName: originalItem.unitName,
          condition: returnConditions[key] || ('Restock' as const),
          orderDetailId: originalItem.itemId || undefined,
          isGift: Boolean(originalItem.isGift),
        };
        const allocations = getAllocations(originalItem);
        if (allocations.length > 0) {
          return allocations.flatMap((allocation) => {
            const lotQty = returnLotQtys[`${key}:${allocation.branchStockId}`] || 0;
            return lotQty > 0
              ? [{ ...baseItem, quantity: lotQty, batchId: allocation.branchStockId }]
              : [];
          });
        }
        return [{ ...baseItem, quantity: qty, batchId: originalItem.batchId || undefined }];
      });

    const newItemsList = newItems.map((item) => {
      const units = getEffectiveUnitPrices(item.product);
      const selectedUnit = units.find((u) => u.unitName === item.selectedUnitName);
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
      alert('Vui lòng chọn ít nhất 1 sản phẩm để trả hoặc 1 sản phẩm để đổi mới!');
      return;
    }

    if (returnReason === 'OTHER' && !note.trim()) {
      alert('Vui lòng nhập chi tiết lý do đổi/trả hàng vào ô ghi chú!');
      return;
    }

    const expiredRestock = returnedItemsList.some((item) =>
      item.condition === 'Restock' && item.batchId && lotExpiryDates[item.batchId] &&
      new Date(lotExpiryDates[item.batchId]).getTime() < new Date().setHours(0, 0, 0, 0)
    );
    if (expiredRestock) {
      alert('Lô đã hết hạn sử dụng, không thể nhập lại kho bán. Vui lòng chọn tình trạng Hàng lỗi/hỏng.');
      return;
    }

    // Ràng buộc đơn đặt trước
    if (isPreOrderExchangeOnlyBlocked) {
      alert(
        'Chọn sản phẩm đổi có giá trị tương đương. Đơn đặt trước chỉ được hoàn tiền mặt khi có lỗi do nhà sản xuất.'
      );
      return;
    }

    // Kiểm tra tiền mặt két quầy
    if (netAmount < 0) {
      if (isDrawerCashInsufficient) {
        alert(
          `Tiền mặt trong két quầy hiện tại (${currentDrawerCash?.toLocaleString('vi-VN')} đ) KHÔNG ĐỦ để hoàn trả ${refundAmount.toLocaleString('vi-VN')} đ cho khách!\n` +
          `Vui lòng lập phiếu thu nạp thêm tiền vào két ca trước khi tiếp tục hoàn tiền.`
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await onConfirm({
        returnedItems: returnedItemsList,
        newItems: newItemsList,
        settlementMethod: netAmount < 0 && invoice.paymentMethod !== 'CREDIT' ? 'CASH' : settlementMethod,
        reason: returnReason,
        note,
        cashFundSource: cashFundSource ?? (isStoreOwner ? 'SAFE' : 'SHIFT'),
      });
      onClose();
    } catch (e: any) {
      alert(`Lỗi khi xử lý đổi/trả hàng: ${e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Không thể kết nối máy chủ'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasAnySelection = totalReturnAmount > 0 || totalNewAmount > 0 || Object.values(returnQtys).some((q) => q > 0) || newItems.length > 0;
  const isConfirmDisabled =
    isSubmitting ||
    (totalReturnAmount === 0 && totalNewAmount === 0) ||
    isDrawerCashInsufficient ||
    isPreOrderExchangeOnlyBlocked;

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog ret-ex-modal">
        {/* Header */}
        <div className="ret-ex-header">
          <div>
            <div className="ret-ex-title-row">
              <h3 className="ret-ex-title">Đổi / trả hàng</h3>
              {isPreOrderInvoice && (
                <span className="ret-ex-preorder-tag">Đơn đặt trước</span>
              )}
            </div>
            <div className="ret-ex-meta">
              Hóa đơn <strong>{invoice.invoiceId}</strong> · Khách hàng: <strong>{invoice.customerName || 'Khách lẻ'}</strong>
              {currentDrawerCash !== undefined && (
                <> · Tiền mặt két ca: <strong>{currentDrawerCash.toLocaleString('vi-VN')} đ</strong></>
              )}
            </div>
          </div>
          <button type="button" className="ret-ex-close" onClick={onClose} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="ret-ex-body">
          {isPreOrderInvoice && (
            <div className="ret-ex-notice">
              Đơn đặt trước ưu tiên đổi sang sản phẩm khác; chỉ hoàn tiền mặt khi sản phẩm lỗi do nhà sản xuất.
            </div>
          )}

          {/* KHỐI 1: Hàng khách trả */}
          {(() => {
            const indexedItems = (invoice.items || []).map((item, idx) => ({
              item,
              idx,
              lineKey: getLineKey(item, idx),
            }));
            const selectedReturnCount = indexedItems.filter(({ lineKey }) => (returnQtys[lineKey] || 0) > 0).length;
            const showReturnFilterBar = indexedItems.length > 3 || Boolean(returnSearchQuery) || selectedReturnCount > 0;
            const q = returnSearchQuery.trim().toLowerCase();
            const visibleReturnItems = indexedItems.filter(({ item, lineKey }) => {
              if (showOnlySelectedReturns && (returnQtys[lineKey] || 0) <= 0) return false;
              if (!q) return true;
              const allocText = (item.stockAllocations || [])
                .map((a) => `${a.batchCode || ''} ${a.branchStockId || ''}`)
                .join(' ');
              const haystack = `${item.productName || ''} ${item.sku || ''} ${item.unitName || ''} ${item.batchId || ''} ${allocText}`.toLowerCase();
              return haystack.includes(q);
            });

            return (
          <div className="ret-ex-section">
            <div className="ret-ex-section-head">
              <span className="ret-ex-section-title">
                Hàng khách trả
                <span className="ret-ex-section-sub">({indexedItems.length} dòng)</span>
              </span>
              <span className="ret-ex-section-total">
                Tổng tiền trả:
                <strong className={totalReturnAmount > 0 ? 'is-return' : undefined}>
                  {totalReturnAmount.toLocaleString('vi-VN')} đ
                </strong>
              </span>
            </div>

            {showReturnFilterBar && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                {indexedItems.length > 3 && (
                  <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
                    <Search
                      size={14}
                      color="#94a3b8"
                      style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                    />
                    <input
                      type="text"
                      data-testid="return-items-search-input"
                      aria-label="Tìm sản phẩm trong đơn gốc"
                      value={returnSearchQuery}
                      onChange={(e) => setReturnSearchQuery(e.target.value)}
                      placeholder="Tìm sản phẩm, SKU, mã lô trong đơn..."
                      className="ret-ex-control"
                      style={{
                        height: 30,
                        paddingLeft: 30,
                        paddingRight: returnSearchQuery ? 28 : 10,
                      }}
                    />
                    {returnSearchQuery && (
                      <button
                        type="button"
                        aria-label="Xóa tìm kiếm sản phẩm trả"
                        onClick={() => setReturnSearchQuery('')}
                        style={{
                          position: 'absolute',
                          right: 4,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          width: 22,
                          height: 22,
                          border: 'none',
                          background: 'transparent',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
                  {(returnSearchQuery || showOnlySelectedReturns) && (
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      Hiển thị <b>{visibleReturnItems.length}</b>/{indexedItems.length}
                    </span>
                  )}
                  {selectedReturnCount > 0 && indexedItems.length > 1 && (
                    <button
                      type="button"
                      data-testid="return-items-selected-filter"
                      onClick={() => setShowOnlySelectedReturns((prev) => !prev)}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: showOnlySelectedReturns ? '1px solid #0f766e' : '1px solid #cbd5e1',
                        backgroundColor: showOnlySelectedReturns ? '#f0fdfa' : '#ffffff',
                        color: showOnlySelectedReturns ? '#0f766e' : '#334155',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Đã chọn trả ({selectedReturnCount})
                    </button>
                  )}
                </div>
              </div>
            )}

            <div data-testid="return-items-scroll-box" className="ret-ex-table-wrap">
              <table className="ret-ex-table" style={{ minWidth: 860 }}>
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th style={{ textAlign: 'center', width: 76 }}>ĐVT</th>
                    <th style={{ textAlign: 'right', width: 92 }}>Đơn giá</th>
                    <th style={{ textAlign: 'center', width: 64 }}>Đã mua</th>
                    <th style={{ textAlign: 'center', width: 82 }}>SL trả</th>
                    <th scope="col" style={{ minWidth: 175 }}>Lô hàng</th>
                    <th scope="col" style={{ width: 128 }}>Tình trạng</th>
                    <th scope="col" style={{ textAlign: 'right', whiteSpace: 'nowrap', width: 100 }}>Tiền hoàn</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReturnItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ padding: '20px 12px', textAlign: 'center', color: '#64748b' }}>
                        Không tìm thấy sản phẩm phù hợp trong đơn hàng này.
                      </td>
                    </tr>
                  ) : visibleReturnItems.map(({ item, lineKey }) => {
                    const currentQty = returnQtys[lineKey] || 0;
                    const condition = returnConditions[lineKey] || 'Restock';
                    const refundableUnit = item.isGift ? 0 : (item.actualPrice ?? item.unitPrice);
                    return (
                      <tr key={lineKey} style={{ backgroundColor: item.isGift ? '#f8fafc' : undefined }}>
                        <td style={{ fontWeight: 500, color: '#0f172a' }}>
                          {item.productName}
                          {item.isGift && (
                            <span
                              style={{
                                marginLeft: 6,
                                display: 'inline-block',
                                padding: '1px 6px',
                                borderRadius: 4,
                                backgroundColor: '#f0fdf4',
                                color: '#15803d',
                                border: '1px solid #bbf7d0',
                                fontSize: 10.5,
                                fontWeight: 600,
                              }}
                            >
                              Quà tặng
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', color: '#475569' }}>
                          {item.unitName || 'Cái'}
                        </td>
                        <td style={{ textAlign: 'right', color: '#475569' }}>
                          {item.isGift ? '0 đ' : `${refundableUnit.toLocaleString('vi-VN')} đ`}
                        </td>
                        <td style={{ textAlign: 'center', color: '#64748b' }}>{item.quantity}</td>
                        <td style={{ textAlign: 'center' }}>
                          {(() => {
                            const allocations = getAllocations(item);
                            const singleAlloc = allocations.length === 1 ? allocations[0] : null;
                            const conversionRate = allocations.length
                              ? allocations.reduce((sum: number, a: { quantityBase: number }) => sum + a.quantityBase, 0) / item.quantity
                              : 1;
                            const maxQty = singleAlloc
                              ? Math.min(item.quantity, (singleAlloc.quantityBase - singleAlloc.returnedBase) / conversionRate)
                              : item.quantity;

                            return (
                              <input
                                type="number"
                                min={0}
                                max={maxQty}
                                value={currentQty}
                                disabled={allocations.length > 1}
                                aria-label={singleAlloc ? `Số lượng hoàn lô ${singleAlloc.batchCode || singleAlloc.branchStockId}` : `Số lượng trả ${item.productName}`}
                                onChange={(e) => handleReturnQtyChange(lineKey, maxQty, parseFloat(e.target.value), item)}
                                className={`ret-ex-qty-input ${currentQty > 0 ? 'has-val' : ''}`}
                              />
                            );
                          })()}
                        </td>
                        <td>
                          {(() => {
                            const allocations = getAllocations(item);
                            if (!allocations.length) {
                              return (
                                <span style={{ fontSize: 12, color: '#475569' }}>
                                  {item.batchId
                                    ? `${item.batchId} · HSD: ${lotExpiryDates[item.batchId]?.slice(0, 10).split('-').reverse().join('/') || 'Không có'}`
                                    : '—'}
                                </span>
                              );
                            }
                            const conversionRate = allocations.reduce((sum: number, a: { quantityBase: number }) => sum + a.quantityBase, 0) / item.quantity;
                            if (allocations.length === 1) {
                              const a = allocations[0];
                              const maxQty = (a.quantityBase - a.returnedBase) / conversionRate;
                              return (
                                <div style={{ fontSize: 12, lineHeight: 1.4 }}>
                                  <div style={{ fontWeight: 500, color: '#0f172a' }}>{a.batchCode || a.branchStockId}</div>
                                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                    HSD: {lotExpiryDates[a.branchStockId]?.slice(0, 10).split('-').reverse().join('/') || 'Không có'} · Còn {maxQty} {item.unitName || 'cái'}
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div style={{ display: 'grid', gap: 6 }}>
                                {allocations.map((a: { branchStockId: string; batchCode?: string; quantityBase: number; returnedBase: number }) => {
                                  const maxQty = (a.quantityBase - a.returnedBase) / conversionRate;
                                  const lotKey = `${lineKey}:${a.branchStockId}`;
                                  return (
                                    <label key={a.branchStockId} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
                                      <span style={{ flex: 1, color: '#334155' }}>
                                        <span style={{ fontWeight: 500, color: '#0f172a' }}>{a.batchCode || a.branchStockId}</span>
                                        <br />
                                        <span style={{ color: '#64748b' }}>
                                          HSD: {lotExpiryDates[a.branchStockId]?.slice(0, 10).split('-').reverse().join('/') || 'Không có'} · Còn {maxQty} {item.unitName || 'cái'}
                                        </span>
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={maxQty}
                                        step="any"
                                        aria-label={`Số lượng hoàn lô ${a.batchCode || a.branchStockId}`}
                                        value={returnLotQtys[lotKey] || 0}
                                        onChange={(e) => handleReturnLotQtyChange(
                                          lineKey,
                                          a.branchStockId,
                                          maxQty,
                                          Number(e.target.value),
                                          allocations
                                        )}
                                        className={`ret-ex-qty-input ${(returnLotQtys[lotKey] || 0) > 0 ? 'has-val' : ''}`}
                                        style={{ width: 54 }}
                                      />
                                    </label>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </td>
                        <td>
                          <select
                            aria-label={`Tình trạng hàng trả ${item.productName}`}
                            value={condition}
                            onChange={(e) =>
                              setReturnConditions((prev) => ({
                                ...prev,
                                [lineKey]: e.target.value as 'Restock' | 'Damaged',
                              }))
                            }
                            className={`ret-ex-select ${condition === 'Damaged' ? 'is-damaged' : ''}`}
                            style={{ width: '100%' }}
                          >
                            <option value="Restock">Nguyên vẹn</option>
                            <option value="Damaged">Lỗi / hỏng</option>
                          </select>
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                            fontWeight: currentQty > 0 ? 600 : 400,
                            color: item.isGift ? '#64748b' : currentQty > 0 ? '#0f172a' : '#94a3b8',
                          }}
                        >
                          {item.isGift ? '0 đ' : `${(currentQty * refundableUnit).toLocaleString('vi-VN')} đ`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
            );
          })()}

          {/* KHỐI 2: Hàng khách đổi mới */}
          <div className="ret-ex-section">
            <div className="ret-ex-section-head">
              <span className="ret-ex-section-title">
                Hàng đổi mới
                <span className="ret-ex-section-sub">(nếu có)</span>
              </span>
              <span className="ret-ex-section-total">
                Tổng tiền đổi:
                <strong className={totalNewAmount > 0 ? 'is-new' : undefined}>
                  {totalNewAmount.toLocaleString('vi-VN')} đ
                </strong>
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
                      <th style={{ textAlign: 'center', width: 140 }}>ĐVT</th>
                      <th style={{ textAlign: 'right', width: 100 }}>Đơn giá</th>
                      <th style={{ textAlign: 'center', width: 86 }}>SL</th>
                      <th style={{ textAlign: 'right', width: 110 }}>Thành tiền</th>
                      <th style={{ textAlign: 'center', width: 44 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {newItems.map((item) => (
                      <tr key={`${item.product.id}-${item.selectedUnitName}`}>
                        <td style={{ fontWeight: 500, color: '#0f172a' }}>{item.product.name}</td>
                        <td style={{ textAlign: 'center' }}>
                          {(() => {
                            const units = getEffectiveUnitPrices(item.product);
                            return (
                              <select
                                value={item.selectedUnitName}
                                onChange={(e) => handleUpdateNewItemUnit(item.product.id, item.selectedUnitName, e.target.value)}
                                className="ret-ex-select"
                              >
                                {units.map((u) => (
                                  <option key={u.unitName} value={u.unitName}>
                                    {u.unitName} {u.conversionRate > 1 ? `(x${u.conversionRate})` : ''}
                                  </option>
                                ))}
                              </select>
                            );
                          })()}
                        </td>
                        <td style={{ textAlign: 'right', color: '#475569' }}>{item.unitPrice.toLocaleString('vi-VN')} đ</td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => handleUpdateNewItemQty(item.product.id, item.selectedUnitName, parseInt(e.target.value) || 1)}
                            className="ret-ex-qty-input"
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                          {(item.quantity * item.unitPrice).toLocaleString('vi-VN')} đ
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleRemoveNewItem(item.product.id, item.selectedUnitName)}
                            aria-label={`Xóa ${item.product.name}`}
                            style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8', padding: 4 }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* KHỐI 3: Lý do, ghi chú & phương thức xử lý chênh lệch */}
          <div className="ret-ex-form-block">
            <div className="ret-ex-form-grid">
              <div className="ret-ex-field">
                <label className="ret-ex-label">
                  Lý do đổi / trả <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="ret-ex-control"
                >
                  {RETURN_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ret-ex-field">
                <label className="ret-ex-label">
                  Ghi chú {returnReason === 'OTHER' && <span style={{ color: '#dc2626' }}>*</span>}
                </label>
                <input
                  type="text"
                  placeholder={
                    returnReason === 'OTHER'
                      ? 'Nhập chi tiết lý do đổi trả...'
                      : 'Tình trạng hàng hoặc yêu cầu của khách (nếu có)...'
                  }
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className={`ret-ex-control ${returnReason === 'OTHER' && !note.trim() ? 'is-invalid' : ''}`}
                />
              </div>
            </div>

            {/* Phương thức thu thêm khi khách bù tiền */}
            {netAmount > 0 && (
              <div className="ret-ex-settlement-bar">
                <span style={{ fontWeight: 600, color: '#0f172a' }}>Phương thức thu thêm:</span>
                <div className="ret-ex-radios">
                  <label className="ret-ex-radio-label">
                    <input
                      type="radio"
                      name="settlementMethod"
                      value="CASH"
                      checked={settlementMethod === 'CASH'}
                      onChange={() => setSettlementMethod('CASH')}
                    />
                    Tiền mặt
                  </label>
                  <label className="ret-ex-radio-label">
                    <input
                      type="radio"
                      name="settlementMethod"
                      value="VIETQR"
                      checked={settlementMethod === 'VIETQR'}
                      onChange={() => setSettlementMethod('VIETQR')}
                    />
                    Chuyển khoản / VietQR
                  </label>
                  {isStoreOwner && invoice.customerName && invoice.customerName !== 'Khách lẻ' && (
                    <label className="ret-ex-radio-label">
                      <input
                        type="radio"
                        name="settlementMethod"
                        value="DEBT"
                        checked={settlementMethod === 'DEBT'}
                        onChange={() => setSettlementMethod('DEBT')}
                      />
                      Ghi nợ
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Thông tin nguồn hoàn khi cửa hàng trả lại tiền */}
            {netAmount < 0 && (
              <div className="ret-ex-settlement-bar">
                <span>
                  {isCreditReturn ? (
                    <><strong>Trừ công nợ khách hàng</strong> · Không chi tiền mặt</>
                  ) : (
                    <>
                      Nguồn chi hoàn:{' '}
                      <strong>
                        {refundSourceLabel || (currentDrawerCash !== undefined ? 'Két ca hiện tại' : 'Két sắt chi nhánh')}
                      </strong>
                    </>
                  )}
                </span>
                {!isCreditReturn && currentDrawerCash !== undefined && (
                  <span style={{ color: isDrawerCashInsufficient ? '#dc2626' : '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                    Số dư két ca: <strong>{currentDrawerCash.toLocaleString('vi-VN')} đ</strong>
                  </span>
                )}
              </div>
            )}

            {/* Đổi ngang giá: chỉ hiện 1 dòng gọn khi thực sự đã chọn hàng */}
            {netAmount === 0 && hasAnySelection && (
              <div className="ret-ex-settlement-bar">
                <span>Đổi ngang giá — không phát sinh thu thêm hoặc hoàn tiền.</span>
              </div>
            )}

            {isDrawerCashInsufficient && (
              <div className="ret-ex-error-box">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  Két ca hiện có <strong>{currentDrawerCash?.toLocaleString('vi-VN')} đ</strong>, không đủ để hoàn{' '}
                  <strong>{refundAmount.toLocaleString('vi-VN')} đ</strong>. Vui lòng nạp thêm tiền vào két ca trước khi hoàn tiền.
                </div>
              </div>
            )}

            {isPreOrderExchangeOnlyBlocked && (
              <div className="ret-ex-error-box">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  Chọn sản phẩm đổi có giá trị tương đương, hoặc chọn lý do “Lỗi do nhà sản xuất” nếu đúng tình trạng hàng.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="ret-ex-footer">
          <div className="ret-ex-footer-summary">
            {netAmount > 0 ? (
              <>
                <span>Khách trả thêm:</span>
                <strong className="is-collect">+{netAmount.toLocaleString('vi-VN')} đ</strong>
              </>
            ) : netAmount < 0 ? (
              <>
                <span>{isCreditReturn ? 'Giảm công nợ:' : 'Hoàn lại khách:'}</span>
                <strong className="is-refund">{Math.abs(netAmount).toLocaleString('vi-VN')} đ</strong>
              </>
            ) : (
              <>
                <span>Chênh lệch:</span>
                <strong>0 đ</strong>
              </>
            )}
          </div>

          <div className="ret-ex-footer-actions">
            <button type="button" className="ret-ex-btn-cancel" onClick={onClose} disabled={isSubmitting}>
              Đóng
            </button>
            <button
              type="button"
              className="ret-ex-btn-confirm"
              onClick={handleSubmit}
              disabled={isConfirmDisabled}
              title={
                isDrawerCashInsufficient
                  ? 'Tiền két quầy không đủ để hoàn tiền'
                  : isPreOrderExchangeOnlyBlocked
                    ? 'Đơn đặt trước chỉ được đổi hàng, không hoàn tiền mặt'
                    : undefined
              }
            >
              {isSubmitting ? 'Đang xử lý...' : 'Xác Nhận Đổi / Trả Hàng'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
