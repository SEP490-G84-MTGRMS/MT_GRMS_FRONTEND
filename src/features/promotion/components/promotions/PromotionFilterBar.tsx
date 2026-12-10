import { useState, useEffect, type FC, type FormEvent } from 'react';
import { Search, RotateCw, RotateCcw, X } from 'lucide-react';
import type { PromotionFilterState } from '../../types/promotion.types';

interface PromotionFilterBarProps {
  filter: PromotionFilterState;
  onFilterChange: (newFilter: PromotionFilterState) => void;
  onRefresh: () => void;
}

/** Thanh tìm kiếm và lọc chương trình khuyến mãi theo từ khóa, loại ưu đãi và trạng thái. */
export const PromotionFilterBar: FC<PromotionFilterBarProps> = ({
  filter,
  onFilterChange,
  onRefresh,
}) => {
  const [draftSearch, setDraftSearch] = useState(filter.searchTerm);

  useEffect(() => {
    setDraftSearch(filter.searchTerm);
  }, [filter.searchTerm]);

  const isFiltered = Boolean(
    filter.searchTerm || draftSearch || filter.type !== 'ALL' || filter.status !== 'ALL'
  );

  /** Áp dụng từ khóa tìm kiếm hiện tại vào bộ lọc danh sách. */
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onFilterChange({ ...filter, searchTerm: draftSearch.trim() });
  };

  /** Đặt lại toàn bộ bộ lọc tìm kiếm, loại và trạng thái về mặc định. */
  const handleReset = () => {
    setDraftSearch('');
    onFilterChange({ ...filter, searchTerm: '', type: 'ALL', status: 'ALL' });
  };

  return (
    <form onSubmit={handleSubmit} className="so-list-filter">
      <div className="promo-filter-row">
        <div className="promo-filter-left">
          <div className="promo-search-wrap">
            <Search size={14} className="promo-search-icon" />
            <input
              type="text"
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="Tìm mã CTKM, tên chương trình..."
              className={`promo-search-input ${draftSearch ? 'is-filled' : ''}`}
            />
            {draftSearch && (
              <button
                type="button"
                onClick={() => setDraftSearch('')}
                className="promo-search-clear"
                aria-label="Xóa từ khóa"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="so-list-filter-field">
            <label htmlFor="promo-filter-type" className="so-list-filter-label">
              Hình thức:
            </label>
            <select
              id="promo-filter-type"
              value={filter.type}
              onChange={(e) => onFilterChange({ ...filter, type: e.target.value })}
              className={`so-list-filter-select ${filter.type !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
            >
              <option value="ALL">Tất cả hình thức</option>
              <option value="ORDER_DISCOUNT">Chiết khấu đơn hàng</option>
              <option value="BUY_X_GET_Y">Mua X tặng Y</option>
              <option value="PRODUCT_DISCOUNT">Giảm giá sản phẩm</option>
            </select>
          </div>

          <div className="so-list-filter-field">
            <label htmlFor="promo-filter-status" className="so-list-filter-label">
              Trạng thái:
            </label>
            <select
              id="promo-filter-status"
              value={filter.status}
              onChange={(e) => onFilterChange({ ...filter, status: e.target.value })}
              className={`so-list-filter-select ${filter.status !== 'ALL' ? 'so-list-filter-select--active' : ''}`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang chạy</option>
              <option value="UPCOMING">Sắp diễn ra</option>
              <option value="PAUSED">Tạm dừng</option>
              <option value="EXPIRED">Đã kết thúc</option>
            </select>
          </div>
        </div>

        <div className="so-list-filter-actions">
          <button type="submit" className="so-list-filter-search">
            <Search size={13} />
            <span>Tìm kiếm</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={!isFiltered}
            className="so-list-filter-reset"
          >
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="so-list-filter-reset"
            title="Tải lại danh sách"
          >
            <RotateCw size={13} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>
    </form>
  );
};
