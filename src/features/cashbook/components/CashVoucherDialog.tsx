import { useState, useMemo, useEffect } from 'react';
import type { FC, FormEvent } from 'react';
import { X, AlertTriangle, Save } from 'lucide-react';
import type {
  CashAccount,
  CounterpartyType,
  CreatePaymentDTO,
  CreateReceiptDTO,
  LedgerTransaction,
} from '../types/cashbook.types';
import {
  COUNTERPARTY_TYPE_OPTIONS,
  DEFAULT_PAYMENT_KINDS,
  DEFAULT_RECEIPT_KINDS,
  type VoucherKindOption,
} from './voucherKinds';
import { VoucherKindPicker } from './VoucherKindPicker';
import { CashbookFilterSelect } from './CashbookFilterSelect';
import { useCashbookSubmissionKey } from '../hooks/useCashbookSubmissionKey';
import { extractCashbookErrorMessage } from '../utils/cashbookFormatters';
import './receipt-voucher.css';

interface CashVoucherDialogProps {
  isOpen: boolean;
  mode: 'RECEIPT' | 'PAYMENT';
  accounts: CashAccount[];
  fundFilter?: 'CASH' | 'BANK';
  defaultAccountId?: string;
  initialCategoryCode?: string;
  onClose: () => void;
  onCreateReceipt: (dto: CreateReceiptDTO, idempotencyKey: string) => Promise<LedgerTransaction>;
  onCreatePayment: (dto: CreatePaymentDTO, idempotencyKey: string) => Promise<LedgerTransaction>;
}

const CASH_TAX_DEDUCTIBLE_THRESHOLD = 5_000_000;

function formatLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function isOwnerEligibleAccount(account: CashAccount): boolean {
  // Rule 2 két: Két quầy (CASH && !isSafeDeposit) chỉ dùng trong ca nhân viên; Chủ chỉ chọn Két sắt hoặc Ngân hàng
  return account.accountType === 'BANK' || Boolean(account.isSafeDeposit);
}

/**
 * Hộp thoại lập Phiếu thu / Phiếu chi kiểu KiotViet:
 * - Tự động loại bỏ Két quầy (Till), chỉ hiển thị Két sắt (Safe) và Ngân hàng (Bank).
 * - Chi phí dịch vụ cố định ghi thẳng vào Sổ quỹ kèm checkbox "Tính vào chi phí được trừ khi tính thuế".
 * - Cảnh báo mềm theo NĐ 68/2026 nếu chi tiền mặt từ 5.000.000 đ trở lên có tính vào chi phí được trừ.
 */
export const CashVoucherDialog: FC<CashVoucherDialogProps> = ({
  isOpen,
  mode,
  accounts,
  fundFilter,
  defaultAccountId,
  initialCategoryCode,
  onClose,
  onCreateReceipt,
  onCreatePayment,
}) => {
  const isPayment = mode === 'PAYMENT';
  const eligibleAccounts = useMemo(
    () =>
      accounts.filter((acc) => acc.isActive && isOwnerEligibleAccount(acc)),
    [accounts]
  );

  const activeKinds = isPayment ? DEFAULT_PAYMENT_KINDS : DEFAULT_RECEIPT_KINDS;
  const defaultKind = useMemo(() => {
    if (initialCategoryCode) {
      const matched = activeKinds.find((k) => k.code === initialCategoryCode);
      if (matched) return matched;
    }
    return activeKinds[0];
  }, [activeKinds, initialCategoryCode]);

  const [accountId, setAccountId] = useState('');
  const [categoryCode, setCategoryCode] = useState(defaultKind.code);
  const [categoryLabel, setCategoryLabel] = useState(defaultKind.label);
  const [entryCode, setEntryCode] = useState('');
  const [occurredAtLocal, setOccurredAtLocal] = useState(formatLocalDateTimeInput());
  const [counterpartyType, setCounterpartyType] = useState<CounterpartyType>(
    isPayment ? 'SUPPLIER' : 'CUSTOMER'
  );
  const [counterpartyName, setCounterpartyName] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [taxIncluded, setTaxIncluded] = useState(defaultKind.defaultTaxIncluded);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const getSubmissionKey = useCashbookSubmissionKey(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const preferredAccount =
      eligibleAccounts.find((a) => a.id === defaultAccountId) ||
      (fundFilter === 'BANK'
        ? eligibleAccounts.find((a) => a.accountType === 'BANK')
        : fundFilter === 'CASH'
        ? eligibleAccounts.find((a) => a.accountType === 'CASH' && Boolean(a.isSafeDeposit))
        : undefined) ||
      eligibleAccounts[0];
    setAccountId(preferredAccount?.id || '');
    setCategoryCode(defaultKind.code);
    setCategoryLabel(defaultKind.label);
    setTaxIncluded(defaultKind.defaultTaxIncluded);
    setEntryCode('');
    setOccurredAtLocal(formatLocalDateTimeInput());
    setCounterpartyType(isPayment ? 'SUPPLIER' : 'CUSTOMER');
    setCounterpartyName('');
    setReferenceCode('');
    setAmountInput('');
    setDescription('');
    setErrorMsg('');
  }, [isOpen, isPayment, eligibleAccounts, defaultAccountId, defaultKind]);

  if (!isOpen) return null;

  const selectedAccount = eligibleAccounts.find((a) => a.id === accountId);
  const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;
  const isCashAccount = selectedAccount?.accountType === 'CASH';

  const showInsufficientBalanceWarning =
    isPayment &&
    selectedAccount !== undefined &&
    parsedAmount > 0 &&
    parsedAmount > selectedAccount.currentBalance;

  // Cảnh báo mềm NĐ 68/2026: chi tiền mặt >= 5 triệu được trừ thuế nên có chứng từ thanh toán không dùng tiền mặt
  const showCashThresholdWarning =
    isPayment &&
    isCashAccount &&
    taxIncluded &&
    parsedAmount >= CASH_TAX_DEDUCTIBLE_THRESHOLD;

  const isTaxPayment = isPayment && categoryCode === 'TAX_PAYMENT';
  const requiresReferenceCode =
    isTaxPayment || (isPayment && categoryCode === 'OTHER_PAYMENT' && taxIncluded);

  const isTaxToggleLocked =
    categoryCode === 'OWNER_DRAW' ||
    categoryCode === 'OWNER_DEPOSIT' ||
    categoryCode === 'INTERNAL_REIMBURSEMENT' ||
    categoryCode === 'OFF_POS_SALE' ||
    categoryCode === 'BANK_INTEREST' ||
    categoryCode === 'TAX_PAYMENT';

  const handleKindChange = (option: VoucherKindOption) => {
    setCategoryCode(option.code);
    setCategoryLabel(option.label);
    setTaxIncluded(option.defaultTaxIncluded);
    if (option.code === 'TAX_PAYMENT') {
      setCounterpartyType('TAX_AUTHORITY');
    } else if (categoryCode === 'TAX_PAYMENT' || counterpartyType === 'TAX_AUTHORITY') {
      setCounterpartyType(isPayment ? 'SUPPLIER' : 'CUSTOMER');
    }
  };

  const submitVoucher = async () => {
    setErrorMsg('');
    if (!accountId) {
      setErrorMsg('Vui lòng chọn Két sắt hoặc Tài khoản ngân hàng.');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorMsg('Số tiền phải lớn hơn 0.');
      return;
    }
    if (requiresReferenceCode && !referenceCode.trim()) {
      setErrorMsg(
        isTaxPayment
          ? 'Phiếu chi nộp thuế bắt buộc nhập số chứng từ tham chiếu.'
          : 'Khoản chi khác có tính thuế bắt buộc nhập số hóa đơn hoặc chứng từ tham chiếu.'
      );
      return;
    }

    const parsedOccurred = occurredAtLocal ? new Date(occurredAtLocal) : new Date();
    if (parsedOccurred.getTime() > Date.now() + 5 * 60_000) {
      setErrorMsg('Thời gian giao dịch không được ở tương lai.');
      return;
    }

    const occurredIso = parsedOccurred.toISOString();
    const isTaxApplicable = isTaxPayment ? false : taxIncluded;
    const trimmedPartyName = counterpartyName.trim() || undefined;
    const trimmedDesc = description.trim() || categoryLabel;

    setSubmitting(true);
    try {
      const dto = {
        accountId,
        amount: parsedAmount,
        category: categoryLabel,
        categoryCode,
        isTaxApplicable,
        entryCode: entryCode.trim() || undefined,
        occurredAtUtc: occurredIso,
        counterpartyType,
        counterpartyName: trimmedPartyName,
        description: trimmedDesc,
        referenceCode: referenceCode.trim() || undefined,
      };
      if (isPayment) {
        await onCreatePayment(dto as CreatePaymentDTO, getSubmissionKey(dto));
      } else {
        await onCreateReceipt(dto as CreateReceiptDTO, getSubmissionKey(dto));
      }

      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể lưu chứng từ sổ quỹ.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitVoucher();
  };

  return (
    <div className="kv-modal-backdrop" role="dialog" aria-modal="true">
      <div className="kv-modal-dialog">
        <div className="kv-modal-header">
          <h2 className="kv-modal-title">
            {isPayment ? 'Lập phiếu chi' : 'Lập phiếu thu'}
          </h2>
          <button
            type="button"
            className="kv-modal-close"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="kv-modal-body">
            {errorMsg && (
              <div className="kv-alert kv-alert--error" role="alert">
                {errorMsg}
              </div>
            )}

            <div className="kv-form-grid">
              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-voucher-account">
                  <span>
                    Quỹ / Tài khoản <span className="kv-required">*</span>
                  </span>
                </label>
                <CashbookFilterSelect
                  id="kv-voucher-account"
                  ariaLabel="Quỹ / Tài khoản"
                  fullWidth
                  value={accountId}
                  options={eligibleAccounts.map((acc) => ({
                    value: acc.id,
                    label: acc.accountName,
                  }))}
                  onChange={setAccountId}
                />
                {selectedAccount && (
                  <div className="kv-account-balance">
                    Số dư hiện tại:{' '}
                    <strong className="kv-account-balance-value">
                      {selectedAccount.currentBalance.toLocaleString('vi-VN')} đ
                    </strong>
                  </div>
                )}
              </div>

              <div className="kv-field">
                <label className="kv-label">
                  <span>
                    {isPayment ? 'Loại chi' : 'Loại thu'} <span className="kv-required">*</span>
                  </span>
                </label>
                <VoucherKindPicker
                  options={activeKinds}
                  selectedCode={categoryCode}
                  onChange={handleKindChange}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-entry-code">
                  Mã phiếu
                </label>
                <input
                  id="kv-entry-code"
                  type="text"
                  maxLength={50}
                  className="kv-input"
                  placeholder="Tự động"
                  value={entryCode}
                  onChange={(e) => setEntryCode(e.target.value)}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-occurred-at">
                  Thời gian
                </label>
                <input
                  id="kv-occurred-at"
                  type="datetime-local"
                  className="kv-input"
                  max={formatLocalDateTimeInput()}
                  value={occurredAtLocal}
                  onChange={(e) => setOccurredAtLocal(e.target.value)}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-party-type">
                  Nhóm đối tượng
                </label>
                <CashbookFilterSelect
                  id="kv-party-type"
                  ariaLabel="Nhóm đối tượng"
                  fullWidth
                  value={counterpartyType}
                  options={COUNTERPARTY_TYPE_OPTIONS}
                  onChange={(val) => setCounterpartyType(val as CounterpartyType)}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-party-name">
                  {isPayment ? 'Tên người nhận' : 'Tên người nộp'}
                </label>
                <input
                  id="kv-party-name"
                  type="text"
                  maxLength={200}
                  className="kv-input"
                  placeholder={isPayment ? 'VD: EVN, Chủ nhà, NCC...' : 'VD: Khách lẻ, Chủ cửa hàng...'}
                  value={counterpartyName}
                  onChange={(e) => setCounterpartyName(e.target.value)}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-amount">
                  <span>
                    Giá trị (VNĐ) <span className="kv-required">*</span>
                  </span>
                </label>
                <input
                  id="kv-amount"
                  type="text"
                  inputMode="numeric"
                  className="kv-input kv-input--amount"
                  placeholder="0"
                  value={amountInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '');
                    setAmountInput(digits ? Number(digits).toLocaleString('en-US') : '');
                  }}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-reference-code">
                  <span>
                    Số hóa đơn / Chứng từ tham chiếu
                    {requiresReferenceCode && <span className="kv-required"> *</span>}
                  </span>
                </label>
                <input
                  id="kv-reference-code"
                  type="text"
                  maxLength={100}
                  className="kv-input"
                  placeholder={
                    isTaxPayment
                      ? 'Bắt buộc nhập mã giấy nộp tiền / chứng từ thuế'
                      : requiresReferenceCode
                      ? 'Bắt buộc nhập số hóa đơn / chứng từ tham chiếu'
                      : 'Không bắt buộc (trừ chi khác được trừ thuế)'
                  }
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                />
              </div>

              <div className="kv-field kv-field--full">
                <label className="kv-label" htmlFor="kv-description">
                  Ghi chú / Nội dung
                </label>
                <textarea
                  id="kv-description"
                  rows={2}
                  maxLength={500}
                  className="kv-textarea"
                  placeholder="Nhập nội dung giao dịch..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <label className="kv-checkbox-row">
              <input
                type="checkbox"
                checked={taxIncluded}
                disabled={isTaxToggleLocked}
                onChange={(e) => setTaxIncluded(e.target.checked)}
              />
              <span>
                {isPayment
                  ? 'Tính vào chi phí được trừ khi tính thuế'
                  : 'Tính vào doanh thu chịu thuế HKD'}
              </span>
            </label>

            {showInsufficientBalanceWarning && selectedAccount && (
              <div className="kv-alert kv-alert--warning" role="note">
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Cảnh báo: Số tiền chi ({parsedAmount.toLocaleString('vi-VN')} đ) đang vượt quá số dư
                  hiện tại của <strong>{selectedAccount.accountName}</strong> (
                  {selectedAccount.currentBalance.toLocaleString('vi-VN')} đ).
                </span>
              </div>
            )}

            {showCashThresholdWarning && (
              <div className="kv-alert kv-alert--warning" role="note">
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Lưu ý theo Nghị định 68/2026: khoản chi từ 5.000.000 đ trở lên bằng tiền mặt
                  nên chuyển khoản qua Ngân hàng và lưu hóa đơn để đủ điều kiện khấu trừ thuế.
                </span>
              </div>
            )}
          </div>

          <div className="kv-modal-footer">
            <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose}>
              Bỏ qua
            </button>
            <button type="submit" className="kv-btn kv-btn--primary" disabled={submitting}>
              <Save size={15} />
              <span>{submitting ? 'Đang lưu...' : 'Lưu'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
