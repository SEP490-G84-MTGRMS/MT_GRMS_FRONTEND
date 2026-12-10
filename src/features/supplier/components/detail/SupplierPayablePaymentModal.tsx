import { useState, useEffect, useRef, useMemo } from 'react';
import type { FC, FormEvent, CSSProperties } from 'react';
import {
  X,
  AlertTriangle,
  Calendar,
  Clock,
  Info,
  Inbox,
  Loader2,
} from 'lucide-react';
import type {
  SupplierSummary,
  SupplierOpenBill,
  RecordAPTransactionCommand,
  APPaymentMethod,
  APPaymentSourceType,
} from '../../types/supplier.types';
import { supplierApi } from '../../api/supplierApi';
import { MoneyInput } from '../../../../components/common/MoneyInput';
import { formatMoney } from '../../../../utils/formatters';
import { cashbookService } from '../../../cashbook/services/cashbookService';
import type { CashAccount } from '../../../cashbook/types/cashbook.types';
import {
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../../stores/useActiveBranchStore';

/** Normalize an optional branch id, treating ALL or blank as unscoped. */
function normalizeBranchScopeId(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === 'ALL') return undefined;
  return trimmed;
}

/** Pick the preferred disbursement account, prioritizing the active branch and sufficient balance. */
function pickDefaultDisbursementAccount(
  accounts: CashAccount[],
  requiredAmount: number,
  activeBranchId?: string
): CashAccount | null {
  if (accounts.length === 0) return null;
  const inBranch = activeBranchId
    ? accounts.filter((acc) => acc.branchId === activeBranchId)
    : [];
  const sufficientInBranch = inBranch.filter((acc) => acc.currentBalance >= requiredAmount);
  const sufficientAny = accounts.filter((acc) => acc.currentBalance >= requiredAmount);

  return (
    sufficientInBranch.find((acc) => acc.isDefault) ||
    sufficientInBranch[0] ||
    sufficientAny.find((acc) => acc.isDefault) ||
    sufficientAny[0] ||
    inBranch.find((acc) => acc.isDefault) ||
    inBranch[0] ||
    accounts.find((acc) => acc.isDefault) ||
    accounts[0]
  );
}

interface Props {
  isOpen: boolean;
  supplier: SupplierSummary;
  currentDebt: number;
  actorName: string;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (command: RecordAPTransactionCommand, options?: { print?: boolean }) => Promise<void>;
}

/** Sinh khóa nhận diện cho phiếu thanh toán để backend nhận biết yêu cầu gửi lại, tránh ghi công nợ hai lần. */
function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ap-pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Đổi loại tài khoản quỹ FE sang mã FinanceAccountType mà backend chấp nhận. */
function resolvePaymentSourceType(account: CashAccount): APPaymentSourceType {
  if (account.accountType === 'BANK') return 3;
  if (account.isSafeDeposit) return 2;
  return 1;
}

/** Chuyển thời điểm thành chuỗi giờ địa phương cho ô nhập datetime-local. */
function toLocalDateTimeInputValue(d: Date): string {
  /** Thêm số 0 ở đầu thành phần ngày/giờ chỉ có một chữ số. */
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Chuyển ngày giờ đầu vào sang chuỗi ngày giờ dễ đọc theo định dạng Việt Nam. */
function formatDateTimeVi(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  /** Thêm số 0 ở đầu thành phần ngày/giờ chỉ có một chữ số. */
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Định dạng số để hiển thị trên modal thanh toán. */
function formatNumber(val: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(val));
}

const fieldLabelStyle: CSSProperties = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 600,
  color: '#334155',
  marginBottom: 6,
};

const inputStyle: CSSProperties = {
  width: '100%',
  height: 38,
  padding: '0 12px',
  fontSize: 13,
  color: '#0f172a',
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 7,
  outline: 'none',
  boxSizing: 'border-box',
};

/** Hiển thị form thanh toán NCC, chọn quỹ nguồn, phân bổ hóa đơn và kiểm tra dữ liệu trước khi gửi callback lưu. */
export const SupplierPayablePaymentModal: FC<Props> = ({
  isOpen,
  supplier,
  currentDebt,
  actorName,
  isSubmitting,
  onClose,
  onConfirm,
}) => {
  const [transactionTime, setTransactionTime] = useState<string>(() => toLocalDateTimeInputValue(new Date()));
  const [payerName, setPayerName] = useState<string>(actorName || 'Chủ cửa hàng');
  const [paymentMethod, setPaymentMethod] = useState<APPaymentMethod>('CASH');
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState<string>('');
  const [allocateToBills, setAllocateToBills] = useState<boolean>(true);
  const [openBills, setOpenBills] = useState<SupplierOpenBill[]>([]);
  const [isLoadingOpenBills, setIsLoadingOpenBills] = useState<boolean>(false);
  const [billAllocations, setBillAllocations] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('');

  const storeActiveBranch = useActiveBranchStore((state) => state.activeBranch);
  const activeBranchId = normalizeBranchScopeId(
    storeActiveBranch?.id ?? readSessionActiveBranch()?.id
  );

  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  /** Chia số tiền thanh toán lần lượt cho các hóa đơn từ cũ đến mới, tối đa bằng số còn nợ của từng hóa đơn. */
  const computeFifoAllocations = (totalPay: number, bills: SupplierOpenBill[]): Record<string, number> => {
    let left = Math.max(0, totalPay);
    const next: Record<string, number> = {};
    for (const bill of bills) {
      const alloc = Math.min(bill.remainingDue, left);
      next[bill.goodsReceiptId] = alloc;
      left = Math.max(0, left - alloc);
    }
    return next;
  };

  /** Khi mở modal thanh toán, khởi tạo form và tải song song quỹ nguồn cùng danh sách phiếu nhập còn nợ thực tế từ Backend. */
  useEffect(() => {
    if (!isOpen) return;
    const defaultAmount = currentDebt > 0 ? Math.round(currentDebt) : 0;
    setTransactionTime(toLocalDateTimeInputValue(new Date()));
    setPayerName(actorName || 'Chủ cửa hàng');
    setPaymentMethod('BANK_TRANSFER');
    setAmount(defaultAmount);
    setDescription('');
    setAllocateToBills(true);
    setOpenBills([]);
    setBillAllocations({});
    setErrorMsg('');
    setSelectedAccountId('');
    idempotencyKeyRef.current = generateIdempotencyKey();

    let mounted = true;
    setIsLoadingAccounts(true);
    setIsLoadingOpenBills(true);

    cashbookService
      .getCashAccounts(activeBranchId)
      .then((accounts) => {
        if (!mounted) return;
        setCashAccounts(accounts);
      })
      .catch(() => {
        if (!mounted) return;
        setCashAccounts([]);
        setErrorMsg('Không thể tải danh sách tài khoản quỹ.');
      })
      .finally(() => {
        if (mounted) setIsLoadingAccounts(false);
      });

    supplierApi
      .getOpenBills(supplier.id)
      .then((bills) => {
        if (!mounted) return;
        setOpenBills(bills);
        setBillAllocations(computeFifoAllocations(defaultAmount, bills));
      })
      .catch(() => {
        if (!mounted) return;
        setOpenBills([]);
        setBillAllocations({});
      })
      .finally(() => {
        if (mounted) setIsLoadingOpenBills(false);
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, supplier.id, currentDebt, actorName, activeBranchId]);

  // Two-drawer rule (BR-CB-03): Supplier payments must use branch Safe (isSafeDeposit=true) or Bank, never Till.
  const matchingAccounts = useMemo(
    () =>
      cashAccounts.filter((a) =>
        paymentMethod === 'CASH'
          ? a.accountType === 'CASH' && a.isSafeDeposit === true
          : a.accountType === 'BANK'
      ),
    [cashAccounts, paymentMethod]
  );

  /** Khi danh sách quỹ hoặc phương thức thanh toán đổi, chọn lại tài khoản nguồn hợp lệ; bỏ chọn nếu không có quỹ phù hợp. */
  useEffect(() => {
    if (!isOpen || isLoadingAccounts) return;
    if (matchingAccounts.length === 0) {
      setSelectedAccountId('');
      return;
    }
    const stillValid = matchingAccounts.some((a) => a.id === selectedAccountId);
    if (!stillValid) {
      const preferred = pickDefaultDisbursementAccount(
        matchingAccounts,
        amount,
        activeBranchId
      );
      setSelectedAccountId(preferred?.id || '');
    }
  }, [isOpen, isLoadingAccounts, matchingAccounts, selectedAccountId, amount, activeBranchId]);

  if (!isOpen) return null;

  const isOverpaying = amount > currentDebt;
  const remainingAfter = Math.max(0, currentDebt - amount);
  const selectedAccount =
    matchingAccounts.find((a) => a.id === selectedAccountId) || matchingAccounts[0] || null;
  const isInsufficientBalance =
    !isLoadingAccounts &&
    !!selectedAccount &&
    amount > 0 &&
    selectedAccount.currentBalance < amount;

  /** Cập nhật số tiền thanh toán, tính lại phân bổ FIFO và xóa lỗi cũ trên modal. */
  const handleAmountChange = (val: number) => {
    setAmount(val);
    setErrorMsg('');
    if (allocateToBills) {
      setBillAllocations(computeFifoAllocations(val, openBills));
    }
  };

  /** Giới hạn số tiền phân bổ trong dư nợ từng hóa đơn rồi tính lại tổng tiền thanh toán. */
  const handleBillAllocationChange = (goodsReceiptId: string, maxDue: number, rawVal: number) => {
    const clamped = Math.max(0, Math.min(maxDue, Math.round(rawVal || 0)));
    const next = { ...billAllocations, [goodsReceiptId]: clamped };
    setBillAllocations(next);
    const totalAllocated = openBills.reduce((sum, b) => sum + (next[b.goodsReceiptId] ?? 0), 0);
    setAmount(totalAllocated);
    setErrorMsg('');
  };

  /** Kiểm tra dư nợ, số tiền, ghi chú, tài khoản nguồn và số dư quỹ; tạo command rồi gọi callback xác nhận để lưu thanh toán. */
  const submitPayment = async (shouldPrint: boolean) => {
    if (isSubmitting) return;

    if (currentDebt <= 0) {
      setErrorMsg('Nhà cung cấp không còn dư nợ.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMsg('Vui lòng nhập số tiền lớn hơn 0đ.');
      return;
    }
    if (isOverpaying) {
      setErrorMsg(`Số tiền không được vượt quá dư nợ hiện tại (${formatMoney(currentDebt)}).`);
      return;
    }
    if (description.trim().length > 500) {
      setErrorMsg('Ghi chú tối đa 500 ký tự.');
      return;
    }
    if (!selectedAccount) {
      setErrorMsg(
        paymentMethod === 'BANK_TRANSFER'
          ? 'Chưa có tài khoản ngân hàng xuất chi.'
          : 'Chưa có quỹ tiền mặt xuất chi.'
      );
      return;
    }
    if (isInsufficientBalance) {
      setErrorMsg(
        `Số dư (${formatMoney(selectedAccount.currentBalance)}) không đủ chi ${formatMoney(amount)}.`
      );
      return;
    }

    setErrorMsg('');
    const parsedDate = transactionTime ? new Date(transactionTime) : new Date();
    const isoDate = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const allocations = allocateToBills
      ? openBills
          .map((bill) => ({
            goodsReceiptId: bill.goodsReceiptId,
            amount: Math.max(0, Math.round(billAllocations[bill.goodsReceiptId] ?? 0)),
          }))
          .filter((item) => item.amount > 0)
      : [];

    try {
      await onConfirm(
        {
          supplierId: supplier.id,
          transactionDate: isoDate,
          docType: 'PaymentVoucher',
          docNo: '',
          amount,
          direction: -1,
          paymentMethod,
          description: description.trim() || `Thanh toán công nợ ${supplier.name}`,
          createdByName: payerName || actorName || 'Chủ cửa hàng',
          idempotencyKey: idempotencyKeyRef.current,
          paymentSourceAccountId: selectedAccount.id,
          paymentSourceType: resolvePaymentSourceType(selectedAccount),
          allocations: allocations.length > 0 ? allocations : undefined,
        },
        { print: shouldPrint }
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể ghi nhận thanh toán.');
    }
  };

  /** Chặn submit mặc định của form và gửi yêu cầu thanh toán theo chế độ không in. */
  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitPayment(false);
  };

  const isSubmitDisabled =
    isSubmitting ||
    amount <= 0 ||
    isOverpaying ||
    currentDebt <= 0 ||
    isLoadingAccounts ||
    !selectedAccount ||
    isInsufficientBalance;

  const payerOptions = Array.from(
    new Set([actorName || 'Chủ cửa hàng', 'Chủ cửa hàng', 'Kế toán cửa hàng'].filter(Boolean))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ap-payment-modal-title"
      data-testid="supplier-ap-payment-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 10,
          width: '100%',
          maxWidth: 900,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 56px rgba(15, 23, 42, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Header theo layout tham chiếu */}
        <div
          style={{
            padding: '16px 24px 12px',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h3
              id="ap-payment-modal-title"
              style={{
                margin: 0,
                fontSize: 18,
                fontWeight: 700,
                color: '#0f172a',
                lineHeight: 1.3,
              }}
            >
              Thanh toán
            </h3>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 4,
                fontSize: 13,
                color: '#64748b',
                flexWrap: 'wrap',
              }}
            >
              <span>{supplier.name}</span>
              <span style={{ color: '#cbd5e1' }}>·</span>
              <span
                style={{
                  background: '#f1f5f9',
                  color: '#334155',
                  padding: '2px 8px',
                  borderRadius: 5,
                  fontSize: 12.5,
                  fontWeight: 500,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Nợ hiện tại: <strong style={{ color: '#0f172a' }}>{formatNumber(currentDebt)}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng"
            style={{
              width: 30,
              height: 30,
              borderRadius: 6,
              border: 'none',
              background: 'transparent',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleFormSubmit}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            margin: 0,
          }}
        >
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              padding: '8px 24px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {errorMsg && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 7,
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: 12.5,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 2-column grid form giống ảnh tham chiếu 2, giữ Nguồn chi */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 20px' }}>
              {/* Thời gian */}
              <div>
                <label htmlFor="ap-payment-time" style={fieldLabelStyle}>
                  Thời gian
                </label>
                <div
                  className="sup-pay-datetime-wrap"
                  title="Chọn ngày giờ thanh toán"
                >
                  <span className="sup-pay-datetime-text">
                    {formatDateTimeVi(transactionTime)}
                  </span>
                  <span className="sup-pay-datetime-icons">
                    <Calendar size={14} />
                    <Clock size={14} />
                  </span>
                  <input
                    id="ap-payment-time"
                    type="datetime-local"
                    value={transactionTime}
                    onChange={(e) => setTransactionTime(e.target.value)}
                    onClick={(e) => {
                      try {
                        (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                      } catch {}
                    }}
                    className="sup-date-native-overlay"
                  />
                </div>
              </div>

              {/* Người chi */}
              <div>
                <label htmlFor="ap-payment-payer" style={fieldLabelStyle}>
                  Người chi
                </label>
                <select
                  id="ap-payment-payer"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  style={inputStyle}
                >
                  {payerOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Phương thức thanh toán */}
              <div>
                <label htmlFor="ap-payment-method" style={fieldLabelStyle}>
                  Phương thức thanh toán
                </label>
                <select
                  id="ap-payment-method"
                  data-testid="select-ap-payment-method"
                  value={paymentMethod}
                  onChange={(e) => {
                    setPaymentMethod(e.target.value as APPaymentMethod);
                    setErrorMsg('');
                  }}
                  style={inputStyle}
                >
                  <option value="BANK_TRANSFER">Chuyển khoản</option>
                  <option value="CASH">Tiền mặt</option>
                </select>
              </div>

              {/* Nguồn chi */}
              <div data-testid="ap-payment-source-wrap">
                <label htmlFor="ap-payment-source" style={fieldLabelStyle}>
                  Nguồn chi <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  id="ap-payment-source"
                  data-testid="select-ap-payment-source"
                  value={selectedAccountId}
                  onChange={(e) => {
                    setSelectedAccountId(e.target.value);
                    setErrorMsg('');
                  }}
                  disabled={isLoadingAccounts || matchingAccounts.length === 0}
                  style={{
                    ...inputStyle,
                    cursor: isLoadingAccounts ? 'wait' : 'pointer',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {isLoadingAccounts && <option value="">Đang tải quỹ...</option>}
                  {!isLoadingAccounts && matchingAccounts.length === 0 && (
                    <option value="">
                      {paymentMethod === 'BANK_TRANSFER'
                        ? 'Chưa có tài khoản ngân hàng'
                        : 'Chưa có két sắt chi nhánh'}
                    </option>
                  )}
                  {!isLoadingAccounts &&
                    matchingAccounts.map((a) => {
                      const showBankSuffix =
                        a.bankName &&
                        !a.accountName.toLowerCase().includes(a.bankName.toLowerCase());
                      const scopeSuffix =
                        a.branchId === 'ALL'
                          ? ' (Dùng chung)'
                          : a.branchName &&
                              !a.accountName.toLowerCase().includes(a.branchName.toLowerCase())
                            ? ` (${a.branchName})`
                            : '';
                      return (
                        <option key={a.id} value={a.id}>
                          {a.accountName}
                          {showBankSuffix ? ` · ${a.bankName}` : ''}
                          {scopeSuffix} — {formatMoney(a.currentBalance)}
                        </option>
                      );
                    })}
                </select>
                {isInsufficientBalance && selectedAccount && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 5,
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: '#b45309',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                    <span>
                      Số dư không đủ (thiếu {formatMoney(amount - selectedAccount.currentBalance)})
                    </span>
                  </div>
                )}
              </div>

              {/* Số tiền */}
              <div data-testid="ap-payment-amount-wrap">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 6,
                  }}
                >
                  <label style={{ ...fieldLabelStyle, marginBottom: 0 }}>
                    Số tiền
                  </label>
                  {currentDebt > 0 && amount !== Math.round(currentDebt) && (
                    <button
                      type="button"
                      onClick={() => handleAmountChange(Math.round(currentDebt))}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#0d7c66',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      Trả hết ({formatNumber(currentDebt)})
                    </button>
                  )}
                </div>

                <MoneyInput
                  value={amount}
                  showWords={false}
                  onChange={handleAmountChange}
                  placeholder="0"
                />

                {isOverpaying && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 5,
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                    <span>Không được vượt quá dư nợ hiện tại ({formatMoney(currentDebt)}).</span>
                  </div>
                )}
              </div>

              {/* Nợ còn */}
              <div>
                <label style={fieldLabelStyle}>Nợ còn</label>
                <div
                  data-testid="ap-payment-remaining"
                  style={{
                    ...inputStyle,
                    background: '#f1f5f9',
                    borderColor: '#e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    color: '#0f172a',
                  }}
                >
                  {formatNumber(remainingAfter)}
                </div>
              </div>
            </div>

            {/* Ghi chú full width */}
            <div>
              <label htmlFor="ap-payment-desc" style={fieldLabelStyle}>
                Ghi chú
              </label>
              <textarea
                id="ap-payment-desc"
                data-testid="input-ap-payment-desc"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Nhập ghi chú"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  fontSize: 13,
                  color: '#0f172a',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 7,
                  outline: 'none',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Phân bổ vào phiếu nhập và phiếu mua dịch vụ */}
            <div style={{ marginTop: 2 }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 500,
                  color: '#0f172a',
                  cursor: 'pointer',
                  marginBottom: 10,
                }}
              >
                <input
                  type="checkbox"
                  checked={allocateToBills}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAllocateToBills(checked);
                    if (checked) {
                      setBillAllocations(computeFifoAllocations(amount, openBills));
                    }
                  }}
                  style={{ width: 15, height: 15, accentColor: '#0d7c66', cursor: 'pointer' }}
                />
                <span>Phân bổ vào phiếu nhập và phiếu mua dịch vụ</span>
              </label>

              <div className="sup-pay-alloc-box">
                <table className="sup-pay-alloc-table">
                  <thead>
                    <tr>
                      <th>Mã hóa đơn</th>
                      <th>Thời gian</th>
                      <th style={{ textAlign: 'right' }}>Giá trị phiếu nhập</th>
                      <th style={{ textAlign: 'right' }}>Đã trả trước</th>
                      <th style={{ textAlign: 'right' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <span>Còn cần trả</span>
                          <Info size={12} color="#64748b" />
                        </span>
                      </th>
                      <th style={{ textAlign: 'right', width: 120 }}>Tiền trả</th>
                      <th style={{ textAlign: 'right' }}>Còn nợ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocateToBills && isLoadingOpenBills ? (
                      <tr>
                        <td colSpan={7} style={{ padding: '24px 16px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Loader2 size={15} className="animate-spin" />
                            <span>Đang tải danh sách phiếu nhập còn nợ...</span>
                          </span>
                        </td>
                      </tr>
                    ) : allocateToBills && openBills.length > 0 ? (
                      openBills.map((bill) => {
                        const payNow = billAllocations[bill.goodsReceiptId] ?? 0;
                        const remainBill = Math.max(0, bill.remainingDue - payNow);
                        return (
                          <tr key={bill.goodsReceiptId}>
                            <td style={{ color: '#0d7c66', fontWeight: 600, whiteSpace: 'nowrap' }}>
                              {bill.docNo}
                            </td>
                            <td style={{ color: '#475569', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                              {formatDateTimeVi(bill.transactionDate)}
                            </td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                              {formatNumber(bill.totalAmount)}
                            </td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#64748b' }}>
                              {formatNumber(bill.previouslyPaid)}
                            </td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                              {formatNumber(bill.remainingDue)}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={payNow > 0 ? formatNumber(payNow) : ''}
                                placeholder="0"
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/[^\d]/g, '');
                                  handleBillAllocationChange(
                                    bill.goodsReceiptId,
                                    bill.remainingDue,
                                    digits ? Number(digits) : 0
                                  );
                                }}
                                className="sup-pay-alloc-input"
                              />
                            </td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                              {formatNumber(remainBill)}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} style={{ padding: '32px 16px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                            <div
                              style={{
                                width: 52,
                                height: 52,
                                borderRadius: '50%',
                                background: '#f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#64748b',
                              }}
                            >
                              <Inbox size={24} />
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
                              Không có kết quả phù hợp
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Footer theo layout tham chiếu 2 */}
          <div
            style={{
              padding: '12px 24px',
              borderTop: '1px solid #e2e8f0',
              background: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 10,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="sup-pay-btn-secondary"
            >
              Bỏ qua
            </button>

            <button
              type="button"
              disabled={isSubmitDisabled}
              onClick={() => void submitPayment(true)}
              className="sup-pay-btn-secondary"
              style={{ opacity: isSubmitDisabled ? 0.55 : 1, cursor: isSubmitDisabled ? 'not-allowed' : 'pointer' }}
            >
              Tạo phiếu chi &amp; In
            </button>

            <button
              type="submit"
              data-testid="btn-confirm-ap-payment"
              disabled={isSubmitDisabled}
              className="sup-pay-btn-primary"
              style={{ opacity: isSubmitDisabled ? 0.55 : 1, cursor: isSubmitDisabled ? 'not-allowed' : 'pointer' }}
            >
              {isSubmitting && <Loader2 size={14} className="animate-spin" />}
              <span>{isSubmitting ? 'Đang tạo...' : 'Tạo phiếu chi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
