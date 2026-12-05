import { useState, useEffect } from 'react';
import type { FC } from 'react';
import {
  Banknote,
  QrCode,
  Split,
  AlertTriangle,
  RefreshCw,
  X,
} from 'lucide-react';
import type { PreOrderDTO } from '../../types/inventory.types';
import { useAuthStore } from '../../../../stores/useAuthStore';
import { posOrderApi, extractPosApiError, type PublicQrConfigDto } from '../../api/posOrderApi';
import { buildVietQrUrl, resolveBankDisplayName } from '../../../../utils/vietQrHelper';

export type FulfillPaymentMethod = 'CASH' | 'VIETQR' | 'MIXED';

export interface FulfillPaymentSplit {
  method: 'CASH' | 'BANK';
  amount: number;
}

export interface FulfilledPreOrderResult {
  preOrderId: string;
  apiMethod: 'CASH' | 'BANK' | 'MIXED';
  methodLabel: string;
  amountPaid: number;
  paymentSplits?: FulfillPaymentSplit[];
  cashierName: string;
  fulfilledAt: string;
}

interface Props {
  isOpen: boolean;
  preOrder: PreOrderDTO | null;
  activeShiftId?: string;
  onClose: () => void;
  onSaved: (result: FulfilledPreOrderResult) => void;
}

type PublicQrConfig = PublicQrConfigDto;

const fmtNum = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));
const fmtVnd = (n: number) => `${fmtNum(n)} đ`;

export const FulfillPreOrderModal: FC<Props> = ({
  isOpen,
  preOrder,
  activeShiftId,
  onClose,
  onSaved,
}) => {
  const { user } = useAuthStore();
  const currentTenantId = user?.tenantId;
  const fallbackBranchId = user?.branchId;

  const [paymentMethod, setPaymentMethod] = useState<FulfillPaymentMethod>('CASH');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [splitCash, setSplitCash] = useState<number>(0);
  const [splitBank, setSplitBank] = useState<number>(0);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [qrConfig, setQrConfig] = useState<PublicQrConfig | null>(null);
  const [isQrConfigLoading, setIsQrConfigLoading] = useState(false);
  const [qrConfigError, setQrConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (preOrder) {
      const rem = Math.max(0, Math.round(preOrder.remainingAmount || 0));
      setCashTendered(rem);
      setSplitCash(Math.floor(rem / 2));
      setSplitBank(rem - Math.floor(rem / 2));
      setNote('');
      setPaymentMethod('CASH');
      setQrConfig(null);
      setQrConfigError(null);
      setIsQrConfigLoading(false);
      setSubmitError(null);
    }
  }, [preOrder]);

  const needsQr =
    isOpen &&
    Boolean(preOrder) &&
    ((paymentMethod === 'VIETQR' && (preOrder?.remainingAmount || 0) > 0) ||
      (paymentMethod === 'MIXED' && splitBank > 0));

  useEffect(() => {
    if (!needsQr || !preOrder) {
      setIsQrConfigLoading(false);
      setQrConfigError(null);
      return;
    }

    let cancelled = false;
    setIsQrConfigLoading(true);
    setQrConfigError(null);

    const resolvedBranchId = preOrder.branchId || fallbackBranchId;
    if (!currentTenantId || !resolvedBranchId) {
      setQrConfigError('Chi nhánh chưa cấu hình tài khoản ngân hàng nhận VietQR.');
      setIsQrConfigLoading(false);
      return;
    }

    posOrderApi
      .getPublicQrConfig({ tenantId: currentTenantId, branchId: resolvedBranchId })
      .then((data) => {
        if (cancelled) return;
        if (
          !data?.paymentAccountId ||
          !data.bankCode ||
          !data.bankAccountNumber ||
          !data.bankAccountName ||
          data.isActive === false
        ) {
          setQrConfigError('Chi nhánh chưa cấu hình tài khoản ngân hàng hoạt động.');
          return;
        }
        setQrConfig(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setQrConfigError(
          extractPosApiError(error, 'Chưa cấu hình tài khoản ngân hàng nhận VietQR.')
        );
      })
      .finally(() => {
        if (!cancelled) setIsQrConfigLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [needsQr, preOrder, currentTenantId, fallbackBranchId]);

  if (!isOpen || !preOrder) return null;

  const remaining = Math.max(0, Math.round(preOrder.remainingAmount || 0));
  const changeAmount = paymentMethod === 'CASH' ? Math.max(0, cashTendered - remaining) : 0;
  const isCashSufficient = paymentMethod !== 'CASH' || cashTendered >= remaining;

  const splitSum = splitCash + splitBank;
  const splitDiff = remaining - splitSum;
  const splitValid = paymentMethod !== 'MIXED' || (splitSum === remaining && splitCash >= 0 && splitBank >= 0);

  const qrAmount = paymentMethod === 'VIETQR' ? remaining : paymentMethod === 'MIXED' ? splitBank : 0;
  const transferContent = `${qrConfig?.tenantPrefix || ''}${preOrder.preOrderId}`;
  const qrUrl =
    qrAmount > 0 && qrConfig
      ? buildVietQrUrl({
          bankCode: qrConfig.bankCode,
          accountNumber: qrConfig.bankAccountNumber,
          accountHolderName: qrConfig.bankAccountName,
          amount: qrAmount,
          description: transferContent,
        })
      : null;

  const isQrBlocked = qrAmount > 0 && (isQrConfigLoading || Boolean(qrConfigError) || !qrUrl);

  const handleSelectMethod = (method: FulfillPaymentMethod) => {
    setPaymentMethod(method);
    setSubmitError(null);
    if (method === 'MIXED' && splitCash + splitBank !== remaining) {
      const half = Math.floor(remaining / 2);
      setSplitCash(half);
      setSplitBank(remaining - half);
    }
  };

  const handleSplitCashChange = (rawDigits: string) => {
    const val = Math.min(remaining, Math.max(0, rawDigits ? Number(rawDigits) : 0));
    setSplitCash(val);
    setSplitBank(Math.max(0, remaining - val));
  };

  const handleSplitBankChange = (rawDigits: string) => {
    const val = Math.min(remaining, Math.max(0, rawDigits ? Number(rawDigits) : 0));
    setSplitBank(val);
    setSplitCash(Math.max(0, remaining - val));
  };

  const handleSubmit = async () => {
    if (isSubmitting || isQrBlocked) return;
    setSubmitError(null);

    if (note.trim().length > 500) {
      setSubmitError('Ghi chú tối đa 500 ký tự.');
      return;
    }

    if (paymentMethod === 'CASH' && !isCashSufficient) {
      setSubmitError(`Khách đưa chưa đủ (còn thiếu ${fmtVnd(remaining - cashTendered)}).`);
      return;
    }

    if (paymentMethod === 'MIXED' && !splitValid) {
      setSubmitError(
        splitDiff > 0
          ? `Tổng phân bổ còn thiếu ${fmtVnd(splitDiff)}.`
          : `Tổng phân bổ đang dư ${fmtVnd(Math.abs(splitDiff))}.`
      );
      return;
    }

    const paymentSplits: FulfillPaymentSplit[] | undefined =
      paymentMethod === 'MIXED'
        ? ([
            splitCash > 0 ? { method: 'CASH', amount: splitCash } : null,
            splitBank > 0 ? { method: 'BANK', amount: splitBank } : null,
          ].filter(Boolean) as FulfillPaymentSplit[])
        : undefined;

    try {
      setIsSubmitting(true);
      const fulfillingCashier =
        user?.role === 'STORE_OWNER'
          ? `Chủ cửa hàng: ${user?.fullName || 'Admin'}`
          : user?.fullName || 'Thu ngân POS';
      const apiMethod = paymentMethod === 'VIETQR' ? 'BANK' : paymentMethod;
      const methodLabel =
        paymentMethod === 'VIETQR'
          ? 'Chuyển khoản'
          : paymentMethod === 'MIXED'
            ? 'Kết hợp'
            : 'Tiền mặt';

      await posOrderApi.fulfillPreOrder(preOrder.orderUuid || preOrder.preOrderId, {
        paymentMethod: apiMethod,
        amountPaid: remaining,
        paymentSplits,
        note: note.trim() || undefined,
        cashierName: fulfillingCashier,
        shiftId: activeShiftId,
      });

      onSaved({
        preOrderId: preOrder.preOrderId,
        apiMethod,
        methodLabel,
        amountPaid: remaining,
        paymentSplits,
        cashierName: fulfillingCashier,
        fulfilledAt: new Date().toLocaleString('vi-VN'),
      });
      onClose();
    } catch (e: unknown) {
      setSubmitError(extractPosApiError(e, 'Không thể bàn giao đơn.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const quickRound50 = Math.ceil(remaining / 50000) * 50000 || 50000;
  const quickRound100 = Math.ceil(remaining / 100000) * 100000 || 100000;
  const quickCashOptions = Array.from(new Set([remaining, quickRound50, quickRound100])).slice(0, 3);

  const methodOptions: Array<{
    key: FulfillPaymentMethod;
    label: string;
    icon: FC<{ size?: number }>;
  }> = [
    { key: 'CASH', label: 'Tiền mặt', icon: Banknote },
    { key: 'VIETQR', label: 'Chuyển khoản', icon: QrCode },
    { key: 'MIXED', label: 'Kết hợp', icon: Split },
  ];

  const isDisabled = isSubmitting || !isCashSufficient || !splitValid || isQrBlocked;

  const renderQrPreview = (compact: boolean) => {
    const imgTestId = compact ? 'fulfill-split-vietqr-img' : 'fulfill-vietqr-img';
    return (
      <div className={`pos-fulfill-qr-box ${compact ? 'is-compact' : ''}`}>
        {isQrConfigLoading ? (
          <div className="pos-fulfill-qr-loading">
            <RefreshCw size={compact ? 14 : 15} className="animate-spin" />
            <span>Đang tải mã QR...</span>
          </div>
        ) : qrConfigError || !qrUrl ? (
          <div role="alert" className="pos-fulfill-qr-error">
            {qrConfigError || 'Chưa cấu hình tài khoản ngân hàng nhận VietQR.'}
          </div>
        ) : (
          <>
            <div className={`pos-fulfill-qr-frame ${compact ? 'is-compact' : ''}`}>
              <img
                src={qrUrl}
                alt="VietQR"
                data-testid={imgTestId}
                className="pos-fulfill-qr-img"
              />
            </div>
            {compact ? (
              <div className="pos-fulfill-qr-meta is-compact">
                <strong className="pos-fulfill-dark">Chuyển khoản {fmtVnd(splitBank)}</strong>
                {' · '}
                <span className="pos-fulfill-mono">{qrConfig?.bankAccountNumber}</span>
                {' · '}
                <span>{resolveBankDisplayName(qrConfig?.bankCode, qrConfig?.bankName)}</span>
                <div className="pos-fulfill-qr-sub">
                  ND: <strong className="pos-fulfill-dark">{transferContent}</strong>
                </div>
              </div>
            ) : (
              <div className="pos-fulfill-qr-meta">
                <div>
                  <strong className="pos-fulfill-dark">
                    {resolveBankDisplayName(qrConfig?.bankCode, qrConfig?.bankName)}
                  </strong>
                  {' · '}
                  <span className="pos-fulfill-mono pos-fulfill-semibold">
                    {qrConfig?.bankAccountNumber}
                  </span>
                  {' · '}
                  <span>{qrConfig?.bankAccountName}</span>
                </div>
                <div className="pos-fulfill-qr-sub">
                  Nội dung: <strong className="pos-fulfill-dark">{transferContent}</strong>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className="pos-modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !isSubmitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`pos-modal-dialog pos-fulfill-dialog ${qrAmount > 0 ? 'has-qr' : ''}`}
        data-testid="fulfill-preorder-modal"
      >
        {/* Header */}
        <div className="pos-fulfill-header">
          <div className="pos-fulfill-header-title-wrap">
            <h3 className="pos-fulfill-title">Bàn giao đơn</h3>
            <span className="pos-fulfill-code-badge">{preOrder.preOrderId}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
            className="pos-fulfill-close-btn"
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="pos-fulfill-body">
          {submitError && (
            <div role="alert" className="pos-fulfill-error-banner">
              <AlertTriangle size={15} className="pos-fulfill-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Thông tin khách & hẹn nhận */}
          <div className="pos-fulfill-customer-row">
            <div>
              <strong className="pos-fulfill-dark">{preOrder.customerName}</strong>
              {preOrder.customerPhone && (
                <span className="pos-fulfill-customer-phone">{preOrder.customerPhone}</span>
              )}
            </div>
            <div className="pos-fulfill-pickup">
              Hẹn: <strong className="pos-fulfill-slate-strong">{preOrder.pickupAppointment}</strong>
            </div>
          </div>

          {/* Bảng hàng hóa */}
          <div className="pos-fulfill-table-card">
            <table className="pos-fulfill-table">
              <thead>
                <tr>
                  <th className="pos-fulfill-th-left">Hàng hóa ({preOrder.items.length})</th>
                  <th className="pos-fulfill-th-right pos-fulfill-w-48">SL</th>
                  <th className="pos-fulfill-th-right pos-fulfill-w-96">Đơn giá</th>
                  <th className="pos-fulfill-th-right pos-fulfill-w-105">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {preOrder.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="pos-fulfill-td-name">{item.productName}</td>
                    <td className="pos-fulfill-td-qty">{item.quantity}</td>
                    <td className="pos-fulfill-td-price">{fmtNum(item.unitPrice)}</td>
                    <td className="pos-fulfill-td-total">{fmtNum(item.quantity * item.unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tóm tắt tiền */}
          <div className="pos-fulfill-summary">
            <div className="pos-fulfill-summary-row">
              <span>Tổng tiền</span>
              <span className="pos-fulfill-semibold pos-fulfill-dark">
                {fmtVnd(preOrder.totalOrderAmount)}
              </span>
            </div>
            <div className="pos-fulfill-summary-row">
              <span>Đã cọc</span>
              <span className="pos-fulfill-semibold pos-fulfill-teal">
                -{fmtVnd(preOrder.depositAmount)}
              </span>
            </div>
            <div className="pos-fulfill-summary-final">
              <span className="pos-fulfill-bold pos-fulfill-dark">Còn phải thu</span>
              <span className="pos-fulfill-remaining-val">{fmtVnd(remaining)}</span>
            </div>
          </div>

          {/* Phương thức thu nốt */}
          {remaining > 0 && (
            <div className="pos-fulfill-payment-section">
              <div className="pos-fulfill-method-grid">
                {methodOptions.map(({ key, label, icon: Icon }) => {
                  const active = paymentMethod === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`fulfill-method-${key.toLowerCase()}`}
                      onClick={() => handleSelectMethod(key)}
                      className={`pos-fulfill-method-btn ${active ? 'is-active' : ''}`}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 1. Tiền mặt */}
              {paymentMethod === 'CASH' && (
                <div className="pos-fulfill-panel-box">
                  <div className="pos-fulfill-cash-row">
                    <span className="pos-fulfill-cash-label">Khách đưa</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Khách đưa"
                      value={cashTendered > 0 ? fmtNum(cashTendered) : ''}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^\d]/g, '');
                        setCashTendered(digits ? Number(digits) : 0);
                      }}
                      className={`pos-fulfill-cash-input ${!isCashSufficient ? 'is-invalid' : ''}`}
                    />
                  </div>
                  <div className="pos-fulfill-change-row">
                    <span className="pos-fulfill-change-label">
                      Tiền thừa:{' '}
                      <strong className={changeAmount > 0 ? 'pos-fulfill-teal' : 'pos-fulfill-slate-strong'}>
                        {fmtVnd(changeAmount)}
                      </strong>
                    </span>
                    <div className="pos-fulfill-quick-cash">
                      {quickCashOptions.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setCashTendered(val)}
                          className={`pos-fulfill-quick-btn ${cashTendered === val ? 'is-active' : ''}`}
                        >
                          {fmtNum(val)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Chuyển khoản */}
              {paymentMethod === 'VIETQR' && renderQrPreview(false)}

              {/* 3. Kết hợp */}
              {paymentMethod === 'MIXED' && (
                <div data-testid="fulfill-split-box" className="pos-fulfill-panel-box is-split">
                  <div className="pos-fulfill-split-grid">
                    <div>
                      <label className="pos-fulfill-field-label">Tiền mặt</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Tiền mặt"
                        value={splitCash > 0 ? fmtNum(splitCash) : ''}
                        placeholder="0"
                        onChange={(e) => handleSplitCashChange(e.target.value.replace(/[^\d]/g, ''))}
                        className="pos-fulfill-split-input"
                      />
                    </div>

                    <div>
                      <label className="pos-fulfill-field-label">Chuyển khoản</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Chuyển khoản"
                        value={splitBank > 0 ? fmtNum(splitBank) : ''}
                        placeholder="0"
                        onChange={(e) => handleSplitBankChange(e.target.value.replace(/[^\d]/g, ''))}
                        className="pos-fulfill-split-input"
                      />
                    </div>
                  </div>

                  {splitBank > 0 && renderQrPreview(true)}
                </div>
              )}
            </div>
          )}

          {/* Ghi chú */}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú bàn giao (tùy chọn)..."
            className="pos-fulfill-note-input"
          />
        </div>

        {/* Footer */}
        <div className="pos-fulfill-footer">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="pos-fulfill-btn-cancel"
          >
            Bỏ qua
          </button>
          <button
            type="button"
            data-testid="btn-confirm-fulfill-preorder"
            onClick={handleSubmit}
            disabled={isDisabled}
            className="pos-fulfill-btn-confirm"
          >
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận bàn giao'}
          </button>
        </div>
      </div>
    </div>
  );
};
