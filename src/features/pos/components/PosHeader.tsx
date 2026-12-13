import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { FC } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Menu,
  Plus,
  ChevronLeft,
  ChevronRight,
  Layers,
  Receipt,
  Package,
  ArrowLeftRight,
  DoorOpen,
  Lock,
  Search,
  ScanBarcode,
  RefreshCw,
} from 'lucide-react';
import type { OrderTab, Product } from '../types/pos.types';
import type { ShiftDetailResponse } from '../types/posShift.types';
import { getProductUnitOptions, type PosUnitOption } from './modals/PosUnitSelectModal';
import { formatPosStockByUnit } from '../api/posOrderApi';
import { useAuthStore } from '../../../stores/useAuthStore';

interface Props {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onBarcodeSubmit?: (e?: React.FormEvent) => void;
  products?: Product[];
  onSelectProduct?: (product: Product, selectedUnit?: PosUnitOption) => void;
  tabs?: OrderTab[];
  activeTabId?: number;
  onSelectTab?: (id: number) => void;
  onCloseTab?: (id: number) => void;
  onAddTab?: () => void;
  onOpenInventoryLookup?: () => void;
  onOpenAddProductModal?: (prefillName?: string) => void;
  currentShift?: ShiftDetailResponse | null;
  onOpenCashMovement?: () => void;
  onOpenShift?: () => void;
  canOpenShift?: boolean;
  openShiftDisabledReason?: string;
  onOpenCloseShift?: () => void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** Thanh header màn bán hàng POS: tìm kiếm/quét mã vạch, dãy tab hóa đơn và menu nghiệp vụ ca. */
export const PosHeader: FC<Props> = ({
  searchQuery = '',
  onSearchChange,
  onBarcodeSubmit,
  products = [],
  onSelectProduct,
  tabs = [],
  activeTabId = 1,
  onSelectTab,
  onCloseTab,
  onAddTab,
  onOpenInventoryLookup,
  onOpenAddProductModal,
  currentShift,
  onOpenCashMovement,
  onOpenShift,
  canOpenShift = true,
  openShiftDisabledReason,
  onOpenCloseShift,
  onNotify,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';
  const rawCashierName = user?.fullName || (isStoreOwner ? 'Chủ cửa hàng' : 'Thu ngân');
  const cashierDisplayName = rawCashierName.replace(/\s*\([^)]*\)/g, '').trim();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Autocomplete Search State
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Drag & Scroll State cho dãy Tab hóa đơn
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const [isDraggingTabs, setIsDraggingTabs] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  // Trải phẳng sản phẩm theo từng đơn vị tính (giống phần Nhập hàng) để chọn ngay Lon / Lốc / Thùng ngay trên thanh tìm kiếm
  const matchingEntries = useMemo(() => {
    const entries: Array<{ product: Product; unit: PosUnitOption }> = [];
    const sourceList = trimmedQuery ? products : products.slice(0, 15);
    const maxEntries = 30;

    for (const p of sourceList) {
      const units = getProductUnitOptions(p);
      if (trimmedQuery) {
        const matchesBase =
          p.name.toLowerCase().includes(trimmedQuery) ||
          p.sku.toLowerCase().includes(trimmedQuery) ||
          p.barcode.toLowerCase().includes(trimmedQuery);
        const matchesAnyUnit = units.some(
          (u) =>
            u.unitName.toLowerCase().includes(trimmedQuery) ||
            (u.barcode || '').toLowerCase().includes(trimmedQuery)
        );
        if (!matchesBase && !matchesAnyUnit) continue;
      }

      for (const unit of units) {
        entries.push({ product: p, unit });
        if (entries.length >= maxEntries) return entries;
      }
    }
    return entries;
  }, [products, trimmedQuery]);
  const totalHitCount = matchingEntries.length;

  const checkScrollable = useCallback(() => {
    if (tabsScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = tabsScrollRef.current;
      setCanScrollLeft(scrollLeft > 2);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
    }
  }, []);

  useEffect(() => {
    checkScrollable();
    window.addEventListener('resize', checkScrollable);
    return () => window.removeEventListener('resize', checkScrollable);
  }, [tabs.length, checkScrollable]);

  useEffect(() => {
    if (tabsScrollRef.current) {
      const activeEl = tabsScrollRef.current.querySelector('.pos-kv-tab.active') as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      setTimeout(checkScrollable, 200);
    }
  }, [activeTabId, tabs.length, checkScrollable]);

  const handleTabsWheel = (e: React.WheelEvent) => {
    if (tabsScrollRef.current) {
      tabsScrollRef.current.scrollLeft += e.deltaY;
      checkScrollable();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDraggingTabs(true);
    setDragStartX(e.pageX - (tabsScrollRef.current?.offsetLeft || 0));
    setScrollLeftState(tabsScrollRef.current?.scrollLeft || 0);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingTabs || !tabsScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - (tabsScrollRef.current.offsetLeft || 0);
    const walk = (x - dragStartX) * 1.5;
    tabsScrollRef.current.scrollLeft = scrollLeftState - walk;
    checkScrollable();
  };

  const handleMouseUpOrLeave = () => {
    setIsDraggingTabs(false);
  };

  const handleScrollLeft = () => {
    if (tabsScrollRef.current) {
      tabsScrollRef.current.scrollBy({ left: -160, behavior: 'smooth' });
      setTimeout(checkScrollable, 200);
    }
  };

  const handleScrollRight = () => {
    if (tabsScrollRef.current) {
      tabsScrollRef.current.scrollBy({ left: 160, behavior: 'smooth' });
      setTimeout(checkScrollable, 200);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsMenuOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    const handleOpenSearch = () => {
      setIsSearchDropdownOpen(true);
      setHighlightedIndex(-1);
      const inputEl = document.getElementById('product_search') as HTMLInputElement | null;
      inputEl?.focus();
    };
    window.addEventListener('pos:open-product-search', handleOpenSearch);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('pos:open-product-search', handleOpenSearch);
    };
  }, []);

  useEffect(() => {
    if (!searchQuery) {
      setIsSearchDropdownOpen(false);
      setHighlightedIndex(-1);
    }
  }, [searchQuery]);

  const handleSelectProductItem = (product: Product, selectedUnit?: PosUnitOption) => {
    onSelectProduct?.(product, selectedUnit);
    onSearchChange?.('');
    setIsSearchDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  /** Tìm chính xác theo mã vạch của từng ĐVT trước, sau đó mới khớp barcode/SKU gốc của sản phẩm. */
  const findExactBarcodeEntry = (lowerQuery: string): { product: Product; unit: PosUnitOption } | null => {
    for (const p of products) {
      const units = getProductUnitOptions(p);
      const exactUnit = units.find(
        (u) => u.barcode && u.barcode.trim().toLowerCase() === lowerQuery
      );
      if (exactUnit) return { product: p, unit: exactUnit };
      if (p.barcode.trim().toLowerCase() === lowerQuery || p.sku.trim().toLowerCase() === lowerQuery) {
        const baseUnit = units.find((u) => u.isBaseUnit) ?? units[0];
        return { product: p, unit: baseUnit };
      }
    }
    return null;
  };

  /** Điều hướng danh sách gợi ý sản phẩm bằng phím mũi tên và chọn nhanh bằng Enter (ưu tiên khớp chính xác mã vạch/SKU). */
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsSearchDropdownOpen(true);
      setHighlightedIndex((prev) =>
        totalHitCount === 0 ? -1 : prev < totalHitCount - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsSearchDropdownOpen(true);
      setHighlightedIndex((prev) =>
        totalHitCount === 0 ? -1 : prev > 0 ? prev - 1 : totalHitCount - 1
      );
    } else if (e.key === 'Escape') {
      setIsSearchDropdownOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      if (!q) return;

      const exactEntry = findExactBarcodeEntry(q);
      if (exactEntry) {
        handleSelectProductItem(exactEntry.product, exactEntry.unit);
        return;
      }

      if (highlightedIndex >= 0 && highlightedIndex < totalHitCount) {
        const entry = matchingEntries[highlightedIndex];
        handleSelectProductItem(entry.product, entry.unit);
        return;
      }

      if (totalHitCount === 1) {
        const entry = matchingEntries[0];
        handleSelectProductItem(entry.product, entry.unit);
        return;
      }

      if (totalHitCount > 1) {
        setIsSearchDropdownOpen(true);
        if (highlightedIndex === -1) {
          setHighlightedIndex(0);
        }
        return;
      }

      onBarcodeSubmit?.();
    }
  };

  /** Thực thi tìm kiếm/quét mã khi bấm nút kính lúp hoặc kích hoạt chọn sản phẩm khớp trực tiếp. */
  const triggerSearchAction = () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      const inputEl = document.getElementById('product_search') as HTMLInputElement | null;
      inputEl?.focus();
      inputEl?.select();
      return;
    }
    const q = trimmed.toLowerCase();
    const exactEntry = findExactBarcodeEntry(q);
    if (exactEntry) {
      handleSelectProductItem(exactEntry.product, exactEntry.unit);
      return;
    }
    if (totalHitCount === 1) {
      const entry = matchingEntries[0];
      handleSelectProductItem(entry.product, entry.unit);
    } else if (totalHitCount > 1) {
      setIsSearchDropdownOpen(true);
    } else {
      onBarcodeSubmit?.();
    }
  };

  return (
    <header className="pos-kv-header">
      {/* 1. Thanh tìm hàng hóa + nút quét mã */}
      <div className="pos-kv-search-wrap" ref={searchContainerRef}>
        <form
          className="pos-kv-search-box"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <Search size={15} className="pos-kv-search-icon" />
          <input
            type="text"
            id="product_search"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange?.(e.target.value);
              setIsSearchDropdownOpen(true);
              setHighlightedIndex(-1);
            }}
            onFocus={() => {
              if (searchQuery.trim().length > 0) {
                setIsSearchDropdownOpen(true);
              }
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Tìm hàng hóa"
            className="pos-kv-search-input"
            autoComplete="off"
          />
        </form>

        <button
          type="button"
          className="pos-kv-header-icon-btn"
          onClick={triggerSearchAction}
          title="Quét mã vạch / Tìm sản phẩm"
          aria-label="Quét mã vạch"
        >
          <ScanBarcode size={17} />
        </button>

        {/* Autocomplete Dropdown — tối giản, đồng bộ thiết kế POS */}
        {isSearchDropdownOpen && (searchQuery.trim().length > 0 || totalHitCount > 0) && (
          <div className="pos-kv-search-dropdown">
            {totalHitCount > 0 ? (
              <div className="pos-kv-search-list">
                {matchingEntries.map(({ product: p, unit }, index) => {
                  const rate = unit.conversionRate > 0 ? unit.conversionRate : 1;
                  const stockQtyInUnit = p.sellRawByWeight
                    ? Math.floor((Math.max(0, p.quantityOnHand) / rate) * 1000) / 1000
                    : Math.floor((Math.max(0, p.quantityOnHand) + 1e-6) / rate);
                  const isOutForUnit = p.quantityOnHand <= 0 || stockQtyInUnit <= 0;
                  let stockLabel = 'Hết hàng';
                  if (p.quantityOnHand > 0) {
                    stockLabel = `Tồn: ${formatPosStockByUnit(p.quantityOnHand, unit.unitName, rate, p.baseUnit)}`;
                  }
                  const displayCode = unit.barcode || p.barcode || p.sku;

                  return (
                    <div
                      key={`p-${p.id}-u-${unit.unitId || unit.unitName}`}
                      className={`pos-kv-search-row ${highlightedIndex === index ? 'active' : ''}`}
                      onClick={() => handleSelectProductItem(p, unit)}
                      onMouseEnter={() => setHighlightedIndex(index)}
                    >
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} className="pos-kv-search-thumb" />
                      ) : (
                        <div className="pos-kv-search-thumb-empty">
                          <Package size={16} />
                        </div>
                      )}

                      <div className="pos-kv-search-info">
                        <div className="pos-kv-search-row-top">
                          <div className="pos-kv-search-title-group">
                            <span className="pos-kv-search-name">{p.name}</span>
                            <span
                              className={`pos-kv-search-unit-badge ${unit.isBaseUnit ? 'is-base' : 'is-converted'}`}
                            >
                              {unit.unitName}
                              {rate > 1 ? ` (×${rate})` : ''}
                            </span>
                          </div>
                          <span className="pos-kv-search-price">
                            {unit.price.toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="pos-kv-search-row-sub">
                          <span>
                            {displayCode}
                            {' · '}
                            <span className={isOutForUnit ? 'is-out' : ''}>
                              {stockLabel}
                            </span>
                          </span>
                          <span className="pos-kv-search-unit">
                            {rate > 1 ? `1 ${unit.unitName} = ${rate} ${p.baseUnit}` : unit.unitName}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pos-kv-search-empty">
                Không tìm thấy &quot;{searchQuery}&quot;
              </div>
            )}

            {onOpenAddProductModal && (
              <button
                type="button"
                className="pos-kv-search-add-btn"
                onClick={() => {
                  const q = searchQuery.trim();
                  setIsSearchDropdownOpen(false);
                  onOpenAddProductModal(q);
                }}
              >
                <Plus size={15} />
                <span>Thêm sản phẩm mới</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. Dãy Tab hóa đơn dạng tab trình duyệt nằm ngay trên thanh tiêu đề */}
      {tabs.length > 0 && (
        <div className="pos-kv-tabs-wrap">
          {canScrollLeft && (
            <button
              type="button"
              className="pos-kv-tab-scroll-btn"
              onClick={handleScrollLeft}
              title="Cuộn trái"
            >
              <ChevronLeft size={14} />
            </button>
          )}

          <div
            ref={tabsScrollRef}
            className={`pos-kv-tabs-scroll ${isDraggingTabs ? 'is-dragging' : ''}`}
            onWheel={handleTabsWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            onScroll={checkScrollable}
          >
            {tabs.map((tab) => (
              <div
                key={tab.id}
                className={`pos-kv-tab ${activeTabId === tab.id ? 'active' : ''}`}
                onClick={() => onSelectTab?.(tab.id)}
              >
                <span className="pos-kv-tab-name">{tab.name}</span>
                {(tabs.length > 1 || tab.cart.length > 0) && (
                  <button
                    type="button"
                    className="pos-kv-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab?.(tab.id);
                    }}
                    title={tabs.length > 1 ? 'Đóng hóa đơn' : 'Làm mới hóa đơn'}
                  >
                    &times;
                  </button>
                )}
              </div>
            ))}
          </div>

          {canScrollRight && (
            <button
              type="button"
              className="pos-kv-tab-scroll-btn"
              onClick={handleScrollRight}
              title="Cuộn phải"
            >
              <ChevronRight size={14} />
            </button>
          )}

          <button
            type="button"
            className="pos-kv-add-tab-btn"
            onClick={onAddTab}
            title="Thêm hóa đơn mới"
            aria-label="Thêm hóa đơn mới"
          >
            <Plus size={15} strokeWidth={2.5} />
          </button>
        </div>
      )}

      {/* 3. Cụm icon tiện ích & menu bên phải */}
      <div className="pos-kv-header-right">
        {!isStoreOwner && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {currentShift ? (
              <>
                <span
                  className="pos-kv-shift-pill"
                  title={`Ca đang mở: ${currentShift.shiftName}${currentShift.tillName ? ` · ${currentShift.tillName}` : ''}`}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      backgroundColor:
                        currentShift.status === 'Closing' || currentShift.status === 3 ? '#fca5a5' : '#6ee7b7',
                    }}
                  />
                  <b>
                    {currentShift.shiftCode}
                    {currentShift.tillName ? ` · ${currentShift.tillName}` : ''}
                  </b>
                </span>
                {onOpenCloseShift && (
                  <button
                    type="button"
                    className="pos-kv-header-pill-btn"
                    onClick={onOpenCloseShift}
                    title="Kiểm đếm & Chốt ca"
                  >
                    <Lock size={13} />
                    <span>Chốt ca</span>
                  </button>
                )}
              </>
            ) : (
              onOpenShift && (
                <button
                  type="button"
                  className="pos-kv-header-pill-btn"
                  onClick={onOpenShift}
                  disabled={!canOpenShift}
                  title={!canOpenShift ? (openShiftDisabledReason || 'Không đủ điều kiện mở ca') : 'Mở ca làm việc'}
                >
                  <DoorOpen size={14} />
                  <span>Mở ca</span>
                </button>
              )
            )}
          </div>
        )}

        <button
          type="button"
          className="pos-kv-header-icon-btn"
          onClick={() => window.location.reload()}
          title="Đồng bộ lại dữ liệu"
          aria-label="Đồng bộ"
        >
          <RefreshCw size={15} />
        </button>

        <span className="pos-kv-header-user" title={rawCashierName}>
          {cashierDisplayName}
        </span>

        {/* Menu Hamburger 3 gạch */}
        <div className="pos-hamburger-wrapper" ref={menuRef}>
          <button
            type="button"
            className={`pos-kv-header-icon-btn ${isMenuOpen ? 'active' : ''}`}
            onClick={() => setIsMenuOpen((prev) => !prev)}
            title="Menu thao tác quầy"
            aria-label="Menu"
          >
            <Menu size={18} />
          </button>

          {isMenuOpen && (
            <div className="pos-hamburger-dropdown">
              {isStoreOwner ? (
                <>
                  <button
                    type="button"
                    className="pos-dropdown-item"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate('/store-owner/dashboard');
                    }}
                  >
                    <ArrowLeft size={16} className="text-teal-700" />
                    <div className="item-content">
                      <div className="item-title">Về trang quản lý</div>
                      <div className="item-desc">Tổng quan cửa hàng &amp; báo cáo</div>
                    </div>
                  </button>
                  <div style={{ height: 1, backgroundColor: '#e2e8f0', margin: '4px 0' }} />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="pos-dropdown-item"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate('/employee/attendance');
                    }}
                  >
                    <ArrowLeft size={16} className="text-teal-700" />
                    <div className="item-content">
                      <div className="item-title">Về trang nhân viên</div>
                      <div className="item-desc">Chấm công, phiếu lương &amp; đơn hàng</div>
                    </div>
                  </button>
                  <div style={{ height: 1, backgroundColor: '#e2e8f0', margin: '4px 0' }} />
                </>
              )}

              {onOpenInventoryLookup && (
                <button
                  type="button"
                  className="pos-dropdown-item"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenInventoryLookup();
                  }}
                >
                  <Layers size={16} className="text-teal-700" />
                  <div className="item-content">
                    <div className="item-title">Tra cứu tồn kho &amp; Lô FEFO</div>
                    <div className="item-desc">Xem tồn kho, hạn dùng &amp; chọn lô</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                className="pos-dropdown-item"
                onClick={() => {
                  setIsMenuOpen(false);
                  navigate(location.pathname.startsWith('/employee') ? '/employee/orders' : '/pos/orders');
                }}
              >
                <Receipt size={16} className="text-teal-700" />
                <div className="item-content">
                  <div className="item-title">Đơn hàng &amp; Đổi trả</div>
                  <div className="item-desc">Tra cứu hóa đơn &amp; in lại bill</div>
                </div>
              </button>

              {!isStoreOwner && onOpenCashMovement && (
                <button
                  type="button"
                  className="pos-dropdown-item"
                  onClick={() => {
                    setIsMenuOpen(false);
                    if (!currentShift) {
                      if (!canOpenShift) {
                        onNotify?.(openShiftDisabledReason || 'Không đủ điều kiện mở ca.', 'error');
                        return;
                      }
                      onNotify?.('Vui lòng mở ca trước khi lập phiếu thu/chi két.', 'warning');
                      onOpenShift?.();
                      return;
                    }
                    onOpenCashMovement();
                  }}
                >
                  <ArrowLeftRight size={16} className="text-teal-700" />
                  <div className="item-content">
                    <div className="item-title">Thu / Chi tiền mặt két</div>
                    <div className="item-desc">
                      {currentShift ? 'Gửi tiền, rút tiền hoặc chi phát sinh' : 'Cần mở ca trước'}
                    </div>
                  </div>
                </button>
              )}

              {!isStoreOwner && currentShift && onOpenCloseShift && (
                <button
                  type="button"
                  className="pos-dropdown-item"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenCloseShift();
                  }}
                >
                  <Lock size={16} className="text-teal-700" />
                  <div className="item-content">
                    <div className="item-title">Kiểm đếm &amp; Chốt ca</div>
                    <div className="item-desc">Khóa quầy, kiểm tiền &amp; bàn giao ca</div>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
