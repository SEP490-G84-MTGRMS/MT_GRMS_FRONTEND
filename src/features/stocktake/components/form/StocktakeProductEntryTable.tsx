import type { CSSProperties, FC, KeyboardEvent, ReactNode } from 'react';
import { Boxes, Search, Trash2, Loader2, Plus } from 'lucide-react';
import type { UpsertStocktakeLineInput } from '../../types/stocktake.types';
import { formatCountQty, toBaseQty, toCountQty } from '../../utils/stocktakeCountUnit';

export interface StocktakeCountPatch {
  actualQty?: number;
  note?: string | null;
}

interface StocktakeProductEntryTableProps {
  lines: UpsertStocktakeLineInput[];
  branchId: string;
  isSearching?: boolean;
  searchKeyword: string;
  onSearchKeywordChange: (val: string) => void;
  onQuickSearch: () => void;
  onOpenFindModal: () => void;
  onCountChange: (idx: number, patch: StocktakeCountPatch) => void;
  onCountUnitChange: (idx: number, unitName: string, toStockRate: number) => void;
  onRemoveLine: (idx: number) => void;
  onAlert?: (message: string) => void;
}

const fmtMoney = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));

const formatExpiry = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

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
  textAlign: 'right',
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
  isSearching = false,
  searchKeyword,
  onSearchKeywordChange,
  onQuickSearch,
  onOpenFindModal,
  onCountChange,
  onCountUnitChange,
  onRemoveLine,
  onAlert,
}) => {
  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!searchKeyword.trim()) {
        onAlert?.('Nhập SKU hoặc tên sản phẩm rồi Enter để thêm.');
        return;
      }
      onQuickSearch();
    }
  };

  const discrepancyCount = lines.filter((l) => l.actualQty !== l.systemQty).length;

  return (
    <div
      style={{
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        flex: 1,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Boxes size={16} color="#0066ff" />
          <h2
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: '#0f172a',
              textTransform: 'uppercase',
              letterSpacing: 0.3,
              margin: 0,
            }}
          >
            Danh sách sản phẩm kiểm kê
          </h2>
          <span
            style={{
              padding: '2px 10px',
              borderRadius: 9999,
              backgroundColor: '#f1f5f9',
              color: '#475569',
              fontSize: 11.5,
              fontWeight: 700,
            }}
          >
            {lines.length} dòng
          </span>
          {discrepancyCount > 0 && (
            <span
              style={{
                padding: '2px 10px',
                borderRadius: 9999,
                backgroundColor: '#fff8eb',
                color: '#b45309',
                border: '1px solid #ffe8cc',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {discrepancyCount} dòng chênh lệch
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ position: 'relative', width: 320 }}>
            <Search
              size={15}
              color="#64748b"
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
              }}
            />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => onSearchKeywordChange(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              disabled={!branchId || isSearching}
              placeholder="Tìm SKU / tên SP, Enter để thêm nhanh..."
              style={{
                width: '100%',
                height: 34,
                paddingLeft: 34,
                paddingRight: 12,
                borderRadius: 9999,
                border: '1px solid #cbd5e1',
                fontSize: 12,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
                backgroundColor: branchId ? '#fff' : '#f8fafc',
              }}
            />
          </div>
          <button
            type="button"
            disabled={!branchId || isSearching || !searchKeyword.trim()}
            onClick={onQuickSearch}
            style={{
              height: 34,
              padding: '0 14px',
              borderRadius: 9999,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: 12,
              fontWeight: 600,
              cursor: !branchId || isSearching ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Thêm nhanh
          </button>
          <button
            type="button"
            disabled={!branchId}
            onClick={onOpenFindModal}
            style={{
              height: 34,
              padding: '0 16px',
              borderRadius: 9999,
              border: 'none',
              backgroundColor: '#0066ff',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 700,
              cursor: !branchId ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Search size={14} />
            Tìm sản phẩm &amp; thêm
          </button>
        </div>
      </div>

      <div
        style={{
          width: '100%',
          flex: 1,
          minHeight: 340,
          maxHeight: 'min(68vh, 620px)',
          overflow: 'auto',
          border: '1px solid #e5edf8',
          borderRadius: 16,
        }}
      >
        <table
          style={{
            width: '100%',
            minWidth: 1080,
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
              <th style={{ ...thSticky, textAlign: 'center', width: 42 }}>STT</th>
              <th style={{ ...thSticky, width: 100 }}>Mã SKU</th>
              <th style={{ ...thSticky, width: 220 }}>Tên sản phẩm</th>
              <th style={{ ...thSticky, width: 110 }}>Mã lô</th>
              <th style={{ ...thSticky, width: 96 }}>Hạn SD</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 118 }}>ĐVT kiểm kê</th>
              <th style={{ ...thSticky, textAlign: 'right', width: 95 }}>Giá vốn</th>
              <th style={{ ...thSticky, textAlign: 'right', width: 100 }}>Tồn hệ thống</th>
              <th style={{ ...thSticky, textAlign: 'right', width: 116 }}>Tồn thực tế</th>
              <th style={{ ...thSticky, textAlign: 'right', width: 96 }}>Chênh lệch</th>
              <th style={{ ...thSticky, width: 170 }}>Ghi chú</th>
              <th style={{ ...thSticky, textAlign: 'center', width: 60 }}>Xóa</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td
                  colSpan={12}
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

                  rows.push(
                    <tr key={`grp-${productId}-${groupStart}`} style={{ backgroundColor: '#f0f6ff' }}>
                      <td
                        colSpan={7}
                        style={{
                          padding: '7px 10px',
                          fontWeight: 700,
                          color: '#0052cc',
                          fontSize: 12,
                        }}
                      >
                        {group[0].sku} · {group[0].productName}
                        <span style={{ fontWeight: 600, color: '#64748b', marginLeft: 8 }}>
                          ({group.length} lô)
                        </span>
                      </td>
                      <td
                        style={{
                          padding: '7px 10px',
                          textAlign: 'right',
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
                          textAlign: 'right',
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
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', Consolas, monospace",
                          fontVariantNumeric: 'tabular-nums',
                          fontWeight: 800,
                          color: groupVar < 0 ? '#ff3b30' : groupVar > 0 ? '#0066ff' : '#00c853',
                        }}
                      >
                        {groupVar > 0 ? `+${formatCountQty(groupVar)}` : formatCountQty(groupVar)}
                        <div style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>
                          Tổng SP
                        </div>
                      </td>
                      <td colSpan={2} />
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

                    rows.push(
                      <tr
                        key={`${line.branchStockId || line.productId}_${idx}`}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: hasVariance ? '#fff8eb' : '#ffffff',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <td style={{ padding: '8px', textAlign: 'center', color: '#64748b' }}>
                          {idx + 1}
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 700,
                            color: '#0066ff',
                          }}
                        >
                          {line.sku}
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            fontWeight: 600,
                            color: '#0f172a',
                            whiteSpace: 'normal',
                            wordBreak: 'break-word',
                            lineHeight: 1.35,
                          }}
                          title={line.productName}
                        >
                          {line.productName}
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontWeight: 700,
                            color: '#334155',
                          }}
                        >
                          {line.batchCode || '—'}
                        </td>
                        <td style={{ padding: '8px 10px', color: '#475569' }}>
                          {formatExpiry(line.expiryDate)}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          <select
                            value={countUnitLabel}
                            disabled={unitOpts.length <= 1}
                            onChange={(e) => {
                              const selected = unitOpts.find((o) => o.name === e.target.value);
                              onCountUnitChange(
                                idx,
                                selected?.name || e.target.value,
                                selected?.toStockRate || 1
                              );
                            }}
                            title={
                              rate > 1
                                ? `1 ${countUnitLabel} = ${formatCountQty(rate)} ${line.stockUnit || 'đvt tồn'}`
                                : 'Đơn vị tồn kho'
                            }
                            style={{
                              maxWidth: 110,
                              height: 30,
                              borderRadius: 9999,
                              border: '1px solid #cbd5e1',
                              backgroundColor: unitOpts.length > 1 ? '#f0f6ff' : '#ffffff',
                              fontWeight: 700,
                              color: '#0066ff',
                              fontSize: 12,
                              padding: '0 8px',
                            }}
                          >
                            {unitOpts.map((o) => (
                              <option key={o.name} value={o.name}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                          {rate > 1 && (
                            <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                              1={formatCountQty(rate)} {line.stockUnit || 'base'}
                            </div>
                          )}
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            textAlign: 'right',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                            color: '#475569',
                          }}
                        >
                          {fmtMoney(line.unitCost)} đ
                        </td>
                        <td
                          style={{
                            padding: '8px 10px',
                            textAlign: 'right',
                            fontFamily: "'JetBrains Mono', Consolas, monospace",
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 800,
                          }}
                        >
                          {formatCountQty(systemCount)}
                          <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8' }}>
                            {countUnitLabel}
                          </div>
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>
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
                            textAlign: 'right',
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
                          <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8' }}>
                            {countUnitLabel}
                          </div>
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
                          <button
                            type="button"
                            onClick={() => onRemoveLine(idx)}
                            title="Xóa dòng khỏi phiếu"
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 9999,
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
