import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FC } from 'react';
import { ArrowUpDown, Boxes } from 'lucide-react';
import type { InventoryItem } from '../types/inventory.types';
import { TablePagination } from '../../../components/common';
import '../../../styles/so-list-page.css';

interface Props {
  items: InventoryItem[];
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  showCostColumns?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onRowClick?: (item: InventoryItem) => void;
}

type SortField = 'sku' | 'productName' | 'onHand' | 'available' | 'expiredQty' | 'totalValue' | 'status';
type SortDirection = 'asc' | 'desc';

const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n);

const fmtMoneyFull = (n: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.round(n || 0));

const fmtMoneyCell = (n: number) => {
  const rounded = Math.round(n || 0);
  const abs = Math.abs(rounded);
  if (abs >= 1_000_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(rounded / 1_000_000_000_000)} nghìn tỷ`;
  }
  if (abs >= 1_000_000_000) {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(rounded / 1_000_000_000)} tỷ`;
  }
  return fmtMoneyFull(rounded);
};

const statusBadge = (status: InventoryItem['status']) => {
  if (status === 'Out') return { label: 'Hết hàng', bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
  if (status === 'Low') return { label: 'Sắp hết', bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
  if (status === 'NearExpiry') return { label: 'Cận hạn', bg: '#fff7ed', color: '#c2410c', border: '#fed7aa' };
  return { label: 'Đủ hàng', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
};

const getSortValue = (item: InventoryItem, field: SortField): string | number => {
  if (field === 'sku') return item.sku.toLowerCase();
  if (field === 'productName') return item.productName.toLowerCase();
  if (field === 'onHand') return item.onHand;
  if (field === 'available') return item.available;
  if (field === 'expiredQty') return item.expiredQty ?? 0;
  if (field === 'totalValue') return item.totalValue;
  return item.status;
};

const COL_WIDTHS_FULL: CSSProperties[] = [
  { width: '3.5%' },
  { width: '12.5%' },
  { width: '26%' },
  { width: '7%' },
  { width: '10%' },
  { width: '9%' },
  { width: '11%' },
  { width: '12%' },
  { width: '9%' },
];

const COL_WIDTHS_NO_COST: CSSProperties[] = [
  { width: '4%' },
  { width: '16%' },
  { width: '38%' },
  { width: '8%' },
  { width: '12%' },
  { width: '10%' },
  { width: '12%' },
];

const renderTableColGroup = (showCostColumns: boolean) => (
  <colgroup>
    {(showCostColumns ? COL_WIDTHS_FULL : COL_WIDTHS_NO_COST).map((style, i) => (
      <col key={i} style={style} />
    ))}
  </colgroup>
);

const thBaseStyle: CSSProperties = {
  backgroundColor: '#f8fafc',
  padding: '10px 12px',
  fontSize: 12,
  fontWeight: 700,
  color: '#334155',
  textTransform: 'uppercase',
  letterSpacing: '0.02em',
  whiteSpace: 'nowrap',
  lineHeight: 1.25,
  verticalAlign: 'middle',
  boxSizing: 'border-box',
  borderBottom: '1px solid #cbd5e1',
};

const tdBase: CSSProperties = {
  padding: '8px 12px',
  height: 44,
  fontSize: 13,
  borderBottom: '1px solid #f1f5f9',
  color: '#1e293b',
  boxSizing: 'border-box',
  verticalAlign: 'middle',
  lineHeight: 1.35,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const InventoryTable: FC<Props> = ({
  items,
  totalCount,
  pageIndex,
  pageSize,
  showCostColumns = true,
  onPageChange,
  onPageSizeChange,
  onRowClick,
}) => {
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (!showCostColumns && field === 'totalValue') return;
    if (sortField === field) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortField(null);
        setSortDir('asc');
      }
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const sortedItems = useMemo(() => {
    if (!sortField || (!showCostColumns && sortField === 'totalValue')) return items;
    return [...items].sort((a, b) => {
      const valA = getSortValue(a, sortField);
      const valB = getSortValue(b, sortField);
      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [items, sortField, sortDir, showCostColumns]);

  const startItem = totalCount === 0 ? 0 : (pageIndex - 1) * pageSize + 1;

  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasScrollY, setHasScrollY] = useState(false);

  useEffect(() => {
    const updateScrollState = () => {
      if (bodyRef.current) {
        setHasScrollY(bodyRef.current.scrollHeight > bodyRef.current.clientHeight);
      }
    };

    updateScrollState();

    let observer: ResizeObserver | null = null;
    if (bodyRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        updateScrollState();
      });
      observer.observe(bodyRef.current);
    }

    window.addEventListener('resize', updateScrollState);
    return () => {
      window.removeEventListener('resize', updateScrollState);
      if (observer) observer.disconnect();
    };
  }, [sortedItems, pageSize]);

  const handleBodyScroll = () => {
    if (headerRef.current && bodyRef.current) {
      headerRef.current.scrollLeft = bodyRef.current.scrollLeft;
    }
  };

  const renderSortTh = (field: SortField, label: string, align: 'left' | 'right' | 'center' = 'left') => (
    <th
      onClick={() => handleSort(field)}
      style={{
        ...thBaseStyle,
        textAlign: align,
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
          gap: 4,
        }}
      >
        <span>{label}</span>
        <ArrowUpDown
          size={11}
          style={{ color: sortField === field ? '#0f766e' : '#94a3b8', flexShrink: 0 }}
        />
      </div>
    </th>
  );

  const tableStyle: CSSProperties = {
    width: '100%',
    minWidth: 0,
    tableLayout: 'fixed',
    borderCollapse: 'separate',
    borderSpacing: 0,
    textAlign: 'left',
    fontSize: 13,
  };

  return (
    <div className="so-list-table-card so-list-table-card--fit">
      <div
        ref={headerRef}
        className="so-list-table-head"
        style={{ paddingRight: hasScrollY ? 6 : 0 }}
      >
        <table className="so-list-table" style={tableStyle}>
          {renderTableColGroup(showCostColumns)}
          <thead>
            <tr>
              <th style={{ ...thBaseStyle, textAlign: 'center' }}>#</th>
              {renderSortTh('sku', 'Mã hàng')}
              {renderSortTh('productName', 'Tên sản phẩm')}
              <th style={{ ...thBaseStyle, textAlign: 'center' }} title="Đơn vị cơ bản">ĐVT</th>
              {renderSortTh('available', 'Khả dụng', 'center')}
              {renderSortTh('expiredQty', 'Hết hạn', 'center')}
              {showCostColumns && <th style={{ ...thBaseStyle, textAlign: 'right' }}>Giá vốn</th>}
              {showCostColumns && renderSortTh('totalValue', 'Giá trị', 'right')}
              {renderSortTh('status', 'Trạng thái', 'center')}
            </tr>
          </thead>
        </table>
      </div>

      <div
        ref={bodyRef}
        className="so-list-table-body supplier-table-scroll-container"
        onScroll={handleBodyScroll}
        style={
          sortedItems.length === 0
            ? { display: 'flex', flexDirection: 'column' }
            : undefined
        }
      >
        {sortedItems.length > 0 ? (
          <table className="so-list-table" style={tableStyle}>
            {renderTableColGroup(showCostColumns)}
            <tbody>
              {sortedItems.map((item, idx) => {
                const badge = statusBadge(item.status);
                const rowNo = startItem + idx;
                return (
                  <tr
                    key={item.id}
                    onClick={() => onRowClick?.(item)}
                    style={{
                      backgroundColor: '#ffffff',
                      transition: 'background-color 0.12s ease',
                      cursor: onRowClick ? 'pointer' : 'default',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f8fafc';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#ffffff';
                    }}
                  >
                    <td style={{ ...tdBase, textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                      {rowNo}
                    </td>
                    <td
                      style={{
                        ...tdBase,
                        fontFamily: 'var(--font-mono, monospace)',
                        fontWeight: 600,
                        color: '#0f766e',
                      }}
                      title={item.sku}
                    >
                      {item.sku}
                    </td>
                    <td style={{ ...tdBase, fontWeight: 600 }} title={item.productName}>
                      {item.productName}
                    </td>
                    <td style={{ ...tdBase, textAlign: 'center' }}>{item.unit}</td>
                    <td
                      style={{
                        ...tdBase,
                        textAlign: 'center',
                        fontWeight: 700,
                        color: item.available <= item.reorderPoint ? '#dc2626' : '#16a34a',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                      title={`Số lượng còn hạn khả dụng bán (Tồn thực tế: ${fmt(item.onHand)})`}
                    >
                      {fmt(item.available)}
                    </td>
                    <td
                      style={{
                        ...tdBase,
                        textAlign: 'center',
                        fontWeight: (item.expiredQty ?? 0) > 0 ? 700 : 400,
                        color: (item.expiredQty ?? 0) > 0 ? '#b91c1c' : '#94a3b8',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                      title="Số lượng đã hết hạn sử dụng"
                    >
                      {fmt(item.expiredQty ?? 0)}
                    </td>
                    {showCostColumns && (
                      <td
                        style={{
                          ...tdBase,
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                          maxWidth: 0,
                        }}
                        title={`${fmtMoneyFull(item.avgCost)} đ`}
                      >
                        {fmtMoneyCell(item.avgCost)}
                      </td>
                    )}
                    {showCostColumns && (
                      <td
                        style={{
                          ...tdBase,
                          textAlign: 'right',
                          fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                          maxWidth: 0,
                        }}
                        title={`${fmtMoneyFull(item.totalValue)} đ`}
                      >
                        {fmtMoneyCell(item.totalValue)}
                      </td>
                    )}
                    <td style={{ ...tdBase, textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: badge.color,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div
            style={{
              flex: 1,
              width: '100%',
              minHeight: 280,
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: '32px 16px',
              color: '#64748b',
              fontSize: 14,
              textAlign: 'center',
            }}
          >
            <Boxes size={44} color="#cbd5e1" />
            <span style={{ fontWeight: 600, color: '#475569', fontSize: 15 }}>
              Không tìm thấy dòng tồn kho phù hợp
            </span>
          </div>
        )}
      </div>

      <TablePagination
        currentPage={pageIndex}
        pageSize={pageSize}
        totalItems={totalCount}
        pageSizeOptions={[20, 30, 50, 100]}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="dòng tồn kho"
      />
    </div>
  );
};
