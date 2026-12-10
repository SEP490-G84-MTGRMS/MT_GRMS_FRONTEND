import { useState, useEffect, useMemo } from 'react';
import type { FC, FormEvent } from 'react';
import { X, QrCode, Banknote, AlertTriangle } from 'lucide-react';
import type { CollectDebtInput, CustomerDto } from '../types/customer.types';
import type { CashAccount } from '../../cashbook/types/cashbook.types';
import { VietQrDisplayCard } from './VietQrDisplayCard';
import { cashbookService } from '../../cashbook/services/cashbookService';
import { MoneyInput } from '../../../components/common/MoneyInput';
import { SelectDropdown, type SelectDropdownOption } from '../../../components/common/SelectDropdown/SelectDropdown';
import { formatMoney } from '../../../utils/formatters';
import { buildVietQrUrl, normalizeVietQrContent, resolveBankDisplayName } from '../../../utils/vietQrHelper';
import {
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';

/** Normalize an optional branch id, treating ALL or blank as unscoped. */
function normalizeBranchScopeId(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === 'ALL') return undefined;
  return trimmed;
}

/** Pick the default receiving account, prioritizing the active branch before fallback accounts. */
function pickDefaultReceiptAccount(
  accounts: CashAccount[],
  activeBranchId?: string
): CashAccount | null {
  if (accounts.length === 0) return null;
  if (activeBranchId) {
    const inBranch = accounts.filter((acc) => acc.branchId === activeBranchId);
    const branchDefault = inBranch.find((acc) => acc.isDefault) || inBranch[0];
    if (branchDefault) return branchDefault;
  }
  return accounts.find((acc) => acc.isDefault) || accounts[0];
}

interface DebtCollectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: CustomerDto | null;
  onConfirm: (data: CollectDebtInput) => Promise<void>;
  isSubmitting: boolean;
}

export const DebtCollectionModal: FC<DebtCollectionModalProps> = ({
  isOpen,
  onClose,
  customer,
  onConfirm,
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

  const storeActiveBranch = useActiveBranchStore((state) => state.activeBranch);
  const activeBranchId = normalizeBranchScopeId(
    storeActiveBranch?.id ?? readSessionActiveBranch()?.id
  );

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
    setSelectedAccountId('');
    cashbookService.getCashAccounts(activeBranchId).then((accs) => {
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
  }, [isOpen, activeBranchId]);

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
        const defaultAcc = pickDefaultReceiptAccount(filteredAccounts, activeBranchId);
        setSelectedAccountId(defaultAcc?.id || '');
      }
    } else {
      setSelectedAccountId('');
    }
  }, [method, filteredAccounts, selectedAccountId, activeBranchId]);

  const selectedAccount = filteredAccounts.find((a) => a.id === selectedAccountId);

  const accountLabel =
    method === 'Cash' ? 'Két sắt chi nhánh nhận tiền:' : 'Tài khoản ngân hàng nhận tiền:';

  const accountOptions: SelectDropdownOption[] = useMemo(() => {
    if (isLoadingAccounts) {
      return [{ value: '', label: 'Đang tải danh sách tài khoản...' }];
    }
    if (filteredAccounts.length === 0) {
      return [
        {
          value: '',
          label:
            method === 'Cash'
              ? '-- Không có két sắt chi nhánh khả dụng --'
              : '-- Không có tài khoản ngân hàng khả dụng --',
        },
      ];
    }
    return filteredAccounts.map((acc) => ({
      value: acc.id,
      label: `${acc.accountName}${acc.branchName ? ` — ${acc.branchName}` : ''}`,
    }));
  }, [isLoadingAccounts, filteredAccounts, method]);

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

  const qrPaymentContent = normalizeVietQrContent(`THU NO KH ${customer.fullName}`);
  const qrUrl = !isOverpaying ? buildVietQrUrl({
    bankCode: selectedAccount?.bankCode,
    accountNumber: selectedAccount?.accountNumber,
    accountHolderName: selectedAccount?.accountHolderName,
    amount,
    description: qrPaymentContent,
  }) : null;

  const canSubmit = !isSubmitting && amount > 0 && !isOverpaying && Boolean(selectedAccount) &&
    (method === 'Cash' || (Boolean(qrUrl) && bankPaymentConfirmed));

  const handleCollectFullDebt = () => {
    setAmount(Math.floor(currentDebt));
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

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 dcm-body-grid">
            {/* Left Column (5/12): Amount & Customer Info */}
            <div className="md:col-span-5 dcm-left-col">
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

              {/* Amount Input + Inline Full-Collect Button */}
              <div className="space-y-2">
                <label htmlFor="debt-collect-amount" className="block text-sm font-bold text-gray-900">
                  Thu bao nhiêu?
                </label>

                <div className="dcm-amount-row">
                  <div className="dcm-amount-input-wrap">
                    <MoneyInput
                      id="debt-collect-amount"
                      value={amount}
                      onChange={(val) => {
                        setAmount(val);
                        setErrorMsg('');
                      }}
                      placeholder="0"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCollectFullDebt}
                    className="dcm-quick-btn dcm-quick-btn--full"
                  >
                    Thu hết
                  </button>
                </div>
              </div>

              {isOverpaying && (
                <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  Số tiền thu không được vượt quá dư nợ {formatMoney(currentDebt)}.
                </p>
              )}

              {/* Note */}
              <div className="dcm-note-group">
                <label htmlFor="debt-collect-note" className="block text-xs font-semibold text-gray-700 mb-1">
                  Ghi chú phiếu thu:
                </label>
                <textarea
                  id="debt-collect-note"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú thêm..."
                  className="dcm-note-textarea"
                />
              </div>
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
                  {accountLabel}
                </label>
                <SelectDropdown
                  id="target-account-select"
                  ariaLabel={accountLabel}
                  value={selectedAccountId}
                  options={accountOptions}
                  onChange={setSelectedAccountId}
                  fullWidth
                  disabled={isLoadingAccounts || filteredAccounts.length === 0}
                />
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
              Hủy bỏ
            </button>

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
          </div>
        </form>
      </div>
    </div>
  );
};
