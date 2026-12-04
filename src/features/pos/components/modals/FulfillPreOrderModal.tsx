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
import { httpClient } from '../../../../api/httpClient';
import { buildVietQrUrl, resolveBankDisplayName } from '../../../../utils/vietQrHelper';

export type FulfillPaymentMethod = 'CASH' | 'VIETQR' | 'MIXED';

export interface FulfillPaymentSplit {
  method: 'CASH' | 'BANK';
  amount: number;
}

interface Props {
  isOpen: boolean;
  preOrder: PreOrderDTO | null;
  onClose: () => void;
  onConfirmFulfill: (
    preOrderId: string,
    data: {
      paymentMethod: FulfillPaymentMethod;
      amountPaid: number;
      debtAmount?: number;
      paymentSplits?: FulfillPaymentSplit[];
      cashTendered?: number;
      changeAmount?: number;
      note?: string;
    }
  ) => Promise<void>;
}

interface PublicQrConfig {
  paymentAccountId?: string;
  bankCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  tenantPrefix?: string;
  isActive?: boolean;
  isSepayEnabled?: boolean;
  verificationMode?: 'SEPAY_AUTO' | 'MANUAL';
}

const fmtNum = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));
const fmtVnd = (n: number) => `${fmtNum(n)} đ`;

export const FulfillPreOrderModal: FC<Props> = ({
  isOpen,
  preOrder,
  onClose,
  onConfirmFulfill,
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

    httpClient
      .get<PublicQrConfig>('/payments/public-qr-config', {
        params: { tenantId: currentTenantId, branchId: resolvedBranchId },
      })
      .then((res) => {
        if (cancelled) return;
        const data = res.data;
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
      .catch((error) => {
        if (cancelled) return;
        setQrConfigError(
          error?.response?.data?.message || 'Chưa cấu hình tài khoản ngân hàng nhận VietQR.'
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
      await onConfirmFulfill(preOrder.preOrderId, {
        paymentMethod,
        amountPaid: remaining,
        debtAmount: 0,
        paymentSplits,
        cashTendered: paymentMethod === 'CASH' ? cashTendered : undefined,
        changeAmount,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (e: any) {
      setSubmitError(e?.response?.data?.message || e?.message || 'Không thể bàn giao đơn.');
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

  return (
    <div
      className="pos-modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !isSubmitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="pos-modal-dialog"
        data-testid="fulfill-preorder-modal"
        style={{
          maxWidth: qrAmount > 0 ? 600 : 540,
          width: '94%',
          borderRadius: 10,
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          transition: 'max-width 0.15s ease',
        }}
      >
        {/* Header phẳng gọn */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              Bàn giao đơn
            </h3>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: 12,
                fontWeight: 600,
                color: '#0d7c66',
                backgroundColor: '#f0fdfa',
                border: '1px solid #ccfbf1',
                padding: '2px 7px',
                borderRadius: 5,
              }}
            >
              {preOrder.preOrderId}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              border: 'none',
              background: 'transparent',
              color: '#64748b',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div
          style={{
            maxHeight: '78vh',
            overflowY: 'auto',
            padding: '14px 20px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            backgroundColor: '#ffffff',
          }}
        >
          {submitError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 12px',
                borderRadius: 6,
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: 12.5,
                fontWeight: 500,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Thông tin khách & hẹn nhận */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              fontSize: 13,
              color: '#475569',
            }}
          >
            <div>
              <strong style={{ color: '#0f172a' }}>{preOrder.customerName}</strong>
              {preOrder.customerPhone && (
                <span style={{ fontFamily: 'var(--font-mono, monospace)', marginLeft: 8, color: '#64748b', fontSize: 12.5 }}>
                  {preOrder.customerPhone}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
              Hẹn: <strong style={{ color: '#334155' }}>{preOrder.pickupAppointment}</strong>
            </div>
          </div>

          {/* Bảng hàng hóa */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 7, overflow: 'hidden' }}>
            <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                  <th style={{ padding: '7px 10px', textAlign: 'left', fontWeight: 600 }}>Hàng hóa ({preOrder.items.length})</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right', width: 48, fontWeight: 600 }}>SL</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right', width: 96, fontWeight: 600 }}>Đơn giá</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right', width: 105, fontWeight: 600 }}>Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {preOrder.items.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: idx === preOrder.items.length - 1 ? 'none' : '1px solid #f1f5f9' }}>
                    <td style={{ padding: '7px 10px', color: '#0f172a', fontWeight: 500 }}>{item.productName}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#334155' }}>{item.quantity}</td>
                    <td style={{ padding: '7px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#475569' }}>{fmtNum(item.unitPrice)}</td>
                    <td style={{ padding: '7px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: '#0f172a' }}>
                      {fmtNum(item.quantity * item.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tóm tắt tiền phẳng */}
          <div
            style={{
              padding: '10px 14px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 7,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 13,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
              <span>Tổng tiền</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>{fmtVnd(preOrder.totalOrderAmount)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
              <span>Đã cọc</span>
              <span style={{ fontWeight: 600, color: '#0d7c66' }}>-{fmtVnd(preOrder.depositAmount)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                borderTop: '1px solid #e2e8f0',
                paddingTop: 8,
                marginTop: 2,
              }}
            >
              <span style={{ fontWeight: 700, color: '#0f172a' }}>Còn phải thu</span>
              <span style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>{fmtVnd(remaining)}</span>
            </div>
          </div>

          {/* Phương thức thu nốt: Tiền mặt | Chuyển khoản | Kết hợp (không ghi nợ) */}
          {remaining > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 8,
                }}
              >
                {methodOptions.map(({ key, label, icon: Icon }) => {
                  const active = paymentMethod === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`fulfill-method-${key.toLowerCase()}`}
                      onClick={() => handleSelectMethod(key)}
                      style={{
                        height: 38,
                        padding: '0 10px',
                        borderRadius: 7,
                        border: active ? '1.5px solid #0d7c66' : '1px solid #cbd5e1',
                        backgroundColor: active ? '#f0fdfa' : '#ffffff',
                        color: active ? '#0d7c66' : '#475569',
                        fontSize: 13,
                        fontWeight: active ? 700 : 500,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 1. Tiền mặt */}
              {paymentMethod === 'CASH' && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 7,
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>Khách đưa</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Khách đưa"
                      value={cashTendered > 0 ? fmtNum(cashTendered) : ''}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^\d]/g, '');
                        setCashTendered(digits ? Number(digits) : 0);
                      }}
                      style={{
                        width: 155,
                        height: 34,
                        padding: '0 10px',
                        textAlign: 'right',
                        borderRadius: 6,
                        border: isCashSufficient ? '1px solid #cbd5e1' : '1.5px solid #dc2626',
                        fontWeight: 700,
                        fontSize: 14,
                        fontVariantNumeric: 'tabular-nums',
                        color: isCashSufficient ? '#0f172a' : '#dc2626',
                        outline: 'none',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12.5, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                      Tiền thừa:{' '}
                      <strong style={{ color: changeAmount > 0 ? '#0d7c66' : '#334155' }}>
                        {fmtVnd(changeAmount)}
                      </strong>
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {quickCashOptions.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setCashTendered(val)}
                          style={{
                            padding: '3px 8px',
                            fontSize: 11.5,
                            fontWeight: 500,
                            borderRadius: 5,
                            border: '1px solid #cbd5e1',
                            backgroundColor: cashTendered === val ? '#f0fdfa' : '#ffffff',
                            color: cashTendered === val ? '#0d7c66' : '#475569',
                            cursor: 'pointer',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {fmtNum(val)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Chuyển khoản — QR lớn rõ dễ quét (240x240) */}
              {paymentMethod === 'VIETQR' && (
                <div
                  style={{
                    padding: '16px 14px',
                    borderRadius: 7,
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                    textAlign: 'center',
                  }}
                >
                  {isQrConfigLoading ? (
                    <div style={{ padding: '24px 0', color: '#64748b', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>Đang tải mã QR...</span>
                    </div>
                  ) : qrConfigError || !qrUrl ? (
                    <div role="alert" style={{ fontSize: 12.5, color: '#b91c1c' }}>
                      {qrConfigError || 'Chưa cấu hình tài khoản ngân hàng nhận VietQR.'}
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          width: 240,
                          height: 240,
                          padding: 8,
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={qrUrl}
                          alt="VietQR"
                          data-testid="fulfill-vietqr-img"
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>
                        <div>
                          <strong style={{ color: '#0f172a' }}>
                            {resolveBankDisplayName(qrConfig?.bankCode, qrConfig?.bankName)}
                          </strong>
                          {' · '}
                          <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 600 }}>
                            {qrConfig?.bankAccountNumber}
                          </span>
                          {' · '}
                          <span>{qrConfig?.bankAccountName}</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          Nội dung: <strong style={{ color: '#0f172a' }}>{transferContent}</strong>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 3. Kết hợp: chỉ Tiền mặt + Chuyển khoản (tự động cân số tiền + QR lớn 200x200) */}
              {paymentMethod === 'MIXED' && (
                <div
                  data-testid="fulfill-split-box"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 7,
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                        Tiền mặt
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Tiền mặt"
                        value={splitCash > 0 ? fmtNum(splitCash) : ''}
                        placeholder="0"
                        onChange={(e) => handleSplitCashChange(e.target.value.replace(/[^\d]/g, ''))}
                        style={{
                          width: '100%',
                          height: 34,
                          padding: '0 10px',
                          textAlign: 'right',
                          borderRadius: 6,
                          border: '1px solid #cbd5e1',
                          fontWeight: 600,
                          fontSize: 13.5,
                          fontVariantNumeric: 'tabular-nums',
                          color: '#0f172a',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                        Chuyển khoản
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Chuyển khoản"
                        value={splitBank > 0 ? fmtNum(splitBank) : ''}
                        placeholder="0"
                        onChange={(e) => handleSplitBankChange(e.target.value.replace(/[^\d]/g, ''))}
                        style={{
                          width: '100%',
                          height: 34,
                          padding: '0 10px',
                          textAlign: 'right',
                          borderRadius: 6,
                          border: '1px solid #cbd5e1',
                          fontWeight: 600,
                          fontSize: 13.5,
                          fontVariantNumeric: 'tabular-nums',
                          color: '#0f172a',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  {splitBank > 0 && (
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 6,
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                        textAlign: 'center',
                      }}
                    >
                      {isQrConfigLoading ? (
                        <div style={{ padding: '16px 0', color: '#64748b', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <RefreshCw size={14} className="animate-spin" />
                          <span>Đang tải mã QR...</span>
                        </div>
                      ) : qrConfigError || !qrUrl ? (
                        <div role="alert" style={{ fontSize: 12, color: '#b91c1c' }}>
                          {qrConfigError || 'Chưa cấu hình tài khoản ngân hàng nhận VietQR.'}
                        </div>
                      ) : (
                        <>
                          <div
                            style={{
                              width: 200,
                              height: 200,
                              padding: 6,
                              backgroundColor: '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: 8,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <img
                              src={qrUrl}
                              alt="VietQR"
                              data-testid="fulfill-split-vietqr-img"
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          </div>
                          <div style={{ fontSize: 12, color: '#475569' }}>
                            <strong style={{ color: '#0f172a' }}>Chuyển khoản {fmtVnd(splitBank)}</strong>
                            {' · '}
                            <span style={{ fontFamily: 'var(--font-mono, monospace)' }}>
                              {qrConfig?.bankAccountNumber}
                            </span>
                            {' · '}
                            <span>{resolveBankDisplayName(qrConfig?.bankCode, qrConfig?.bankName)}</span>
                            <div style={{ marginTop: 2, color: '#64748b' }}>
                              ND: <strong style={{ color: '#0f172a' }}>{transferContent}</strong>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Ghi chú ngắn */}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú bàn giao (tùy chọn)..."
            style={{
              width: '100%',
              height: 36,
              padding: '0 10px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              color: '#0f172a',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            style={{
              height: 36,
              padding: '0 14px',
              borderRadius: 7,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Bỏ qua
          </button>
          <button
            type="button"
            data-testid="btn-confirm-fulfill-preorder"
            onClick={handleSubmit}
            disabled={isDisabled}
            style={{
              height: 36,
              padding: '0 16px',
              borderRadius: 7,
              border: '1px solid #0d7c66',
              backgroundColor: '#0d7c66',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 600,
              cursor: isDisabled ? 'not-allowed' : 'pointer',
              opacity: isDisabled ? 0.55 : 1,
            }}
          >
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận bàn giao'}
          </button>
        </div>
      </div>
    </div>
  );
};
