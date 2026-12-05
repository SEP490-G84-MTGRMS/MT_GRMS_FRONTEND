import { useState, useMemo, useEffect } from 'react';
import type { FC, FormEvent } from 'react';
import { X, AlertTriangle, Printer, Save } from 'lucide-react';
import type {
  CashAccount,
  CashbookTaxTreatment,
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
  onSavedAndPrint?: (tx: LedgerTransaction) => void;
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
  onSavedAndPrint,
}) => {
  const isPayment = mode === 'PAYMENT';
  const eligibleAccounts = useMemo(
    () =>
      accounts.filter((acc) => {
        if (!acc.isActive || !isOwnerEligibleAccount(acc)) return false;
        if (fundFilter === 'CASH') return acc.accountType === 'CASH' && Boolean(acc.isSafeDeposit);
        if (fundFilter === 'BANK') return acc.accountType === 'BANK';
        return true;
      }),
    [accounts, fundFilter]
  );

  const [paymentKinds, setPaymentKinds] = useState<VoucherKindOption[]>(DEFAULT_PAYMENT_KINDS);
  const [receiptKinds, setReceiptKinds] = useState<VoucherKindOption[]>(DEFAULT_RECEIPT_KINDS);

  const activeKinds = isPayment ? paymentKinds : receiptKinds;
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
      eligibleAccounts.find((a) => a.id === defaultAccountId) || eligibleAccounts[0];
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

  // Cảnh báo mềm NĐ 68/2026: chi tiền mặt >= 5 triệu được trừ thuế nên có chứng từ thanh toán không dùng tiền mặt
  const showCashThresholdWarning =
    isPayment &&
    isCashAccount &&
    taxIncluded &&
    parsedAmount >= CASH_TAX_DEDUCTIBLE_THRESHOLD;

  const isTaxToggleLocked =
    categoryCode === 'OWNER_DRAW' ||
    categoryCode === 'OWNER_DEPOSIT' ||
    categoryCode === 'INTERNAL_REIMBURSEMENT' ||
    categoryCode === 'OFF_POS_SALE' ||
    categoryCode === 'BANK_INTEREST';

  const handleKindChange = (option: VoucherKindOption) => {
    setCategoryCode(option.code);
    setCategoryLabel(option.label);
    setTaxIncluded(option.defaultTaxIncluded);
  };

  const resolveTaxTreatment = (): CashbookTaxTreatment => {
    if (isPayment) {
      return taxIncluded ? 'DeductibleExpense' : 'NonDeductibleExpense';
    }
    return taxIncluded ? 'TaxableRevenue' : 'NonTaxableReceipt';
  };

  const submitVoucher = async (printAfterSave: boolean) => {
    setErrorMsg('');
    if (!accountId) {
      setErrorMsg('Vui lòng chọn Két sắt hoặc Tài khoản ngân hàng.');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorMsg('Số tiền phải lớn hơn 0.');
      return;
    }

    const occurredIso = occurredAtLocal
      ? new Date(occurredAtLocal).toISOString()
      : new Date().toISOString();
    const taxTreatment = resolveTaxTreatment();
    const trimmedPartyName = counterpartyName.trim() || 'Khách lẻ / Dịch vụ';
    const trimmedDesc = description.trim() || categoryLabel;

    setSubmitting(true);
    try {
      let savedTx: LedgerTransaction;
      if (isPayment) {
        const dto: CreatePaymentDTO = {
          accountId,
          amount: parsedAmount,
          category: categoryLabel,
          categoryCode,
          taxTreatment,
          entryCode: entryCode.trim() || undefined,
          occurredAtUtc: occurredIso,
          counterpartyType,
          counterpartyName: trimmedPartyName,
          description: trimmedDesc,
          referenceDocId: referenceCode.trim() || undefined,
        };
        savedTx = await onCreatePayment(dto, getSubmissionKey(dto));
      } else {
        const dto: CreateReceiptDTO = {
          accountId,
          amount: parsedAmount,
          category: categoryLabel,
          categoryCode,
          taxTreatment,
          entryCode: entryCode.trim() || undefined,
          occurredAtUtc: occurredIso,
          counterpartyType,
          counterpartyName: trimmedPartyName,
          description: trimmedDesc,
          referenceDocId: referenceCode.trim() || undefined,
        };
        savedTx = await onCreateReceipt(dto, getSubmissionKey(dto));
      }

      onClose();
      if (printAfterSave && onSavedAndPrint) {
        onSavedAndPrint(savedTx);
      }
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể lưu chứng từ sổ quỹ.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitVoucher(false);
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

        <form onSubmit={handleSubmit}>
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
                <select
                  id="kv-voucher-account"
                  className="kv-select"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {eligibleAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountName} ({acc.currentBalance.toLocaleString('vi-VN')} đ)
                    </option>
                  ))}
                </select>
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
                  onAddCustomKind={(newOpt) => {
                    if (isPayment) setPaymentKinds((prev) => [...prev, newOpt]);
                    else setReceiptKinds((prev) => [...prev, newOpt]);
                  }}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-entry-code">
                  Mã phiếu
                </label>
                <input
                  id="kv-entry-code"
                  type="text"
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
                  value={occurredAtLocal}
                  onChange={(e) => setOccurredAtLocal(e.target.value)}
                />
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-party-type">
                  Nhóm đối tượng
                </label>
                <select
                  id="kv-party-type"
                  className="kv-select"
                  value={counterpartyType}
                  onChange={(e) => setCounterpartyType(e.target.value as CounterpartyType)}
                >
                  {COUNTERPARTY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="kv-field">
                <label className="kv-label" htmlFor="kv-party-name">
                  {isPayment ? 'Tên người nhận' : 'Tên người nộp'}
                </label>
                <input
                  id="kv-party-name"
                  type="text"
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
                  Số hóa đơn / Chứng từ tham chiếu
                </label>
                <input
                  id="kv-reference-code"
                  type="text"
                  className="kv-input"
                  placeholder="Không bắt buộc (trừ chi khác được trừ thuế)"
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
            {onSavedAndPrint && (
              <button
                type="button"
                className="kv-btn kv-btn--secondary"
                disabled={submitting}
                onClick={() => void submitVoucher(true)}
              >
                <Printer size={15} />
                <span>Lưu &amp; In</span>
              </button>
            )}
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
