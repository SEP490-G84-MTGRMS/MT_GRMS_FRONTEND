import React, { useState, useEffect, useRef } from 'react';
import type { Product, Customer } from '../../types/pos.types';
import type { PreOrderDTO } from '../../types/inventory.types';
import { Plus, Minus, Trash2, Search, Package, Phone, User, AlertTriangle, Gift } from 'lucide-react';
import { promotionApi, type CartGiftItemDto } from '../../../promotion/api/promotionApi';
import { posOrderApi, extractPosApiError, type RawOrderDto } from '../../api/posOrderApi';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  availableProducts: Product[];
  branchId?: string;
  branchName: string;
  cashierName: string;
  customers?: Customer[];
  onSaved: (createdPreOrder: PreOrderDTO, giftStockWarning?: string | null) => void;
}

export interface PreOrderCartItem {
  product: Product;
  quantity: number;
  unitId?: string;
  unitName: string;
  unitPrice: number;
  conversionRate: number;
}

export const CreatePreOrderModal: React.FC<Props> = ({
  isOpen,
  onClose,
  availableProducts,
  branchId,
  branchName,
  cashierName,
  customers,
  onSaved,
}) => {
  const customerList = customers ?? [];

  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const customerContainerRef = useRef<HTMLDivElement>(null);

  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  const [orderItems, setOrderItems] = useState<PreOrderCartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'VIETQR'>('CASH');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Khuyến mãi tự động cho Đơn đặt trước (KHÔNG áp dụng mã Voucher dùng 1 lần - REQ-ORD-PRE-01)
  const [promoDiscount, setPromoDiscount] = useState<number>(0);
  const [appliedPromoId, setAppliedPromoId] = useState<string | null>(null);
  const [appliedPromoLabels, setAppliedPromoLabels] = useState<string[]>([]);
  const [giftItems, setGiftItems] = useState<CartGiftItemDto[]>([]);

  // Tính tổng tiền hàng & tổng thanh toán sau khuyến mãi
  const totalMerchandiseAmount = orderItems.reduce(
    (sum, item) => sum + (item.quantity > 0 ? item.quantity * item.unitPrice : 0),
    0
  );
  const effectivePromoDiscount = Math.min(totalMerchandiseAmount, Math.max(0, promoDiscount));
  const totalAmount = Math.max(0, totalMerchandiseAmount - effectivePromoDiscount);
  const minDeposit = Math.ceil(totalAmount * 0.10);
  const isDepositValid = orderItems.length > 0 && depositAmount >= minDeposit && depositAmount <= totalAmount;

  // Thẩm định tự động các CTKM của cửa hàng khi mặt hàng/số lượng thay đổi
  useEffect(() => {
    if (!isOpen || orderItems.length === 0) {
      setPromoDiscount(0);
      setAppliedPromoId(null);
      setAppliedPromoLabels([]);
      setGiftItems([]);
      return;
    }

    const validItems = orderItems.filter((i) => i.quantity > 0);
    if (validItems.length === 0) {
      setPromoDiscount(0);
      setAppliedPromoId(null);
      setAppliedPromoLabels([]);
      setGiftItems([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      promotionApi
        .evaluateCart({
          items: validItems.map((i) => ({
            productId: i.product.id,
            productName: i.product.name,
            unitPrice: i.unitPrice,
            quantity: i.quantity,
          })),
          subTotal: totalMerchandiseAmount,
          branchId: branchId && !branchId.startsWith('BR-') ? branchId : undefined,
          customerId: selectedCustomerId && selectedCustomerId !== 'kh_retail' ? selectedCustomerId : undefined,
        })
        .then((res) => {
          if (cancelled || !res) return;
          setPromoDiscount(Math.max(0, Math.round(res.totalDiscountAmount || 0)));
          setAppliedPromoId(res.appliedPromotionId || null);
          setAppliedPromoLabels((res.appliedPromotions || []).filter((p) => !p.startsWith('Voucher [')));
          setGiftItems(res.giftItems || []);
        })
        .catch(() => { });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, orderItems, totalMerchandiseAmount, branchId, selectedCustomerId]);

  // Tự động đồng bộ tiền cọc tối thiểu khi số lượng, mặt hàng hoặc khuyến mãi thay đổi
  useEffect(() => {
    if (totalAmount > 0) {
      const calculatedMin = Math.ceil(totalAmount * 0.10);
      setDepositAmount((prev) => {
        if (prev > totalAmount) return totalAmount;
        if (prev < calculatedMin || prev === 0) return calculatedMin;
        return prev;
      });
    } else {
      setDepositAmount(0);
    }
  }, [totalAmount]);

  // Click outside listener cho dropdown tìm kiếm sản phẩm và khách hàng
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsProductDropdownOpen(false);
      }
      if (customerContainerRef.current && !customerContainerRef.current.contains(e.target as Node)) {
        setIsCustomerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isOpen) return null;

  // Lọc sản phẩm theo từ khóa (hỗ trợ tìm kiếm theo tên, mã SKU, barcode)
  const filteredProducts = availableProducts.filter((p) => {
    if (!searchQuery.trim()) return false;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = p.name.toLowerCase().includes(q);
    const skuMatch = p.sku ? p.sku.toLowerCase().includes(q) : false;
    const barcodeMatch = p.barcode ? p.barcode.toLowerCase().includes(q) : false;
    return nameMatch || skuMatch || barcodeMatch;
  });

  // Tìm kiếm khách hàng thuần túy CHỈ BẰNG SĐT
  const phoneDigits = customerPhone.replace(/\D/g, '');
  const filteredCustomers = customerList.filter((c) => {
    if (!phoneDigits) return false;
    const cleanPhone = (c.phone || '').replace(/\D/g, '');
    return cleanPhone.includes(phoneDigits);
  });

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerPhone(c.phone || '');
    setCustomerName(c.name || '');
    setIsCustomerDropdownOpen(false);
  };

  const handleSelectProduct = (prod: Product) => {
    const defaultUnit = prod.unitPrices?.find((u) => u.isBaseUnit) || prod.unitPrices?.[0];
    const unitName = defaultUnit?.unitName || prod.baseUnit || 'cái';
    const unitPrice = defaultUnit?.price ?? prod.basePrice;
    const conversionRate = defaultUnit?.conversionRate ?? 1;
    const unitId = defaultUnit?.unitId;

    setOrderItems((prev) => {
      const existIdx = prev.findIndex((i) => i.product.id === prod.id && i.unitName === unitName);
      if (existIdx >= 0) {
        const exist = prev[existIdx];
        const maxAvailable = Math.floor(prod.quantityOnHand / conversionRate);
        const nextQty = exist.quantity < maxAvailable ? exist.quantity + 1 : exist.quantity;
        return prev.map((item, idx) => (idx === existIdx ? { ...item, quantity: nextQty } : item));
      }
      return [
        ...prev,
        {
          product: prod,
          quantity: 1,
          unitId,
          unitName,
          unitPrice,
          conversionRate,
        },
      ];
    });
    setSearchQuery('');
    setIsProductDropdownOpen(false);
  };

  const handleChangeUnit = (index: number, newUnitKey: string) => {
    setOrderItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const matched = item.product.unitPrices?.find(
          (u) => (u.unitId && u.unitId === newUnitKey) || u.unitName === newUnitKey
        );
        if (!matched) return item;

        const maxAvailable = Math.floor(item.product.quantityOnHand / matched.conversionRate);
        const newQty = Math.min(item.quantity, Math.max(1, maxAvailable));

        return {
          ...item,
          unitId: matched.unitId,
          unitName: matched.unitName,
          unitPrice: matched.price,
          conversionRate: matched.conversionRate,
          quantity: newQty,
        };
      })
    );
  };

  const handleRemoveItem = (index: number) => {
    setOrderItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Cập nhật số lượng trực tiếp từ ô nhập
  const handleUpdateQty = (index: number, qtyStr: string) => {
    const parsed = qtyStr === '' ? 0 : parseInt(qtyStr, 10);
    const qty = isNaN(parsed) ? 0 : parsed;
    setOrderItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, quantity: qty } : item))
    );
  };

  // Tăng/giảm số lượng bằng nút bấm
  const handleStepQty = (index: number, delta: number) => {
    setOrderItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const maxAvailable = Math.floor(item.product.quantityOnHand / item.conversionRate);
        const target = item.quantity + delta;
        if (delta > 0 && target > maxAvailable) {
          return item;
        }
        if (delta < 0 && target < 1) {
          return item;
        }
        return { ...item, quantity: target };
      })
    );
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setErrorMsg(null);
    const normalizedPhone = customerPhone.trim().replace(/[\s().-]/g, '');
    const selectedCustomer = customerList.find(customer => customer.id === selectedCustomerId);
    if (!selectedCustomer || selectedCustomer.phone.replace(/[\s().-]/g, '') !== normalizedPhone) {
      setErrorMsg('Vui lòng chọn khách hàng định danh từ danh sách gợi ý.');
      return;
    }
    if (!/^\+?\d{9,15}$/.test(normalizedPhone) || customerName.trim().length < 2 || customerName.trim().length > 100) {
      setErrorMsg('Thông tin tên hoặc số điện thoại khách hàng không hợp lệ.');
      return;
    }
    const pickupTime = new Date(expectedDate).getTime();
    if (!Number.isFinite(pickupTime) || pickupTime <= Date.now()) {
      setErrorMsg('Thời gian hẹn nhận hàng phải sau thời điểm hiện tại.');
      return;
    }
    if (!Number.isSafeInteger(depositAmount) || depositAmount < 0 || !Number.isFinite(totalAmount)) {
      setErrorMsg('Tiền cọc phải là số nguyên không âm và tổng tiền phải hợp lệ.');
      return;
    }
    if (note.trim().length > 500) {
      setErrorMsg('Ghi chú tối đa 500 ký tự.');
      return;
    }
    if (orderItems.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 mặt hàng cần đặt trước!');
      return;
    }

    // Kiểm tra số lượng từng mặt hàng và tổng tồn kho quy đổi theo từng sản phẩm
    const productBaseQtyMap = new Map<string, { totalBaseQty: number; name: string; quantityOnHand: number; baseUnit: string }>();
    for (const item of orderItems) {
      if (!Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.conversionRate) || item.conversionRate <= 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        setErrorMsg(`Sản phẩm "${item.product.name}" (${item.unitName}) có số lượng không hợp lệ (phải > 0). Vui lòng nhập lại số lượng!`);
        return;
      }
      const existing = productBaseQtyMap.get(item.product.id) || {
        totalBaseQty: 0,
        name: item.product.name,
        quantityOnHand: item.product.quantityOnHand,
        baseUnit: item.product.baseUnit || 'sản phẩm',
      };
      existing.totalBaseQty += item.quantity * (item.conversionRate || 1);
      productBaseQtyMap.set(item.product.id, existing);
    }

    for (const [, info] of productBaseQtyMap) {
      if (info.totalBaseQty > info.quantityOnHand) {
        setErrorMsg(
          `Tổng số lượng quy đổi của sản phẩm "${info.name}" (${info.totalBaseQty} ${info.baseUnit}) vượt quá tồn kho khả dụng (${info.quantityOnHand} ${info.baseUnit})! Vui lòng giảm số lượng.`
        );
        return;
      }
    }

    if (!branchId || branchId === 'ALL') {
      setErrorMsg('Vui lòng chọn một chi nhánh cụ thể trước khi tạo đơn đặt trước.');
      return;
    }

    if (depositAmount < minDeposit) {
      setErrorMsg(`Tiền đặt cọc tối thiểu phải bằng 10% tổng tiền đơn hàng (${minDeposit.toLocaleString('vi-VN')} đ)!`);
      return;
    }

    if (depositAmount > totalAmount) {
      setErrorMsg(`Tiền đặt cọc không được vượt quá tổng giá trị đơn hàng (${totalAmount.toLocaleString('vi-VN')} đ)!`);
      return;
    }

    try {
      setIsSubmitting(true);
      const paidPayloadItems = orderItems.map((i) => ({
        productId: i.product.id,
        productName: i.product.name,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        unitId: i.unitId,
        unitName: i.unitName,
        conversionRate: i.conversionRate || 1,
        isGift: false,
      }));
      const giftPayloadItems = giftItems
        .filter((g) => g.productId && g.productId !== '00000000-0000-0000-0000-000000000000' && g.quantity > 0)
        .map((g) => ({
          productId: g.productId,
          productName: g.productName,
          quantity: g.quantity,
          unitPrice: 0,
          unitName: g.unitName || 'Cái',
          conversionRate: 1,
          isGift: true,
          promotionId: g.promotionId || appliedPromoId,
        }));

      const normalizedExpectedDate =
        expectedDate && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(expectedDate)
          ? `${expectedDate.length === 16 ? `${expectedDate}:00` : expectedDate}+07:00`
          : expectedDate;
      const allPayloadItems = [...paidPayloadItems, ...giftPayloadItems];
      const promoSummary = appliedPromoLabels.length > 0 ? appliedPromoLabels.join('; ') : null;

      const res = await posOrderApi.createPreOrder({
        branchId,
        customerId: selectedCustomerId,
        cashierName,
        items: allPayloadItems,
        depositAmount,
        expectedPickupDate: normalizedExpectedDate,
        paymentMethod,
        note: note.trim() || undefined,
        discountAmount: effectivePromoDiscount || 0,
        appliedPromotionId: appliedPromoId || null,
        appliedPromotionSummary: promoSummary,
      });

      const backendRes = (res?.data ?? res) as RawOrderDto | undefined;
      const preOrderId = backendRes?.orderCode || backendRes?.id;
      if (!preOrderId) {
        throw new Error('Backend chưa trả mã đơn đặt trước.');
      }

      const merchandiseAmt = allPayloadItems
        .filter((it) => !it.isGift)
        .reduce((s, it) => s + it.quantity * it.unitPrice, 0);
      const merchandiseAmount = backendRes?.totalAmount ?? merchandiseAmt;
      const discountAmount = backendRes?.discountAmount ?? effectivePromoDiscount;
      const totalAmt = backendRes?.finalAmount ?? Math.max(0, merchandiseAmt - effectivePromoDiscount);
      const resolvedMethod = (backendRes?.paymentMethod || paymentMethod || 'CASH') as PreOrderDTO['paymentMethod'];

      const mappedItems = (backendRes?.items ?? allPayloadItems).map((it) => {
        const raw = it as {
          id?: string;
          productId?: string;
          productName?: string;
          barcode?: string;
          unitName?: string;
          quantity?: number;
          unitPrice?: number;
          totalLineAmount?: number;
          isGift?: boolean;
        };
        const qty = raw.quantity || 0;
        const price = raw.isGift ? 0 : raw.unitPrice || 0;
        return {
          itemId: raw.id || raw.productId || '',
          productId: raw.productId || '',
          productName: raw.productName || '',
          sku: raw.barcode || '',
          unitName: raw.unitName || 'Cái',
          quantity: qty,
          unitPrice: price,
          discountAmount: 0,
          totalAmount: raw.isGift ? 0 : (raw.totalLineAmount ?? qty * price),
          isGift: Boolean(raw.isGift),
        };
      });

      const newPreOrder: PreOrderDTO = {
        orderUuid: backendRes?.id,
        preOrderId,
        createdAt: new Date().toLocaleString('vi-VN'),
        createdAtIso: backendRes?.orderDate || new Date().toISOString(),
        branchId,
        branchName,
        cashierName,
        customerName: customerName.trim() || 'Khách lẻ',
        customerPhone: normalizedPhone,
        expectedPickupDate: backendRes?.expectedPickupDate || normalizedExpectedDate,
        pickupAppointment: new Date(normalizedExpectedDate).toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }),
        paymentMethod: resolvedMethod,
        paymentMethodLabel:
          resolvedMethod === 'BANK' || resolvedMethod === 'VIETQR'
            ? 'Chuyển khoản VietQR'
            : 'Tiền mặt',
        notes: note.trim() || null,
        totalMerchandiseAmount: merchandiseAmount,
        discountAmount,
        appliedPromotionSummary: backendRes?.appliedPromotionSummary ?? promoSummary,
        totalOrderAmount: totalAmt,
        depositAmount,
        remainingAmount: Math.max(0, totalAmt - depositAmount),
        status: 'RESERVED',
        statusLabel: 'Chờ nhận hàng',
        stockAllocated: true,
        items: mappedItems,
      };

      onSaved(newPreOrder, backendRes?.giftStockWarning);
      onClose();
    } catch (e: unknown) {
      setErrorMsg(`Lỗi khi tạo đơn đặt trước: ${extractPosApiError(e, 'Không thể kết nối máy chủ')}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog pos-preorder-dialog">
        <div className="pos-modal-header pos-preorder-header">
          <b>+ Tạo Đơn Đặt Trước</b>
          <button type="button" className="pos-modal-close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pos-modal-body pos-preorder-body">
          {errorMsg && (
            <div className="pos-preorder-error">
              <AlertTriangle size={16} className="pos-preorder-error-icon" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thông tin chi nhánh */}
          <div className="pos-preorder-branch-line">
            Chi nhánh tiếp nhận: <b className="pos-preorder-teal">{branchName}</b>
          </div>

          {/* Thông tin khách hàng: Chỉ tìm bằng SĐT */}
          <div className="pos-preorder-customer-grid">
            <div className="pos-preorder-rel" ref={customerContainerRef}>
              <label className="pos-preorder-label">
                <Phone size={13} className="pos-preorder-teal" />
                <span>Số điện thoại (Chỉ tìm bằng SĐT):</span>
              </label>
              <div className="pos-preorder-rel">
                <input
                  type="tel"
                  placeholder="Nhập SĐT khách hàng..."
                  value={customerPhone}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^\d+\s.-]/g, '');
                    setCustomerPhone(val);
                    setSelectedCustomerId('');
                    setIsCustomerDropdownOpen(true);
                  }}
                  onFocus={() => {
                    if (customerPhone.trim()) setIsCustomerDropdownOpen(true);
                  }}
                  className="pos-preorder-input"
                />
              </div>

              {isCustomerDropdownOpen && customerPhone.trim() && (
                <div className="pos-preorder-dropdown pos-preorder-dropdown--customer">
                  {filteredCustomers.length > 0 ? (
                    filteredCustomers.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => handleSelectCustomer(c)}
                        className="pos-preorder-customer-opt"
                      >
                        <div>
                          <span className="pos-preorder-customer-phone">{c.phone}</span>
                          <span className="pos-preorder-customer-name">{c.name}</span>
                        </div>
                        <span className="pos-preorder-customer-code">
                          {c.code || 'Khách quen'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="pos-preorder-dropdown-empty">
                      Không tìm thấy SĐT &quot;{customerPhone}&quot;. Hãy thêm khách tại màn bán hàng rồi chọn lại khách tại đây.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="pos-preorder-label">
                <User size={13} className="pos-preorder-teal" />
                <span>Tên khách hàng:</span>
              </label>
              <input
                type="text"
                placeholder="Họ tên khách hàng..."
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                maxLength={100}
                className="pos-preorder-input"
              />
            </div>
          </div>

          <div className="pos-preorder-field">
            <label className="pos-preorder-label pos-preorder-label--block">
              Thời gian hẹn nhận hàng:
            </label>
            <input
              type="datetime-local"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              className="pos-preorder-input"
            />
          </div>

          {/* Bộ tìm kiếm sản phẩm */}
          <div className="pos-preorder-field pos-preorder-rel" ref={searchContainerRef}>
            <label className="pos-preorder-search-label">
              <Package size={15} className="pos-preorder-teal" />
              <span>Chọn sản phẩm đặt trước:</span>
            </label>
            <div className="pos-preorder-search-box">
              <Search size={15} className="pos-preorder-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsProductDropdownOpen(true);
                }}
                onFocus={() => {
                  if (searchQuery.trim()) setIsProductDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredProducts.length > 0) {
                      handleSelectProduct(filteredProducts[0]);
                    }
                  } else if (e.key === 'Escape') {
                    setIsProductDropdownOpen(false);
                  }
                }}
                placeholder="Gõ tên sản phẩm hoặc mã barcode..."
                className={`pos-preorder-search-input ${isProductDropdownOpen ? 'is-focused' : ''} ${isProductDropdownOpen && filteredProducts.length > 0 ? 'has-results' : ''}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setIsProductDropdownOpen(false);
                  }}
                  className="pos-preorder-search-clear"
                >
                  ✕
                </button>
              )}
            </div>

            {isProductDropdownOpen && searchQuery.trim() && (
              <div className="pos-preorder-dropdown pos-preorder-dropdown--product">
                {filteredProducts.length === 0 ? (
                  <div className="pos-preorder-dropdown-empty">
                    Không tìm thấy sản phẩm phù hợp với từ khóa &quot;<b>{searchQuery}</b>&quot;
                  </div>
                ) : (
                  filteredProducts.map((p) => {
                    const isAlreadyInCart = orderItems.some((it) => it.product.id === p.id);
                    return (
                      <div
                        key={p.id}
                        onClick={() => handleSelectProduct(p)}
                        className={`pos-preorder-prod-opt ${isAlreadyInCart ? 'is-in-cart' : ''}`}
                      >
                        <div>
                          <div className="pos-preorder-prod-name">{p.name}</div>
                          <div className="pos-preorder-prod-meta">
                            {p.barcode && <span>Mã: {p.barcode}</span>}
                            <span
                              className={
                                p.quantityOnHand > 0
                                  ? 'pos-preorder-stock-ok'
                                  : 'pos-preorder-stock-out'
                              }
                            >
                              Tồn kho: {p.quantityOnHand} {p.baseUnit || 'cái'}
                            </span>
                          </div>
                        </div>
                        <div className="pos-preorder-prod-price">
                          <b>{p.basePrice.toLocaleString('vi-VN')} đ</b>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Bảng sản phẩm có cột chọn Đơn vị quy đổi */}
          <div className="pos-preorder-table-wrap">
            <table className="pos-preorder-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th className="pos-preorder-w-unit">Đơn vị</th>
                  <th className="is-right pos-preorder-w-price">Đơn giá</th>
                  <th className="is-center pos-preorder-w-qty">Số lượng</th>
                  <th className="is-right pos-preorder-w-total">Thành tiền</th>
                  <th className="is-center pos-preorder-w-del">Xóa</th>
                </tr>
              </thead>
              <tbody>
                {orderItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="pos-preorder-empty-row">
                      Chưa có sản phẩm nào được chọn. Vui lòng tìm kiếm và chọn sản phẩm ở ô phía trên.
                    </td>
                  </tr>
                ) : (
                  orderItems.map((item, idx) => {
                    const maxAvailable = Math.floor(
                      item.product.quantityOnHand / item.conversionRate
                    );
                    const isNegativeOrZero = item.quantity <= 0;
                    const isOverStock = item.quantity > maxAvailable;
                    const hasQtyError = isNegativeOrZero || isOverStock;
                    const hasMultipleUnits =
                      item.product.unitPrices && item.product.unitPrices.length > 1;

                    return (
                      <tr key={`${item.product.id}-${item.unitName}-${idx}`}>
                        <td>
                          <div className="pos-preorder-item-title">{item.product.name}</div>
                          <div className="pos-preorder-item-stock">
                            Tồn kho: <b>{item.product.quantityOnHand}</b>{' '}
                            {item.product.baseUnit || 'cái'}
                            {item.conversionRate > 1 && (
                              <span className="pos-preorder-item-max">
                                (Tối đa: {maxAvailable} {item.unitName})
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {hasMultipleUnits ? (
                            <select
                              value={item.unitId || item.unitName}
                              onChange={(e) => handleChangeUnit(idx, e.target.value)}
                              className="pos-preorder-unit-select"
                            >
                              {item.product.unitPrices!.map((u, uIdx) => (
                                <option
                                  key={u.unitId || `${u.unitName}-${uIdx}`}
                                  value={u.unitId || u.unitName}
                                >
                                  {u.unitName} {u.conversionRate > 1 ? `(x${u.conversionRate})` : ''}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="pos-preorder-unit-badge">{item.unitName}</span>
                          )}
                        </td>
                        <td className="is-right pos-preorder-nowrap">
                          {item.unitPrice.toLocaleString('vi-VN')} đ
                        </td>
                        <td className="is-center">
                          <div className="pos-preorder-qty-col">
                            <div className={`pos-preorder-stepper ${hasQtyError ? 'is-error' : ''}`}>
                              <button
                                type="button"
                                onClick={() => handleStepQty(idx, -1)}
                                disabled={item.quantity <= 1}
                                className="pos-preorder-step-btn"
                                title="Giảm 1"
                              >
                                <Minus size={12} />
                              </button>

                              <input
                                type="number"
                                value={item.quantity === 0 ? '' : item.quantity}
                                placeholder="0"
                                onChange={(e) => handleUpdateQty(idx, e.target.value)}
                                className={`pos-preorder-qty-input ${hasQtyError ? 'is-error' : ''}`}
                              />

                              <button
                                type="button"
                                onClick={() => handleStepQty(idx, 1)}
                                disabled={item.quantity >= maxAvailable}
                                className="pos-preorder-step-btn"
                                title={
                                  item.quantity >= maxAvailable ? 'Đã đạt tồn kho tối đa' : 'Tăng 1'
                                }
                              >
                                <Plus size={12} />
                              </button>
                            </div>

                            {isNegativeOrZero && (
                              <div className="pos-preorder-qty-err">
                                <AlertTriangle size={11} />
                                <span>Số lượng phải &gt; 0!</span>
                              </div>
                            )}
                            {!isNegativeOrZero && isOverStock && (
                              <div className="pos-preorder-qty-err">
                                <AlertTriangle size={11} />
                                <span>
                                  Tối đa {maxAvailable} {item.unitName}!
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="is-right pos-preorder-line-total">
                          {(item.quantity > 0 ? item.quantity * item.unitPrice : 0).toLocaleString(
                            'vi-VN'
                          )}{' '}
                          đ
                        </td>
                        <td className="is-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="pos-preorder-del-btn"
                            title="Xóa mặt hàng"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Tổng tiền, Khuyến mãi tự động & Tiền cọc */}
          <div className="pos-preorder-summary-box">
            <div className="pos-preorder-sum-row">
              <span className="pos-preorder-slate">Tổng tiền hàng:</span>
              <b>{totalMerchandiseAmount.toLocaleString('vi-VN')} đ</b>
            </div>

            {(effectivePromoDiscount > 0 || appliedPromoLabels.length > 0) && (
              <div className="pos-preorder-promo-box">
                <div className="pos-preorder-promo-head">
                  <span className="pos-preorder-inline-icon">
                    <Gift size={13} className="pos-preorder-teal" /> Khuyến mãi cửa hàng (Tự động):
                  </span>
                  <span className="pos-preorder-danger">
                    -{effectivePromoDiscount.toLocaleString('vi-VN')} đ
                  </span>
                </div>
                {appliedPromoLabels.map((lbl, i) => (
                  <div key={i} className="pos-preorder-promo-item">
                    • {lbl}
                  </div>
                ))}
              </div>
            )}

            {giftItems.length > 0 && (
              <div className="pos-preorder-gift-box">
                <div className="pos-preorder-gift-head">
                  <Gift size={13} className="pos-preorder-green" /> Quà tặng giữ kho kèm đơn (0 đ):
                </div>
                {giftItems.map((g, idx) => (
                  <div key={idx} className="pos-preorder-gift-row">
                    <span>
                      {g.productName} (x{g.quantity}
                      {g.unitName ? ` ${g.unitName}` : ''})
                    </span>
                    <b>0 đ</b>
                  </div>
                ))}
              </div>
            )}

            <div className="pos-preorder-total-row">
              <span>
                <b>Tổng giá trị đơn hàng (sau KM):</b>
              </span>
              <b className="pos-preorder-total-val">{totalAmount.toLocaleString('vi-VN')} đ</b>
            </div>

            <div className="pos-preorder-deposit-row">
              <div>
                <span className="pos-preorder-deposit-title">Tiền đặt cọc của khách:</span>
                <div className="pos-preorder-deposit-min">
                  (Bắt buộc tối thiểu 10%: <b>{minDeposit.toLocaleString('vi-VN')} đ</b>)
                </div>
                <div className="pos-preorder-deposit-presets">
                  <button
                    type="button"
                    onClick={() => setDepositAmount(minDeposit)}
                    className="pos-preorder-preset-btn"
                  >
                    10% (Tối thiểu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositAmount(Math.round(totalAmount * 0.2))}
                    className="pos-preorder-preset-btn"
                  >
                    20%
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositAmount(Math.round(totalAmount * 0.5))}
                    className="pos-preorder-preset-btn"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositAmount(totalAmount)}
                    className="pos-preorder-preset-btn"
                  >
                    100%
                  </button>
                </div>
              </div>
              <input
                type="number"
                min={minDeposit}
                max={totalAmount}
                step={5000}
                value={depositAmount}
                onChange={(e) => setDepositAmount(parseFloat(e.target.value) || 0)}
                className={`pos-preorder-deposit-input ${isDepositValid ? 'is-valid' : 'is-invalid'}`}
              />
            </div>

            <div className="pos-preorder-remaining-row">
              <span>Còn phải thu khi nhận hàng:</span>
              <b>{Math.max(0, totalAmount - depositAmount).toLocaleString('vi-VN')} đ</b>
            </div>

            <div className="pos-preorder-paymethod-row">
              <span className="pos-preorder-paymethod-label">Phương thức thu cọc:</span>
              <label className="pos-preorder-radio-label">
                <input
                  type="radio"
                  name="preOrderPayMethod"
                  value="CASH"
                  checked={paymentMethod === 'CASH'}
                  onChange={() => setPaymentMethod('CASH')}
                />
                Tiền mặt
              </label>
              <label className="pos-preorder-radio-label">
                <input
                  type="radio"
                  name="preOrderPayMethod"
                  value="VIETQR"
                  checked={paymentMethod === 'VIETQR'}
                  onChange={() => setPaymentMethod('VIETQR')}
                />
                VietQR
              </label>
            </div>

            <div className="pos-preorder-note-wrap">
              <input
                type="text"
                placeholder="Ghi chú đơn đặt trước (nếu có)..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                className="pos-preorder-note-input"
              />
            </div>
          </div>
        </div>

        <div className="pos-modal-footer pos-preorder-footer">
          <button
            type="button"
            className="pos-btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            className="pos-btn-primary pos-preorder-submit-btn"
            onClick={handleSubmit}
            disabled={isSubmitting || orderItems.length === 0}
          >
            {isSubmitting ? 'Đang tạo đơn...' : 'Xác Nhận Tạo Đơn'}
          </button>
        </div>
      </div>
    </div>
  );
};
