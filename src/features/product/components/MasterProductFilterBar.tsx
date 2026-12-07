import { useEffect, useRef, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Search, RotateCcw, X, Download, Upload, Printer } from 'lucide-react';
import type { Category, ProductItem } from '../types';

export interface MasterProductFilterValues {
  searchTerm: string;
  skus: string[];
  names: string[];
  barcodes: string[];
  categoryId: string;
  statusFilter: 'ALL' | 'Active' | 'Discontinued' | string;
}

export type MasterProductSuggestionSource = {
  id: string;
  productCode?: string;
  productName?: string;
  barcode?: string;
};

interface MasterProductFilterBarProps {
  initialValues: MasterProductFilterValues;
  products: ProductItem[];
  suggestionProducts?: MasterProductSuggestionSource[];
  categories: Category[];
  onSearch: (values: MasterProductFilterValues) => void;
  onReset: () => void;
  onExport?: () => void;
  onImport?: (file: File) => void;
  onOpenImportModal?: () => void;
  excelBusy?: boolean;
  onPrintBarcode?: () => void;
}

export const MasterProductFilterBar: FC<MasterProductFilterBarProps> = ({
  initialValues,
  categories,
  onSearch,
  onReset,
  onExport,
  onImport,
  onOpenImportModal,
  onPrintBarcode,
  excelBusy = false,
}) => {
  const excelFileInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState(initialValues.searchTerm || '');
  const [categoryId, setCategoryId] = useState(initialValues.categoryId || 'ALL');
  const [status, setStatus] = useState(initialValues.statusFilter || 'ALL');

  useEffect(() => {
    setSearchTerm(initialValues.searchTerm || '');
    setCategoryId(initialValues.categoryId || 'ALL');
    setStatus(initialValues.statusFilter || 'ALL');
  }, [initialValues]);

  const handleSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    onSearch({
      searchTerm: searchTerm.trim(),
      skus: [],
      names: [],
      barcodes: [],
      categoryId,
      statusFilter: status,
    });
  };

  const handleResetClick = () => {
    setSearchTerm('');
    setCategoryId('ALL');
    setStatus('ALL');
    onReset();
  };

  return (
    <form onSubmit={handleSubmit} className="so-list-filter">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          minWidth: 0,
        }}
      >
        {/* Nhóm ô tìm kiếm & lọc */}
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
          {/* 1 ô tìm kiếm duy nhất theo mã hàng & tên sản phẩm */}
          <div
            style={{
              position: 'relative',
              flex: '1 1 240px',
              maxWidth: 340,
              minWidth: 200,
            }}
          >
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
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm mã hàng, tên sản phẩm..."
              style={{
                width: '100%',
                height: 32,
                padding: searchTerm ? '0 28px 0 30px' : '0 10px 0 30px',
                borderRadius: 6,
                border: searchTerm ? '1px solid #0d9488' : '1px solid #cbd5e1',
                backgroundColor: searchTerm ? '#f0fdfa' : '#ffffff',
                fontSize: 12.5,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                title="Xóa từ khóa"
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

          {/* Nhóm hàng */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Nhóm hàng:
            </span>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={`so-list-filter-select ${categoryId !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
              style={{ height: 32, minWidth: 160, fontSize: 12.5, fontWeight: 600 }}
            >
              <option value="ALL">Tất cả nhóm hàng ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Trạng thái */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Trạng thái:
            </span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={`so-list-filter-select ${status !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
              style={{ height: 32, minWidth: 145, fontSize: 12.5, fontWeight: 600 }}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="Active">Đang kinh doanh</option>
              <option value="Discontinued">Ngừng kinh doanh</option>
            </select>
          </div>
        </div>

        {/* Nhóm nút thao tác */}
        <div
          className="so-list-filter-actions"
          style={{
            justifyContent: 'flex-end',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: 8,
            minWidth: 0,
          }}
        >
          {onExport && (
            <button
              type="button"
              className="so-list-filter-reset"
              onClick={onExport}
              disabled={excelBusy}
              style={{ opacity: excelBusy ? 0.55 : 1, flexShrink: 0 }}
            >
              <Download size={13} />
              <span>{excelBusy ? 'Đang xuất...' : 'Xuất Excel'}</span>
            </button>
          )}
          {(onOpenImportModal || onImport) && (
            <>
              <button
                type="button"
                className="so-list-filter-reset"
                onClick={() => {
                  if (onOpenImportModal) {
                    onOpenImportModal();
                  } else {
                    excelFileInputRef.current?.click();
                  }
                }}
                disabled={excelBusy}
                style={{ opacity: excelBusy ? 0.55 : 1, flexShrink: 0 }}
              >
                <Upload size={13} />
                <span>{excelBusy ? 'Đang nhập...' : 'Nhập Excel'}</span>
              </button>
              {!onOpenImportModal && onImport && (
                <input
                  ref={excelFileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onImport(file);
                    event.target.value = '';
                  }}
                />
              )}
            </>
          )}
          {onPrintBarcode && (
            <button
              type="button"
              className="so-list-filter-reset"
              onClick={onPrintBarcode}
              style={{ flexShrink: 0 }}
            >
              <Printer size={13} />
              <span>In mã vạch</span>
            </button>
          )}
          <button
            type="submit"
            className="so-list-filter-search"
            style={{ flexShrink: 0 }}
          >
            <Search size={14} />
            <span>Tìm kiếm</span>
          </button>
          <button
            type="button"
            className="so-list-filter-reset"
            onClick={handleResetClick}
            style={{ flexShrink: 0 }}
          >
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
        </div>
      </div>
    </form>
  );
};

export default MasterProductFilterBar;
