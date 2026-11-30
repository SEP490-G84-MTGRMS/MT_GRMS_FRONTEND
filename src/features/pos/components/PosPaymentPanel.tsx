import { useState, useEffect, useRef } from 'react';
import type { FC } from 'react';
import { Plus, X, Phone, Gift, AlertTriangle, BookOpen } from 'lucide-react';
import type { Customer } from '../types/pos.types';
import { useAuthStore } from '../../../stores/useAuthStore';

interface Props {
  customer: Customer | null;
  onSelectCustomer: (cust: Customer | null) => void;
  onOpenAddCustomerModal: () => void;
  totalItemAmount: number;
  orderDiscountPercent: number;
  orderDiscountAmount?: number;
  couponCode: string;
  onCouponCodeChange: (code: string) => void;
  couponDiscountAmount?: number;
  onValidateCoupon?: () => void;
  isValidatingCoupon?: boolean;
  couponStatusText?: string;
  usePoints: boolean;
  onToggleUsePoints: (use: boolean) => void;
  pointsDeduction?: number;
  pointsToRedeem?: number;
  maxPointsCanUse?: number;
  maxRedemptionPercent?: number;
  onPointsToRedeemChange?: (points: number) => void;
  isCustomPointsBelowMin?: boolean;
  minPointsRequired?: number;
  isPointsBlockedByPromo?: boolean;
  isLoyaltyEnabled?: boolean;
  appliedPromotions?: string[];
  giftItems?: { productName: string; quantity: number; unitName?: string; equivalentValue?: number; reason?: string }[];
  paymentMethod: 'cash' | 'vietqr' | 'debt';
  onPaymentMethodChange: (method: 'cash' | 'vietqr' | 'debt') => void;
  cashTendered: number;
  onCashTenderedChange: (val: number) => void;
  onOpenVietQrModal: () => void;
  onSubmitCheckout: () => void;
  customerSearchList: Customer[];
  isCheckoutDisabled?: boolean;
  disabledReason?: string;
  disabledTooltip?: string;
}

const FIXED_CASH_DENOMINATIONS = [50_000, 100_000, 200_000, 500_000];

function buildQuickCashOptions(finalAmount: number): Array<{ key: string; label: string; value: number; disabled?: boolean }> {
  const exact = Number.isFinite(finalAmount) && finalAmount > 0 ? Math.round(finalAmount) : 0;
  return [
    { key: 'exact', label: 'Đủ tiền', value: exact, disabled: exact <= 0 },
    ...FIXED_CASH_DENOMINATIONS.map((value) => ({
      key: String(value),
      label: value.toLocaleString('vi-VN'),
      value,
    })),
  ];
}

export const PosPaymentPanel: FC<Props> = ({
  customer,
  onSelectCustomer,
  onOpenAddCustomerModal,
  totalItemAmount,
  orderDiscountPercent,
  orderDiscountAmount: externalOrderDiscount,
  couponCode,
  onCouponCodeChange,
  couponDiscountAmount: externalCouponDiscount,
  onValidateCoupon,
  isValidatingCoupon,
  couponStatusText,
  usePoints,
  onToggleUsePoints,
  pointsDeduction: externalPointsDeduction,
  pointsToRedeem = 0,
  maxPointsCanUse: externalMaxPointsCanUse,
  maxRedemptionPercent = 50,
  onPointsToRedeemChange,
  isCustomPointsBelowMin = false,
  minPointsRequired = 20,
  isPointsBlockedByPromo = false,
  isLoyaltyEnabled = true,
  appliedPromotions = [],
  giftItems = [],
  paymentMethod,
  onPaymentMethodChange,
  cashTendered,
  onCashTenderedChange,
  onOpenVietQrModal,
  onSubmitCheckout,
  customerSearchList,
  isCheckoutDisabled = false,
  disabledReason,
  disabledTooltip,
}) => {
  const { user } = useAuthStore();
  const isStoreOwner = user?.role === 'STORE_OWNER';

  // Nếu vai trò là nhân viên thu ngân mà phương thức hiện tại đang là ghi nợ -> Tự động chuyển về tiền mặt
  useEffect(() => {
    if (!isStoreOwner && paymentMethod === 'debt') {
      onPaymentMethodChange('cash');
    }
  }, [isStoreOwner, paymentMethod, onPaymentMethodChange]);

  const isWalkIn =
    !customer ||
    customer.code === 'KHACHLE' ||
    customer.name.trim().toLowerCase() === 'khách lẻ' ||
    customer.name.trim().toLowerCase() === 'khách hàng lẻ';

  const [customerSearchInput, setCustomerSearchInput] = useState('');
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsSearchingCustomer(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tính toán các khoản giảm giá và thành tiền
  const orderDiscountAmount = externalOrderDiscount !== undefined
    ? externalOrderDiscount
    : Math.round((totalItemAmount * orderDiscountPercent) / 100);
  const couponDiscountAmount = externalCouponDiscount !== undefined
    ? externalCouponDiscount
    : (couponCode.trim().toUpperCase() === 'VIP10' ? 20000 : 0);
  const subTotalBeforePoints = Math.max(0, totalItemAmount - orderDiscountAmount - couponDiscountAmount);

  // Điểm tích lũy
  const pointsDeduction = isPointsBlockedByPromo
    ? 0
    : (externalPointsDeduction !== undefined
        ? externalPointsDeduction
        : (usePoints && customer ? Math.min(customer.loyaltyPoints * 1000, subTotalBeforePoints) : 0));

  const finalAmount = Math.max(0, subTotalBeforePoints - pointsDeduction);
  const changeAmount = Math.max(0, cashTendered - finalAmount);

  // Tìm kiếm khách hàng thuần túy CHỈ BẰNG SỐ ĐIỆN THOẠI (SĐT)
  // Helper chuẩn hóa tiếng Việt không dấu
  const removeVietnameseTones = (str: string) => {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  };

  // Tìm kiếm khách hàng theo Tên (không dấu/có dấu), Số điện thoại và Mã KH
  const qRaw = customerSearchInput.trim();
  const qLower = qRaw.toLowerCase();
  const qClean = removeVietnameseTones(qRaw);
  const phoneQuery = qRaw.replace(/\D/g, '');

  const filteredCustomers = customerSearchList.filter((c) => {
    if (!qRaw) return false;
    const cleanPhone = (c.phone || '').replace(/\D/g, '');
    const matchPhone = phoneQuery.length > 0 && cleanPhone.includes(phoneQuery);

    const custNameRaw = c.name || '';
    const matchNameExact = custNameRaw.toLowerCase().includes(qLower);
    const matchNameNoTone = removeVietnameseTones(custNameRaw).includes(qClean);

    const matchCode = (c.code || '').toLowerCase().includes(qLower);

    return matchPhone || matchNameExact || matchNameNoTone || matchCode;
  });

  return (
    <div className="pos-payment-panel">
      {/* Vùng cuộn thông tin thanh toán (nếu màn hình thấp) */}
      <div className="pos-payment-scroll-area">
        {/* Header Quầy */}
      <div className="pos-panel-top-row">
        <div>
          <b>Quầy #01</b>
        </div>
      </div>

      <hr className="pos-divider" />

      {/* 1. KHÁCH HÀNG (F4) - TÌM KIẾM ĐA TIÊU CHÍ */}
      <fieldset className="pos-fieldset">
        <legend className="pos-legend">
          <b>Khách hàng (F4) - Tên hoặc SĐT</b>
        </legend>

        <div style={{ display: 'flex', gap: 6, position: 'relative' }} ref={dropdownRef}>
          <input
            type="text"
            id="customer_search"
            value={customerSearchInput}
            onChange={(e) => {
              setCustomerSearchInput(e.target.value);
              setIsSearchingCustomer(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredCustomers.length > 0) {
                e.preventDefault();
                onSelectCustomer(filteredCustomers[0]);
                setCustomerSearchInput('');
                setIsSearchingCustomer(false);
              }
            }}
            onFocus={() => {
              if (customerSearchInput.trim()) {
                setIsSearchingCustomer(true);
              }
            }}
            placeholder="Tìm theo Tên, SĐT, Mã KH (F4)..."
            className="pos-input"
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="pos-btn-secondary"
            onClick={onOpenAddCustomerModal}
            title="Thêm khách hàng mới"
            style={{ padding: '0 10px', height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={14} />
          </button>

          {/* Dropdown tìm kiếm khách hàng */}
          {isSearchingCustomer && customerSearchInput.trim() && (
            <div className="pos-customer-dropdown">
              {filteredCustomers.length > 0 ? (
                filteredCustomers.slice(0, 8).map((cust) => (
                  <div
                    key={cust.id}
                    className="pos-customer-dropdown-item"
                    onClick={() => {
                      onSelectCustomer(cust);
                      setCustomerSearchInput('');
                      setIsSearchingCustomer(false);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <b style={{ color: '#0f766e', fontSize: 13 }}>{cust.name}</b>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Phone size={12} color="#475569" /> {cust.phone}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#16a34a', display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
                      <span>Mã: {cust.code}</span>
                      <span>Tích lũy: {cust.loyaltyPoints} điểm</span>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ padding: 12, fontSize: 12, color: '#64748b', textAlign: 'center' }}>
                  Không tìm thấy khách hàng phù hợp với &quot;{customerSearchInput}&quot;. Bấm [+] để thêm mới.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Thẻ khách hàng đã chọn */}
        {customer ? (
          <div className="pos-selected-customer-card">
            <div>
              <b>{customer.name}</b> ({customer.code})<br />
              <span className="pos-loyalty-text">
                Điểm tích lũy: <b>{customer.loyaltyPoints} điểm</b>
              </span>
              <div style={{ marginTop: 4, fontSize: 12, color: '#334155', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span>Đã nợ: <b style={{ color: '#0f766e' }}>{customer.debtCount || 0} lần</b></span>
                <span>&bull;</span>
                <span>Đang nợ: <b style={{ color: customer.currentDebt > 0 ? '#dc2626' : '#16a34a' }}>{customer.currentDebt.toLocaleString('vi-VN')} đ</b></span>
                {customer.totalDebtPurchased ? (
                  <>
                    <span>&bull;</span>
                    <span>Tổng từng nợ: <b>{customer.totalDebtPurchased.toLocaleString('vi-VN')} đ</b></span>
                  </>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              className="pos-btn-secondary"
              onClick={() => {
                onSelectCustomer(null);
                setCustomerSearchInput('');
              }}
              style={{ fontSize: 12, padding: '3px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <X size={13} />
              <span>Bỏ chọn</span>
            </button>
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 6, fontStyle: 'italic' }}>
            Khách vãng lai (không tích điểm, không bán nợ)
          </div>
        )}
      </fieldset>

      {/* 2. TÍNH TIỀN HÓA ĐƠN */}
      <fieldset className="pos-fieldset">
        <legend className="pos-legend">
          <b>Tính tiền hóa đơn</b>
        </legend>

        <table className="pos-calc-table">
          <tbody>
            <tr>
              <td>Tổng tiền hàng:</td>
              <td style={{ textAlign: 'right', fontWeight: 600 }}>
                {totalItemAmount.toLocaleString('vi-VN')} đ
              </td>
            </tr>
            <tr>
              <td style={appliedPromotions && appliedPromotions.length > 0 ? { borderBottom: 'none', paddingBottom: 2 } : undefined}>
                Giảm giá tự động [KM]:
              </td>
              <td
                style={{
                  textAlign: 'right',
                  color: orderDiscountAmount > 0 ? '#dc2626' : '#64748b',
                  ...(appliedPromotions && appliedPromotions.length > 0 ? { borderBottom: 'none', paddingBottom: 2 } : {}),
                }}
              >
                -{orderDiscountAmount.toLocaleString('vi-VN')} đ
              </td>
            </tr>
            {appliedPromotions && appliedPromotions.length > 0 && (
              <tr>
                <td colSpan={2} style={{ paddingTop: 0, paddingBottom: 6 }}>
                  <div style={{ fontSize: 12, color: '#0d9488', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {appliedPromotions.map((p, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Gift size={12} color="#0d9488" style={{ flexShrink: 0 }} />
                        <span>{p}</span>
                      </div>
                    ))}
                  </div>
                </td>
              </tr>
            )}
            {giftItems && giftItems.length > 0 && (
              <tr>
                <td colSpan={2} style={{ background: '#f0fdf4', padding: '5px 8px', borderRadius: 4 }}>
                  <div style={{ fontSize: 12.5, color: '#15803d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Gift size={13} color="#15803d" /> Quà tặng khuyến mãi xuất kho kèm đơn:
                  </div>
                  {giftItems.map((g, idx) => (
                    <div key={idx} style={{ fontSize: 12, color: '#166534', display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {g.productName} (x{g.quantity}{g.unitName ? ` ${g.unitName}` : ''})
                      </span>
                      <span style={{ fontWeight: 600 }}>
                        0 đ{g.equivalentValue && g.equivalentValue > 0 ? ` (~${g.equivalentValue.toLocaleString('vi-VN')} đ)` : ''}
                      </span>
                    </div>
                  ))}
                </td>
              </tr>
            )}
            <tr>
              <td>Mã Voucher:</td>
              <td style={{ textAlign: 'right' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => onCouponCodeChange(e.target.value)}
                    placeholder="Mã voucher..."
                    style={{ width: 112, fontSize: 13, padding: '3px 8px', textAlign: 'center' }}
                    className="pos-input"
                  />
                  {onValidateCoupon && (
                    <button
                      type="button"
                      className="pos-btn-secondary"
                      onClick={onValidateCoupon}
                      disabled={!couponCode.trim() || isValidatingCoupon}
                      style={{ fontSize: 12, padding: '3px 10px', height: 28, whiteSpace: 'nowrap', flexShrink: 0 }}
                    >
                      {isValidatingCoupon ? '...' : 'Áp dụng'}
                    </button>
                  )}
                </div>
                {couponStatusText && (
                  <div style={{ fontSize: 12, color: couponDiscountAmount > 0 ? '#16a34a' : '#dc2626', marginTop: 2 }}>
                    {couponStatusText}
                  </div>
                )}
                {couponDiscountAmount > 0 && (
                  <div style={{ color: '#16a34a', fontWeight: 600, fontSize: 13, marginTop: 2 }}>
                    -{couponDiscountAmount.toLocaleString('vi-VN')} đ
                  </div>
                )}
              </td>
            </tr>
            <tr>
              <td><b>Khách cần trả (trước điểm):</b></td>
              <td style={{ textAlign: 'right', fontWeight: 700 }}>
                {subTotalBeforePoints.toLocaleString('vi-VN')} đ
              </td>
            </tr>
            <tr>
              <td>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: isPointsBlockedByPromo || isLoyaltyEnabled === false || isWalkIn ? 'not-allowed' : 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={usePoints && !isPointsBlockedByPromo && isLoyaltyEnabled !== false && !isWalkIn}
                    disabled={
                      isLoyaltyEnabled === false ||
                      isWalkIn ||
                      !customer ||
                      customer.loyaltyPoints < minPointsRequired ||
                      (externalMaxPointsCanUse !== undefined && externalMaxPointsCanUse < minPointsRequired) ||
                      isPointsBlockedByPromo
                    }
                    onChange={(e) => onToggleUsePoints(e.target.checked)}
                  />
                  <span>
                    Dùng điểm (tối đa {externalMaxPointsCanUse ?? pointsToRedeem} điểm / trần {maxRedemptionPercent}%):
                    {isLoyaltyEnabled === false ? (
                      <span style={{ display: 'block', fontSize: 11.5, color: '#94a3b8' }}>
                        (Cấu hình tích/tiêu điểm đang tắt)
                      </span>
                    ) : isWalkIn ? (
                      <span style={{ display: 'block', fontSize: 11.5, color: '#94a3b8' }}>
                        (Khách lẻ không tích/tiêu điểm)
                      </span>
                    ) : isPointsBlockedByPromo ? (
                      <span style={{ display: 'block', fontSize: 11.5, color: '#d97706' }}>
                        (Không áp dụng cùng khuyến mãi)
                      </span>
                    ) : customer && customer.loyaltyPoints < minPointsRequired ? (
                      <span style={{ display: 'block', fontSize: 11.5, color: '#94a3b8' }}>
                        (Tối thiểu {minPointsRequired} điểm)
                      </span>
                    ) : externalMaxPointsCanUse !== undefined && externalMaxPointsCanUse < minPointsRequired && customer ? (
                      <span style={{ display: 'block', fontSize: 11.5, color: '#94a3b8' }}>
                        (Trần {maxRedemptionPercent}% hóa đơn chưa đạt mức tối thiểu {minPointsRequired} điểm)
                      </span>
                    ) : null}
                  </span>
                </label>
                {usePoints && !isPointsBlockedByPromo && isLoyaltyEnabled !== false && !isWalkIn && customer && onPointsToRedeemChange && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, paddingLeft: 20 }}>
                    <input
                      type="number"
                      aria-label="Số điểm muốn đổi"
                      min={0}
                      max={externalMaxPointsCanUse ?? pointsToRedeem}
                      step={1}
                      value={pointsToRedeem ?? 0}
                      onChange={(e) => {
                        const raw = Math.floor(Number(e.target.value) || 0);
                        const cap = externalMaxPointsCanUse ?? pointsToRedeem;
                        onPointsToRedeemChange(Math.max(0, Math.min(raw, cap)));
                      }}
                      className="pos-input"
                      style={{ width: 92, textAlign: 'right', padding: '3px 8px', fontSize: 13, fontWeight: 700 }}
                    />
                    <button
                      type="button"
                      onClick={() => onPointsToRedeemChange(externalMaxPointsCanUse ?? pointsToRedeem)}
                      style={{ fontSize: 12, padding: '3px 8px', borderRadius: 4, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                    >
                      Tối đa
                    </button>
                    {isCustomPointsBelowMin && (
                      <span style={{ fontSize: 11.5, color: '#dc2626' }}>
                        Tối thiểu {minPointsRequired} điểm
                      </span>
                    )}
                  </div>
                )}
              </td>
              <td style={{ textAlign: 'right', color: '#16a34a' }}>
                -{pointsDeduction.toLocaleString('vi-VN')} đ
              </td>
            </tr>
            <tr className="pos-total-row">
              <td>
                <b style={{ fontSize: 15 }}>KHÁCH CẦN TRẢ:</b>
              </td>
              <td style={{ textAlign: 'right' }}>
                <b style={{ fontSize: 20, color: 'var(--blue-primary)' }}>
                  {finalAmount.toLocaleString('vi-VN')} đ
                </b>
              </td>
            </tr>
          </tbody>
        </table>
      </fieldset>

      {/* 3. PHƯƠNG THỨC THANH TOÁN */}
      <fieldset className="pos-fieldset">
        <legend className="pos-legend">
          <b>Hình thức thanh toán</b>
        </legend>

        <div style={{ display: 'flex', gap: 12, marginBottom: 6, fontSize: 13.5, flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="radio"
              name="pay_method"
              checked={paymentMethod === 'cash'}
              onChange={() => onPaymentMethodChange('cash')}
            />
            <b>Tiền mặt (F8)</b>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="radio"
              name="pay_method"
              checked={paymentMethod === 'vietqr'}
              onChange={() => onPaymentMethodChange('vietqr')}
            />
            <b>Chuyển khoản VietQR</b>
          </label>
          {/* Chỉ Chủ cửa hàng hoặc Quản trị viên mới nhìn thấy và được thực hiện Bán nợ */}
          {isStoreOwner && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input
                type="radio"
                name="pay_method"
                checked={paymentMethod === 'debt'}
                onChange={() => onPaymentMethodChange('debt')}
              />
              <b style={{ color: paymentMethod === 'debt' ? '#d97706' : 'inherit' }}>
                Ghi nợ (Bán nợ)
              </b>
            </label>
          )}
        </div>

        {/* Nhập tiền khách đưa & tiền thừa (ở chế độ tiền mặt) */}
        {paymentMethod === 'cash' && (() => {
          const quickCashOptions = buildQuickCashOptions(finalAmount);
          return (
            <table className="pos-calc-table" style={{ marginTop: 4 }}>
              <tbody>
                <tr>
                  <td>Tiền khách đưa:</td>
                  <td style={{ textAlign: 'right' }}>
                    <input
                      type="number"
                      min={0}
                      max={Number.MAX_SAFE_INTEGER}
                      step={1000}
                      value={cashTendered || ''}
                      onChange={(e) => onCashTenderedChange(Number(e.target.value) || 0)}
                      className="pos-input"
                      style={{
                        width: 136,
                        textAlign: 'right',
                        fontWeight: 800,
                        fontSize: 15,
                        padding: '4px 10px',
                      }}
                    />{' '}
                    đ
                  </td>
                </tr>
                {quickCashOptions.length > 0 && (
                  <tr>
                    <td colSpan={2} style={{ paddingTop: 2, paddingBottom: 6 }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                          gap: 5,
                        }}
                      >
                        {quickCashOptions.map((opt) => {
                          const isSelected = !opt.disabled && cashTendered === opt.value;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={opt.disabled}
                              onClick={() => onCashTenderedChange(opt.value)}
                              style={{
                                padding: '4px 4px',
                                fontSize: 11.5,
                                fontWeight: 600,
                                borderRadius: 6,
                                border: isSelected ? '1px solid #0f766e' : '1px solid #cbd5e1',
                                backgroundColor: opt.disabled ? '#f8fafc' : isSelected ? '#f0fdfa' : '#ffffff',
                                color: opt.disabled ? '#94a3b8' : isSelected ? '#0f766e' : '#334155',
                                cursor: opt.disabled ? 'not-allowed' : 'pointer',
                                textAlign: 'center',
                                whiteSpace: 'nowrap',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                )}
                <tr style={{ backgroundColor: '#f8fafc' }}>
                  <td><b>Tiền thừa trả khách:</b></td>
                  <td style={{ textAlign: 'right', fontWeight: 800, fontSize: 15, color: '#16a34a' }}>
                    {changeAmount.toLocaleString('vi-VN')} đ
                  </td>
                </tr>
              </tbody>
            </table>
          );
        })()}

        {/* Hiển thị thông tin sổ nợ khi chọn Ghi nợ (chỉ cho Chủ cửa hàng - không giới hạn hạn mức) */}
        {isStoreOwner && paymentMethod === 'debt' && (
          <div style={{ marginTop: 8, padding: 10, borderRadius: 6, backgroundColor: '#fffbeb', border: '1px solid #fde68a', fontSize: 13 }}>
            {!customer ? (
              <div style={{ color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={15} color="#b45309" style={{ flexShrink: 0 }} />
                <span><strong>Chưa chọn khách hàng:</strong> Vui lòng tìm và chọn khách hàng trước khi thực hiện ghi nợ.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ fontWeight: 700, color: '#92400e', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <BookOpen size={14} color="#92400e" /> Thông tin sổ nợ khách hàng:
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Số lần đã mua nợ:</span>
                  <strong style={{ color: '#0f766e' }}>{customer.debtCount || 0} lần</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Tổng tiền từng mua nợ:</span>
                  <span>{(customer.totalDebtPurchased ?? 0).toLocaleString('vi-VN')} đ</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                  <span>Số tiền đang nợ hiện tại:</span>
                  <strong style={{ color: customer.currentDebt > 0 ? '#dc2626' : '#16a34a' }}>
                    {customer.currentDebt.toLocaleString('vi-VN')} đ
                  </strong>
                </div>
                {customer.currentDebt > 0 && (customer.debtCount ?? 0) === 0 && (
                  <div style={{ color: '#b45309', fontWeight: 600 }}>
                    Dư nợ có sẵn nhưng không có đơn mua nợ còn hiệu lực; cần đối soát dữ liệu cũ.
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #cbd5e1', paddingTop: 5, color: '#1e293b' }}>
                  <span>Tổng nợ sau đơn này:</span>
                  <strong style={{ color: '#b45309', fontSize: 13 }}>
                    {(customer.currentDebt + finalAmount).toLocaleString('vi-VN')} đ
                  </strong>
                </div>
                <div style={{ marginTop: 4, padding: '4px 8px', borderRadius: 4, backgroundColor: '#ecfdf5', color: '#047857', fontSize: 11.5 }}>
                  {finalAmount > 0 ? <>Đơn hàng <b>{finalAmount.toLocaleString('vi-VN')} đ</b> sẽ được cộng dồn vào sổ nợ của khách.</> : 'Đơn 0 đ không làm tăng công nợ.'}
                </div>
              </div>
            )}
          </div>
        )}
      </fieldset>
      </div>

      {/* NÚT THANH TOÁN TO TOÀN CHIỀU RỘNG (Luôn cố định đáy) */}
      <button
        type="button"
        disabled={isCheckoutDisabled}
        className={`pos-checkout-big-btn ${paymentMethod === 'debt' ? 'pos-btn-debt' : ''}`}
        style={
          isCheckoutDisabled
            ? {
                backgroundColor: '#e2e8f0',
                borderColor: '#cbd5e1',
                color: '#475569',
                cursor: 'not-allowed',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }
            : paymentMethod === 'debt'
            ? { backgroundColor: '#d97706', borderColor: '#b45309' }
            : undefined
        }
        title={disabledTooltip || disabledReason}
        onClick={() => {
          if (isCheckoutDisabled) return;
          if (paymentMethod === 'vietqr') {
            onOpenVietQrModal();
          } else {
            onSubmitCheckout();
          }
        }}
      >
        {isCheckoutDisabled && disabledReason
          ? disabledReason
          : paymentMethod === 'debt'
          ? `GHI NỢ ĐƠN HÀNG (${finalAmount.toLocaleString('vi-VN')} đ)`
          : `THANH TOÁN (${finalAmount.toLocaleString('vi-VN')} đ)`}
      </button>
    </div>
  );
};
