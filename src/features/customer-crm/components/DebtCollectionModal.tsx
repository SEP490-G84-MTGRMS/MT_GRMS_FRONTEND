import { useState, useEffect, useMemo, useRef } from 'react';
import type { FC, FormEvent } from 'react';
import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr';
import { X, QrCode, Banknote, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';
import type { CollectDebtInput, CustomerDto } from '../types/customer.types';
import type { CashAccount } from '../../cashbook/types/cashbook.types';
import { VietQrDisplayCard } from './VietQrDisplayCard';
import { cashbookService } from '../../cashbook/services/cashbookService';
import { MoneyInput } from '../../../components/common/MoneyInput';
import { formatMoney } from '../../../utils/formatters';
import { buildVietQrUrl, normalizeVietQrContent, resolveBankDisplayName } from '../../../utils/vietQrHelper';

/** Sự kiện SignalR khi SePay tự động gạch nợ khách hàng qua mẫu THUNO <CustomerCode>. */
export interface DebtSepaySettledEvent {
  customerId: string;
  customerCode?: string;
  customerName?: string;
  appliedAmount: number;
  overpaidAmount?: number;
  remainingDebt: number;
  referenceCode?: string;
  entryCode?: string;
}

interface DebtCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: CustomerDto | null;
  onConfirm: (data: CollectDebtInput) => Promise<void>;
  onSepaySettled?: (event: DebtSepaySettledEvent) => void;
  isSubmitting: boolean;
}

const resolveNotificationHubUrl = (): string => {
  const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    return `${apiBase.replace(/\/api\/?$/, '')}/hubs/notifications`;
  }
  return '/hubs/notifications';
};

export const DebtCollectionModal: FC<DebtCollectionModalProps> = ({
  isOpen,
  onClose,
  customer,
  onConfirm,
  onSepaySettled,
  isSubmitting,
}) => {
  const [amount, setAmount] = useState<number>(0);
  const [method, setMethod] = useState<'Cash' | 'VietQR'>('VietQR');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  const [transactionRef, setTransactionRef] = useState('');
  const [bankPaymentConfirmed, setBankPaymentConfirmed] = useState(false);
  const [accountLoadFailed, setAccountLoadFailed] = useState(false);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);

  const onSepaySettledRef = useRef(onSepaySettled);
  onSepaySettledRef.current = onSepaySettled;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    setAccountLoadFailed(false);
    setIsLoadingAccounts(true);
    cashbookService.getCashAccounts().then((accs) => {
      if (isMounted) {
        setAccounts(accs);
      }
    }).catch(() => {
      if (isMounted) setAccountLoadFailed(true);
    }).finally(() => {
      if (isMounted) setIsLoadingAccounts(false);
    });
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Luật 2 két (BR-CB-03): Thu nợ tiền mặt chỉ vào Két sắt (Safe, isSafeDeposit=true), cấm Két quầy (Till).
  const filteredAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        const type = String(a.accountType || '').toUpperCase();
        return method === 'Cash' ? type === 'CASH' && a.isSafeDeposit === true : type === 'BANK';
      }),
    [accounts, method]
  );

  useEffect(() => {
    if (filteredAccounts.length > 0) {
      const isSelectedValid = filteredAccounts.some((a) => a.id === selectedAccountId);
      if (!isSelectedValid) {
        const defaultAcc = filteredAccounts.find((a) => a.isDefault) || filteredAccounts[0];
        setSelectedAccountId(defaultAcc.id);
      }
    } else {
      setSelectedAccountId('');
    }
  }, [method, filteredAccounts, selectedAccountId]);

  const selectedAccount = filteredAccounts.find((a) => a.id === selectedAccountId);
  const isSepayAutoBank =
    method === 'VietQR' &&
    String(selectedAccount?.sepayConnectionStatus || '').toUpperCase() === 'CONNECTED';

  // Lắng nghe SignalR DebtPaymentReceived khi dùng tài khoản Bank đang bật SePay tự động
  useEffect(() => {
    if (!isOpen || !customer?.id || !isSepayAutoBank) return;
    if (typeof window === 'undefined' || import.meta.env.MODE === 'test') return;

    let disposed = false;
    const connection: HubConnection = new HubConnectionBuilder()
      .withUrl(resolveNotificationHubUrl(), { withCredentials: true })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('DebtPaymentReceived', (payload: DebtSepaySettledEvent) => {
      if (disposed || !payload || payload.customerId !== customer.id) return;
      onSepaySettledRef.current?.(payload);
    });

    connection.start().catch(() => {
      // Giữ QR hiển thị bình thường nếu mạng tạm gián đoạn; webhook vẫn tự động gạch nợ ở server
    });

    return () => {
      disposed = true;
      void connection.stop();
    };
  }, [isOpen, customer?.id, isSepayAutoBank]);

  useEffect(() => {
    if (customer) {
      setAmount(0);
      setMethod('VietQR');
      setNote(`Thu hồi công nợ khách hàng ${customer.fullName}`);
      setErrorMsg('');
      setTransactionRef('');
    }
  }, [customer, isOpen]);

  useEffect(() => {
    setBankPaymentConfirmed(false);
  }, [amount, method, selectedAccountId, customer?.id, isOpen]);

  if (!isOpen || !customer) return null;

  const currentDebt = customer.currentDebtAR || 0;
  const isOverpaying = amount > currentDebt;

  // Chuẩn hóa nội dung chuyển khoản: khi bật SePay tự động dùng "{Prefix} THUNO {CustomerCode}" để webhook tự gạch nợ
  const rawQrContent = isSepayAutoBank && customer.customerCode
    ? [selectedAccount?.tenantPrefix, 'THUNO', customer.customerCode].filter(Boolean).join(' ')
    : `THU NO KH ${customer.fullName}`;
  const qrPaymentContent = normalizeVietQrContent(rawQrContent);
  const qrUrl = !isOverpaying ? buildVietQrUrl({
    bankCode: selectedAccount?.bankCode,
    accountNumber: selectedAccount?.accountNumber,
    accountHolderName: selectedAccount?.accountHolderName,
    amount,
    description: qrPaymentContent,
  }) : null;

  const canSubmit = !isSubmitting && !isSepayAutoBank && amount > 0 && !isOverpaying && Boolean(selectedAccount) &&
    (method === 'Cash' || (Boolean(qrUrl) && bankPaymentConfirmed));

  const handleSetQuickAmount = (pct: number) => {
    const calculated = Math.round(currentDebt * pct);
    setAmount(calculated);
    setErrorMsg('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (amount <= 0) {
      setErrorMsg('Vui lòng nhập số tiền cần thu lớn hơn 0đ');
      return;
    }

    if (!canSubmit) return;

    setErrorMsg('');
    await onConfirm({
      customerId: customer.id,
      amount,
      method,
      targetAccountId: selectedAccountId,
      note,
      transactionRef: method === 'VietQR' ? transactionRef.trim() || undefined : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 font-finance overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={() => { if (!isSubmitting) onClose(); }}
    >
      <div
        className="bg-white rounded-[20px] max-w-4xl w-full shadow-2xl overflow-hidden border border-gray-200 my-auto flex flex-col"
        style={{ maxHeight: '92vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-emerald-50/70 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <QrCode size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-emerald-950">
                Thu nợ khách hàng
              </h3>
              <p className="text-xs text-emerald-800">
                Khách quét VietQR Napas 247 hoặc thu tiền mặt vào két sắt chi nhánh
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="dcm-close-btn"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body: 2 Columns (5/7) */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col" style={{ minHeight: 0, overflow: 'hidden' }}>
          <div className="p-6 space-y-6" style={{ minHeight: 0, flex: '1 1 auto', overflowY: 'auto' }}>
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
              <AlertTriangle size={18} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Left Column (5/12): Amount & Customer Info */}
            <div className="md:col-span-5 space-y-5">
              {/* Customer Info Card */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                <span className="text-xs text-gray-500 font-semibold block uppercase">
                  Khách hàng:
                </span>
                <span className="text-base font-bold text-gray-900 block">
                  {customer.fullName} · {customer.phoneNumber}
                </span>
                <div className="pt-2 border-t border-gray-200 mt-2 flex items-baseline justify-between">
                  <span className="text-xs text-gray-600">Đang nợ mình:</span>
                  <span className="text-xl font-extrabold text-red-600 tabular-nums">
                    {formatMoney(currentDebt)}
                  </span>
                </div>
              </div>

              {/* Amount Input */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-gray-900">
                  Thu bao nhiêu?
                </label>

                <MoneyInput
                  value={amount}
                  onChange={(val) => {
                    setAmount(val);
                    setErrorMsg('');
                  }}
                  placeholder="0"
                  className="w-full text-2xl h-14 font-extrabold text-teal-800"
                />

                {/* Quick Selection Chips */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleSetQuickAmount(0.5)}
                    className="dcm-quick-btn dcm-quick-btn--half"
                  >
                    Thu một nửa ({formatMoney(Math.round(currentDebt * 0.5))})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetQuickAmount(1)}
                    className="dcm-quick-btn dcm-quick-btn--full"
                  >
                    Thu hết ({formatMoney(currentDebt)})
                  </button>
                </div>
              </div>

              {isOverpaying && (
                <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  Số tiền thu không được vượt quá dư nợ {formatMoney(currentDebt)}.
                </p>
              )}

              {/* Note */}
              {!isSepayAutoBank && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Ghi chú phiếu thu:
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú thêm..."
                    className="w-full h-10 px-3 text-sm rounded-xl border border-gray-300 focus:border-teal-600 outline-none"
                  />
                </div>
              )}
            </div>

            {/* Right Column (7/12): Payment Method & VietQR Display */}
            <div className="md:col-span-7 bg-gray-50/70 p-5 rounded-2xl border border-gray-200 space-y-4">
              {/* Method Switcher */}
              <div className="dcm-method-group">
                <button
                  type="button"
                  onClick={() => setMethod('VietQR')}
                  className={`dcm-method-btn ${method === 'VietQR' ? 'dcm-method-btn--active' : ''}`}
                >
                  <QrCode size={18} />
                  <span>Chuyển khoản QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('Cash')}
                  className={`dcm-method-btn ${method === 'Cash' ? 'dcm-method-btn--active' : ''}`}
                >
                  <Banknote size={18} />
                  <span>Tiền mặt (Két sắt)</span>
                </button>
              </div>

              {/* Account Selection Dropdown */}
              <div className="space-y-1.5">
                <label
                  htmlFor="target-account-select"
                  className="block text-xs font-bold text-gray-700"
                >
                  {method === 'Cash' ? 'Két sắt chi nhánh nhận tiền:' : 'Tài khoản ngân hàng nhận tiền:'}
                </label>
                <select
                  id="target-account-select"
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  disabled={isLoadingAccounts}
                  className="w-full h-10 px-3 text-sm font-medium rounded-xl border border-gray-300 bg-white text-gray-800 focus:border-teal-600 focus:ring-1 focus:ring-teal-500 outline-none transition-colors"
                >
                  {isLoadingAccounts ? (
                    <option value="">Đang tải danh sách tài khoản...</option>
                  ) : filteredAccounts.length === 0 ? (
                    <option value="" disabled>
                      {method === 'Cash'
                        ? '-- Không có két sắt chi nhánh khả dụng --'
                        : '-- Không có tài khoản ngân hàng khả dụng --'}
                    </option>
                  ) : (
                    filteredAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.accountName}{acc.branchName ? ` — ${acc.branchName}` : ''}
                        {String(acc.sepayConnectionStatus || '').toUpperCase() === 'CONNECTED' ? ' (SePay tự động)' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* VietQR View */}
              {method === 'VietQR' ? (
                <div className="space-y-4 text-center">
                  {qrUrl && selectedAccount ? (
                    <VietQrDisplayCard
                      key={qrUrl}
                      config={{
                        bankId: selectedAccount.bankCode!,
                        bankName: resolveBankDisplayName(selectedAccount.bankCode, selectedAccount.bankName),
                        accountNo: selectedAccount.accountNumber!,
                        accountName: selectedAccount.accountHolderName!,
                        amount,
                        description: qrPaymentContent,
                        qrDataUrl: qrUrl,
                      }}
                    />
                  ) : (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-600" role="status">
                      {amount <= 0 ? 'Nhập số tiền cần thu để tạo mã QR.' : isOverpaying
                        ? 'Số tiền thu không được vượt quá dư nợ.'
                        : 'Tài khoản chưa đủ thông tin VietQR. Vui lòng cấu hình mã ngân hàng, số tài khoản và tên chủ tài khoản.'}
                    </div>
                  )}

                  {isSepayAutoBank ? (
                    <div
                      role="status"
                      className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-left text-xs text-emerald-900 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 font-bold text-emerald-800">
                        <ShieldCheck size={16} />
                        <span>Đối soát tự động SePay đang hoạt động</span>
                        {qrUrl && <Loader2 size={14} className="animate-spin ml-auto text-emerald-600" />}
                      </div>
                      <p className="m-0 leading-relaxed">
                        Khách quét mã QR trên và giữ nguyên nội dung chuyển khoản{' '}
                        <strong className="font-mono">{qrPaymentContent}</strong>. Hệ thống sẽ tự động gạch nợ và cập nhật Sổ quỹ ngay khi tiền vào tài khoản (không bấm ghi sổ thủ công để tránh trùng giao dịch).
                      </p>
                    </div>
                  ) : (
                    <>
                      <label className="flex items-center gap-2 rounded-xl bg-teal-50 p-3 text-left text-sm text-teal-900">
                        <input
                          type="checkbox"
                          checked={bankPaymentConfirmed}
                          disabled={!qrUrl || isSubmitting}
                          onChange={(event) => setBankPaymentConfirmed(event.target.checked)}
                        />
                        Tôi đã kiểm tra tiền vào tài khoản
                      </label>
                      <label className="flex w-full flex-col gap-2 text-left text-xs text-teal-900">
                        <span className="font-semibold">Mã giao dịch ngân hàng (không bắt buộc)</span>
                        <input
                          type="text"
                          maxLength={100}
                          value={transactionRef}
                          onChange={(event) => setTransactionRef(event.target.value)}
                          className="dcm-text-input font-mono"
                        />
                      </label>
                    </>
                  )}
                </div>
              ) : (
                /* Cash View */
                <div className="p-6 rounded-2xl bg-white border border-gray-200 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <Banknote size={30} />
                  </div>
                  <h4 className="text-base font-bold text-gray-900">
                    Thu tiền mặt vào két sắt chi nhánh
                  </h4>
                  <p className="text-xs text-gray-600 max-w-sm mx-auto">
                    Tiền mặt sau khi thu sẽ tự động ghi tăng vào{' '}
                    <strong>{selectedAccount ? selectedAccount.accountName : 'Két sắt chi nhánh'}</strong>{' '}
                    và sinh phiếu thu trong Sổ quỹ (tách biệt với Két quầy ca nhân viên).
                  </p>
                </div>
              )}
            </div>
          </div>

          {accountLoadFailed && <p role="alert" className="mt-3 text-sm text-red-700">Không thể tải tài khoản nhận tiền. Mở lại biểu mẫu để thử lại.</p>}
          </div>
          {/* Footer luôn nằm ngoài vùng cuộn của nội dung. */}
          <div className="flex shrink-0 items-center justify-between gap-3 px-6 py-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="dcm-cancel-btn"
            >
              {isSepayAutoBank ? 'Đóng' : 'Hủy bỏ'}
            </button>

            {isSepayAutoBank ? (
              <span className="text-xs font-semibold text-emerald-700">
                Đang chờ SePay tự động xác nhận...
              </span>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit}
                className="btn-collect-debt text-lg min-w-[200px] shadow-lg"
                id="btn-confirm-collect-debt"
              >
                {isSubmitting ? (
                  <span>Đang xử lý...</span>
                ) : (
                  <span>Thu {amount > 0 ? formatMoney(amount) : ''}</span>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
