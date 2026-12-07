import { useState, type FC } from 'react';
import { AlertTriangle, ShoppingBag, Trash2, Plus, Minus, Pencil, Calendar, X } from 'lucide-react';
import type { CartItem, Product } from '../types/pos.types';
import { PosSelectDropdown } from './PosSelectDropdown';
import { formatPosStockByUnit } from '../api/posOrderApi';

/** Bỏ phần chú thích trong ngoặc của tên đơn vị tính để hiển thị gọn trên giỏ hàng. */
const cleanUnitName = (name: string) => name.replace(/\s*\([^)]*\)/g, '').trim() || name.trim();

/** Định dạng ngày ISO (YYYY-MM-DD) sang định dạng dd/MM/yyyy của Việt Nam. */
const formatIsoDateVi = (value?: string): string => {
  if (!value) return '';
  const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('vi-VN');
};

export interface CartStockViolation {
  requestedBase: number;
  availableBase: number;
  maxUnitsForLine: number;
  unitLabel: string;
  message: string;
}

/** Xác định hệ số quy đổi về ĐVT cơ bản cho một dòng hàng trong giỏ POS. */
export function resolveCartItemConversionRate(item: CartItem): number {
  const matchedUnit = item.product.unitPrices?.find(
    (u) => (item.unitId && u.unitId === item.unitId) || u.unitName === item.unit
  );
  if (Number(matchedUnit?.conversionRate) > 0) {
    return Number(matchedUnit!.conversionRate);
  }
  if (
    item.unit.trim().toLowerCase() === (item.product.stockDisplayUnit || '').trim().toLowerCase() &&
    Number(item.product.purchaseToStockRate) > 1
  ) {
    return Number(item.product.purchaseToStockRate);
  }
  return 1;
}

/** Kiểm tra toàn bộ dòng hàng trong giỏ để phát hiện vượt tồn kho (cả theo tổng sản phẩm lẫn theo từng lô) nhằm chặn bán âm. */
export function getCartStockViolations(
  cart: CartItem[],
  heldBonusByKey?: Record<string, number>
): Record<string, CartStockViolation> {
  const violations: Record<string, CartStockViolation> = {};
  const productTotalBase = new Map<string, number>();
  const batchTotalBase = new Map<string, number>();

  for (const item of cart) {
    if (item.id.startsWith('manual-')) continue;
    const rate = resolveCartItemConversionRate(item);
    const reqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    productTotalBase.set(item.product.id, (productTotalBase.get(item.product.id) ?? 0) + reqBase);
    if (item.batchId) {
      const bKey = `${item.product.id}::${item.batchId}`;
      batchTotalBase.set(bKey, (batchTotalBase.get(bKey) ?? 0) + reqBase);
    }
  }

  for (const item of cart) {
    if (item.id.startsWith('manual-')) continue;
    const rate = resolveCartItemConversionRate(item);
    const lineReqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    const matchedUnit = item.product.unitPrices?.find(
      (u) => (item.unitId && u.unitId === item.unitId) || u.unitName === item.unit
    );
    const unitLabel = (matchedUnit?.unitName || item.unit || item.product.baseUnit || '').trim();

    // Cộng thêm phần tồn mà chính tab hiện tại đang giữ (Hold Draft / PendingPayment) để không tự chặn chính giỏ hàng của mình
    const heldProdBonus = Math.max(0, Number(heldBonusByKey?.[item.product.id]) || 0);
    const prodAvail = Math.max(0, Number(item.product.quantityOnHand) || 0) + heldProdBonus;
    const prodUsed = productTotalBase.get(item.product.id) ?? lineReqBase;
    const otherProdBase = Math.max(0, prodUsed - lineReqBase);
    const prodExceeds = prodUsed > prodAvail + 1e-6;

    const hasBatchLimit = Boolean(item.batchId && item.availableQty != null);
    const bKey = item.batchId ? `${item.product.id}::${item.batchId}` : '';
    const heldBatchBonus = hasBatchLimit ? Math.max(0, Number(heldBonusByKey?.[bKey]) || 0) : 0;
    const batchAvail = hasBatchLimit ? Math.max(0, Number(item.availableQty) || 0) + heldBatchBonus : Infinity;
    const batchUsed = hasBatchLimit ? (batchTotalBase.get(bKey) ?? lineReqBase) : 0;
    const otherBatchBase = hasBatchLimit ? Math.max(0, batchUsed - lineReqBase) : 0;
    const batchExceeds = hasBatchLimit && batchUsed > batchAvail + 1e-6;

    if (!prodExceeds && !batchExceeds) continue;

    // Tính số lượng tối đa còn lại cho riêng dòng này (trừ đi các dòng khác cùng sản phẩm/lô trong giỏ)
    const remainingProdForLine = Math.max(0, prodAvail - otherProdBase);
    const remainingBatchForLine = hasBatchLimit ? Math.max(0, batchAvail - otherBatchBase) : Infinity;
    const remainingForLine = Math.min(remainingProdForLine, remainingBatchForLine);

    let maxUnitsForLine: number;
    if (item.product.sellRawByWeight) {
      maxUnitsForLine = Math.max(0, Math.floor(((remainingForLine + 1e-6) / rate) * 1000) / 1000);
    } else {
      maxUnitsForLine = Math.max(0, Math.floor((remainingForLine + 1e-6) / rate));
    }

    // Xác định ngưỡng tồn bị vượt chặt hơn (theo lô đích danh hay theo tổng tồn sản phẩm)
    const isBatchTighter = batchExceeds && (!prodExceeds || batchAvail <= prodAvail);
    let availableBase = prodAvail;
    let requestedBase = prodUsed;
    if (isBatchTighter) {
      availableBase = batchAvail;
      requestedBase = batchUsed;
    }

    const stockText = formatPosStockByUnit(availableBase, unitLabel, rate, item.product.baseUnit);
    let message = `Không đủ tồn kho cho "${item.product.name}" (còn ${stockText})`;
    if (maxUnitsForLine > 0) {
      message = `Không đủ tồn kho cho "${item.product.name}" (còn ${stockText}, tối đa ${maxUnitsForLine} ${unitLabel})`;
    }

    violations[item.id] = {
      requestedBase,
      availableBase,
      maxUnitsForLine,
      unitLabel,
      message,
    };
  }

  return violations;
}

interface Props {
  cart: CartItem[];
  onUpdateQuantity: (id: string, quantity: number) => void;
  onRemoveItem: (id: string) => void;
  onUpdateItemUnit?: (id: string, unitName: string, price: number, unitId?: string) => void;
  onOpenInventoryLookup?: (product?: Product, cartItemId?: string) => void;
  onOpenUnitSelect?: (item: CartItem) => void;
  onDuplicateItemLine?: (item: CartItem) => void;
  onClearItemBatch?: (id: string) => void;
  onAddSalesLine?: () => void;
  onUpdateManualItem?: (
    id: string,
    patch: {
      sku?: string;
      name?: string;
      unit?: string;
      unitId?: string;
      conversionRate?: number;
      unitPrice?: number;
      costPrice?: number;
      category?: string;
      hasBatches?: boolean;
      expiryDate?: string;
    }
  ) => void;
  onManualSkuLookup?: (id: string, code: string) => void;
  categories?: Array<string | { id: string; name: string }>;
  orderNote: string;
  onOrderNoteChange: (note: string) => void;
  stockViolations?: Record<string, CartStockViolation>;
  heldBonusByKey?: Record<string, number>;
}

export const PosCartTable: FC<Props> = ({
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onUpdateItemUnit,
  onOpenInventoryLookup,
  onOpenUnitSelect,
  onDuplicateItemLine,
  onClearItemBatch,
  onAddSalesLine,
  onUpdateManualItem,
  onManualSkuLookup,
  categories = [],
  orderNote,
  onOrderNoteChange,
  stockViolations = {},
  heldBonusByKey,
}) => {
  const [customCategories, setCustomCategories] = useState<string[]>([]);

  const distinctUnitsByProduct = new Map<string, Set<string>>();
  for (const cartItem of cart) {
    if (cartItem.id.startsWith('manual-')) continue;
    const unitKey = (cartItem.unitId || cartItem.unit || '').trim().toLowerCase();
    let unitSet = distinctUnitsByProduct.get(cartItem.product.id);
    if (!unitSet) {
      unitSet = new Set<string>();
      distinctUnitsByProduct.set(cartItem.product.id, unitSet);
    }
    if (unitKey) unitSet.add(unitKey);
  }

  const categoryOptions = Array.from(
    new Set([
      ...categories
        .map((c) => (typeof c === 'string' ? c : c.name).trim())
        .filter((c) => c && c.toLowerCase() !== 'tất cả'),
      ...customCategories,
      'Khác',
    ])
  );

  return (
    <div className="pos-kv-cart-wrap">
      {/* Danh sách thẻ sản phẩm — mỗi đơn vị / dòng bán hiển thị thành 1 thẻ riêng rõ ràng */}
      <div className="pos-kv-cart-list">
        {cart.length > 0 ? (
          <>
            {cart.map((item, index) => {
              const discountPerUnit = Math.max(0, item.unitPrice - item.actualPrice);
              const hasFefoDiscount = Boolean((item.fefoDiscountPercent || 0) > 0);
              // Tồn hiển thị cho dòng hàng = Tồn DB hiện có + phần chính tab này đang giữ (Hold)
              const useBatchStock = Boolean(item.batchId && item.availableQty != null);
              let heldBonus = 0;
              let rawStockQty = item.product.quantityOnHand;
              if (useBatchStock) {
                heldBonus = Math.max(0, Number(heldBonusByKey?.[`${item.product.id}::${item.batchId}`]) || 0);
                rawStockQty = item.availableQty ?? 0;
              } else {
                heldBonus = Math.max(0, Number(heldBonusByKey?.[item.product.id]) || 0);
              }
              const baseAvailableQty = rawStockQty + heldBonus;
              const selectedUnitRate = resolveCartItemConversionRate(item);
              const allowDecimal = Boolean(item.product.sellRawByWeight);
              const stepValue = allowDecimal ? 0.5 : 1;
              const minQty = allowDecimal ? 0.01 : 1;
              let stockQtyInSelectedUnit: number;
              if (allowDecimal) {
                stockQtyInSelectedUnit = Math.max(
                  0,
                  Math.round((baseAvailableQty / Math.max(1, selectedUnitRate)) * 1000) / 1000
                );
              } else {
                stockQtyInSelectedUnit = Math.max(
                  0,
                  Math.floor((baseAvailableQty + 1e-6) / Math.max(1, selectedUnitRate))
                );
              }
              const stockQtyText = stockQtyInSelectedUnit.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
              const stockViolation = stockViolations[item.id];
              const isManual = item.id.startsWith('manual-');
              const canDuplicateLine = Boolean(!isManual && onDuplicateItemLine);
              const distinctUnitsInCart = distinctUnitsByProduct.get(item.product.id)?.size ?? 0;
              const canChangeUnit = Boolean(
                item.product.unitPrices &&
                  item.product.unitPrices.length > 1 &&
                  distinctUnitsInCart < 2
              );

              return (
                <div
                  key={item.id}
                  className={`pos-kv-item-card ${stockViolation ? 'has-error' : ''}`}
                >
                  {/* Hàng 1: STT · Xóa · SKU · Tên sản phẩm · Đơn vị tính · Nút + thêm dòng mới */}
                  <div className="pos-kv-item-main">
                    <span className="pos-kv-item-index">{index + 1}</span>

                    <button
                      type="button"
                      className="pos-kv-item-del"
                      onClick={() => onRemoveItem(item.id)}
                      title="Xóa sản phẩm"
                      aria-label="Xóa sản phẩm"
                    >
                      <Trash2 size={15} />
                    </button>

                    <span className="pos-kv-item-sku">
                      {isManual ? (
                        <input
                          type="text"
                          value={item.product.sku}
                          onChange={(e) => onUpdateManualItem?.(item.id, { sku: e.target.value })}
                          onBlur={(e) => {
                            const code = e.target.value.trim();
                            if (code && !item.matchedProductId) {
                              onManualSkuLookup?.(item.id, code);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const code = item.product.sku.trim();
                              if (code) onManualSkuLookup?.(item.id, code);
                            }
                          }}
                          placeholder="Mã hàng / Barcode"
                          className="pos-kv-underline-input"
                          style={{ width: 118, textAlign: 'left', fontWeight: 500, fontSize: 12.5 }}
                          autoFocus
                        />
                      ) : (
                        item.product.sku
                      )}
                    </span>

                    <div className="pos-kv-item-name" title={item.product.name}>
                      {isManual ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                          <input
                            type="text"
                            value={item.product.name}
                            onChange={(e) => onUpdateManualItem?.(item.id, { name: e.target.value })}
                            placeholder="Nhập tên hàng..."
                            className="pos-kv-underline-input"
                            style={{ flex: 1, minWidth: 0, textAlign: 'left', fontWeight: 500 }}
                          />
                          {item.matchedProductId && (
                            <span
                              className="pos-kv-matched-pill"
                              title="Đã tự động điền thông tin từ danh mục hệ thống"
                            >
                              Có sẵn
                            </span>
                          )}
                        </div>
                      ) : (
                        item.product.name
                      )}
                    </div>

                    {/* Đơn vị tính ngay hàng tên sản phẩm */}
                    <div className="pos-kv-item-unit">
                      {isManual ? (
                        item.matchedProductId && item.product.unitPrices && item.product.unitPrices.length > 1 ? (
                          <PosSelectDropdown
                            value={item.unitId || item.unit}
                            options={item.product.unitPrices.map((u) => ({
                              value: u.unitId || u.unitName,
                              label: cleanUnitName(u.unitName),
                            }))}
                            onChange={(val) => {
                              const matched = item.product.unitPrices?.find(
                                (u) => (u.unitId && u.unitId === val) || u.unitName === val
                              );
                              if (matched) {
                                onUpdateManualItem?.(item.id, {
                                  unit: matched.unitName,
                                  unitId: matched.unitId,
                                  conversionRate: matched.conversionRate,
                                  unitPrice: matched.price,
                                });
                              }
                            }}
                            title="Đổi đơn vị tính"
                            ariaLabel="Đổi đơn vị tính"
                            variant="pill"
                            minWidth={96}
                          />
                        ) : (
                          <input
                            type="text"
                            value={item.unit}
                            onChange={(e) => onUpdateManualItem?.(item.id, { unit: e.target.value })}
                            placeholder="ĐVT"
                            className="pos-kv-underline-input"
                            style={{ width: 58, textAlign: 'center', fontWeight: 500 }}
                          />
                        )
                      ) : canChangeUnit ? (
                        <PosSelectDropdown
                          value={item.unitId || item.unit}
                          options={item.product.unitPrices!.map((u) => ({
                            value: u.unitId || u.unitName,
                            label: cleanUnitName(u.unitName),
                          }))}
                          onChange={(val) => {
                            const matched = item.product.unitPrices?.find(
                              (u) => (u.unitId && u.unitId === val) || u.unitName === val
                            );
                            if (matched && onUpdateItemUnit) {
                              onUpdateItemUnit(item.id, matched.unitName, matched.price, matched.unitId);
                            }
                          }}
                          title="Đổi đơn vị tính"
                          ariaLabel="Đổi đơn vị tính"
                          variant="pill"
                          minWidth={96}
                        />
                      ) : (
                        <span className="pos-kv-unit-pill">{cleanUnitName(item.unit)}</span>
                      )}
                    </div>

                    {/* Nút + trên hàng tên SP: thêm dòng mới cho sản phẩm này (đổi ĐVT hoặc chọn lô riêng) */}
                    {canDuplicateLine && (
                      <button
                        type="button"
                        className="pos-kv-item-plus"
                        onClick={() => onDuplicateItemLine?.(item)}
                        title="Thêm 1 dòng mới cho sản phẩm này"
                        aria-label="Thêm dòng sản phẩm"
                      >
                        <Plus size={16} />
                      </button>
                    )}
                  </div>

                  {/* Hàng 2: Bộ chỉnh số lượng (− [SL] +) bên trái, Đơn giá & Thành tiền bên phải */}
                  <div className="pos-kv-item-controls">
                    <div className="pos-kv-qty-stepper">
                      <button
                        type="button"
                        className="pos-kv-qty-step-btn"
                        disabled={item.quantity <= minQty}
                        onClick={() => {
                          const nextQty = Math.round((item.quantity - stepValue) * 1000) / 1000;
                          onUpdateQuantity(item.id, Math.max(minQty, nextQty));
                        }}
                        title={allowDecimal ? 'Giảm số lượng (-0.5)' : 'Giảm số lượng (-1)'}
                        aria-label="Giảm số lượng"
                      >
                        <Minus size={13} />
                      </button>

                      <div className="pos-kv-item-qty">
                        <input
                          type="number"
                          min={minQty}
                          max={999}
                          step={allowDecimal ? 'any' : 1}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) onUpdateQuantity(item.id, val);
                          }}
                          className={`pos-kv-underline-input ${stockViolation ? 'is-error' : ''}`}
                          title={stockViolation ? stockViolation.message : allowDecimal ? 'Số lượng (hỗ trợ số lẻ)' : 'Số lượng'}
                          aria-label="Số lượng"
                        />
                      </div>

                      <button
                        type="button"
                        className="pos-kv-qty-step-btn"
                        disabled={item.quantity >= 999}
                        onClick={() => {
                          const nextQty = Math.round((item.quantity + stepValue) * 1000) / 1000;
                          onUpdateQuantity(item.id, Math.min(999, nextQty));
                        }}
                        title={allowDecimal ? 'Tăng số lượng (+0.5)' : 'Tăng số lượng (+1)'}
                        aria-label="Tăng số lượng"
                      >
                        <Plus size={13} />
                      </button>
                    </div>

                    <div className="pos-kv-item-pricing">
                      {/* Đơn giá */}
                      <div className="pos-kv-item-price">
                        {isManual ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            value={item.unitPrice ? item.unitPrice.toLocaleString('vi-VN') : ''}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              onUpdateManualItem?.(item.id, { unitPrice: digits ? Number(digits) : 0 });
                            }}
                            placeholder="Đơn giá"
                            className="pos-kv-underline-input"
                            style={{ width: 96, textAlign: 'right' }}
                          />
                        ) : discountPerUnit > 0 ? (
                          <div className="pos-kv-price-discounted">
                            <span className="pos-kv-price-old">{item.unitPrice.toLocaleString('vi-VN')}</span>
                            <span className="pos-kv-price-new">{item.actualPrice.toLocaleString('vi-VN')}</span>
                          </div>
                        ) : (
                          <span className="pos-kv-price-plain">{item.unitPrice.toLocaleString('vi-VN')}</span>
                        )}
                      </div>

                      {/* Thành tiền */}
                      <div className="pos-kv-item-total">
                        {item.totalAmount.toLocaleString('vi-VN')}
                      </div>
                    </div>
                  </div>

                  {/* Hàng 3: Chip lô (có × bỏ chọn) · Chọn lô · Tồn kho (hoặc Danh mục / Giá vốn / Theo lô / HSD cho dòng thủ công) */}
                  <div className="pos-kv-item-batch-row">
                    {isManual ? (
                      <>
                        <PosSelectDropdown
                          value={item.product.category || 'Khác'}
                          options={categoryOptions.map((cat) => ({ value: cat, label: cat }))}
                          onChange={(val) => onUpdateManualItem?.(item.id, { category: val })}
                          title="Danh mục hàng hóa"
                          ariaLabel="Danh mục hàng hóa"
                          variant="underline"
                          width={116}
                          minWidth={210}
                          searchable
                          searchPlaceholder="Tìm hoặc thêm..."
                          addNewLabel="Thêm danh mục"
                          onAddNew={(newCat) => {
                            const trimmed = newCat.trim();
                            if (!trimmed) return;
                            setCustomCategories((prev) =>
                              prev.some((c) => c.toLowerCase() === trimmed.toLowerCase()) ? prev : [...prev, trimmed]
                            );
                            onUpdateManualItem?.(item.id, { category: trimmed });
                          }}
                        />

                        <input
                          type="text"
                          inputMode="numeric"
                          value={item.product.costPrice ? item.product.costPrice.toLocaleString('vi-VN') : ''}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            onUpdateManualItem?.(item.id, { costPrice: digits ? Number(digits) : 0 });
                          }}
                          placeholder="Giá vốn"
                          className="pos-kv-underline-input"
                          style={{ width: 72, textAlign: 'right', fontSize: 12.5 }}
                          title="Giá vốn"
                          aria-label="Giá vốn"
                        />

                        <label
                          className="pos-kv-batch-toggle"
                          title="Bật nếu sản phẩm quản lý theo lô / hạn sử dụng"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(item.product.hasBatches)}
                            onChange={(e) =>
                              onUpdateManualItem?.(item.id, {
                                hasBatches: e.target.checked,
                                expiryDate: e.target.checked ? (item.expiryDate || '') : '',
                              })
                            }
                          />
                          <span>Theo lô</span>
                        </label>

                        {item.product.hasBatches && (
                          <div
                            className={`pos-kv-expiry-picker ${item.expiryDate ? 'has-value' : ''}`}
                            title={
                              item.expiryDate
                                ? `Hạn sử dụng: ${formatIsoDateVi(item.expiryDate)} (bấm để đổi)`
                                : 'Chọn hạn sử dụng'
                            }
                          >
                            <Calendar size={13} className="pos-kv-expiry-icon" />
                            <span className="pos-kv-expiry-text">
                              {item.expiryDate ? formatIsoDateVi(item.expiryDate) : 'Chọn HSD'}
                            </span>
                            <input
                              type="date"
                              value={item.expiryDate ? item.expiryDate.slice(0, 10) : ''}
                              onChange={(e) => onUpdateManualItem?.(item.id, { expiryDate: e.target.value })}
                              onClick={(e) => {
                                try {
                                  (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                                } catch {
                                  // fallback to browser default date picker
                                }
                              }}
                              className="pos-kv-expiry-native"
                              aria-label="Hạn sử dụng"
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {item.batchId && item.batchCode && (
                          <span className="pos-kv-batch-chip">
                            <span>
                              {item.batchCode}
                              {item.expiryDate ? ` - ${formatIsoDateVi(item.expiryDate)}` : ''}
                            </span>
                            {onClearItemBatch && (
                              <button
                                type="button"
                                className="pos-kv-batch-chip-clear"
                                onClick={() => onClearItemBatch(item.id)}
                                title="Bỏ chọn lô (chuyển về tự động FEFO)"
                                aria-label="Bỏ chọn lô"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </span>
                        )}

                        {onOpenInventoryLookup && (
                          <button
                            type="button"
                            className="pos-kv-batch-link"
                            onClick={() => onOpenInventoryLookup(item.product, item.id)}
                          >
                            Chọn lô
                          </button>
                        )}

                        {onOpenUnitSelect &&
                          item.product.unitPrices &&
                          item.product.unitPrices.length > 1 && (
                            <button
                              type="button"
                              className="pos-kv-batch-link"
                              onClick={() => onOpenUnitSelect(item)}
                              title="Chọn hoặc thêm đơn vị tính khác cho sản phẩm này"
                            >
                              Đơn vị tính
                            </button>
                          )}

                        {stockViolation ? (
                          <span className="pos-kv-stock-error" title={stockViolation.message}>
                            <AlertTriangle size={12} />
                            {stockViolation.message}
                          </span>
                        ) : (
                          <span className="pos-kv-stock-meta">
                            Tồn: {stockQtyText} {cleanUnitName(item.unit)}
                            {selectedUnitRate > 1 ? ` (×${selectedUnitRate} ${cleanUnitName(item.product.baseUnit || '')})` : ''}
                          </span>
                        )}

                        {hasFefoDiscount && (
                          <span className="pos-kv-fefo-tag">
                            -{item.fefoDiscountPercent}%
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          <div className="pos-kv-empty-cart">
            <ShoppingBag size={36} strokeWidth={1.5} />
            <div>Chưa có sản phẩm trong hóa đơn</div>
            <span>Quét mã vạch, tìm hàng hóa hoặc chuyển sang Bán thường ở góc dưới trái</span>
          </div>
        )}
      </div>

      {/* Thanh đáy cột trái: nút + thêm dòng bán mới + ô ghi chú đơn hàng */}
      <div className="pos-kv-bottom-row">
        <button
          type="button"
          className="pos-kv-add-line-btn"
          onClick={() => {
            if (onAddSalesLine) {
              onAddSalesLine();
            } else {
              const inputEl = document.getElementById('product_search') as HTMLInputElement | null;
              inputEl?.focus();
            }
          }}
          title="Thêm dòng bán mới"
          aria-label="Thêm dòng bán hàng"
        >
          <Plus size={18} strokeWidth={2.2} />
        </button>

        <div className="pos-kv-note-bar">
          <Pencil size={14} className="pos-kv-note-icon" />
          <input
            type="text"
            value={orderNote}
            onChange={(e) => onOrderNoteChange(e.target.value)}
            maxLength={500}
            placeholder="Ghi chú đơn hàng"
            className="pos-kv-note-input"
          />
        </div>
      </div>
    </div>
  );
};
