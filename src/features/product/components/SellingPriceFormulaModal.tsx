import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { formatVND } from '../../../utils/formatCurrency';

export type PriceFormulaBase = 'currentSelling' | 'cost' | 'lastImport';
export type PriceFormulaOperator = 'add' | 'sub';
export type PriceFormulaUnit = 'percent' | 'vnd';

export interface PriceFormulaSpec {
  base: PriceFormulaBase;
  operator: PriceFormulaOperator;
  deltaNum: number;
  deltaUnit: PriceFormulaUnit;
  hasDelta: boolean;
}

export interface SellingPriceEditTarget {
  storeId: string;
  productId: string;
  sku: string;
  productName: string;
  unitId?: string;
  unitName: string;
  isBaseUnit: boolean;
  conversionRate: number;
  costPrice: number;
  lastImportPrice: number;
  currentSellingPrice: number;
  otherUnitsCount?: number;
}

interface SellingPriceFormulaModalProps {
  target: SellingPriceEditTarget | null;
  anchorRect?: DOMRect | null;
  isSaving?: boolean;
  onClose: () => void;
  onSave: (
    target: SellingPriceEditTarget,
    nextPrice: number,
    options: { applyToAllUnits: boolean; formula: PriceFormulaSpec }
  ) => void;
}

const BASE_OPTIONS: { value: PriceFormulaBase; label: string }[] = [
  { value: 'currentSelling', label: 'Giá hiện tại' },
  { value: 'cost', label: 'Giá vốn' },
  { value: 'lastImport', label: 'Giá nhập gần nhất' },
];

const POPOVER_WIDTH = 468;
const VIEWPORT_PADDING = 12;

export const computeFormulaPrice = (
  prices: { costPrice: number; lastImportPrice: number; currentSellingPrice: number },
  formula: PriceFormulaSpec
): number => {
  let baseAmt = prices.currentSellingPrice;
  if (formula.base === 'cost') {
    baseAmt = prices.costPrice;
  } else if (formula.base === 'lastImport') {
    baseAmt = prices.lastImportPrice;
  }

  if (!formula.hasDelta) {
    return Math.max(0, Math.round(baseAmt));
  }

  let deltaAmt = formula.deltaNum;
  if (formula.deltaUnit === 'percent') {
    deltaAmt = (baseAmt * formula.deltaNum) / 100;
  }

  let finalAmt: number;
  if (formula.operator === 'add') {
    finalAmt = baseAmt + deltaAmt;
  } else {
    finalAmt = baseAmt - deltaAmt;
  }

  return Math.max(0, Math.round(finalAmt));
};

export const SellingPriceFormulaModal: FC<SellingPriceFormulaModalProps> = ({
  target,
  anchorRect = null,
  isSaving = false,
  onClose,
  onSave,
}) => {
  const [formulaBase, setFormulaBase] = useState<PriceFormulaBase>('currentSelling');
  const [baseMenuOpen, setBaseMenuOpen] = useState<boolean>(false);
  const [operator, setOperator] = useState<PriceFormulaOperator>('add');
  const [deltaRaw, setDeltaRaw] = useState<string>('');
  const [deltaUnit, setDeltaUnit] = useState<PriceFormulaUnit>('percent');
  const [applyToAllUnits, setApplyToAllUnits] = useState<boolean>(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const popoverRef = useRef<HTMLFormElement | null>(null);
  const deltaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setFormulaBase('currentSelling');
    setBaseMenuOpen(false);
    setOperator('add');
    setDeltaRaw('');
    setDeltaUnit('percent');
    setApplyToAllUnits(false);
    const t = setTimeout(() => {
      deltaInputRef.current?.focus();
    }, 20);
    return () => clearTimeout(t);
  }, [target]);

  useLayoutEffect(() => {
    if (!target || !anchorRect) {
      setPosition(null);
      return;
    }

    const popoverHeight = popoverRef.current?.offsetHeight ?? 170;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchorRect.right - POPOVER_WIDTH;
    if (left < VIEWPORT_PADDING) left = VIEWPORT_PADDING;
    if (left + POPOVER_WIDTH > vw - VIEWPORT_PADDING) {
      left = Math.max(VIEWPORT_PADDING, vw - POPOVER_WIDTH - VIEWPORT_PADDING);
    }

    let top = anchorRect.bottom + 6;
    if (top + popoverHeight > vh - VIEWPORT_PADDING) {
      const aboveTop = anchorRect.top - popoverHeight - 6;
      if (aboveTop >= VIEWPORT_PADDING) {
        top = aboveTop;
      } else {
        top = Math.max(VIEWPORT_PADDING, vh - popoverHeight - VIEWPORT_PADDING);
      }
    }

    setPosition({ top, left });
  }, [target, anchorRect]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      if (isSaving) return;
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [target, isSaving, onClose]);

  if (!target) return null;

  const formula: PriceFormulaSpec = {
    base: formulaBase,
    operator,
    deltaNum: Number(deltaRaw.replace(',', '.')) || 0,
    deltaUnit,
    hasDelta: deltaRaw.trim() !== '',
  };

  const computedPrice = computeFormulaPrice(
    {
      costPrice: target.costPrice,
      lastImportPrice: target.lastImportPrice,
      currentSellingPrice: target.currentSellingPrice,
    },
    formula
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    onSave(target, computedPrice, { applyToAllUnits, formula });
  };

  let popoverStyle: React.CSSProperties;
  if (position) {
    popoverStyle = {
      position: 'fixed',
      top: position.top,
      left: position.left,
      width: POPOVER_WIDTH,
      zIndex: 1150,
    };
  } else {
    popoverStyle = {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: POPOVER_WIDTH,
      zIndex: 1150,
    };
  }

  const otherUnitsCount = target.otherUnitsCount ?? 0;

  return (
    <form
      ref={popoverRef}
      role="dialog"
      aria-label={`Thiết lập giá bán ${target.productName}`}
      onSubmit={handleSubmit}
      style={{
        ...popoverStyle,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        border: '1px solid #CCFBF1',
        boxShadow: '0 14px 34px rgba(15, 23, 42, 0.14)',
        overflow: 'visible',
        fontFamily: "'Be Vietnam Pro', -apple-system, sans-serif",
      }}
    >
      {/* Body */}
      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Single-row Formula Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ position: 'relative', flex: '1 1 170px', minWidth: 0 }}>
            <button
              type="button"
              aria-label="Chọn giá cơ sở"
              aria-haspopup="listbox"
              aria-expanded={baseMenuOpen}
              onClick={() => setBaseMenuOpen((open) => !open)}
              style={{
                width: '100%',
                height: 32,
                padding: '0 10px',
                borderRadius: 6,
                border: baseMenuOpen ? '1px solid #0F766E' : '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
                fontSize: 12.5,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                cursor: 'pointer',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {BASE_OPTIONS.find((opt) => opt.value === formulaBase)?.label}
              </span>
              <ChevronDown size={14} color="#64748B" style={{ flexShrink: 0 }} />
            </button>

            {baseMenuOpen && (
              <div
                role="listbox"
                aria-label="Danh sách giá cơ sở"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  right: 0,
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  boxShadow: '0 10px 24px rgba(15, 23, 42, 0.12)',
                  padding: 4,
                  zIndex: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                {BASE_OPTIONS.map((opt) => {
                  const selected = opt.value === formulaBase;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setFormulaBase(opt.value);
                        setBaseMenuOpen(false);
                      }}
                      style={{
                        width: '100%',
                        padding: '7px 9px',
                        borderRadius: 6,
                        border: 'none',
                        backgroundColor: selected ? '#F0FDFA' : 'transparent',
                        color: selected ? '#0F766E' : '#1E293B',
                        fontSize: 12.5,
                        fontWeight: selected ? 700 : 500,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check size={13} color="#0F766E" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              display: 'inline-flex',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              overflow: 'hidden',
              backgroundColor: '#FFFFFF',
              flexShrink: 0,
            }}
          >
            {(['add', 'sub'] as PriceFormulaOperator[]).map((op) => {
              const active = operator === op;
              return (
                <button
                  key={op}
                  type="button"
                  onClick={() => setOperator(op)}
                  style={{
                    width: 28,
                    height: 30,
                    border: 'none',
                    backgroundColor: active ? '#CCFBF1' : '#FFFFFF',
                    color: active ? '#0F766E' : '#475569',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {op === 'add' ? '+' : '−'}
                </button>
              );
            })}
          </div>

          <input
            ref={deltaInputRef}
            type="text"
            inputMode="decimal"
            placeholder="0"
            aria-label="Giá trị công thức"
            value={deltaRaw}
            onChange={(e) => setDeltaRaw(e.target.value.replace(/[^0-9.,]/g, ''))}
            style={{
              width: 82,
              height: 32,
              padding: '0 8px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#0F172A',
              fontSize: 12.5,
              fontWeight: 600,
              textAlign: 'right',
              fontVariantNumeric: 'tabular-nums',
              outline: 'none',
              boxSizing: 'border-box',
              flexShrink: 0,
            }}
          />

          <div
            style={{
              display: 'inline-flex',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              overflow: 'hidden',
              backgroundColor: '#FFFFFF',
              flexShrink: 0,
            }}
          >
            {(['percent', 'vnd'] as PriceFormulaUnit[]).map((u) => {
              const active = deltaUnit === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => setDeltaUnit(u)}
                  style={{
                    height: 30,
                    padding: '0 8px',
                    border: 'none',
                    backgroundColor: active ? '#CCFBF1' : '#FFFFFF',
                    color: active ? '#0F766E' : '#475569',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {u === 'percent' ? '%' : 'VNĐ'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Apply to other units checkbox */}
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            fontSize: 12,
            color: otherUnitsCount > 0 ? '#334155' : '#94A3B8',
            fontWeight: 500,
            cursor: otherUnitsCount > 0 ? 'pointer' : 'not-allowed',
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={applyToAllUnits}
            disabled={otherUnitsCount === 0}
            onChange={(e) => setApplyToAllUnits(e.target.checked)}
            style={{
              width: 14,
              height: 14,
              accentColor: '#0F766E',
              cursor: otherUnitsCount > 0 ? 'pointer' : 'not-allowed',
              margin: 0,
            }}
          />
          <span>Áp dụng cho các đơn vị khác của sản phẩm này</span>
        </label>
      </div>

      {/* Footer */}
      <div
        style={{
          padding: '8px 12px',
          borderTop: '1px solid #EDF2F9',
          backgroundColor: '#FFFFFF',
          borderBottomLeftRadius: 12,
          borderBottomRightRadius: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div
          style={{
            fontSize: 12,
            color: '#475569',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          Giá mới:{' '}
          <strong style={{ color: '#0F766E', fontSize: 13 }}>{formatVND(computedPrice)}</strong>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            style={{
              height: 30,
              padding: '0 12px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSaving}
            style={{
              height: 30,
              padding: '0 14px',
              borderRadius: 6,
              border: '1px solid #0F766E',
              backgroundColor: '#0F766E',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 600,
              cursor: isSaving ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Check size={13} />
            <span>{isSaving ? 'Đang lưu...' : 'Lưu'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};
