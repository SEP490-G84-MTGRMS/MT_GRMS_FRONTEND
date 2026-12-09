import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC, KeyboardEvent, ReactNode } from 'react';
import { AlertTriangle, Boxes, Search, Trash2, Loader2, Plus, RefreshCw, Split, Merge } from 'lucide-react';
import type { UpsertStocktakeLineInput } from '../../types/stocktake.types';
import { formatCountQty, toBaseQty, toCountQty } from '../../utils/stocktakeCountUnit';
import {
  formatStocktakeBatchCode,
  type StocktakeCatalogProduct,
} from '../../utils/stocktakeLotExpand';

export interface StocktakeCountPatch {
  actualQty?: number;
  note?: string | null;
}

interface StocktakeProductEntryTableProps {
  lines: UpsertStocktakeLineInput[];
  branchId: string;
  catalogProducts?: StocktakeCatalogProduct[];
  isLoadingCatalog?: boolean;
  isSearching?: boolean;
  staleStockMap?: Record<string, number>;
  isRefreshingStock?: boolean;
  onRefreshSystemQty?: () => void;
  searchKeyword: string;
  onSearchKeywordChange: (val: string) => void;
  onSelectProduct?: (product: StocktakeCatalogProduct) => void;
  onQuickSearch: () => void;
  onOpenFindModal: () => void;
  onCountChange: (idx: number, patch: StocktakeCountPatch) => void;
  onCountUnitChange?: (idx: number, unitName: string, toStockRate: number) => void;
  onExpiryChange?: (idx: number, expiryDate: string) => void;
  onOpenSplitLot?: (idx: number) => void;
  onOpenMergeLots?: (productId: string) => void;
  onRemoveLine: (idx: number) => void;
  onAlert?: (message: string) => void;
}

const toDateInputValue = (iso?: string | null): string => {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const formatExpiry = (iso?: string | null) => {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split('-');
    return `${Number(d)}/${Number(m)}/${y}`;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

const formatCurrency = (val: number): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val) || 0));

const thSticky: CSSProperties = {
  padding: '9px 8px',
  position: 'sticky',
  top: 0,
  zIndex: 2,
  backgroundColor: '#f8fafc',
};

const qtyInputStyle = (changed?: boolean): CSSProperties => ({
  width: '100%',
  maxWidth: 96,
  height: 30,
  textAlign: 'center',
  padding: '0 8px',
  borderRadius: 8,
  border: changed ? '1.5px solid #0066ff' : '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  fontWeight: 700,
  fontFamily: "'JetBrains Mono', Consolas, monospace",
  fontVariantNumeric: 'tabular-nums',
  color: '#0f172a',
  boxSizing: 'border-box',
});

export const StocktakeProductEntryTable: FC<StocktakeProductEntryTableProps> = ({
  lines,
  branchId,
  catalogProducts = [],
  isLoadingCatalog = false,
  isSearching = false,
  staleStockMap = {},
  isRefreshingStock = false,
  onRefreshSystemQty,
  searchKeyword,
  onSearchKeywordChange,
  onSelectProduct,
  onQuickSearch,
  onOpenFindModal,
  onCountChange,
  onCountUnitChange,
  onExpiryChange,
  onOpenSplitLot,
  onOpenMergeLots,
  onRemoveLine,
  onAlert,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isDropdownOpen]);

  const existingProductIds = useMemo(
    () => new Set(lines.map((l) => l.productId)),
    [lines]
  );

  const matchedCatalogProducts = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    if (!q) return catalogProducts.slice(0, 20);
    return catalogProducts
      .filter((p) => {
        const hay = `${p.productName} ${p.sku} ${p.barcode}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [searchKeyword, catalogProducts]);

  const handlePickFromDropdown = (prod: StocktakeCatalogProduct) => {
    onSelectProduct?.(prod);
    onSearchKeywordChange('');
    setIsDropdownOpen(false);
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const kw = searchKeyword.trim();
      if (!kw) {
        onAlert?.('Nhập tên, SKU hoặc mã vạch sản phẩm rồi Enter để tìm.');
        return;
      }
      if (onSelectProduct && matchedCatalogProducts.length > 0) {
        const lower = kw.toLowerCase();
        const exact = matchedCatalogProducts.find(
          (p) =>
            p.sku.toLowerCase() === lower ||
            (p.barcode && p.barcode.toLowerCase() === lower)
        );
        if (exact || matchedCatalogProducts.length === 1) {
          handlePickFromDropdown(exact || matchedCatalogProducts[0]);
          return;
        }
      }
      setIsDropdownOpen(false);
      onQuickSearch();
    }
  };

  const staleCount = lines.filter(
    (l) =>
      l.branchStockId &&
      Object.prototype.hasOwnProperty.call(staleStockMap, l.branchStockId) &&
      staleStockMap[l.branchStockId] !== l.systemQty
  ).length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        overflow: 'visible',
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          flexShrink: 0,
          position: 'relative',
          zIndex: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Boxes size={16} color="#0d9488" />
          <h2
            style={{
              fontSize: 13,
              fontWeight: 800,
              color: '#0f172a',
              textTransform: 'uppercase',
              letterSpacing: 0.3,
              margin: 0,
            }}
          >
            Danh sách mặt hàng kiểm đếm thực tế
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div ref={searchWrapRef} style={{ position: 'relative', width: 300 }}>
            <Search
              size={14}
              color="#64748b"
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => {
                onSearchKeywordChange(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => {
                if (branchId) setIsDropdownOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              disabled={!branchId || isSearching}
              placeholder="Tìm tên, SKU hoặc quét mã vạch sản phẩm..."
              style={{
                width: '100%',
                height: 32,
                paddingLeft: 32,
                paddingRight: 10,
                borderRadius: 8,
                border:
                  isDropdownOpen && branchId
                    ? '1px solid #0066ff'
                    : '1px solid #cbd5e1',
                fontSize: 12,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
                backgroundColor: branchId ? '#ffffff' : '#f8fafc',
              }}
            />

            {isDropdownOpen && branchId && (
              <div
                role="listbox"
                aria-label="Kết quả tìm kiếm sản phẩm kiểm kê"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  right: 0,
                  minWidth: 360,
                  zIndex: 700,
                  backgroundColor: '#ffffff',
                  border: '1px solid #dbe9fe',
                  borderRadius: 12,
                  boxShadow: '0 14px 34px rgba(0, 30, 90, 0.14)',
                  maxHeight: 280,
                  overflowY: 'auto',
                  padding: 4,
                }}
              >
                {isLoadingCatalog ? (
                  <div
                    style={{
                      padding: '12px 10px',
                      fontSize: 12,
                      color: '#64748b',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Loader2 size={14} className="animate-spin" color="#0066ff" />
                    Đang tải danh sách sản phẩm tồn kho...
                  </div>
                ) : matchedCatalogProducts.length === 0 ? (
                  <div
                    style={{
                      padding: '12px 10px',
                      fontSize: 12,
                      color: '#64748b',
                      textAlign: 'center',
                    }}
                  >
                    {searchKeyword.trim()
                      ? `Không tìm thấy sản phẩm tồn kho khớp "${searchKeyword.trim()}".`
                      : 'Chi nhánh hiện chưa có sản phẩm nào còn tồn kho (> 0).'}
                  </div>
                ) : (
                  matchedCatalogProducts.map((prod) => {
                    const alreadyAdded = existingProductIds.has(prod.productId);
                    return (
                      <button
                        key={prod.productId}
                        type="button"
                        role="option"
                        onClick={() => handlePickFromDropdown(prod)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          opacity: alreadyAdded ? 0.65 : 1,
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#f0f6ff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              minWidth: 0,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                color: '#0f172a',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {prod.productName}
                            </span>
                            {alreadyAdded && (
                              <span
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: 6,
                                  backgroundColor: '#f1f5f9',
                                  color: '#64748b',
                                  fontSize: 10,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                }}
                              >
                                Đã thêm
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: '#64748b',
                              fontFamily: "'JetBrains Mono', Consolas, monospace",
                              marginTop: 2,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <span>{prod.sku}</span>
                            {prod.barcode ? <span>• {prod.barcode}</span> : null}
                            <span>• {prod.lotCount} lô</span>
                          </div>
                        </div>
                        <div
                          style={{
                            textAlign: 'right',
                            flexShrink: 0,
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f766e' }}>
                            {formatCountQty(prod.totalStockQty)}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                            {prod.stockUnit}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={!branchId || isSearching}
            onClick={() => {
              if (searchKeyword.trim()) {
                setIsDropdownOpen(false);
                onQuickSearch();
              } else {
                setIsDropdownOpen(true);
              }
            }}
            style={{
              height: 32,
              padding: '0 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: 12,
              fontWeight: 600,
              cursor: !branchId || isSearching ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
            }}
          >
            {isSearching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            Tìm kiếm
          </button>
          <button
            type="button"
            disabled={!branchId}
            onClick={onOpenFindModal}
            style={{
              height: 32,
              padding: '0 14px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: 'var(--blue-primary, #0f766e)',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 700,
              cursor: !branchId ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
            }}
          >
            <Plus size={14} />
            Chọn sản phẩm
          </button>
        </div>
      </div>

      {staleCount > 0 && (
        <div
          role="alert"
          style={{
            padding: '8px 14px',
            backgroundColor: '#fff0f0',
            borderBottom: '1px solid #ffd6d6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12,
              fontWeight: 600,
              color: '#b91c1c',
              minWidth: 0,
              flex: 1,
            }}
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>
              Tồn hệ thống vừa thay đổi ở <strong>{staleCount}</strong> lô (có thể do POS vừa bán
              hoặc nhập hàng). Hãy cập nhật tồn mới nhất và kiểm tra lại số thực tế trước khi hoàn
              tất.
            </span>
          </div>
          {onRefreshSystemQty && (
            <button
              type="button"
              disabled={isRefreshingStock}
              onClick={onRefreshSystemQty}
              style={{
                height: 30,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid #fca5a5',
                backgroundColor: '#ffffff',
                color: '#b91c1c',
                fontSize: 12,
                fontWeight: 700,
                cursor: isRefreshingStock ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {isRefreshingStock ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              Cập nhật tồn mới nhất
            </button>
          )}
        </div>
      )}

      <div
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          borderBottomLeftRadius: 12,
          borderBottomRightRadius: 12,
        }}
      >
        <table
          style={{
            width: '100%',
            minWidth: 640,
            borderCollapse: 'collapse',
            fontSize: 12,
            textAlign: 'left',
          }}
        >
          <thead>
            <tr
              style={{
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #cbd5e1',
                color: '#475569',
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.3,
                whiteSpace: 'nowrap',
              }}
            >
              <th style={{ ...thSticky, textAlign: 'center', width: 44 }}>STT</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 120 }}>Mã lô</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 100 }}>Hạn SD</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 104 }}>Đơn vị</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 105 }}>Tồn hệ thống</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 116 }}>Tồn thực tế</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 96 }}>Chênh lệch</th>
              <th style={{ ...thSticky, textAlign: 'center', minWidth: 140 }}>Ghi chú</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 84 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  style={{
                    padding: '40px 16px',
                    textAlign: 'center',
                    color: '#64748b',
                    fontSize: 13,
                  }}
                >
                  Phiếu đang trống. Tìm sản phẩm — hệ thống sẽ thêm toàn bộ lô đang có tồn.
                </td>
              </tr>
            ) : (
              (() => {
                const rows: ReactNode[] = [];
                let i = 0;
                while (i < lines.length) {
                  const productId = lines[i].productId;
                  const groupStart = i;
                  while (i < lines.length && lines[i].productId === productId) i += 1;
                  const group = lines.slice(groupStart, i);
                  const groupSystem = group.reduce((s, l) => s + l.systemQty, 0);
                  const groupActual = group.reduce((s, l) => s + l.actualQty, 0);
                  const groupVar = groupActual - groupSystem;
                  const productCostPrice =
                    Number(group[0].unitCost) > 0
                      ? Number(group[0].unitCost)
                      : catalogProducts.find((p) => p.productId === productId)?.avgCost ??
                        (Number(group[0].unitCost) || 0);

                  rows.push(
                    <tr key={`grp-${productId}-${groupStart}`} style={{ backgroundColor: '#f0f6ff' }}>
                      <td
                        colSpan={4}
                        style={{
                          padding: '7px 10px',
                          fontWeight: 700,
                          color: '#0052cc',
                          fontSize: 12,
                        }}
                      >
                        {group[0].sku} · {group[0].productName}
                        <span
                          style={{
                            fontWeight: 600,
                            color: '#64748b',
                            marginLeft: 8,
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          (Giá vốn: {formatCurrency(productCostPrice)} đ)
                        </span>
                      </td>
                      <td
                        style={{
                          padding: '7px 10px',
                          textAlign: 'center',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 800,
                        }}
                      >
                        {formatCountQty(groupSystem)}
                      </td>
                      <td
                        style={{
                          padding: '7px 10px',
                          textAlign: 'center',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 800,
                        }}
                      >
                        {formatCountQty(groupActual)}
                      </td>
                      <td
                        style={{
                          padding: '7px 10px',
                          textAlign: 'center',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 800,
                          color: groupVar < 0 ? '#ff3b30' : groupVar > 0 ? '#0066ff' : '#00c853',
                        }}
                      >
                        {groupVar > 0 ? `+${formatCountQty(groupVar)}` : formatCountQty(groupVar)}
                      </td>
                      <td colSpan={2} style={{ padding: '5px 10px', textAlign: 'right' }}>
                        {onOpenMergeLots && group.length >= 2 ? (
                          <button
                            type="button"
                            onClick={() => onOpenMergeLots(productId)}
                            title="Gộp nhiều lô của sản phẩm này thành 1 lô"
                            style={{
                              height: 26,
                              padding: '0 10px',
                              borderRadius: 9999,
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#334155',
                              fontSize: 11.5,
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Merge size={12} strokeWidth={2} />
                            <span>Gộp lô</span>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );

                  group.forEach((line, gIdx) => {
                    const idx = groupStart + gIdx;
                    const varianceQty = line.actualQty - line.systemQty;
                    const hasVariance = varianceQty !== 0;
                    const rate = Number(line.countToStockRate) > 0 ? Number(line.countToStockRate) : 1;
                    const unitOpts =
                      line.countUnitOptions && line.countUnitOptions.length > 0
                        ? line.countUnitOptions
                        : [{ name: line.countUnit || line.unit || 'Cái', toStockRate: rate }];
                    const countUnitLabel = line.countUnit || line.unit || 'Cái';
                    const systemCount = toCountQty(line.systemQty, rate);
                    const actualCount = toCountQty(line.actualQty, rate);
                    const varianceCount = toCountQty(varianceQty, rate);
                    const liveOnHand =
                      line.branchStockId &&
                      Object.prototype.hasOwnProperty.call(staleStockMap, line.branchStockId)
                        ? staleStockMap[line.branchStockId]
                        : undefined;
                    const isStale = liveOnHand !== undefined && liveOnHand !== line.systemQty;
                    const liveCount = isStale ? toCountQty(liveOnHand, rate) : systemCount;

                    rows.push(
                      <tr
                        key={`${line.branchStockId || line.productId}_${idx}`}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: isStale
                            ? '#fff0f0'
                            : hasVariance
                              ? '#fff8eb'
                              : '#ffffff',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <td style={{ padding: '8px', textAlign: 'center', color: '#64748b' }}>
                          {idx + 1}
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 700,
                            color: '#334155',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span>{formatStocktakeBatchCode(line.batchCode, line.expiryDate)}</span>
                            {!line.branchStockId && (
                              <span
                                style={{
                                  fontFamily: 'var(--font-sans)',
                                  padding: '1px 6px',
                                  borderRadius: 9999,
                                  backgroundColor: '#f1f5f9',
                                  border: '1px solid #cbd5e1',
                                  color: '#475569',
                                  fontSize: 10,
                                  fontWeight: 700,
                                }}
                              >
                                Mới
                              </span>
                            )}
                          </span>
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'center', color: '#475569' }}>
                          {!line.branchStockId && onExpiryChange ? (
                            <input
                              type="date"
                              value={toDateInputValue(line.expiryDate)}
                              onChange={(e) => onExpiryChange(idx, e.target.value)}
                              aria-label={`Hạn sử dụng lô mới dòng ${idx + 1}`}
                              style={{
                                height: 30,
                                padding: '0 6px',
                                borderRadius: 8,
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                fontSize: 11.5,
                                color: '#0f172a',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
                          ) : (
                            formatExpiry(line.expiryDate)
                          )}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'center' }}>
                          <select
                            value={countUnitLabel}
                            onChange={(e) => {
                              const selected = unitOpts.find((o) => o.name === e.target.value);
                              onCountUnitChange?.(
                                idx,
                                selected?.name || e.target.value,
                                selected?.toStockRate || 1
                              );
                            }}
                            title={
                              rate > 1
                                ? `1 ${countUnitLabel} = ${formatCountQty(rate)} ${line.stockUnit || 'đvt gốc'}`
                                : 'Chọn đơn vị kiểm kê'
                            }
                            style={{
                              minWidth: 78,
                              maxWidth: 104,
                              height: 30,
                              borderRadius: 8,
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              fontWeight: 600,
                              color: '#0f172a',
                              fontSize: 12,
                              padding: '0 8px',
                              cursor: 'pointer',
                              outline: 'none',
                              boxSizing: 'border-box',
                            }}
                          >
                            {unitOpts.map((o) => (
                              <option key={o.name} value={o.name}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 800,
                          }}
                          title={
                            isStale
                              ? `Tồn lúc lập phiếu: ${formatCountQty(systemCount)} → Tồn DB hiện tại: ${formatCountQty(liveCount)}`
                              : undefined
                          }
                        >
                          {isStale ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span
                                style={{
                                  textDecoration: 'line-through',
                                  color: '#94a3b8',
                                  fontWeight: 600,
                                }}
                              >
                                {formatCountQty(systemCount)}
                              </span>
                              <span style={{ color: '#dc2626', fontWeight: 700 }}>→</span>
                              <span style={{ color: '#dc2626', fontWeight: 800 }}>
                                {formatCountQty(liveCount)}
                              </span>
                            </span>
                          ) : (
                            formatCountQty(systemCount)
                          )}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'center' }}>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={formatCountQty(actualCount)}
                            onChange={(e) =>
                              onCountChange(idx, {
                                actualQty: toBaseQty(Math.max(0, Number(e.target.value) || 0), rate),
                              })
                            }
                            style={qtyInputStyle(hasVariance)}
                          />
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 800,
                            color:
                              varianceQty < 0 ? '#ff3b30' : varianceQty > 0 ? '#0066ff' : '#00c853',
                          }}
                        >
                          {varianceCount > 0
                            ? `+${formatCountQty(varianceCount)}`
                            : formatCountQty(varianceCount)}
                        </td>
                        <td style={{ padding: '8px 6px' }}>
                          <input
                            type="text"
                            value={line.note || ''}
                            onChange={(e) => onCountChange(idx, { note: e.target.value })}
                            placeholder="Ghi chú dòng..."
                            style={{
                              width: '100%',
                              height: 30,
                              padding: '0 8px',
                              borderRadius: 8,
                              border: '1px solid #cbd5e1',
                              fontSize: 12,
                              color: '#334155',
                              boxSizing: 'border-box',
                            }}
                          />
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            {onOpenSplitLot && (
                              <button
                                type="button"
                                disabled={line.actualQty <= 0}
                                onClick={() => onOpenSplitLot(idx)}
                                title={
                                  line.actualQty > 0
                                    ? 'Tách lô sang hạn sử dụng khác'
                                    : 'Tồn thực tế phải > 0 để tách lô'
                                }
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 6,
                                  border: '1px solid #cbd5e1',
                                  background: '#ffffff',
                                  color: '#334155',
                                  opacity: line.actualQty <= 0 ? 0.45 : 1,
                                  cursor: line.actualQty <= 0 ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Split size={13} strokeWidth={1.9} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveLine(idx)}
                              title="Xóa dòng khỏi phiếu"
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 6,
                                border: '1px solid #ffd6d6',
                                background: '#fff0f0',
                                color: '#ff3b30',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  });
                }
                return rows;
              })()
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
