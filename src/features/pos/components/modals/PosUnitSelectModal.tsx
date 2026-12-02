import type { FC } from 'react';
import { Package, Plus, X } from 'lucide-react';
import type { Product } from '../../types/pos.types';

export interface PosUnitOption {
  unitId?: string;
  unitName: string;
  conversionRate: number;
  price: number;
  isBaseUnit?: boolean;
}

interface PosUnitSelectModalProps {
  isOpen: boolean;
  product: Product | null;
  onClose: () => void;
  onSelectUnit: (product: Product, unit: PosUnitOption) => void;
}

export const getProductUnitOptions = (product: Product): PosUnitOption[] => {
  const raw = Array.isArray(product.unitPrices) ? product.unitPrices : [];
  const seen = new Set<string>();
  const result: PosUnitOption[] = [];

  for (const u of raw) {
    const name = String(u.unitName || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      unitId: u.unitId,
      unitName: name,
      conversionRate: Number(u.conversionRate) > 0 ? Number(u.conversionRate) : 1,
      price: Number(u.price) >= 0 ? Number(u.price) : product.basePrice,
      isBaseUnit: Boolean(u.isBaseUnit) || Number(u.conversionRate) === 1,
    });
  }

  const baseName = String(product.baseUnit || '').trim();
  if (baseName && !seen.has(baseName.toLowerCase())) {
    result.unshift({
      unitId: undefined,
      unitName: baseName,
      conversionRate: 1,
      price: product.basePrice,
      isBaseUnit: true,
    });
  }

  return result;
};

export const PosUnitSelectModal: FC<PosUnitSelectModalProps> = ({
  isOpen,
  product,
  onClose,
  onSelectUnit,
}) => {
  if (!isOpen || !product) return null;

  const units = getProductUnitOptions(product);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-unit-select-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        backgroundColor: 'rgba(15, 23, 42, 0.48)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 520,
          backgroundColor: '#FFFFFF',
          borderRadius: 24,
          border: '1px solid #EDF2F9',
          boxShadow: '0 20px 50px rgba(0, 30, 90, 0.18)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px 14px',
            borderBottom: '1px solid #EDF2F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: '#F0F6FF',
                border: '1px solid #DBE9FE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <Package size={20} color="#0066FF" />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                id="pos-unit-select-modal-title"
                style={{
                  margin: 0,
                  fontSize: 15.5,
                  fontWeight: 700,
                  color: '#0f172a',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                Chọn đơn vị bán — {product.name}
              </h3>
              <div
                style={{
                  fontSize: 12,
                  color: '#64748b',
                  marginTop: 2,
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                }}
              >
                {product.sku} · Tồn khả dụng:{' '}
                <strong style={{ color: '#0f172a' }}>
                  {product.quantityOnHand.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}{' '}
                  {product.baseUnit}
                </strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            style={{
              width: 32,
              height: 32,
              borderRadius: 9999,
              border: '1px solid #E5EDF8',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Unit Options List */}
        <div
          style={{
            padding: '14px 20px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            maxHeight: '60vh',
            overflowY: 'auto',
          }}
        >
          {units.map((u) => {
            const rate = u.conversionRate > 0 ? u.conversionRate : 1;
            const availableInUnit = Math.floor(product.quantityOnHand / rate);
            const canSell = availableInUnit >= 1;
            return (
              <div
                key={u.unitId || u.unitName}
                onClick={() => {
                  if (canSell) onSelectUnit(product, u);
                }}
                role={canSell ? 'button' : undefined}
                tabIndex={canSell ? 0 : -1}
                onKeyDown={(e) => {
                  if (canSell && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectUnit(product, u);
                  }
                }}
                style={{
                  padding: '12px 14px',
                  borderRadius: 16,
                  border: canSell ? '1px solid #DBE9FE' : '1px solid #E2E8F0',
                  backgroundColor: canSell ? '#F7FAFF' : '#F8FAFC',
                  opacity: canSell ? 1 : 0.6,
                  cursor: canSell ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                      {u.unitName}
                    </span>
                    {rate > 1 ? (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 9999,
                          backgroundColor: '#E8F1FF',
                          color: '#0066FF',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      >
                        1 {u.unitName} = {rate} {product.baseUnit}
                      </span>
                    ) : (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 9999,
                          backgroundColor: '#F1F5F9',
                          color: '#475569',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      >
                        Đơn vị cơ bản
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: canSell ? '#475569' : '#FF3B30',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                    }}
                  >
                    {canSell
                      ? `Tồn: ${availableInUnit.toLocaleString('vi-VN')} ${u.unitName}`
                      : `Không đủ tồn (cần ${rate} ${product.baseUnit})`}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 800,
                      color: '#0066FF',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {u.price.toLocaleString('vi-VN')} đ
                  </span>
                  <button
                    type="button"
                    disabled={!canSell}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canSell) onSelectUnit(product, u);
                    }}
                    style={{
                      height: 32,
                      padding: '0 14px',
                      borderRadius: 9999,
                      border: canSell ? '1px solid #0066FF' : '1px solid #CBD5E1',
                      backgroundColor: canSell ? '#0066FF' : '#E2E8F0',
                      color: canSell ? '#FFFFFF' : '#94A3B8',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: canSell ? 'pointer' : 'not-allowed',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Plus size={14} />
                    <span>Chọn</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
