import { useEffect, useMemo, useState } from 'react';
import type { FC } from 'react';
import { X } from 'lucide-react';
import type { CartItem, Product } from '../../types/pos.types';
import {
  posOrderApi,
  extractPosApiError,
  type PosInventoryBatchDto,
  type PosSellablePackageDto,
} from '../../api/posOrderApi';
import { PosProductSearchInput } from '../PosProductSearchInput';
import { resolveCartItemConversionRate } from '../PosCartTable';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentBranchId: string;
  currentBranchName: string;
  products: Product[];
  /** Khi mở từ nút "Chọn lô" trên 1 dòng hàng cụ thể -> chỉ hiển thị lô của sản phẩm này */
  lockedProduct?: Product | null;
  initialProductId?: string | null;
  cart?: CartItem[];
  onSelectBatchToCart?: (
    product: Product,
    batchId?: string,
    batchCode?: string,
    expiryDate?: string,
    discountPercent?: number,
    packageItem?: { id: string; netWeight: number; sellingPrice: number },
    availableQty?: number
  ) => void;
}

type InventoryBatch = PosInventoryBatchDto;

interface SampleBatchRow {
  product: Product;
  batch: InventoryBatch;
}

const formatQuantity = (value: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(value);

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('vi-VN') : 'Không giới hạn';

const cleanUnit = (unit?: string) => (unit || '').replace(/\s*\([^)]*\)/g, '').trim();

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

const getLocalTodayYmd = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const PosInventoryLookupModal: FC<Props> = ({
  isOpen,
  onClose,
  currentBranchId,
  products,
  lockedProduct = null,
  initialProductId,
  cart = [],
  onSelectBatchToCart,
}) => {
  const [selectedProductId, setSelectedProductId] = useState('');
  const [batchResult, setBatchResult] = useState<{ key: string; items: InventoryBatch[] } | null>(null);
  const [sampleBatches, setSampleBatches] = useState<SampleBatchRow[]>([]);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const inCartBaseByBatch = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      if (!item.batchId || item.packageId || item.id.startsWith('manual-')) continue;
      const rate = resolveCartItemConversionRate(item);
      const qtyBase = Math.max(0, Number(item.quantity) || 0) * rate;
      const key = `${item.product.id}::${item.batchId}`;
      map.set(key, (map.get(key) ?? 0) + qtyBase);
    }
    return map;
  }, [cart]);

  type SellablePackage = PosSellablePackageDto;

  const isSellablePackage = (item: { status: string; expiryDate?: string | null }) =>
    item.status === 'AVAILABLE' && (!item.expiryDate || item.expiryDate.slice(0, 10) >= getLocalTodayYmd());

  useEffect(() => {
    if (!isOpen) {
      setSelectedProductId('');
    } else if (lockedProduct?.id) {
      setSelectedProductId(lockedProduct.id);
    } else if (initialProductId) {
      setSelectedProductId(initialProductId);
    }
  }, [isOpen, lockedProduct?.id, initialProductId]);

  const selectedProduct = useMemo(() => {
    if (lockedProduct) {
      return products.find((p) => p.id === lockedProduct.id) ?? lockedProduct;
    }
    return products.find((p) => p.id === selectedProductId) ?? null;
  }, [products, selectedProductId, lockedProduct]);

  const requestKey = `${currentBranchId}:${selectedProduct?.id || ''}`;
  const batches = batchResult?.key === requestKey ? batchResult.items : [];
  const [packageResult, setPackageResult] = useState<{
    key: string;
    items: Array<{ batch: InventoryBatch; packageItem: SellablePackage }>;
  } | null>(null);
  const availablePackages = packageResult?.key === requestKey ? packageResult.items : [];

  // Tải các lô mẫu của các sản phẩm tại chi nhánh khi mở modal (bỏ qua khi đang khóa theo 1 sản phẩm)
  useEffect(() => {
    if (!isOpen || !currentBranchId || selectedProductId || lockedProduct) return;
    let active = true;
    const candidates = products.filter((p) => p.quantityOnHand > 0).slice(0, 8);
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

  // Tải lô cho sản phẩm đã chọn
  useEffect(() => {
    setBatchResult(null);
    setError('');
    setPackageResult(null);
    if (!isOpen || !currentBranchId || !selectedProduct?.id) return;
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
  }, [isOpen, currentBranchId, selectedProduct?.id, requestKey]);

  useEffect(() => {
    if (!isOpen || loading || error || batches.length === 0) return;
    let active = true;
    Promise.allSettled(
      batches
        .filter((batch) => batch.daysLeft == null || batch.daysLeft >= 0)
        .map(async (batch) => {
          const packages = await posOrderApi.getBatchPackages(batch.batchId);
          return packages
            .filter(isSellablePackage)
            .map((packageItem) => ({ batch, packageItem }));
        })
    ).then((groups) => {
      if (active) {
        setPackageResult({
          key: requestKey,
          items: groups.flatMap((group) => (group.status === 'fulfilled' ? group.value : [])),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, loading, error, batches, requestKey]);

  if (!isOpen) return null;

  const isBusy = selectedProduct ? loading : loadingSamples;
  const hasRows = selectedProduct ? batches.length > 0 : sampleBatches.length > 0;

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
                Đang xem lô của: <b>{selectedProduct.name}</b> ({selectedProduct.sku})
              </span>
              {selectedProduct.unitPrices && selectedProduct.unitPrices.length > 1 && (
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
            ) : selectedProduct ? (
              <>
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
                    {batches.map((batch) => (
                      <tr key={batch.batchId}>
                        <td>
                          <b>{batch.batchCode}</b>
                        </td>
                        <td>{formatDate(batch.expiryDate)}</td>
                        <td>
                          {batch.daysLeft == null
                            ? '—'
                            : batch.daysLeft < 0
                            ? 'Hết hạn'
                            : batch.daysLeft === 0
                            ? 'Hôm nay'
                            : `${batch.daysLeft} ngày`}
                        </td>
                        <td>{batch.isFefoDiscountActive ? `-${batch.fefoDiscountPercent || 0}%` : '—'}</td>
                        <td>
                          <b>
                            {formatQuantity(batch.availableQty)} {cleanUnit(selectedProduct.baseUnit)}
                          </b>
                          {(() => {
                            const breakdown = formatBatchUnitBreakdown(selectedProduct, batch.availableQty);
                            const inCartQty = inCartBaseByBatch.get(`${selectedProduct.id}::${batch.batchId}`) ?? 0;
                            return (
                              <>
                                {breakdown && (
                                  <div className="pos-inv-lookup-breakdown">({breakdown})</div>
                                )}
                                {inCartQty > 0 && (
                                  <div className="pos-inv-lookup-incart">
                                    Trong đơn: {formatQuantity(inCartQty)} {cleanUnit(selectedProduct.baseUnit)}
                                  </div>
                                )}
                              </>
                            );
                          })()}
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
                              onClick={() => {
                                onSelectBatchToCart?.(
                                  selectedProduct,
                                  batch.batchId,
                                  batch.batchCode,
                                  batch.expiryDate || undefined,
                                  batch.isFefoDiscountActive ? batch.fefoDiscountPercent || 0 : 0,
                                  undefined,
                                  batch.availableQty
                                );
                                onClose();
                              }}
                            >
                              Chọn lô
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {availablePackages.length > 0 && (
                  <section className="pos-inv-lookup-packages" aria-label="Khay còn bán">
                    <div className="pos-inv-lookup-packages-title">
                      Khay còn bán ({availablePackages.length})
                    </div>
                    {availablePackages.map(({ batch, packageItem: pkg }) => (
                      <div key={pkg.id} className="pos-inv-lookup-package-row">
                        <span>
                          {pkg.internalCode} · Lô {batch.batchCode} · {formatQuantity(pkg.netWeight)} kg ·{' '}
                          {pkg.sellingPrice.toLocaleString('vi-VN')} đ
                        </span>
                        <button
                          type="button"
                          className="pos-btn-secondary"
                          onClick={() => {
                            onSelectBatchToCart?.(
                              selectedProduct,
                              batch.batchId,
                              batch.batchCode,
                              pkg.expiryDate || batch.expiryDate || undefined,
                              0,
                              pkg,
                              pkg.netWeight
                            );
                            onClose();
                          }}
                        >
                          Chọn khay
                        </button>
                      </div>
                    ))}
                  </section>
                )}
              </>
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
                      <td className="pos-inv-lookup-name-cell">{product.name}</td>
                      <td>
                        <b>{batch.batchCode}</b>
                      </td>
                      <td>{formatDate(batch.expiryDate)}</td>
                      <td>
                        <b>
                          {formatQuantity(batch.availableQty)} {cleanUnit(product.baseUnit)}
                        </b>
                      </td>
                      <td className="pos-inv-lookup-right">
                        <button
                          type="button"
                          className="pos-btn-secondary"
                          onClick={() => {
                            onSelectBatchToCart?.(
                              product,
                              batch.batchId,
                              batch.batchCode,
                              batch.expiryDate || undefined,
                              batch.isFefoDiscountActive ? batch.fefoDiscountPercent || 0 : 0,
                              undefined,
                              batch.availableQty
                            );
                            onClose();
                          }}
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
          {selectedProduct && onSelectBatchToCart && (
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
        </div>
      </div>
    </div>
  );
};
