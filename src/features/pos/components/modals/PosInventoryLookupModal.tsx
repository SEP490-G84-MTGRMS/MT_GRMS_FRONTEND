import { useEffect, useMemo, useState } from 'react';
import type { FC } from 'react';
import { X } from 'lucide-react';
import type { CartItem, Product } from '../../types/pos.types';
import {
  posOrderApi,
  extractPosApiError,
  type PosInventoryBatchDto,
} from '../../api/posOrderApi';
import { PosProductSearchInput } from '../PosProductSearchInput';
import { resolveCartItemConversionRate } from '../PosCartTable';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentBranchId: string;
  products: Product[];
  /** Khi mở từ nút "Chọn lô" trên 1 dòng hàng cụ thể -> chỉ hiển thị lô của sản phẩm này */
  lockedProduct?: Product | null;
  cart?: CartItem[];
  onSelectBatchToCart?: (
    product: Product,
    batchId?: string,
    batchCode?: string,
    expiryDate?: string,
    discountPercent?: number,
    availableQty?: number
  ) => void;
}

type InventoryBatch = PosInventoryBatchDto;

interface SampleBatchRow {
  product: Product;
  batch: InventoryBatch;
}

/** Định dạng số lượng tồn kho theo chuẩn số Việt Nam (tối đa 3 chữ số thập phân). */
const formatQuantity = (value: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(value);

/** Định dạng ngày hết hạn của lô hàng sang dd/MM/yyyy. */
const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('vi-VN') : 'Không giới hạn';

/** Bỏ phần chú thích trong ngoặc của tên đơn vị tính. */
const cleanUnit = (unit?: string) => (unit || '').replace(/\s*\([^)]*\)/g, '').trim();

/** Hiển thị nhãn số ngày còn hạn của lô hàng. */
const formatDaysLeft = (daysLeft?: number | null): string => {
  if (daysLeft == null) return '—';
  if (daysLeft < 0) return 'Hết hạn';
  if (daysLeft === 0) return 'Hôm nay';
  return `${daysLeft} ngày`;
};

/** Quy đổi số lượng khả dụng của lô sang ĐVT lớn nhất + phần lẻ (VD: 2 Thùng + 4 Chai). */
const formatBatchUnitBreakdown = (product: Product, availableQty: number): string | null => {
  const units = Array.isArray(product.unitPrices) ? product.unitPrices : [];
  const largestUnit = units
    .filter((u) => Number(u.conversionRate) > 1)
    .sort((a, b) => Number(b.conversionRate) - Number(a.conversionRate))[0];
  if (!largestUnit) return null;
  const rate = Number(largestUnit.conversionRate);
  if (!(rate > 1)) return null;
  const whole = Math.floor((availableQty + 1e-6) / rate);
  const remainder = Math.max(0, availableQty - whole * rate);
  const largeName = cleanUnit(largestUnit.unitName);
  const baseName = cleanUnit(product.baseUnit);
  if (whole <= 0) return null;
  return remainder > 1e-6
    ? `${formatQuantity(whole)} ${largeName} + ${formatQuantity(remainder)} ${baseName}`
    : `${formatQuantity(whole)} ${largeName}`;
};

/** Modal tra cứu tồn kho theo từng lô hàng FEFO của chi nhánh và cho phép chọn lô đích danh đưa vào giỏ POS. */
export const PosInventoryLookupModal: FC<Props> = ({
  isOpen,
  onClose,
  currentBranchId,
  products,
  lockedProduct = null,
  cart = [],
  onSelectBatchToCart,
}) => {
  const [selectedProductId, setSelectedProductId] = useState('');
  const [batchResult, setBatchResult] = useState<{ key: string; items: InventoryBatch[] } | null>(null);
  const [sampleBatches, setSampleBatches] = useState<SampleBatchRow[]>([]);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { inCartBaseByBatch, inCartBaseByProduct } = useMemo(() => {
    const byBatch = new Map<string, number>();
    const byProduct = new Map<string, number>();
    for (const item of cart) {
      if (item.id.startsWith('manual-')) continue;
      const rate = resolveCartItemConversionRate(item);
      const qtyBase = Math.max(0, Number(item.quantity) || 0) * rate;
      byProduct.set(item.product.id, (byProduct.get(item.product.id) ?? 0) + qtyBase);
      if (item.batchId) {
        const key = `${item.product.id}::${item.batchId}`;
        byBatch.set(key, (byBatch.get(key) ?? 0) + qtyBase);
      }
    }
    return { inCartBaseByBatch: byBatch, inCartBaseByProduct: byProduct };
  }, [cart]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedProductId('');
    } else if (lockedProduct?.id) {
      setSelectedProductId(lockedProduct.id);
    }
  }, [isOpen, lockedProduct?.id]);

  const selectedProduct = useMemo(() => {
    if (lockedProduct) {
      return products.find((p) => p.id === lockedProduct.id) ?? lockedProduct;
    }
    return products.find((p) => p.id === selectedProductId) ?? null;
  }, [products, selectedProductId, lockedProduct]);

  const isSelectedBatchManaged = Boolean(selectedProduct?.hasBatches);
  const requestKey = `${currentBranchId}:${selectedProduct?.id || ''}`;
  const batches = isSelectedBatchManaged && batchResult?.key === requestKey ? batchResult.items : [];

  // Tải các lô mẫu cho các sản phẩm CÓ quản lý theo lô tại chi nhánh khi mở modal
  useEffect(() => {
    if (!isOpen || !currentBranchId || selectedProductId || lockedProduct) return;
    let active = true;
    const candidates = products.filter((p) => Boolean(p.hasBatches) && p.quantityOnHand > 0).slice(0, 8);
    if (candidates.length === 0) {
      setSampleBatches([]);
      return;
    }
    setLoadingSamples(true);
    Promise.allSettled(
      candidates.map(async (prod) => {
        const data = await posOrderApi.getProductBatches(prod.id, currentBranchId);
        return data
          .filter((b) => b.availableQty > 0)
          .slice(0, 2)
          .map((batch) => ({ product: prod, batch }));
      })
    )
      .then((results) => {
        if (!active) return;
        const rows = results
          .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
          .sort((a, b) => {
            const t1 = a.batch.expiryDate ? new Date(a.batch.expiryDate).getTime() : Number.POSITIVE_INFINITY;
            const t2 = b.batch.expiryDate ? new Date(b.batch.expiryDate).getTime() : Number.POSITIVE_INFINITY;
            return t1 - t2;
          });
        setSampleBatches(rows);
      })
      .finally(() => {
        if (active) setLoadingSamples(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, currentBranchId, selectedProductId, products]);

  // Chỉ tải danh sách lô khi sản phẩm đang chọn có bật quản lý theo lô
  useEffect(() => {
    setBatchResult(null);
    setError('');
    setLoading(false);
    if (!isOpen || !currentBranchId || !selectedProduct?.id || !isSelectedBatchManaged) return;
    const controller = new AbortController();
    setLoading(true);
    posOrderApi
      .getProductBatches(selectedProduct.id, currentBranchId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setBatchResult({
          key: requestKey,
          items: [...data].sort((a, b) => {
            const firstExpiry = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.POSITIVE_INFINITY;
            const secondExpiry = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.POSITIVE_INFINITY;
            return firstExpiry - secondExpiry;
          }),
        });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(extractPosApiError(err, 'Không thể tải lô hàng.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [isOpen, currentBranchId, selectedProduct?.id, isSelectedBatchManaged, requestKey]);

  if (!isOpen) return null;

  /** Chọn một lô cụ thể đưa vào giỏ hàng (chỉ gắn lô khi sản phẩm có quản lý theo lô) và đóng modal. */
  const handleSelectBatch = (product: Product, batch: InventoryBatch) => {
    if (!product.hasBatches) {
      onSelectBatchToCart?.(product);
      onClose();
      return;
    }
    onSelectBatchToCart?.(
      product,
      batch.batchId,
      batch.batchCode,
      batch.expiryDate || undefined,
      batch.isFefoDiscountActive ? batch.fefoDiscountPercent || 0 : 0,
      batch.availableQty
    );
    onClose();
  };

  const isBusy = selectedProduct ? isSelectedBatchManaged && loading : loadingSamples;
  const hasRows = selectedProduct
    ? !isSelectedBatchManaged || batches.length > 0
    : sampleBatches.length > 0;

  return (
    <div
      className="pos-modal-overlay"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        className="pos-modal-dialog pos-inventory-dialog pos-inv-lookup-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Tra cứu lô hàng"
      >
        <div className="pos-modal-header pos-inv-lookup-header">
          <div className="pos-inv-lookup-title-wrap">
            <span className="pos-inv-lookup-title">
              {lockedProduct ? `Chọn lô — ${lockedProduct.name}` : 'Tra cứu lô hàng'}
            </span>
            {lockedProduct && (
              <span className="pos-inv-lookup-subtitle">
                {lockedProduct.sku || lockedProduct.barcode}
                {lockedProduct.baseUnit ? ` · ĐVT: ${cleanUnit(lockedProduct.baseUnit)}` : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            className="pos-modal-close-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="pos-modal-body pos-inv-lookup-body">
          {!lockedProduct && (
            <div className="pos-inv-lookup-search-row">
              <div className="pos-inv-lookup-search-flex">
                <PosProductSearchInput
                  products={products}
                  onSelectProduct={(product) => setSelectedProductId(product.id)}
                  placeholder="Tìm sản phẩm..."
                  ariaLabel="Tìm sản phẩm"
                  resetTrigger={isOpen}
                />
              </div>
              {selectedProduct && (
                <button
                  type="button"
                  className="pos-btn-secondary pos-inv-lookup-all-btn"
                  onClick={() => setSelectedProductId('')}
                >
                  Tất cả lô
                </button>
              )}
            </div>
          )}

          {selectedProduct && (
            <div className="pos-inv-lookup-selected-bar">
              <span>
                {isSelectedBatchManaged ? 'Đang xem lô của: ' : 'Đang xem tồn kho của: '}
                <b>{selectedProduct.name}</b> ({selectedProduct.sku})
              </span>
              {isSelectedBatchManaged && selectedProduct.unitPrices && selectedProduct.unitPrices.length > 1 && (
                <span className="pos-inv-lookup-multi-unit-hint">
                  Hỗ trợ chọn nhiều ĐVT trên cùng lô
                </span>
              )}
            </div>
          )}

          <div className="pos-inv-lookup-list-box">
            {isBusy ? (
              <div role="status" className="pos-inv-lookup-state pos-inv-lookup-state--muted">
                Đang tải lô hàng...
              </div>
            ) : error ? (
              <div role="alert" className="pos-inv-lookup-state pos-inv-lookup-state--error">
                {error}
              </div>
            ) : !hasRows ? (
              <div className="pos-inv-lookup-state pos-inv-lookup-state--empty">
                Không có lô hàng nào
              </div>
            ) : selectedProduct && !isSelectedBatchManaged ? (
              <div className="pos-inv-lookup-state pos-inv-lookup-state--nobatch">
                <div>Sản phẩm không quản lý theo lô / hạn sử dụng</div>
                <div>
                  Tồn kho hiện tại:{' '}
                  <b>
                    {formatQuantity(selectedProduct.quantityOnHand)}{' '}
                    {cleanUnit(selectedProduct.baseUnit)}
                  </b>
                  {formatBatchUnitBreakdown(selectedProduct, selectedProduct.quantityOnHand) && (
                    <span className="pos-inv-lookup-breakdown">
                      {' '}
                      ({formatBatchUnitBreakdown(selectedProduct, selectedProduct.quantityOnHand)})
                    </span>
                  )}
                </div>
                {(inCartBaseByProduct.get(selectedProduct.id) ?? 0) > 0 && (
                  <div className="pos-inv-lookup-incart">
                    Trong đơn: {formatQuantity(inCartBaseByProduct.get(selectedProduct.id) ?? 0)}{' '}
                    {cleanUnit(selectedProduct.baseUnit)}
                  </div>
                )}
              </div>
            ) : selectedProduct ? (
              <table
                className="pos-shift-table pos-inv-lookup-table"
                aria-label={`Danh sách ${batches.length} lô của ${selectedProduct.name}`}
              >
                <thead>
                  <tr>
                    <th>Mã lô</th>
                    <th>Hạn sử dụng</th>
                    <th>Còn hạn</th>
                    <th>Giảm</th>
                    <th>Tồn</th>
                    <th className="pos-inv-lookup-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((batch) => {
                    const breakdown = formatBatchUnitBreakdown(selectedProduct, batch.availableQty);
                    const inCartQty = inCartBaseByBatch.get(`${selectedProduct.id}::${batch.batchId}`) ?? 0;
                    const unitLabel = cleanUnit(selectedProduct.baseUnit);

                    return (
                      <tr key={batch.batchId}>
                        <td className="pos-inv-lookup-code-cell" title={batch.batchCode}>
                          <b>{batch.batchCode}</b>
                        </td>
                        <td className="pos-inv-lookup-nowrap">{formatDate(batch.expiryDate)}</td>
                        <td className="pos-inv-lookup-nowrap">{formatDaysLeft(batch.daysLeft)}</td>
                        <td className="pos-inv-lookup-nowrap">
                          {batch.isFefoDiscountActive ? `-${batch.fefoDiscountPercent || 0}%` : '—'}
                        </td>
                        <td className="pos-inv-lookup-nowrap">
                          <b>
                            {formatQuantity(batch.availableQty)} {unitLabel}
                          </b>
                          {breakdown && <div className="pos-inv-lookup-breakdown">({breakdown})</div>}
                          {inCartQty > 0 && (
                            <div className="pos-inv-lookup-incart">
                              Trong đơn: {formatQuantity(inCartQty)} {unitLabel}
                            </div>
                          )}
                        </td>
                        <td className="pos-inv-lookup-right">
                          {batch.daysLeft != null && batch.daysLeft < 0 ? (
                            <span className="pos-inv-lookup-expired-tag">Hết hạn</span>
                          ) : batch.availableQty <= 0 ? (
                            <span className="pos-inv-lookup-out-tag">Hết tồn</span>
                          ) : (
                            <button
                              type="button"
                              className="pos-btn-secondary"
                              onClick={() => handleSelectBatch(selectedProduct, batch)}
                            >
                              Chọn lô
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="pos-shift-table pos-inv-lookup-table" aria-label="Danh sách lô mẫu">
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th>Mã lô</th>
                    <th>Hạn sử dụng</th>
                    <th>Tồn</th>
                    <th className="pos-inv-lookup-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {sampleBatches.map(({ product, batch }) => (
                    <tr key={`${product.id}-${batch.batchId}`}>
                      <td className="pos-inv-lookup-name-cell" title={product.name}>
                        {product.name}
                      </td>
                      <td className="pos-inv-lookup-code-cell" title={batch.batchCode}>
                        <b>{batch.batchCode}</b>
                      </td>
                      <td className="pos-inv-lookup-nowrap">{formatDate(batch.expiryDate)}</td>
                      <td className="pos-inv-lookup-nowrap">
                        <b>
                          {formatQuantity(batch.availableQty)} {cleanUnit(product.baseUnit)}
                        </b>
                      </td>
                      <td className="pos-inv-lookup-right">
                        <button
                          type="button"
                          className="pos-btn-secondary"
                          onClick={() => handleSelectBatch(product, batch)}
                        >
                          Chọn lô
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="pos-modal-footer pos-inv-lookup-footer">
          <button type="button" className="pos-btn-secondary" onClick={onClose}>
            Đóng
          </button>
          {selectedProduct && onSelectBatchToCart && isSelectedBatchManaged && (
            <button
              type="button"
              className="pos-btn-primary"
              disabled={
                loading ||
                Boolean(error) ||
                !batches.some((batch) => batch.availableQty > 0 && (batch.daysLeft == null || batch.daysLeft >= 0))
              }
              onClick={() => {
                const firstSellable = batches.find(
                  (batch) => batch.availableQty > 0 && (batch.daysLeft == null || batch.daysLeft >= 0)
                );
                const autoDiscount = firstSellable?.isFefoDiscountActive
                  ? firstSellable.fefoDiscountPercent || 0
                  : 0;
                onSelectBatchToCart(selectedProduct, undefined, undefined, undefined, autoDiscount);
                onClose();
              }}
            >
              Thêm tự động FEFO
            </button>
          )}
          {selectedProduct && onSelectBatchToCart && !isSelectedBatchManaged && (
            <button
              type="button"
              className="pos-btn-primary"
              disabled={selectedProduct.quantityOnHand <= 0}
              onClick={() => {
                onSelectBatchToCart(selectedProduct);
                onClose();
              }}
            >
              Thêm vào đơn
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
