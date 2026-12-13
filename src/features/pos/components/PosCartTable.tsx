import { useState, useRef, useEffect, useCallback, useMemo, type FC, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Barcode, ShoppingBag, Trash2, Plus, Minus, Pencil, Calendar, X } from 'lucide-react';
import type { CartItem, Product } from '../types/pos.types';
import { PosSelectDropdown } from './PosSelectDropdown';
import { getProductUnitOptions, type PosUnitOption } from './modals/PosUnitSelectModal';
import { formatPosStockByUnit, type PosInventoryBatchDto } from '../api/posOrderApi';

/** Ngày hiện tại theo múi giờ Việt Nam (UTC+7) định dạng YYYY-MM-DD để đối chiếu hạn sử dụng khớp với BE. */
export const getTodayVnIso = (): string =>
  new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const NEW_MANUAL_BATCH_VALUE = '__NEW__';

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

/** Lọc danh sách lô còn hạn (>= hôm nay theo giờ VN), loại trùng theo ngày HSD và sắp xếp FEFO tăng dần. */
const getValidBranchBatches = (
  batches?: PosInventoryBatchDto[],
  todayVn = getTodayVnIso()
): PosInventoryBatchDto[] => {
  if (!batches?.length) return [];
  const seenExp = new Set<string>();
  const valid: PosInventoryBatchDto[] = [];
  for (const b of batches) {
    const iso = (b.expiryDate || '').trim().slice(0, 10);
    if (!iso || iso < todayVn || seenExp.has(iso)) continue;
    seenExp.add(iso);
    valid.push(b);
  }
  valid.sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || ''));
  return valid;
};

interface CartStockViolation {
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

/** Kiểm tra toàn bộ dòng hàng trong giỏ để phát hiện vượt tồn kho (cả theo tổng sản phẩm và từng lô) nhằm chặn bán âm. */
export function getCartStockViolations(
  cart: CartItem[],
  heldBonusByKey?: Record<string, number>
): Record<string, CartStockViolation> {
  const violations: Record<string, CartStockViolation> = {};
  const productTotalBase = new Map<string, number>();
  const batchTotalBase = new Map<string, number>();

  for (const item of cart) {
    // Dòng nhập hàng nhanh (manual-) sẽ tự nhập kho (quickStockIn/quickCreate) khi thanh toán -> không chặn tồn kho
    if (item.id.startsWith('manual-')) continue;
    const productId = item.matchedProductId || item.product.id;
    const rate = resolveCartItemConversionRate(item);
    const reqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    productTotalBase.set(productId, (productTotalBase.get(productId) ?? 0) + reqBase);
    if (item.batchId) {
      const bKey = `${productId}::${item.batchId}`;
      batchTotalBase.set(bKey, (batchTotalBase.get(bKey) ?? 0) + reqBase);
    }
  }

  for (const item of cart) {
    if (item.id.startsWith('manual-')) continue;
    const productId = item.matchedProductId || item.product.id;
    const rate = resolveCartItemConversionRate(item);
    const lineReqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    const matchedUnit = item.product.unitPrices?.find(
      (u) => (item.unitId && u.unitId === item.unitId) || u.unitName === item.unit
    );
    const unitLabel = (matchedUnit?.unitName || item.unit || item.product.baseUnit || '').trim();

    // Tồn khả dụng của tab hiện tại = Tồn DB + phần chính tab đang giữ cho đơn chờ chuyển khoản VietQR (PendingPayment)
    const heldProdBonus = Math.max(0, Number(heldBonusByKey?.[productId]) || 0);
    const prodAvail = Math.max(0, (Number(item.product.quantityOnHand) || 0) + heldProdBonus);
    const prodUsed = productTotalBase.get(productId) ?? lineReqBase;
    const otherProdBase = Math.max(0, prodUsed - lineReqBase);
    const prodExceeds = prodUsed > prodAvail + 1e-6;

    const hasBatchLimit = Boolean(item.batchId && item.availableQty != null);
    const bKey = item.batchId ? `${productId}::${item.batchId}` : '';
    const heldBatchBonus = hasBatchLimit ? Math.max(0, Number(heldBonusByKey?.[bKey]) || 0) : 0;
    const batchAvail = hasBatchLimit
      ? Math.max(0, (Number(item.availableQty) || 0) + heldBatchBonus)
      : Infinity;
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

/** Kiểm tra dòng nhập hàng nhanh (manual-): bắt buộc tên hàng, số lượng hợp lệ, giá bán > 0, giá vốn > 0 và lô/HSD hợp lệ (giống Tạo phiếu nhập). */
export function validateManualCartItems(cart: CartItem[]): string | null {
  const todayVn = getTodayVnIso();
  for (const item of cart) {
    if (!item.id.startsWith('manual-')) continue;
    const trimmedName = item.product.name.trim();
    if (!trimmedName) {
      return 'Vui lòng chọn sản phẩm có sẵn hoặc nhập tên hàng cho dòng nhập nhanh.';
    }
    if (!item.product.sellRawByWeight && !Number.isInteger(item.quantity)) {
      return `Sản phẩm "${trimmedName}" không cho phép nhập số lượng thập phân.`;
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice <= 0) {
      return `Vui lòng nhập giá bán lớn hơn 0 cho "${trimmedName}".`;
    }
    if (!Number.isFinite(item.product.costPrice) || item.product.costPrice <= 0) {
      return `Vui lòng nhập giá vốn lớn hơn 0 cho "${trimmedName}".`;
    }
    if (item.product.hasBatches) {
      const expIso = (item.expiryDate || '').trim().slice(0, 10);
      if (!expIso) {
        return `Sản phẩm "${trimmedName}" đang quản lý theo lô — vui lòng chọn lô hoặc nhập hạn sử dụng.`;
      }
      if (expIso < todayVn) {
        return `Sản phẩm "${trimmedName}" có hạn sử dụng ở trong quá khứ (${formatIsoDateVi(expIso)}), không thể nhập kho.`;
      }
    }
  }
  return null;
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
  onSelectManualProduct?: (id: string, product: Product, selectedUnit?: PosUnitOption) => void;
  manualProductBatchesById?: Record<string, PosInventoryBatchDto[]>;
  catalogProducts?: Product[];
  categories?: Array<string | { id: string; name: string }>;
  orderNote: string;
  onOrderNoteChange: (note: string) => void;
  stockViolations?: Record<string, CartStockViolation>;
  heldBonusByKey?: Record<string, number>;
}

/** Ô search nhanh inline (gõ tên / SKU / quét barcode) hiện thẳng danh sách ĐVT giống Lập phiếu nhập. */
const ManualProductQuickSearch: FC<{
  item: CartItem;
  catalogProducts: Product[];
  onChangeName: (name: string) => void;
  onPickProduct: (product: Product, unit: PosUnitOption) => void;
  onLookupCode?: (code: string) => void;
}> = ({ item, catalogProducts, onChangeName, onPickProduct, onLookupCode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const query = (item.product.name || '').trim().toLowerCase();

  const matchedEntries = useMemo(() => {
    const entries: Array<{ product: Product; unit: PosUnitOption }> = [];
    const sourceList = query ? catalogProducts : catalogProducts.slice(0, 12);
    for (const p of sourceList) {
      const units = getProductUnitOptions(p);
      if (query) {
        const hay = [
          p.name || '',
          p.sku || '',
          p.barcode || '',
          ...units.map((u) => `${u.unitName} ${u.barcode || ''}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) continue;
      }
      for (const u of units) {
        entries.push({ product: p, unit: u });
        if (entries.length >= 24) return entries;
      }
    }
    return entries;
  }, [catalogProducts, query]);

  /** Tính toán vị trí và chiều mở (trên/dưới) của dropdown Portal theo khung nhìn hiện tại. */
  const updateMenuPosition = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const gap = 4;
    const menuWidth = Math.max(360, rect.width);
    const clampedLeft = Math.max(margin, Math.min(rect.left, window.innerWidth - menuWidth - margin));
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, (openUpward ? spaceAbove : spaceBelow) - gap));
    setMenuStyle({
      position: 'fixed',
      left: clampedLeft,
      top: openUpward ? 'auto' : rect.bottom + gap,
      bottom: openUpward ? window.innerHeight - rect.top + gap : 'auto',
      width: Math.min(menuWidth, window.innerWidth - margin * 2),
      maxHeight,
      zIndex: 10050,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleReposition = () => updateMenuPosition();
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  const pickEntry = (prod: Product, unit: PosUnitOption) => {
    onPickProduct(prod, unit);
    setIsOpen(false);
  };

  /** Xử lý phím điều hướng dropdown và tự động khớp sản phẩm / tra cứu mã vạch khi nhấn Enter. */
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      if (matchedEntries.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % matchedEntries.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      if (matchedEntries.length > 0) {
        setHighlightedIdx((prev) => (prev <= 0 ? matchedEntries.length - 1 : prev - 1));
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const raw = (item.product.name || '').trim();
      if (!raw) return;
      const lower = raw.toLowerCase();

      // Ưu tiên khớp chính xác barcode ĐVT / barcode gốc / SKU (máy quét mã vạch)
      const exact = matchedEntries.find(
        (entry) =>
          (entry.unit.barcode || '').trim().toLowerCase() === lower ||
          ((entry.product.barcode || '').trim().toLowerCase() === lower && entry.unit.isBaseUnit) ||
          ((entry.product.sku || '').trim().toLowerCase() === lower && entry.unit.isBaseUnit)
      );
      if (exact) {
        pickEntry(exact.product, exact.unit);
        return;
      }
      if (isOpen && matchedEntries.length > 0) {
        const picked = matchedEntries[Math.min(highlightedIdx, matchedEntries.length - 1)];
        pickEntry(picked.product, picked.unit);
        return;
      }
      const looksLikeCode = /^[0-9A-Za-z-_]{4,}$/.test(raw) && !/\s/.test(raw);
      if (looksLikeCode && onLookupCode) {
        onLookupCode(raw);
      }
      setIsOpen(false);
    }
  };

  return (
    <div className="pos-kv-quick-search-wrap" ref={wrapRef}>
      <Barcode size={14} className="pos-kv-quick-search-icon" />
      <input
        type="text"
        value={item.product.name}
        onChange={(e) => {
          onChangeName(e.target.value);
          setIsOpen(true);
          setHighlightedIdx(0);
        }}
        onFocus={() => {
          setIsOpen(true);
          setHighlightedIdx(0);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Tìm tên, SKU hoặc quét mã vạch sản phẩm..."
        aria-label="Tìm nhanh sản phẩm theo tên, SKU hoặc mã vạch"
        className="pos-kv-underline-input pos-kv-quick-search-input"
        autoComplete="off"
        autoFocus
      />

      {isOpen &&
        menuStyle &&
        catalogProducts.length > 0 &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Kết quả tìm nhanh sản phẩm"
            className="pos-kv-quick-search-menu"
            style={menuStyle}
          >
            {matchedEntries.length > 0 ? (
              matchedEntries.map(({ product: prod, unit }, idx) => {
                const rate = unit.conversionRate > 0 ? unit.conversionRate : 1;
                const stockInUnit = prod.sellRawByWeight
                  ? Math.floor((Math.max(0, prod.quantityOnHand) / rate) * 1000) / 1000
                  : Math.floor((Math.max(0, prod.quantityOnHand) + 1e-6) / rate);
                const isOut = prod.quantityOnHand <= 0 || stockInUnit <= 0;
                const isActive = idx === highlightedIdx;
                return (
                  <button
                    key={`${prod.id}::${unit.unitId || unit.unitName}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={`pos-kv-quick-search-option ${isActive ? 'is-active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => pickEntry(prod, unit)}
                  >
                    <div className="pos-kv-quick-search-main">
                      <div className="pos-kv-quick-search-top">
                        <span className="pos-kv-quick-search-name">{prod.name}</span>
                        <span className={`pos-kv-search-unit-badge ${unit.isBaseUnit ? 'is-base' : 'is-converted'}`}>
                          {unit.unitName}
                        </span>
                        <span className={`pos-kv-quick-search-stock ${isOut ? 'is-out' : ''}`}>
                          {prod.quantityOnHand > 0 ? `Tồn: ${stockInUnit}` : 'Hết tồn'}
                        </span>
                      </div>
                      <div className="pos-kv-quick-search-sub">
                        {prod.sku}
                        {unit.barcode ? ` · ${unit.barcode}` : prod.barcode && prod.barcode !== prod.sku ? ` · ${prod.barcode}` : ''}
                        {!unit.isBaseUnit && rate > 1 ? ` · 1 ${unit.unitName} = ${rate} ${prod.baseUnit}` : ''}
                      </div>
                    </div>
                    <span className="pos-kv-quick-search-price">
                      {unit.price.toLocaleString('vi-VN')}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="pos-kv-quick-search-empty">
                Không có trong danh mục — tiếp tục nhập để tạo mới khi thanh toán
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

/** Bảng giỏ hàng POS: hiển thị dòng hàng thường và dòng nhập nhanh (chọn ĐVT, lô/HSD, số lượng, tồn kho). */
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
  onSelectManualProduct,
  manualProductBatchesById = {},
  catalogProducts = [],
  categories = [],
  orderNote,
  onOrderNoteChange,
  stockViolations = {},
  heldBonusByKey,
}) => {
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [newBatchRowIds, setNewBatchRowIds] = useState<Record<string, boolean>>({});
  const todayVn = getTodayVnIso();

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
              // Tồn hiển thị cho dòng hàng = Tồn DB + phần chính tab đang giữ (PendingPayment VietQR)
              const stockProductId = item.matchedProductId || item.product.id;
              const useBatchStock = Boolean(item.batchId && item.availableQty != null);
              let heldBonus = 0;
              let rawStockQty = item.product.quantityOnHand;
              if (useBatchStock) {
                const batchKey = `${stockProductId}::${item.batchId}`;
                heldBonus = Math.max(0, Number(heldBonusByKey?.[batchKey]) || 0);
                rawStockQty = item.availableQty ?? 0;
              } else {
                heldBonus = Math.max(0, Number(heldBonusByKey?.[stockProductId]) || 0);
              }
              const baseAvailableQty = Math.max(0, rawStockQty + heldBonus);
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
              const isMatchedManual = Boolean(isManual && item.matchedProductId);
              const hasManualName = Boolean(item.product.name.trim());
              const missingManualPrice = isManual && hasManualName && (!Number.isFinite(item.unitPrice) || item.unitPrice <= 0);
              const missingManualCost = isManual && hasManualName && (!Number.isFinite(item.product.costPrice) || item.product.costPrice <= 0);
              const manualExpIso = (item.expiryDate || '').trim().slice(0, 10);
              const missingManualExpiry = Boolean(isManual && hasManualName && item.product.hasBatches && !manualExpIso);
              const pastManualExpiry = Boolean(isManual && hasManualName && item.product.hasBatches && manualExpIso && manualExpIso < todayVn);
              const invalidManualBatch = missingManualExpiry || pastManualExpiry;

              // Danh sách lô còn hạn hiện có tại chi nhánh cho sản phẩm đã khớp và có quản lý theo lô
              const existingManualBatches =
                isMatchedManual && item.product.hasBatches && item.matchedProductId
                  ? getValidBranchBatches(manualProductBatchesById[item.matchedProductId], todayVn)
                  : [];
              const newBatchStateKey = `${item.id}::${item.matchedProductId || ''}`;
              const matchesExistingLot = Boolean(
                manualExpIso && existingManualBatches.some((b) => (b.expiryDate || '').slice(0, 10) === manualExpIso)
              );
              const isAddingNewManualLot =
                existingManualBatches.length === 0 ||
                Boolean(newBatchRowIds[newBatchStateKey]) ||
                (Boolean(manualExpIso) && !matchesExistingLot);

              let manualValidationText = '';
              if (missingManualPrice && missingManualCost) {
                manualValidationText = 'Bắt buộc nhập giá vốn và giá bán (> 0)';
              } else if (missingManualPrice) {
                manualValidationText = 'Bắt buộc nhập giá bán (> 0)';
              } else if (missingManualCost) {
                manualValidationText = 'Bắt buộc nhập giá vốn (> 0)';
              } else if (pastManualExpiry) {
                manualValidationText = `HSD không được ở quá khứ (${formatIsoDateVi(manualExpIso)})`;
              } else if (missingManualExpiry) {
                manualValidationText = 'Bắt buộc chọn lô hoặc nhập HSD';
              }
              const hasMultipleUnits = Boolean(
                item.product.unitPrices && item.product.unitPrices.length > 1
              );
              const isBatchManaged = Boolean(item.product.hasBatches);
              const canDuplicateLine = Boolean(
                !isManual && onDuplicateItemLine && (isBatchManaged || hasMultipleUnits)
              );
              const distinctUnitsInCart = distinctUnitsByProduct.get(item.product.id)?.size ?? 0;
              const canChangeUnit = Boolean(hasMultipleUnits && distinctUnitsInCart < 2);

              return (
                <div
                  key={item.id}
                  className={`pos-kv-item-card ${stockViolation || manualValidationText ? 'has-error' : ''}`}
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

                    {isManual ? (
                      <>
                        <span className="pos-kv-item-sku">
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
                                if (code && !item.matchedProductId) onManualSkuLookup?.(item.id, code);
                              }
                            }}
                            placeholder="Mã / Barcode"
                            aria-label="Mã hàng hoặc Barcode"
                            className="pos-kv-underline-input"
                            style={{ width: 118, textAlign: 'left', fontWeight: 500, fontSize: 12.5 }}
                          />
                        </span>

                        <div className="pos-kv-item-name" style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                          <ManualProductQuickSearch
                            item={item}
                            catalogProducts={catalogProducts}
                            onChangeName={(nextName) => onUpdateManualItem?.(item.id, { name: nextName })}
                            onPickProduct={(prod, unit) => onSelectManualProduct?.(item.id, prod, unit)}
                            onLookupCode={(code) => {
                              onUpdateManualItem?.(item.id, { sku: code });
                              onManualSkuLookup?.(item.id, code);
                            }}
                          />
                          {item.matchedProductId && (
                            <span
                              className="pos-kv-matched-pill"
                              title="Đã tự động điền thông tin từ danh mục hệ thống — sẽ tự nhập nhanh khi thanh toán"
                            >
                              Có sẵn
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="pos-kv-item-sku">{item.product.sku}</span>
                        <div className="pos-kv-item-name" title={item.product.name}>
                          {item.product.name}
                        </div>
                      </>
                    )}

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
                            placeholder="Giá bán *"
                            className={`pos-kv-underline-input ${missingManualPrice ? 'is-error' : ''}`}
                            style={{ width: 96, textAlign: 'right' }}
                            title={missingManualPrice ? 'Bắt buộc nhập giá bán > 0' : 'Giá bán'}
                            aria-label="Giá bán"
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
                          placeholder="Giá vốn *"
                          className={`pos-kv-underline-input ${missingManualCost ? 'is-error' : ''}`}
                          style={{ width: 76, textAlign: 'right', fontSize: 12.5 }}
                          title={missingManualCost ? 'Bắt buộc nhập giá vốn > 0' : 'Giá vốn'}
                          aria-label="Giá vốn"
                        />

                        {/* Chỉ sản phẩm TẠO MỚI chưa có trong chi nhánh mới bật/tắt quản lý theo lô */}
                        {!isMatchedManual && (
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
                        )}

                        {/* SP có sẵn + bật quản lý theo lô: chọn lô có sẵn hoặc "+ Thêm lô mới" */}
                        {isMatchedManual && item.product.hasBatches && existingManualBatches.length > 0 && (
                          <PosSelectDropdown
                            value={isAddingNewManualLot ? NEW_MANUAL_BATCH_VALUE : manualExpIso}
                            placeholder="Chọn lô *"
                            options={[
                              ...existingManualBatches.map((b) => {
                                const iso = (b.expiryDate || '').slice(0, 10);
                                return {
                                  value: iso,
                                  label: `${b.batchCode} · HSD ${formatIsoDateVi(iso)} (Tồn: ${b.availableQty.toLocaleString('vi-VN', { maximumFractionDigits: 3 })})`,
                                };
                              }),
                              { value: NEW_MANUAL_BATCH_VALUE, label: '+ Thêm lô mới' },
                            ]}
                            onChange={(val) => {
                              if (val === NEW_MANUAL_BATCH_VALUE) {
                                setNewBatchRowIds((prev) => ({ ...prev, [newBatchStateKey]: true }));
                                onUpdateManualItem?.(item.id, { expiryDate: '' });
                                return;
                              }
                              setNewBatchRowIds((prev) => ({ ...prev, [newBatchStateKey]: false }));
                              onUpdateManualItem?.(item.id, { expiryDate: val });
                            }}
                            title="Chọn lô có sẵn hoặc thêm lô mới"
                            ariaLabel="Chọn lô nhập nhanh"
                            variant="underline"
                            width={158}
                            minWidth={240}
                          />
                        )}

                        {/* Hiện bộ chọn HSD khi: SP mới bật Theo lô, hoặc SP có sẵn bật Theo lô đang thêm lô mới */}
                        {item.product.hasBatches && (!isMatchedManual || isAddingNewManualLot) && (
                          <div
                            className={`pos-kv-expiry-picker ${manualExpIso ? 'has-value' : ''} ${invalidManualBatch ? 'is-error' : ''}`}
                            title={
                              pastManualExpiry
                                ? 'Hạn sử dụng không được nằm trong quá khứ'
                                : manualExpIso
                                  ? `Hạn sử dụng: ${formatIsoDateVi(manualExpIso)} (bấm để đổi)`
                                  : 'Bắt buộc chọn hạn sử dụng'
                            }
                          >
                            <Calendar size={13} className="pos-kv-expiry-icon" />
                            <span className="pos-kv-expiry-text">
                              {manualExpIso ? formatIsoDateVi(manualExpIso) : 'Chọn HSD *'}
                            </span>
                            <input
                              type="date"
                              min={todayVn}
                              value={manualExpIso}
                              onChange={(e) =>
                                onUpdateManualItem?.(item.id, { expiryDate: e.target.value })
                              }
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

                        {manualValidationText ? (
                          <span className="pos-kv-stock-error" title={manualValidationText}>
                            <AlertTriangle size={12} />
                            <span>{manualValidationText}</span>
                          </span>
                        ) : (
                          <span className="pos-kv-stock-meta" style={{ color: '#0f766e' }}>
                            {item.matchedProductId
                              ? `Nhập nhanh +${item.quantity} ${cleanUnitName(item.unit)} (tồn hiện tại: ${stockQtyText})`
                              : `Tạo mới & nhập +${item.quantity} ${cleanUnitName(item.unit)} khi thanh toán`}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        {isBatchManaged && item.batchId && item.batchCode && (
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

                        {isBatchManaged && onOpenInventoryLookup && (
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
