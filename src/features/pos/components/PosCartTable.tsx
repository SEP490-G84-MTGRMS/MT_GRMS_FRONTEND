import type { FC } from 'react';
import { AlertTriangle, Tag, ShoppingBag, Trash2 } from 'lucide-react';
import type { CartItem } from '../types/pos.types';
import { formatPosStockByUnit } from '../api/posOrderApi';

export interface CartStockViolation {
  requestedBase: number;
  availableBase: number;
  maxUnitsForLine: number;
  unitLabel: string;
  message: string;
}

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

export function getCartStockViolations(cart: CartItem[]): Record<string, CartStockViolation> {
  const violations: Record<string, CartStockViolation> = {};
  const productTotalBase = new Map<string, number>();
  const batchTotalBase = new Map<string, number>();

  for (const item of cart) {
    if (item.packageId) continue;
    const rate = resolveCartItemConversionRate(item);
    const reqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    productTotalBase.set(item.product.id, (productTotalBase.get(item.product.id) ?? 0) + reqBase);
    if (item.batchId) {
      const bKey = `${item.product.id}::${item.batchId}`;
      batchTotalBase.set(bKey, (batchTotalBase.get(bKey) ?? 0) + reqBase);
    }
  }

  for (const item of cart) {
    if (item.packageId) continue;
    const rate = resolveCartItemConversionRate(item);
    const lineReqBase = Math.max(0, Number(item.quantity) || 0) * rate;
    const matchedUnit = item.product.unitPrices?.find(
      (u) => (item.unitId && u.unitId === item.unitId) || u.unitName === item.unit
    );
    const unitLabel = (matchedUnit?.unitName || item.unit || item.product.baseUnit || '').trim();

    const prodAvail = Math.max(0, Number(item.product.quantityOnHand) || 0);
    const prodUsed = productTotalBase.get(item.product.id) ?? lineReqBase;
    const otherProdBase = Math.max(0, prodUsed - lineReqBase);
    const prodExceeds = prodUsed > prodAvail + 1e-6;

    const hasBatchLimit = Boolean(item.batchId && item.availableQty != null);
    const batchAvail = hasBatchLimit ? Math.max(0, Number(item.availableQty) || 0) : Infinity;
    const bKey = item.batchId ? `${item.product.id}::${item.batchId}` : '';
    const batchUsed = hasBatchLimit ? (batchTotalBase.get(bKey) ?? lineReqBase) : 0;
    const otherBatchBase = hasBatchLimit ? Math.max(0, batchUsed - lineReqBase) : 0;
    const batchExceeds = hasBatchLimit && batchUsed > batchAvail + 1e-6;

    if (!prodExceeds && !batchExceeds) continue;

    const remainingProdForLine = Math.max(0, prodAvail - otherProdBase);
    const remainingBatchForLine = hasBatchLimit ? Math.max(0, batchAvail - otherBatchBase) : Infinity;
    const remainingForLine = Math.min(remainingProdForLine, remainingBatchForLine);
    const maxUnitsForLine = Math.max(0, Math.floor((remainingForLine + 1e-6) / rate));
    const availableBase = batchExceeds && (!prodExceeds || batchAvail <= prodAvail) ? batchAvail : prodAvail;
    const requestedBase = batchExceeds && (!prodExceeds || batchAvail <= prodAvail) ? batchUsed : prodUsed;

    const stockText = formatPosStockByUnit(availableBase, unitLabel, rate, item.product.baseUnit);
    const message = maxUnitsForLine > 0
      ? `Không đủ tồn kho cho "${item.product.name}" (còn ${stockText}, tối đa ${maxUnitsForLine} ${unitLabel})`
      : `Không đủ tồn kho cho "${item.product.name}" (còn ${stockText})`;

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
  onUpdateItemDiscount: (id: string, discount: number, type: 'vnd' | 'percent') => void;
  onUpdateItemUnit?: (id: string, unitName: string, price: number, unitId?: string) => void;

  onOpenBelowCostWarning: (item: CartItem) => void;
  onOpenCatalogModal?: () => void;
  orderNote: string;
  onOrderNoteChange: (note: string) => void;
  appliedPromotions?: string[];
  stockViolations?: Record<string, CartStockViolation>;
}

export const PosCartTable: FC<Props> = ({
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onUpdateItemUnit,

  orderNote,
  onOrderNoteChange,
  appliedPromotions = [],
  stockViolations = {},
}) => {
  const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalItemAmount = cart.reduce((sum, item) => sum + item.totalAmount, 0);

  return (
    <div className="pos-cart-section">
      {/* Thanh tiêu đề giỏ hàng */}
      <div className="pos-cart-header-bar">
        <b className="pos-cart-heading">DANH SÁCH MẶT HÀNG TRONG ĐƠN HÀNG</b>
      </div>

      {/* Bảng giỏ hàng */}
      <div className="pos-table-responsive">
        <table className="pos-cart-table">
          <thead>
            <tr>
              <th style={{ width: 40, textAlign: 'center' }}>STT</th>
              <th style={{ width: 40, textAlign: 'center' }}>Xóa</th>
              <th style={{ width: 110 }}>Mã hàng</th>
              <th>Tên mặt hàng &amp; Quy cách</th>
              <th style={{ width: 70, textAlign: 'center' }}>ĐVT</th>
              <th style={{ width: 80, textAlign: 'center' }}>Số lượng</th>
              <th style={{ width: 120, textAlign: 'right' }}>Đơn giá</th>
              <th style={{ width: 120, textAlign: 'right' }}>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {cart.length > 0 ? (
              cart.map((item, index) => {
                const discountPerUnit = Math.max(0, item.unitPrice - item.actualPrice);
                const hasFefoDiscount = Boolean((item.fefoDiscountPercent || 0) > 0);
                const baseAvailableQty =
                  item.batchId && item.availableQty != null ? item.availableQty : item.product.quantityOnHand;
                const matchedUnit = item.product.unitPrices?.find(
                  (u) => (item.unitId && u.unitId === item.unitId) || u.unitName === item.unit
                );
                const selectedUnitRate =
                  Number(matchedUnit?.conversionRate) > 0
                    ? Number(matchedUnit?.conversionRate)
                    : item.unit.trim().toLowerCase() === (item.product.stockDisplayUnit || '').trim().toLowerCase() &&
                        Number(item.product.purchaseToStockRate) > 1
                      ? Number(item.product.purchaseToStockRate)
                      : 1;
                const selectedUnitLabel = (matchedUnit?.unitName || item.unit || item.product.baseUnit || '').trim();
                const stockLabel = formatPosStockByUnit(
                  baseAvailableQty,
                  selectedUnitLabel,
                  selectedUnitRate,
                  item.product.baseUnit
                );
                const stockViolation = stockViolations[item.id];

                return (
                  <tr
                    key={item.id}
                    className="pos-cart-row"
                    style={stockViolation ? { backgroundColor: '#fef2f2' } : undefined}
                  >
                    <td style={{ textAlign: 'center' }}>{index + 1}</td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="pos-delete-row-btn"
                        onClick={() => onRemoveItem(item.id)}
                        title="Xóa món khỏi giỏ"
                        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                    <td>
                      <span style={{ color: 'var(--blue-primary)', fontWeight: 600, fontSize: 13 }}>
                        {item.product.sku}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.product.name}</div>
                      <div style={{ fontSize: 11.5, color: stockViolation ? '#dc2626' : '#64748b', marginTop: 2, display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', fontWeight: stockViolation ? 600 : 400 }}>
                        {stockViolation ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <AlertTriangle size={12} />
                            Vượt tồn kho (còn {stockLabel})
                          </span>
                        ) : (
                          <span>
                            {item.batchId ? 'Tồn lô:' : 'Tồn khả dụng:'} {stockLabel}
                          </span>
                        )}
                      </div>
                      {item.batchId && item.batchCode ? (
                        <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 11 }}>
                          <span style={{ color: '#475569' }}>Lô: <b>{item.batchCode}</b></span>
                          {item.expiryDate && <span style={{ color: '#64748b' }}>HSD: {new Date(item.expiryDate).toLocaleDateString('vi-VN')}</span>}
                          {hasFefoDiscount && (
                            <span style={{ padding: '2px 7px', borderRadius: 999, color: '#b45309', background: '#fef3c7', fontWeight: 700 }}>
                              Giảm FEFO {item.fefoDiscountPercent}%
                            </span>
                          )}
                        </div>
                      ) : (
                        <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: '#64748b' }}>
                          <span>Phân lô:</span>
                          <span style={{ padding: '1px 6px', borderRadius: 4, background: '#f0fdfa', color: '#0f766e', fontWeight: 700, border: '1px solid #ccfbf1' }}>
                            LÔ-FEFO
                          </span>
                          {hasFefoDiscount && (
                            <span style={{ padding: '2px 7px', borderRadius: 999, color: '#b45309', background: '#fef3c7', fontWeight: 700 }}>
                              Giảm FEFO {item.fefoDiscountPercent}%
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {!item.packageId && item.product.unitPrices && item.product.unitPrices.length > 1 ? (
                        <select
                          className="pos-unit-select"
                          value={item.unitId || item.unit}
                          onChange={(e) => {
                            const val = e.target.value;
                            const matched = item.product.unitPrices?.find(
                              (u) => (u.unitId && u.unitId === val) || u.unitName === val
                            );
                            if (matched && onUpdateItemUnit) {
                              onUpdateItemUnit(item.id, matched.unitName, matched.price, matched.unitId);
                            }
                          }}
                          title="Chọn đơn vị tính"
                        >
                          {item.product.unitPrices.map((u, uIdx) => (
                            <option key={u.unitId || `${u.unitName}-${uIdx}`} value={u.unitId || u.unitName}>
                              {u.unitName}{u.conversionRate > 1 ? ` (x${u.conversionRate})` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ fontWeight: 500 }}>{item.unit}</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        step={1}
                        value={item.quantity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val)) onUpdateQuantity(item.id, val);
                        }}
                        className="pos-qty-input"
                        disabled={Boolean(item.packageId)}
                        style={stockViolation ? { borderColor: '#dc2626', backgroundColor: '#ffffff', color: '#dc2626', fontWeight: 700 } : undefined}
                        title={stockViolation ? stockViolation.message : undefined}
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {discountPerUnit > 0 ? <>
                        <div style={{ fontSize: 11, color: '#94a3b8', textDecoration: 'line-through' }}>
                          {item.unitPrice.toLocaleString('vi-VN')} đ
                        </div>
                        <div style={{ fontWeight: 700, color: '#dc2626' }}>{item.actualPrice.toLocaleString('vi-VN')} đ</div>
                        <div style={{ fontSize: 10.5, color: '#b45309' }}>
                          {hasFefoDiscount ? `-${item.fefoDiscountPercent}%` : `Giảm ${discountPerUnit.toLocaleString('vi-VN')} đ`}
                        </div>
                      </> : (
                        <div style={{ fontWeight: 600 }}>{item.unitPrice.toLocaleString('vi-VN')} đ</div>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                      <div>{item.totalAmount.toLocaleString('vi-VN')} đ</div>
                    </td>

                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <ShoppingBag size={32} className="text-slate-300" />
                    <span>Chưa có mặt hàng nào trong đơn. Quét mã vạch [F2] hoặc chọn mặt hàng ở chế độ Bán thường.</span>
                  </div>
                </td>
              </tr>
            )}

            {/* Dải khuyến mại tự động hóa đơn */}
            {cart.length > 0 && appliedPromotions && appliedPromotions.length > 0 && (
              <tr style={{ backgroundColor: '#fdf2f8' }}>
                <td colSpan={8} style={{ padding: '8px 12px', color: '#db2777', fontWeight: 600 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {appliedPromotions.map((promo, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Tag size={14} className="text-pink-600" />
                        <span>Khuyến mại: {promo}</span>
                      </div>
                    ))}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Chân giỏ hàng cố định: Ghi chú đơn & Tổng tiền hàng */}
      <div className="pos-cart-footer-bar">
        <div className="pos-cart-footer-note">
          <input
            type="text"
            value={orderNote}
            onChange={(e) => onOrderNoteChange(e.target.value)}
            maxLength={500}
            placeholder="Ghi chú đơn hàng"
            className="pos-input"
            style={{ width: '100%' }}
          />
        </div>
        <div className="pos-cart-footer-total">
          <span>Tổng tiền hàng: <b>{totalQuantity}</b> món</span>
          <span className="pos-cart-footer-divider">|</span>
          <b className="pos-cart-footer-amount">
            {totalItemAmount.toLocaleString('vi-VN')} đ
          </b>
        </div>
      </div>
    </div>
  );
};
