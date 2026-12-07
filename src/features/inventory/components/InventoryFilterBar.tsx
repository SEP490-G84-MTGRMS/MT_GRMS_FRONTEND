import { useEffect, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Search, RotateCcw, Filter, X } from 'lucide-react';
import type { InventoryFilterState, InventoryStockStatus } from '../types/inventory.types';
import { DEFAULT_INVENTORY_FILTERS } from '../types/inventory.types';
import { httpClient } from '../../../api/httpClient';

interface InventoryFilterBarProps {
  initialValues?: InventoryFilterState;
  lockBranch?: boolean;
  branches?: { id: string; code: string; name: string }[];
  products?: { sku: string; productName: string }[];
  onSearch: (applied: InventoryFilterState) => void;
  onReset: () => void;
}

export const InventoryFilterBar: FC<InventoryFilterBarProps> = ({
  initialValues,
  onSearch,
  onReset,
}) => {
  const applied = initialValues ?? DEFAULT_INVENTORY_FILTERS;

  const [productName, setProductName] = useState((applied.names ?? []).join(', '));
  const [category, setCategory] = useState(applied.category || '');
  const [stockStatus, setStockStatus] = useState<InventoryFilterState['stockStatus']>(
    applied.stockStatus || ''
  );
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    httpClient
      .get('/categories')
      .then((res) => {
        if (!active) return;
        const raw = res.data?.data ?? res.data;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
        const names = Array.from(
          new Set(
            list
              .map((c: any) => String(c?.name ?? c?.categoryName ?? '').trim())
              .filter(Boolean)
          )
        ) as string[];
        setCategoryOptions(names);
      })
      .catch(() => {
        if (active) setCategoryOptions([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setProductName((applied.names ?? []).join(', '));
    setCategory(applied.category || '');
    setStockStatus(applied.stockStatus || '');
  }, [applied]);

  const handleSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const names = productName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onSearch({
      skus: [],
      names,
      branchCodes: [],
      branchNames: [],
      branchId: applied.branchId || '',
      category,
      location: '',
      stockStatus,
      pageIndex: 1,
      pageSize: applied.pageSize || 20,
    });
  };

  const handleResetClick = () => {
    setProductName('');
    setCategory('');
    setStockStatus('');
    onReset();
  };

  const hasActiveFilters = Boolean(
    (applied.names?.length ?? 0) > 0 || applied.category || applied.stockStatus
  );

  return (
    <form onSubmit={handleSubmit} className="so-list-filter">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            flex: 1,
            minWidth: 0,
          }}
        >
          {/* Tên SP */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flex: '1 1 240px',
              maxWidth: 360,
              minWidth: 180,
            }}
          >
            <label
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#475569',
                whiteSpace: 'nowrap',
              }}
            >
              Tên SP:
            </label>
            <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Nhập tên sản phẩm..."
                style={{
                  width: '100%',
                  height: 32,
                  padding: productName ? '0 26px 0 10px' : '0 10px',
                  borderRadius: 6,
                  border: productName ? '1px solid #0d9488' : '1px solid #cbd5e1',
                  backgroundColor: productName ? '#f0fdfa' : '#ffffff',
                  fontSize: 12.5,
                  color: '#0f172a',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
              {productName && (
                <button
                  type="button"
                  onClick={() => setProductName('')}
                  title="Xóa tên sản phẩm"
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 18,
                    height: 18,
                    border: 'none',
                    background: 'transparent',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Nhóm hàng */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 700,
                color: '#475569',
                whiteSpace: 'nowrap',
              }}
            >
              <Filter size={13} color="#64748b" />
              Nhóm hàng:
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`so-list-filter-select ${category ? 'so-list-filter-select--active' : ''}`}
              style={{ height: 32, minWidth: 150, fontSize: 12.5, fontWeight: 600 }}
            >
              <option value="">Tất cả nhóm</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Trạng thái */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Trạng thái:
            </label>
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value as '' | InventoryStockStatus)}
              className={`so-list-filter-select ${stockStatus ? 'so-list-filter-select--active' : ''}`}
              style={{ height: 32, minWidth: 145, fontSize: 12.5, fontWeight: 600 }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="OK">Đủ hàng</option>
              <option value="NearExpiry">Cận hạn</option>
              <option value="Low">Sắp hết</option>
              <option value="Out">Hết hàng</option>
            </select>
          </div>

          {hasActiveFilters && <span className="so-list-filter-badge">Đang lọc</span>}
        </div>

        <div
          className="so-list-filter-actions"
          style={{
            justifyContent: 'flex-end',
            width: 'max-content',
            flexWrap: 'nowrap',
            gap: 8,
            marginLeft: 0,
          }}
        >
          <button type="submit" className="so-list-filter-search">
            <Search size={14} />
            <span>Tìm kiếm</span>
          </button>
          <button type="button" className="so-list-filter-reset" onClick={handleResetClick}>
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
        </div>
      </div>
    </form>
  );
};

export default InventoryFilterBar;
