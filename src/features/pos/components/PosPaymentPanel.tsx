import { useState, useEffect, useRef } from 'react';
import type { FC } from 'react';
import {
  Gift,
  User,
  QrCode,
  Ticket,
  MoreVertical,
  Split,
  RotateCcw,
} from 'lucide-react';
import type { Customer, PaymentMethod, PosBankAccountOption, SplitPaymentState } from '../types/pos.types';
import { formatPosBankOptionLabel } from '../../../utils/vietQrHelper';
import { useAuthStore } from '../../../stores/useAuthStore';
import { PosCustomerPicker } from './PosCustomerPicker';

interface Props {
  customer: Customer | null;
  onSelectCustomer: (cust: Customer | null) => void;
  onOpenAddCustomerModal: () => void;
  totalItemAmount: number;
  totalItemQuantity?: number;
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
  onPointsToRedeemChange?: (points: number) => void;
  isCustomPointsBelowMin?: boolean;
  minPointsRequired?: number;
  isPointsBlockedByPromo?: boolean;
  isLoyaltyEnabled?: boolean;
  appliedPromotions?: string[];
  giftItems?: { productName: string; quantity: number; unitName?: string; equivalentValue?: number; reason?: string }[];
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  cashTendered: number;
  onCashTenderedChange: (val: number) => void;
  splitPayment?: SplitPaymentState;
  onSplitPaymentChange?: (next: SplitPaymentState) => void;
  bankAccounts?: PosBankAccountOption[];
  selectedBankAccountId?: string;
  onSelectBankAccount?: (accountId: string) => void;
  isLoadingBankAccounts?: boolean;
  onSubmitCheckout: () => void;
  customerSearchList: Customer[];
  isSubmitting?: boolean;
  isCheckoutDisabled?: boolean;
  disabledReason?: string;
  disabledTooltip?: string;
}

const FIXED_CASH_DENOMINATIONS = [50_000, 100_000, 200_000, 500_000];

/** Tạo danh sách các nút gợi ý mệnh giá tiền mặt nhanh (Đủ tiền + các mệnh giá phổ biến). */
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

/** Bảng thanh toán cột phải màn POS: khách hàng, giảm giá/voucher/điểm, phương thức (TM/VietQR/Ghi nợ/Kết hợp) và nút THANH TOÁN. */
export const PosPaymentPanel: FC<Props> = ({
  customer,
  onSelectCustomer,
  onOpenAddCustomerModal,
  totalItemAmount,
  totalItemQuantity = 0,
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
  splitPayment,
  onSplitPaymentChange,
  bankAccounts,
  selectedBankAccountId,
  onSelectBankAccount,
  isLoadingBankAccounts = false,
  onSubmitCheckout,
  customerSearchList,
  isSubmitting = false,
  isCheckoutDisabled = false,
  disabledReason,
  disabledTooltip,
}) => {
  const { user } = useAuthStore();
  const isStoreOwner = user?.role === 'STORE_OWNER' || user?.role === 'ADMIN';
  const cashierDisplayName = (user?.fullName || (isStoreOwner ? 'Chủ cửa hàng' : 'Thu ngân'))
    .replace(/\s*\([^)]*\)/g, '')
    .trim();

  const [showVoucherInput, setShowVoucherInput] = useState(Boolean(couponCode));
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMoreMenuOpen]);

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

  // Công thức tổng tiền & giảm giá: subTotalBeforePoints = max(0, totalItemAmount - (orderDiscount + couponDiscount)) -> finalAmount = max(0, subTotalBeforePoints - pointsDeduction)
  const orderDiscountAmount =
    externalOrderDiscount !== undefined
      ? externalOrderDiscount
      : Math.round((totalItemAmount * orderDiscountPercent) / 100);
  const couponDiscountAmount = externalCouponDiscount ?? 0;
  const totalDiscount = orderDiscountAmount + couponDiscountAmount;
  const subTotalBeforePoints = Math.max(0, totalItemAmount - totalDiscount);

  let pointsDeduction = 0;
  if (!isPointsBlockedByPromo) {
    if (externalPointsDeduction !== undefined) {
      pointsDeduction = externalPointsDeduction;
    } else if (usePoints && customer) {
      pointsDeduction = Math.min(customer.loyaltyPoints * 1000, subTotalBeforePoints);
    }
  }

  const finalAmount = Math.max(0, subTotalBeforePoints - pointsDeduction);
  const changeAmount = Math.max(0, cashTendered - finalAmount);

  // Thanh toán kết hợp (mixed): tổng phân bổ = cash + bank + debt; chỉ tính tiền thừa trả khách (splitCashChange) khi phần không dùng tiền mặt (bank + debt) <= finalAmount
  const splitCash = Math.max(0, splitPayment?.cashAmount ?? 0);
  const splitBank = Math.max(0, splitPayment?.bankAmount ?? 0);
  const splitDebt = isStoreOwner ? Math.max(0, splitPayment?.debtAmount ?? 0) : 0;
  const splitAllocatedTotal = splitCash + splitBank + splitDebt;
  const splitRemaining = Math.max(0, finalAmount - splitAllocatedTotal);
  const splitNonCashTotal = splitBank + splitDebt;
  const splitNonCashExceeds = splitNonCashTotal > finalAmount;
  const splitCashChange =
    !splitNonCashExceeds && splitCash > 0 ? Math.max(0, splitAllocatedTotal - finalAmount) : 0;

  /** Cập nhật một phần số tiền phân bổ (Tiền mặt / Chuyển khoản / Ghi nợ) trong chế độ Thanh toán kết hợp. */
  const updateSplit = (patch: Partial<SplitPaymentState>) => {
    onSplitPaymentChange?.({
      cashAmount: patch.cashAmount !== undefined ? Math.max(0, patch.cashAmount) : splitCash,
      bankAmount: patch.bankAmount !== undefined ? Math.max(0, patch.bankAmount) : splitBank,
      debtAmount: isStoreOwner
        ? patch.debtAmount !== undefined
          ? Math.max(0, patch.debtAmount)
          : splitDebt
        : 0,
    });
  };

  /** Kích hoạt chế độ Thanh toán kết hợp và tự điền phần tiền còn thiếu vào Chuyển khoản nếu đang trả dở bằng Tiền mặt. */
  const handleActivateSplitPayment = () => {
    setIsMoreMenuOpen(false);
    if (paymentMethod !== 'mixed') {
      if (paymentMethod === 'cash' && cashTendered > 0 && cashTendered < finalAmount) {
        onSplitPaymentChange?.({
          cashAmount: cashTendered,
          bankAmount: Math.max(0, finalAmount - cashTendered),
          debtAmount: 0,
        });
      } else if (!splitPayment || splitAllocatedTotal === 0) {
        onSplitPaymentChange?.({ cashAmount: 0, bankAmount: 0, debtAmount: 0 });
      }
      onPaymentMethodChange('mixed');
    }
  };

  /** Focus vào ô tìm kiếm khách hàng. */
  const focusCustomerInput = () => {
    const el = document.getElementById('customer_search') as HTMLInputElement | null;
    el?.focus();
  };

  // Ghi nợ có trả trước 1 phần: debtPrepaidCash = min(finalAmount, cashTendered); phần còn lại ghi vào công nợ (finalAmount - debtPrepaidCash)
  const debtPrepaidCash = paymentMethod === 'debt'
    ? Math.min(finalAmount, Math.max(0, cashTendered))
    : 0;
  const debtRemainingToRecord = Math.max(0, finalAmount - debtPrepaidCash);

  /** Render dropdown chọn tài khoản ngân hàng đang hoạt động (chi nhánh hoặc toàn cửa hàng) cho VietQR và Thanh toán kết hợp. */
  const renderBankAccountSelector = (inSplitBox = false) => {
    if (bankAccounts === undefined) return null;
    if (isLoadingBankAccounts && bankAccounts.length === 0) {
      return (
        <div className={`pos-kv-bank-picker ${inSplitBox ? 'pos-kv-bank-picker--split' : ''}`}>
          <span className="pos-kv-bank-picker-label">Đang tải tài khoản ngân hàng...</span>
        </div>
      );
    }
    if (bankAccounts.length === 0) {
      return (
        <div className="pos-kv-bank-empty">
          Chi nhánh chưa có tài khoản ngân hàng đang hoạt động (hoặc tài khoản dùng chung toàn cửa hàng).
        </div>
      );
    }

    const currentValue =
      selectedBankAccountId && bankAccounts.some((b) => b.id === selectedBankAccountId)
        ? selectedBankAccountId
        : bankAccounts[0].id;

    return (
      <div className={`pos-kv-bank-picker ${inSplitBox ? 'pos-kv-bank-picker--split' : ''}`}>
        <label className="pos-kv-bank-picker-label">Tài khoản nhận chuyển khoản</label>
        <select
          className="pos-kv-bank-select"
          aria-label="Tài khoản nhận chuyển khoản"
          value={currentValue}
          onChange={(e) => onSelectBankAccount?.(e.target.value)}
        >
          {bankAccounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {formatPosBankOptionLabel(acc)}
            </option>
          ))}
        </select>
      </div>
    );
  };

  /** Hiển thị thẻ đối chiếu công nợ khách hàng (Nợ hiện tại, Trả trước, Ghi nợ đơn này, Tổng nợ sau đơn). */
  const renderCustomerDebtLedger = (debtAddAmount: number, prepaidCashAmount = 0) => {
    if (!customer || isWalkIn) {
      return (
        <div className="pos-kv-debt-empty">
          <span>Chưa chọn khách hàng để ghi nợ</span>
          <button type="button" className="pos-kv-debt-pick-btn" onClick={focusCustomerInput}>
            Chọn khách
          </button>
        </div>
      );
    }

    const currentDebt = Math.max(0, customer.currentDebt || 0);
    const nextDebt = currentDebt + Math.max(0, debtAddAmount);
    const debtCount = customer.debtCount || 0;

    return (
      <div className="pos-kv-debt-ledger">
        <div className="pos-kv-debt-ledger-head">
          <span className="pos-kv-debt-ledger-name">{customer.name}</span>
          <span className="pos-kv-debt-ledger-meta">
            {debtCount > 0 ? `${debtCount} đơn nợ` : 'Chưa phát sinh nợ'}
          </span>
        </div>
        <div className="pos-kv-debt-ledger-rows">
          <div className="pos-kv-debt-ledger-row">
            <span>Nợ hiện tại</span>
            <span className={`pos-kv-debt-val ${currentDebt > 0 ? 'has-debt' : ''}`}>
              {currentDebt.toLocaleString('vi-VN')} đ
            </span>
          </div>
          {prepaidCashAmount > 0 && (
            <div className="pos-kv-debt-ledger-row">
              <span>Khách trả trước (Tiền mặt)</span>
              <span className="pos-kv-debt-val pos-kv-text-green">
                {prepaidCashAmount.toLocaleString('vi-VN')} đ
              </span>
            </div>
          )}
          <div className="pos-kv-debt-ledger-row">
            <span>Tính vào công nợ đơn này</span>
            <span className="pos-kv-debt-val">+{debtAddAmount.toLocaleString('vi-VN')} đ</span>
          </div>
          <div className="pos-kv-debt-ledger-total">
            <span>Tổng nợ sau đơn</span>
            <strong>{nextDebt.toLocaleString('vi-VN')} đ</strong>
          </div>
        </div>
      </div>
    );
  };

  const quickCashOptions = buildQuickCashOptions(finalAmount);
  const effectiveCheckoutDisabled = isCheckoutDisabled || isSubmitting;

  let checkoutButtonLabel = 'THANH TOÁN';
  if (isSubmitting) {
    checkoutButtonLabel = 'ĐANG XỬ LÝ...';
  } else if (isCheckoutDisabled && disabledReason) {
    checkoutButtonLabel = disabledReason;
  } else if (paymentMethod === 'debt') {
    checkoutButtonLabel = 'GHI NỢ';
  } else if (paymentMethod === 'mixed' && splitBank > 0) {
    checkoutButtonLabel = 'THANH TOÁN & TẠO QR';
  }

  return (
    <div className="pos-kv-pay-panel">
      <div className="pos-kv-pay-scroll">
        {/* 1. Hàng trên cùng: Thu ngân */}
        <div className="pos-kv-pay-meta">
          <div className="pos-kv-pay-cashier">
            <User size={14} />
            <span>{cashierDisplayName}</span>
          </div>
        </div>

        {/* 2. Ô tìm khách hàng */}
        <PosCustomerPicker
          customer={customer}
          onSelectCustomer={onSelectCustomer}
          onOpenAddCustomerModal={onOpenAddCustomerModal}
          customerSearchList={customerSearchList}
          inputId="customer_search"
        />

        {/* 3. Bảng tổng hợp tiền phẳng, tối giản */}
        <div className="pos-kv-summary">
          <div className="pos-kv-sum-row">
            <span className="pos-kv-sum-label">
              Tổng tiền hàng
              {totalItemQuantity > 0 && (
                <span className="pos-kv-sum-qty">{totalItemQuantity}</span>
              )}
            </span>
            <span className="pos-kv-sum-val">{totalItemAmount.toLocaleString('vi-VN')}</span>
          </div>

          <div className="pos-kv-sum-row">
            <span className="pos-kv-sum-label pos-kv-inline-gap">
              <span>Giảm giá</span>
              {onValidateCoupon && (
                <button
                  type="button"
                  className="pos-kv-voucher-toggle"
                  onClick={() => setShowVoucherInput((prev) => !prev)}
                  title="Nhập mã voucher"
                >
                  <Ticket size={12} />
                  <span>Voucher</span>
                </button>
              )}
            </span>
            <span
              className={`pos-kv-sum-val pos-kv-sum-underline ${totalDiscount > 0 ? 'pos-kv-text-danger' : 'pos-kv-text-dark'}`}
            >
              {totalDiscount > 0 ? `-${totalDiscount.toLocaleString('vi-VN')}` : '0'}
            </span>
          </div>

          {/* Nhập mã voucher gọn gàng khi mở */}
          {(showVoucherInput || couponCode) && (
            <div className="pos-kv-voucher-row">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => onCouponCodeChange(e.target.value)}
                placeholder="Nhập mã voucher..."
                className="pos-kv-voucher-input"
              />
              {onValidateCoupon && (
                <button
                  type="button"
                  className="pos-kv-voucher-apply"
                  onClick={onValidateCoupon}
                  disabled={!couponCode.trim() || isValidatingCoupon}
                >
                  {isValidatingCoupon ? '...' : 'Áp dụng'}
                </button>
              )}
            </div>
          )}
          {couponStatusText && (
            <div className={`pos-kv-coupon-status ${couponDiscountAmount > 0 ? 'is-valid' : 'is-invalid'}`}>
              {couponStatusText}
            </div>
          )}

          {appliedPromotions && appliedPromotions.length > 0 && (
            <div className="pos-kv-promo-mini">
              {appliedPromotions.map((p, idx) => (
                <div key={idx} className="pos-kv-promo-item">
                  <Gift size={12} className="pos-kv-shrink-0" />
                  <span>{p}</span>
                </div>
              ))}
            </div>
          )}

          {giftItems && giftItems.length > 0 && (
            <div className="pos-kv-gift-box">
              <div className="pos-kv-gift-head">
                <Gift size={12} /> Quà tặng kèm:
              </div>
              {giftItems.map((g, idx) => (
                <div key={idx} className="pos-kv-gift-row">
                  <span>{g.productName} (x{g.quantity}{g.unitName ? ` ${g.unitName}` : ''})</span>
                  <b>0 đ</b>
                </div>
              ))}
            </div>
          )}

          {/* Dùng điểm: chỉ hiển thị khi đã chọn khách thành viên */}
          {!isWalkIn && customer && isLoyaltyEnabled !== false && (
            <div className="pos-kv-sum-row">
              <label
                className={`pos-kv-sum-label pos-kv-points-label ${isPointsBlockedByPromo ? 'is-disabled' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={usePoints && !isPointsBlockedByPromo}
                  disabled={
                    customer.loyaltyPoints < minPointsRequired ||
                    (externalMaxPointsCanUse !== undefined && externalMaxPointsCanUse < minPointsRequired) ||
                    isPointsBlockedByPromo
                  }
                  onChange={(e) => onToggleUsePoints(e.target.checked)}
                />
                <span>
                  Dùng điểm
                  <span className="pos-kv-points-cap">
                    ({externalMaxPointsCanUse ?? pointsToRedeem})
                  </span>
                </span>
              </label>
              <span className="pos-kv-sum-val pos-kv-text-success">
                {pointsDeduction > 0 ? `-${pointsDeduction.toLocaleString('vi-VN')}` : '0'}
              </span>
            </div>
          )}

          {usePoints && !isPointsBlockedByPromo && isLoyaltyEnabled !== false && !isWalkIn && customer && onPointsToRedeemChange && (
            <div className="pos-kv-points-input-row">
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
                className="pos-kv-voucher-input pos-kv-points-input"
              />
              <button
                type="button"
                className="pos-kv-voucher-apply"
                onClick={() => onPointsToRedeemChange(externalMaxPointsCanUse ?? pointsToRedeem)}
              >
                Tối đa
              </button>
              {isCustomPointsBelowMin && (
                <span className="pos-kv-points-min-err">Min {minPointsRequired}</span>
              )}
            </div>
          )}

          {/* Khách cần trả */}
          <div className="pos-kv-sum-row pos-kv-sum-due">
            <span className="pos-kv-sum-due-label">Khách cần trả</span>
            <span className="pos-kv-sum-due-val">{finalAmount.toLocaleString('vi-VN')}</span>
          </div>

          {/* Khách thanh toán */}
          <div className="pos-kv-sum-row">
            <span className="pos-kv-sum-label pos-kv-pay-label">
              {paymentMethod === 'debt' ? 'Khách trả trước' : 'Khách thanh toán'}
            </span>
            {paymentMethod === 'cash' ? (
              <input
                type="text"
                inputMode="numeric"
                value={cashTendered > 0 ? cashTendered.toLocaleString('vi-VN') : ''}
                placeholder="0"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  onCashTenderedChange(digits ? Number(digits) : 0);
                }}
                className="pos-kv-pay-input"
              />
            ) : paymentMethod === 'debt' ? (
              <input
                type="text"
                inputMode="numeric"
                aria-label="Khách trả trước khi ghi nợ"
                title="Để 0 nếu ghi nợ toàn bộ"
                value={cashTendered > 0 ? cashTendered.toLocaleString('vi-VN') : ''}
                placeholder="0"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  onCashTenderedChange(digits ? Number(digits) : 0);
                }}
                className="pos-kv-pay-input"
              />
            ) : paymentMethod === 'mixed' ? (
              <span className="pos-kv-pay-display">
                {splitAllocatedTotal.toLocaleString('vi-VN')}
              </span>
            ) : (
              <span className="pos-kv-pay-display">
                {finalAmount.toLocaleString('vi-VN')}
              </span>
            )}
          </div>
        </div>

        {/* 4. Phương thức thanh toán 1 hàng ngang + Nút 3 chấm dọc cho Thanh toán kết hợp */}
        <div className="pos-kv-pay-methods">
          <label className="pos-kv-radio-label">
            <input
              type="radio"
              name="pay_method"
              checked={paymentMethod === 'cash'}
              onChange={() => onPaymentMethodChange('cash')}
            />
            <span>Tiền mặt</span>
          </label>
          <label className="pos-kv-radio-label">
            <input
              type="radio"
              name="pay_method"
              checked={paymentMethod === 'vietqr'}
              onChange={() => onPaymentMethodChange('vietqr')}
            />
            <span>Chuyển khoản</span>
          </label>
          {isStoreOwner && (
            <label className="pos-kv-radio-label">
              <input
                type="radio"
                name="pay_method"
                checked={paymentMethod === 'debt'}
                onChange={() => onPaymentMethodChange('debt')}
              />
              <span className={paymentMethod === 'debt' ? 'pos-kv-font-semibold' : undefined}>
                Ghi nợ
              </span>
            </label>
          )}

          <div className="pos-kv-pay-more-wrap" ref={moreMenuRef}>
            <button
              type="button"
              className={`pos-kv-pay-more-btn ${paymentMethod === 'mixed' || isMoreMenuOpen ? 'active' : ''}`}
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              title="Thanh toán kết hợp (nhiều phương thức)"
              aria-label="Tùy chọn thanh toán kết hợp"
              aria-expanded={isMoreMenuOpen}
            >
              <MoreVertical size={16} />
            </button>

            {isMoreMenuOpen && (
              <div className="pos-kv-pay-more-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className={`pos-kv-pay-more-item ${paymentMethod === 'mixed' ? 'is-selected' : ''}`}
                  onClick={handleActivateSplitPayment}
                >
                  <Split size={14} />
                  <div>
                    <div className="pos-kv-pay-more-title">Thanh toán kết hợp</div>
                    <div className="pos-kv-pay-more-desc">
                      {isStoreOwner
                        ? 'Chia tiền mặt, chuyển khoản, ghi nợ'
                        : 'Chia tiền mặt và chuyển khoản'}
                    </div>
                  </div>
                </button>
                {paymentMethod === 'mixed' && (
                  <button
                    type="button"
                    role="menuitem"
                    className="pos-kv-pay-more-item"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onPaymentMethodChange('cash');
                    }}
                  >
                    <RotateCcw size={14} />
                    <div>
                      <div className="pos-kv-pay-more-title">Quay lại 1 phương thức</div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Chi tiết theo phương thức thanh toán */}
        {paymentMethod === 'cash' && (
          <div className="pos-kv-cash-box">
            <div className="pos-kv-quick-cash-grid">
              {quickCashOptions.map((opt) => {
                const isSelected = !opt.disabled && cashTendered === opt.value;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => onCashTenderedChange(opt.value)}
                    className={`pos-kv-cash-chip ${isSelected ? 'active' : ''}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {cashTendered > 0 && (
              <div className="pos-kv-change-row">
                <span>Tiền thừa trả khách</span>
                <b>{changeAmount.toLocaleString('vi-VN')} đ</b>
              </div>
            )}
          </div>
        )}

        {paymentMethod === 'vietqr' && (
          <div className="pos-kv-qr-box">
            <div className="pos-kv-qr-hint">
              <QrCode size={16} className="pos-kv-qr-icon" />
              <span>VIETQR — Tự động tạo mã QR khớp số tiền khi bấm Thanh toán</span>
            </div>
            {renderBankAccountSelector(false)}
          </div>
        )}

        {isStoreOwner && paymentMethod === 'debt' && renderCustomerDebtLedger(debtRemainingToRecord, debtPrepaidCash)}

        {paymentMethod === 'mixed' && (
          <div className="pos-kv-split-box">
            <div className="pos-kv-split-header">
              <span>Thanh toán kết hợp</span>
              <button
                type="button"
                className="pos-kv-split-reset"
                onClick={() => onPaymentMethodChange('cash')}
              >
                Đóng
              </button>
            </div>

            <div className="pos-kv-split-rows">
              {/* Tiền mặt */}
              <div className="pos-kv-split-row">
                <span className="pos-kv-split-label">Tiền mặt</span>
                <div className="pos-kv-split-input-wrap">
                  {splitRemaining > 0 && (
                    <button
                      type="button"
                      className="pos-kv-split-fill-btn"
                      onClick={() => updateSplit({ cashAmount: splitCash + splitRemaining })}
                      title="Điền phần còn thiếu vào tiền mặt"
                    >
                      Còn lại
                    </button>
                  )}
                  <input
                    type="text"
                    inputMode="numeric"
                    value={splitCash > 0 ? splitCash.toLocaleString('vi-VN') : ''}
                    placeholder="0"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      updateSplit({ cashAmount: digits ? Number(digits) : 0 });
                    }}
                    className="pos-kv-split-input"
                    aria-label="Số tiền mặt"
                  />
                </div>
              </div>

              {/* Chuyển khoản */}
              <div className="pos-kv-split-row">
                <span className="pos-kv-split-label">Chuyển khoản</span>
                <div className="pos-kv-split-input-wrap">
                  {splitRemaining > 0 && (
                    <button
                      type="button"
                      className="pos-kv-split-fill-btn"
                      onClick={() => updateSplit({ bankAmount: splitBank + splitRemaining })}
                      title="Điền phần còn thiếu vào chuyển khoản"
                    >
                      Còn lại
                    </button>
                  )}
                  <input
                    type="text"
                    inputMode="numeric"
                    value={splitBank > 0 ? splitBank.toLocaleString('vi-VN') : ''}
                    placeholder="0"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      updateSplit({ bankAmount: digits ? Number(digits) : 0 });
                    }}
                    className="pos-kv-split-input"
                    aria-label="Số tiền chuyển khoản"
                  />
                </div>
              </div>

              {splitBank > 0 && renderBankAccountSelector(true)}

              {/* Ghi nợ (Chủ cửa hàng) */}
              {isStoreOwner && (
                <div className="pos-kv-split-row">
                  <span className="pos-kv-split-label">Ghi nợ</span>
                  <div className="pos-kv-split-input-wrap">
                    {!customer || isWalkIn ? (
                      <button
                        type="button"
                        className="pos-kv-debt-pick-btn"
                        onClick={focusCustomerInput}
                      >
                        Chọn khách
                      </button>
                    ) : (
                      splitRemaining > 0 && (
                        <button
                          type="button"
                          className="pos-kv-split-fill-btn"
                          onClick={() => updateSplit({ debtAmount: splitDebt + splitRemaining })}
                          title="Điền phần còn thiếu vào ghi nợ"
                        >
                          Còn lại
                        </button>
                      )
                    )}
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={!customer || isWalkIn}
                      value={splitDebt > 0 ? splitDebt.toLocaleString('vi-VN') : ''}
                      placeholder="0"
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        updateSplit({ debtAmount: digits ? Number(digits) : 0 });
                      }}
                      className="pos-kv-split-input"
                      aria-label="Số tiền ghi nợ"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pos-kv-split-footer">
              {splitNonCashExceeds ? (
                <>
                  <span className="pos-kv-text-danger">Chuyển khoản + Ghi nợ vượt quá cần trả</span>
                  <strong className="pos-kv-text-danger">
                    +{(splitNonCashTotal - finalAmount).toLocaleString('vi-VN')} đ
                  </strong>
                </>
              ) : splitRemaining > 0 ? (
                <>
                  <span>Còn thiếu</span>
                  <strong className="pos-kv-text-danger">
                    {splitRemaining.toLocaleString('vi-VN')} đ
                  </strong>
                </>
              ) : splitCashChange > 0 ? (
                <>
                  <span>Tiền thừa trả khách</span>
                  <strong className="pos-kv-text-green">
                    {splitCashChange.toLocaleString('vi-VN')} đ
                  </strong>
                </>
              ) : (
                <>
                  <span>Trạng thái phân bổ</span>
                  <strong className="pos-kv-text-primary">
                    {finalAmount > 0 ? 'Đã đủ' : '0 đ'}
                  </strong>
                </>
              )}
            </div>

            {splitBank > 0 && (
              <div className="pos-kv-split-qr-hint">
                <QrCode size={13} className="pos-kv-qr-icon" />
                <span>Sẽ tạo mã VietQR cho phần chuyển khoản {splitBank.toLocaleString('vi-VN')} đ</span>
              </div>
            )}

            {isStoreOwner && splitDebt > 0 && renderCustomerDebtLedger(splitDebt)}
          </div>
        )}
      </div>

      {/* 5. Nút THANH TOÁN cố định đáy */}
      <button
        type="button"
        disabled={effectiveCheckoutDisabled}
        className={`pos-kv-checkout-btn ${paymentMethod === 'debt' ? 'is-debt' : ''}`}
        title={disabledTooltip || disabledReason}
        onClick={() => {
          if (effectiveCheckoutDisabled) return;
          onSubmitCheckout();
        }}
      >
        {checkoutButtonLabel}
      </button>
    </div>
  );
};
