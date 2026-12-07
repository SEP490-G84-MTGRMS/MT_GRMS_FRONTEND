import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  AlertCircle,
  Factory,
  Search,
  ChevronDown,
  Check,
  Loader2,
} from 'lucide-react';
import type { ProductResponse } from '../../types';
import type { ProductionOrderItem } from '../../types/production.types';
import { productionApi } from '../../api/productionApi';
import { inventoryApi } from '../../../inventory/api/inventoryApi';
import { DEFAULT_INVENTORY_FILTERS } from '../../../inventory/types/inventory.types';
import './CreateProductionOrderModal.css';

export interface ProductionBranchOption {
  id: string;
  code: string;
  name: string;
}

interface DraftComponentRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  baseUnit: string;
  perUnitQty: number;
  costPrice: number;
}

interface CreateProductionOrderModalProps {
  isOpen: boolean;
  branches: ProductionBranchOption[];
  defaultBranchId?: string;
  products: ProductResponse[];
  /** Cho phép truyền tồn kho sẵn (hữu ích khi test hoặc đã tải trước). */
  initialStockByProductId?: Record<string, number>;
  onClose: () => void;
  onCreated: (order: ProductionOrderItem) => Promise<void> | void;
}

/** Chuẩn hóa chuỗi tiếng Việt về dạng không dấu, chữ thường để tìm kiếm sản phẩm không phân biệt dấu. */
const removeVietnameseTones = (str?: string | null): string => {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
};

/** Định dạng số lượng tồn kho / định mức sử dụng (tối đa 3 chữ số thập phân, bỏ phần lẻ nếu là số nguyên). */
const formatStockQty = (num: number): string => {
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num * 1000) / 1000;
  if (Number.isInteger(rounded)) return rounded.toLocaleString('vi-VN');
  return rounded.toFixed(3);
};

/**
 * Modal tạo phiếu sản xuất (`CreateProductionOrderModal`).
 * Cho phép chọn sản phẩm sản xuất, nhập số lượng, đối chiếu tồn kho nguyên liệu theo công thức và ghi nhận phiếu sản xuất.
 */
export const CreateProductionOrderModal: React.FC<CreateProductionOrderModalProps> = ({
  isOpen,
  branches,
  defaultBranchId,
  products,
  initialStockByProductId,
  onClose,
  onCreated,
}) => {
  const activeBranch = useMemo(() => {
    if (defaultBranchId && defaultBranchId !== 'ALL') {
      const matched = branches.find((b) => b.id === defaultBranchId);
      if (matched) return matched;
      return { id: defaultBranchId, code: '', name: '' };
    }
    return branches[0] ?? null;
  }, [defaultBranchId, branches]);

  const branchId = activeBranch?.id || '';

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productionQtyInput, setProductionQtyInput] = useState<string>('1');
  const [components, setComponents] = useState<DraftComponentRow[]>([]);
  const [note, setNote] = useState<string>('');

  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({});
  const [isLoadingStock, setIsLoadingStock] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationPopupMsg, setValidationPopupMsg] = useState<string>('');

  // Product dropdown state
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false);
  const [productSearchKeyword, setProductSearchKeyword] = useState('');
  const productDropdownRef = useRef<HTMLDivElement | null>(null);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const selectedProduct = selectedProductId ? productById.get(selectedProductId) : undefined;

  // Khởi tạo khi mở modal
  useEffect(() => {
    if (!isOpen) {
      setIsProductDropdownOpen(false);
      return;
    }

    setSelectedProductId('');
    setProductionQtyInput('1');
    setComponents([]);
    setNote('');
    setProductSearchKeyword('');
    setValidationPopupMsg('');
    setIsSubmitting(false);

    if (initialStockByProductId) {
      setStockByProductId(initialStockByProductId);
    }
  }, [isOpen, initialStockByProductId]);

  // Tải tồn kho theo chi nhánh đã chọn
  useEffect(() => {
    if (!isOpen || !branchId) return;
    if (initialStockByProductId) {
      setStockByProductId(initialStockByProductId);
      return;
    }

    let cancelled = false;
    setIsLoadingStock(true);
    inventoryApi
      .getStockSummary({
        ...DEFAULT_INVENTORY_FILTERS,
        branchId,
        pageIndex: 1,
        pageSize: 500,
      })
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const item of res.items || []) {
          if (!item.productId) continue;
          const qty = Number.isFinite(item.available) ? item.available : Number(item.onHand ?? 0);
          map[item.productId] = (map[item.productId] ?? 0) + Math.max(0, qty);
        }
        setStockByProductId(map);
      })
      .catch(() => {
        if (!cancelled) setStockByProductId({});
      })
      .finally(() => {
        if (!cancelled) setIsLoadingStock(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId, initialStockByProductId]);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    if (!isProductDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target as Node)) {
        setIsProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isProductDropdownOpen]);

  const selectableFinishedProducts = useMemo(() => {
    const kw = productSearchKeyword.trim().toLowerCase();
    const kwNoTone = removeVietnameseTones(kw);
    return [...products]
      .filter((p) => p.productType === 'MANUFACTURED' || (p.comboComponents?.length ?? 0) > 0)
      .filter((p) => {
        if (!kw) return true;
        return (
          (p.productCode || '').toLowerCase().includes(kw) ||
          (p.name || '').toLowerCase().includes(kw) ||
          removeVietnameseTones(p.name).includes(kwNoTone)
        );
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
  }, [products, productSearchKeyword]);

  /** Chọn sản phẩm thành phẩm từ dropdown và tự động nạp danh sách nguyên liệu theo công thức đã lưu. */
  const handleSelectFinishedProduct = (prod: ProductResponse) => {
    setSelectedProductId(prod.id);
    setIsProductDropdownOpen(false);
    setProductSearchKeyword('');
    const recipe = Array.isArray(prod.comboComponents) ? prod.comboComponents : [];
    setComponents(
      recipe.map((c) => {
        const refProd = productById.get(c.productId);
        return {
          id: c.id || `comp-${c.productId}`,
          productId: c.productId,
          productCode: c.productCode || refProd?.productCode || '—',
          productName: c.productName || refProd?.name || '',
          baseUnit: refProd?.baseUnit || 'Cái',
          perUnitQty: Number(c.quantity) > 0 ? Number(c.quantity) : 1,
          costPrice: Number(c.costPrice ?? refProd?.costPrice ?? 0),
        };
      })
    );
  };

  if (!isOpen) return null;

  const parsedProductionQty =
    productionQtyInput.trim() === '' ? 0 : Number(productionQtyInput.trim());
  const isQtyInvalid =
    productionQtyInput.trim() === '' ||
    !Number.isFinite(parsedProductionQty) ||
    parsedProductionQty <= 0;

  const stockRows = components.map((comp) => {
    const stockOnHand = Number(stockByProductId[comp.productId] ?? 0);
    const requiredQty =
      parsedProductionQty > 0 ? Math.round(comp.perUnitQty * parsedProductionQty * 1000) / 1000 : 0;
    const isInsufficient = parsedProductionQty > 0 && requiredQty > stockOnHand + 1e-9;
    return {
      ...comp,
      stockOnHand,
      requiredQty,
      isInsufficient,
    };
  });

  const insufficientRows = stockRows.filter((r) => r.isInsufficient);
  const maxProducibleQty =
    stockRows.length > 0 && stockRows.every((r) => r.perUnitQty > 0)
      ? Math.floor(Math.min(...stockRows.map((r) => Math.max(0, r.stockOnHand) / r.perUnitQty)))
      : 0;

  const finishedProductStockBefore = selectedProduct
    ? Number(stockByProductId[selectedProduct.id] ?? 0)
    : 0;
  const finishedProductStockAfter =
    parsedProductionQty > 0
      ? Math.round((finishedProductStockBefore + parsedProductionQty) * 1000) / 1000
      : finishedProductStockBefore;

  /** Kiểm tra dữ liệu đầu vào, đối chiếu tồn kho nguyên liệu và gửi yêu cầu tạo phiếu sản xuất lên API. */
  const handleSubmit = async () => {
    setValidationPopupMsg('');

    if (!branchId) {
      setValidationPopupMsg('Vui lòng chọn chi nhánh sản xuất.');
      return;
    }
    if (!selectedProduct) {
      setValidationPopupMsg('Vui lòng chọn sản phẩm cần sản xuất.');
      return;
    }
    if (isQtyInvalid) {
      setValidationPopupMsg('Số lượng khi sản xuất phải lớn hơn 0.');
      return;
    }
    if (components.length === 0) {
      setValidationPopupMsg(
        'Sản phẩm này chưa có hàng thành phần được lưu. Vui lòng cấu hình thành phần ở Danh mục hàng hóa trước khi sản xuất.'
      );
      return;
    }
    const invalidComp = components.find((c) => !Number.isFinite(c.perUnitQty) || c.perUnitQty <= 0);
    if (invalidComp) {
      setValidationPopupMsg(`Định mức của thành phần "${invalidComp.productName}" phải lớn hơn 0.`);
      return;
    }
    if (insufficientRows.length > 0) {
      const detail = insufficientRows
        .map(
          (r) =>
            `${r.productCode} - ${r.productName} (cần ${formatStockQty(r.requiredQty)}, tồn ${formatStockQty(r.stockOnHand)})`
        )
        .join('; ');
      setValidationPopupMsg(
        `Không đủ tồn kho nguyên liệu để sản xuất ${formatStockQty(parsedProductionQty)} ${selectedProduct.baseUnit || 'sản phẩm'}: ${detail}.`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await productionApi.createProductionOrder({
        productId: selectedProduct.id,
        branchId,
        quantity: parsedProductionQty,
        note: note.trim() || undefined,
        components: components.map((c) => ({
          productId: c.productId,
          productCode: c.productCode,
          productName: c.productName,
          baseUnit: c.baseUnit,
          perUnitQty: c.perUnitQty,
          costPrice: c.costPrice,
        })),
      });
      await onCreated(created);
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tạo phiếu sản xuất.';
      setValidationPopupMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="custom-modal-backdrop">
      <div className="custom-modal-box cpom-modal-box">
        {/* HEADER */}
        <div className="custom-modal-header cpom-header">
          <div className="cpom-header-left">
            <Factory size={20} color="#0F766E" />
            <h3 className="cpom-title">Tạo phiếu sản xuất</h3>
            {activeBranch?.name && (
              <span className="cpom-branch-badge">{activeBranch.name}</span>
            )}
          </div>
          <button
            type="button"
            className="custom-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* BODY */}
        <div className="custom-modal-body cpom-body">
          {/* 1. Chọn sản phẩm & số lượng sản xuất */}
          <div className="cpom-section-card">
            <div className="cpom-field-block">
              {/* Sản phẩm cần sản xuất */}
              <div ref={productDropdownRef} className="cpom-dropdown-wrap">
                <label className="cpom-label">
                  Sản phẩm sản xuất <span className="cpom-required">*</span>
                </label>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !isSubmitting && setIsProductDropdownOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (!isSubmitting) setIsProductDropdownOpen((prev) => !prev);
                    }
                  }}
                  className={`cpom-select-trigger ${isProductDropdownOpen ? 'cpom-select-trigger--open' : ''} ${isSubmitting ? 'cpom-select-trigger--disabled' : ''}`}
                >
                  {selectedProduct ? (
                    <span className="cpom-select-value">
                      {selectedProduct.productCode ? `${selectedProduct.productCode} - ` : ''}
                      {selectedProduct.name}
                    </span>
                  ) : (
                    <span className="cpom-select-placeholder">Chọn sản phẩm sản xuất...</span>
                  )}
                  <ChevronDown size={16} color="#64748B" className="cpom-chevron-icon" />
                </div>

                {isProductDropdownOpen && (
                  <div className="cpom-dropdown-menu">
                    <div className="cpom-dropdown-search">
                      <Search size={14} color="#94A3B8" className="cpom-dropdown-search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm mã hoặc tên sản phẩm..."
                        value={productSearchKeyword}
                        onChange={(e) => setProductSearchKeyword(e.target.value)}
                        className="cpom-dropdown-search-input"
                      />
                    </div>
                    <div className="cpom-dropdown-list">
                      {selectableFinishedProducts.length === 0 ? (
                        <div className="cpom-dropdown-empty">
                          Không tìm thấy sản phẩm phù hợp
                        </div>
                      ) : (
                        selectableFinishedProducts.map((p) => {
                          const isSelected = p.id === selectedProductId;
                          const isMfg =
                            p.productType === 'MANUFACTURED' || (p.comboComponents?.length ?? 0) > 0;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleSelectFinishedProduct(p)}
                              className={`cpom-dropdown-item ${isSelected ? 'cpom-dropdown-item--selected' : ''}`}
                            >
                              <div className="cpom-dropdown-item-body">
                                <div className="cpom-dropdown-item-top">
                                  <span
                                    className={`cpom-dropdown-item-name ${isSelected ? 'cpom-dropdown-item-name--selected' : ''}`}
                                  >
                                    {p.name}
                                  </span>
                                  {isMfg && <span className="cpom-mfg-badge">Hàng SX</span>}
                                </div>
                                <div className="cpom-dropdown-item-meta">
                                  {p.productCode} · {p.baseUnit} · Tồn:{' '}
                                  {formatStockQty(Number(stockByProductId[p.id] ?? 0))}
                                </div>
                              </div>
                              {isSelected && <Check size={15} color="#0D9488" className="cpom-check-icon" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Số lượng khi sản xuất */}
            <div className="cpom-qty-row">
              <div>
                <label htmlFor="create-production-qty" className="cpom-qty-label">
                  Số lượng khi sản xuất <span className="cpom-required">*</span>
                </label>
                {selectedProduct && (
                  <div className="cpom-stock-preview">
                    Tồn thành phẩm hiện tại:{' '}
                    <strong className="cpom-stock-before">
                      {formatStockQty(finishedProductStockBefore)}
                    </strong>{' '}
                    → Sau sản xuất:{' '}
                    <strong className="cpom-stock-after">
                      {formatStockQty(finishedProductStockAfter)} {selectedProduct.baseUnit}
                    </strong>
                  </div>
                )}
              </div>

              <div className="cpom-qty-control">
                <input
                  id="create-production-qty"
                  type="number"
                  min={0}
                  step="any"
                  disabled={isSubmitting}
                  className={`filter-input cpom-qty-input ${insufficientRows.length > 0 ? 'cpom-qty-input--error' : ''}`}
                  placeholder="0"
                  value={productionQtyInput}
                  onChange={(e) => setProductionQtyInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
                <span className="cpom-qty-unit">
                  {selectedProduct?.baseUnit || 'ĐVT'}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Bảng dự tính sử dụng nguyên liệu (chỉ đọc từ công thức đã lưu) */}
          <div className="cpom-section-card">
            <div className="cpom-table-header">
              <h4 className="cpom-table-title">Bảng dự tính sử dụng nguyên liệu</h4>
              {isLoadingStock && <Loader2 size={14} className="animate-spin" color="#0F766E" />}
            </div>

            <div className="cpom-table-wrap">
              <table className="cpom-table">
                <thead>
                  <tr>
                    <th className="cpom-col-code">Mã thành phần</th>
                    <th>Tên thành phần</th>
                    <th className="cpom-col-num">Tồn kho</th>
                    <th className="cpom-col-num">Sử dụng</th>
                  </tr>
                </thead>
                <tbody>
                  {stockRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="cpom-table-empty">
                        {selectedProduct
                          ? 'Sản phẩm này chưa có hàng thành phần được lưu.'
                          : 'Vui lòng chọn sản phẩm sản xuất để xem bảng dự tính sử dụng nguyên liệu.'}
                      </td>
                    </tr>
                  ) : (
                    stockRows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.isInsufficient ? 'cpom-row--insufficient' : ''}
                      >
                        <td className="cpom-cell-code">{row.productCode}</td>
                        <td className="cpom-cell-name">
                          {row.productName}
                          {row.baseUnit ? ` (${row.baseUnit})` : ''}
                        </td>
                        <td className="cpom-cell-num">{formatStockQty(row.stockOnHand)}</td>
                        <td
                          className={`cpom-cell-required ${row.isInsufficient ? 'cpom-cell-required--insufficient' : ''}`}
                        >
                          {formatStockQty(row.requiredQty)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {insufficientRows.length > 0 && (
              <div role="alert" className="cpom-alert">
                <AlertCircle size={15} className="cpom-alert-icon" />
                <span>
                  Không đủ tồn kho cho {insufficientRows.length} thành phần để sản xuất{' '}
                  <strong>
                    {formatStockQty(parsedProductionQty)} {selectedProduct?.baseUnit || 'sản phẩm'}
                  </strong>
                  . Tối đa có thể sản xuất: <strong>{formatStockQty(maxProducibleQty)}</strong>.
                </span>
              </div>
            )}
          </div>

          {/* 3. Ghi chú */}
          <div className="cpom-section-card">
            <label htmlFor="production-order-note" className="cpom-label">
              Ghi chú đợt sản xuất
            </label>
            <textarea
              id="production-order-note"
              className="filter-input"
              rows={2}
              disabled={isSubmitting}
              placeholder="Ghi chú ca sản xuất, lô nguyên liệu hoặc lưu ý đóng gói..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        {/* FOOTER */}
        <div className="custom-modal-footer cpom-footer">
          <button
            type="button"
            className="btn-secondary-white cpom-btn-cancel"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Bỏ qua
          </button>
          <button
            type="button"
            className="btn-primary-teal cpom-btn-submit"
            disabled={isSubmitting || isLoadingStock}
            onClick={handleSubmit}
          >
            <Factory size={16} />
            <span>{isSubmitting ? 'Đang xử lý...' : 'Xác nhận sản xuất'}</span>
          </button>
        </div>
      </div>

      {/* Validation Alert Popup */}
      {validationPopupMsg && (
        <div
          className="custom-modal-backdrop cpom-popup-backdrop"
          onClick={() => setValidationPopupMsg('')}
        >
          <div className="cpom-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="cpom-popup-icon-wrap">
              <AlertCircle size={28} color="#EF4444" />
            </div>
            <h4 className="cpom-popup-title">Không thể tạo phiếu sản xuất</h4>
            <p className="cpom-popup-message">{validationPopupMsg}</p>
            <button
              type="button"
              className="btn-primary-teal cpom-popup-confirm"
              onClick={() => setValidationPopupMsg('')}
              autoFocus
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
