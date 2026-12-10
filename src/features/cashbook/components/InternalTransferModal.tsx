import { useState, useEffect, useMemo } from 'react';
import type { FC, FormEvent } from 'react';
import { X, ArrowLeftRight, PlusCircle, AlertCircle } from 'lucide-react';
import type { CashAccount, FundTransferResult } from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { useCashbookSubmissionKey } from '../hooks/useCashbookSubmissionKey';
import { extractCashbookErrorMessage } from '../utils/cashbookFormatters';
import { CashbookFilterSelect } from './CashbookFilterSelect';
import './receipt-voucher.css';

interface InternalTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: CashAccount[];
  onSuccess: (result: FundTransferResult) => void;
  onQuickDepositSafe?: (safeAccount: CashAccount) => void;
}

/** Xác định tài khoản có phải là Két quầy (tiền mặt thu ngân) hay không. */
function isTillAccount(account?: CashAccount | null): boolean {
  return Boolean(account && account.accountType === 'CASH' && !account.isSafeDeposit);
}

/** Xác định tài khoản có phải là Két sắt chủ cửa hàng hay không. */
function isSafeAccount(account?: CashAccount | null): boolean {
  return Boolean(account && account.accountType === 'CASH' && account.isSafeDeposit);
}

/** Kiểm tra 2 tài khoản có cùng chi nhánh (hoặc có tài khoản ngân hàng dùng chung 'ALL') hay không. */
function isCompatibleBranchPair(a?: CashAccount | null, b?: CashAccount | null): boolean {
  if (!a || !b) return false;
  if (a.branchId === 'ALL' || b.branchId === 'ALL') return true;
  return a.branchId === b.branchId;
}

/**
 * Modal Chuyển quỹ nội bộ hợp nhất (1 form duy nhất):
 * Cho phép chọn bất kỳ Quỹ nguồn -> Quỹ đích trong danh sách tài khoản đang hoạt động
 * (Két sắt, Két quầy, Tài khoản ngân hàng) và gọi duy nhất POST /api/cashbook/transfers.
 */
export const InternalTransferModal: FC<InternalTransferModalProps> = ({
  isOpen,
  onClose,
  accounts,
  onSuccess,
  onQuickDepositSafe,
}) => {
  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.isActive),
    [accounts]
  );

  // Sắp xếp mặc định ưu tiên Két sắt -> Két quầy -> Ngân hàng để thao tác phổ biến nhất luôn nằm đầu
  const sortedAccounts = useMemo(() => {
    const rank = (acc: CashAccount) => (isSafeAccount(acc) ? 0 : isTillAccount(acc) ? 1 : 2);
    return [...activeAccounts].sort((a, b) => rank(a) - rank(b));
  }, [activeAccounts]);

  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showTillHint, setShowTillHint] = useState(false);

  const getSubmissionKey = useCashbookSubmissionKey(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const defaultFrom = sortedAccounts[0];
    const defaultTo = sortedAccounts.find(
      (acc) =>
        acc.id !== defaultFrom?.id &&
        isCompatibleBranchPair(defaultFrom, acc) &&
        !(isTillAccount(defaultFrom) && isTillAccount(acc))
    );
    setFromAccountId(defaultFrom?.id || '');
    setToAccountId(defaultTo?.id || '');
    setAmountInput('');
    setNote('');
    setErrorMsg('');
    setShowTillHint(false);
  }, [isOpen, sortedAccounts]);

  const selectedFrom = useMemo(
    () => sortedAccounts.find((acc) => acc.id === fromAccountId) ?? null,
    [sortedAccounts, fromAccountId]
  );

  // Q3-B: Chỉ cho chọn đích trong cùng chi nhánh (hoặc ngân hàng dùng chung) và không chọn cặp 2 két quầy
  const destinationOptions = useMemo(
    () =>
      sortedAccounts.filter(
        (acc) =>
          acc.id !== fromAccountId &&
          isCompatibleBranchPair(selectedFrom, acc) &&
          !(isTillAccount(selectedFrom) && isTillAccount(acc))
      ),
    [sortedAccounts, fromAccountId, selectedFrom]
  );

  const selectedTo = useMemo(
    () => destinationOptions.find((acc) => acc.id === toAccountId) ?? null,
    [destinationOptions, toAccountId]
  );

  if (!isOpen) return null;

  const parsedAmount = Number(amountInput.replace(/[^\d]/g, ''));
  const involvesTill = isTillAccount(selectedFrom) || isTillAccount(selectedTo);
  const showQuickDepositSafe =
    Boolean(onQuickDepositSafe) &&
    isSafeAccount(selectedFrom) &&
    (selectedFrom?.currentBalance ?? 0) <= 0;

  const canSubmit =
    !submitting &&
    Boolean(selectedFrom) &&
    Boolean(selectedTo) &&
    selectedFrom?.id !== selectedTo?.id &&
    parsedAmount > 0;

  const handleChangeFrom = (nextFromId: string) => {
    setFromAccountId(nextFromId);
    setErrorMsg('');
    const nextFrom = sortedAccounts.find((acc) => acc.id === nextFromId) ?? null;
    const currentTo = sortedAccounts.find((acc) => acc.id === toAccountId) ?? null;
    if (
      nextFromId === toAccountId ||
      !isCompatibleBranchPair(nextFrom, currentTo) ||
      (isTillAccount(nextFrom) && isTillAccount(currentTo))
    ) {
      const fallbackTo = sortedAccounts.find(
        (acc) =>
          acc.id !== nextFromId &&
          isCompatibleBranchPair(nextFrom, acc) &&
          !(isTillAccount(nextFrom) && isTillAccount(acc))
      );
      setToAccountId(fallbackTo?.id || '');
    }
  };

  const handleSwapAccounts = () => {
    if (!selectedFrom || !selectedTo) return;
    setFromAccountId(selectedTo.id);
    setToAccountId(selectedFrom.id);
    setErrorMsg('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFrom || !selectedTo) {
      setErrorMsg('Vui lòng chọn đầy đủ quỹ nguồn và quỹ đích.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setErrorMsg('Vui lòng nhập số tiền chuyển lớn hơn 0.');
      return;
    }
    if (parsedAmount > selectedFrom.currentBalance) {
      setErrorMsg(
        `Số dư ${selectedFrom.accountName} hiện chỉ có ${selectedFrom.currentBalance.toLocaleString('vi-VN')} đ.`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        fromAccountId: selectedFrom.id,
        toAccountId: selectedTo.id,
        amount: parsedAmount,
        note: note.trim() || undefined,
      };
      const result = await cashbookService.transferFunds(payload, getSubmissionKey(payload));
      onSuccess(result);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể chuyển quỹ nội bộ.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kv-modal-backdrop" role="dialog" aria-modal="true" aria-label="Chuyển quỹ nội bộ">
      <div className="kv-modal-dialog" style={{ maxWidth: 520 }}>
        <div className="kv-modal-header">
          <h2 className="kv-modal-title">Chuyển quỹ nội bộ</h2>
          <button type="button" className="kv-modal-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="kv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {errorMsg && (
              <div className="kv-alert kv-alert--error" role="alert">
                {errorMsg}
              </div>
            )}

            {sortedAccounts.length < 2 ? (
              <div className="kv-alert kv-alert--warning">
                Cần ít nhất 2 tài khoản quỹ đang hoạt động để thực hiện chuyển quỹ nội bộ.
              </div>
            ) : (
              <>
                <div className="kv-field">
                  <label className="kv-label" htmlFor="kv-fund-from">
                    <span>
                      Từ quỹ nguồn <span className="kv-required">*</span>
                    </span>
                  </label>
                  <CashbookFilterSelect
                    id="kv-fund-from"
                    ariaLabel="Từ quỹ nguồn"
                    fullWidth
                    value={fromAccountId}
                    options={sortedAccounts.map((acc) => ({
                      value: acc.id,
                      label: acc.accountName,
                    }))}
                    onChange={handleChangeFrom}
                  />
                  {selectedFrom && (
                    <div className="kv-account-balance">
                      Số dư hiện tại:{' '}
                      <strong className="kv-account-balance-value">
                        {selectedFrom.currentBalance.toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                  )}
                </div>

                {showQuickDepositSafe && selectedFrom && (
                  <div className="kv-alert kv-alert--warning">
                    <div style={{ flex: 1 }}>
                      {selectedFrom.accountName} hiện có số dư 0 đ. Bạn có thể nạp vốn trước khi
                      chuyển tiền.
                    </div>
                    <button
                      type="button"
                      className="kv-btn kv-btn--primary"
                      style={{ padding: '6px 12px', fontSize: 13, whiteSpace: 'nowrap' }}
                      onClick={() => {
                        onClose();
                        onQuickDepositSafe?.(selectedFrom);
                      }}
                    >
                      <PlusCircle size={15} />
                      <span>Nạp vốn vào Két sắt</span>
                    </button>
                  </div>
                )}

                <div className="kv-field">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <label className="kv-label" htmlFor="kv-fund-to" style={{ marginBottom: 0 }}>
                      <span>
                        Đến quỹ đích <span className="kv-required">*</span>
                      </span>
                    </label>
                    <button
                      type="button"
                      className="kv-btn kv-btn--secondary"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      disabled={!selectedFrom || !selectedTo}
                      onClick={handleSwapAccounts}
                      title="Đảo chiều quỹ nguồn và quỹ đích"
                    >
                      <ArrowLeftRight size={13} />
                      <span>Đảo chiều</span>
                    </button>
                  </div>
                  <CashbookFilterSelect
                    id="kv-fund-to"
                    ariaLabel="Đến quỹ đích"
                    fullWidth
                    value={toAccountId}
                    options={destinationOptions.map((acc) => ({
                      value: acc.id,
                      label: acc.accountName,
                    }))}
                    onChange={(nextTo) => {
                      setToAccountId(nextTo);
                      setErrorMsg('');
                    }}
                  />
                  {selectedTo && (
                    <div className="kv-account-balance">
                      Số dư hiện tại:{' '}
                      <strong className="kv-account-balance-value">
                        {selectedTo.currentBalance.toLocaleString('vi-VN')} đ
                      </strong>
                    </div>
                  )}
                </div>

                <div className="kv-field">
                  <label className="kv-label" htmlFor="kv-transfer-amount">
                    <span>
                      Số tiền chuyển (VNĐ) <span className="kv-required">*</span>
                    </span>
                  </label>
                  <input
                    id="kv-transfer-amount"
                    type="text"
                    inputMode="numeric"
                    className="kv-input kv-input--amount"
                    placeholder="0"
                    value={amountInput}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setAmountInput(digits ? Number(digits).toLocaleString('en-US') : '');
                      setErrorMsg('');
                    }}
                  />
                </div>

                <div className="kv-field">
                  <label className="kv-label" htmlFor="kv-transfer-note">
                    Ghi chú chuyển quỹ
                  </label>
                  <input
                    id="kv-transfer-note"
                    type="text"
                    maxLength={500}
                    className="kv-input"
                    placeholder="VD: Cấp tiền lẻ cho két quầy / Nộp tiền mặt vào ngân hàng"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="kv-modal-footer">
            {involvesTill && (
              <div
                className={`kv-void-hint${showTillHint ? ' is-open' : ''}`}
                onMouseLeave={() => setShowTillHint(false)}
              >
                <button
                  type="button"
                  className="kv-void-hint-btn"
                  aria-label="Lưu ý chuyển quỹ liên quan két quầy"
                  aria-expanded={showTillHint}
                  onClick={() => setShowTillHint((prev) => !prev)}
                >
                  <AlertCircle size={17} aria-hidden="true" />
                </button>
                <div className="kv-void-hint-popover" role="tooltip">
                  Nếu két quầy đang có ca bán hàng mở, hệ thống hỗ trợ nạp thêm tiền vào két quầy
                  và tự động cập nhật số liệu ca; việc rút bớt tiền khỏi két quầy giữa ca thực
                  hiện tại mục Quản lý ca.
                </div>
              </div>
            )}
            <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose}>
              Đóng
            </button>
            <button type="submit" className="kv-btn kv-btn--primary" disabled={!canSubmit}>
              {submitting ? 'Đang chuyển...' : 'Xác nhận chuyển quỹ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
