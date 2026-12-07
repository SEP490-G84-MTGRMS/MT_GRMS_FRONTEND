import { useEffect, useMemo, useState, type FC, type FormEvent } from 'react';
import { AlertTriangle, Building2, Globe, Loader2 } from 'lucide-react';
import { ModalShell, SelectDropdown } from '../../../components/common';
import type {
  FinanceAccountItem,
  FinanceAccountScope,
  SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import {
  SEPAY_SUPPORTED_BANKS,
  VIETQR_BANKS,
  buildVietQrPreviewUrl,
  isSepaySupportedBank,
  isValidBankAccountNumber,
  normalizeAccountHolderName,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';

export type BankSetupMode = 'manual' | 'sepay';

interface BankAccountModalProps {
  isOpen: boolean;
  editingItem: FinanceAccountItem | null;
  form: SaveFinanceAccountPayload;
  bankSetupMode: BankSetupMode;
  manualAccountVerified: boolean;
  banks: FinanceAccountItem[];
  branches: BranchItemResponse[];
  saving: boolean;
  onChangeForm: (next: SaveFinanceAccountPayload) => void;
  onSelectBankSetupMode: (mode: BankSetupMode) => void;
  onChangeManualVerified: (verified: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

function resolveSubmitLabel(
  editingItem: FinanceAccountItem | null,
  scope: FinanceAccountScope,
  mode: BankSetupMode
): string {
  if (editingItem) return 'Lưu thay đổi';
  if (scope === 'Shared') return 'Lưu tài khoản dùng chung';
  if (mode === 'sepay') return 'Lưu & kết nối SePay';
  return 'Lưu tài khoản';
}

/**
 * Hộp thoại Thêm mới / Sửa thông tin định danh Tài khoản ngân hàng.
 * Hỗ trợ 2 phạm vi theo BR-FA-05: Gắn chi nhánh (VietQR / SePay POS) hoặc Dùng chung toàn cửa hàng.
 */
export const BankAccountModal: FC<BankAccountModalProps> = ({
  isOpen,
  editingItem,
  form,
  bankSetupMode,
  manualAccountVerified,
  banks,
  branches,
  saving,
  onChangeForm,
  onSelectBankSetupMode,
  onChangeManualVerified,
  onSubmit,
  onClose,
}) => {
  const [debouncedPreviewInput, setDebouncedPreviewInput] = useState<{
    bankCode?: string;
    accountNumber: string;
    accountHolderName: string;
  } | null>(null);

  const scope: FinanceAccountScope = form.branchId ? 'Branch' : 'Shared';
  const availableBanks =
    scope === 'Branch' && bankSetupMode === 'sepay' ? SEPAY_SUPPORTED_BANKS : VIETQR_BANKS;
  const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
  const cleanedHolderName = (form.accountHolderName ?? '').trim();

  const bankOptions = useMemo(
    () =>
      availableBanks.map((bank) => ({
        value: bank.code,
        label:
          bank.shortName.toUpperCase() === bank.code.toUpperCase()
            ? bank.shortName
            : `${bank.shortName} (${bank.code})`,
      })),
    [availableBanks]
  );

  const branchOptions = useMemo(
    () => branches.map((branch) => ({ value: branch.id, label: branch.name })),
    [branches]
  );

  const accountNumberError =
    cleanedAccountNumber.length > 0 && !isValidBankAccountNumber(cleanedAccountNumber)
      ? 'Số tài khoản chỉ gồm 6–19 chữ số (không nhập chữ cái, khoảng trắng hoặc ký tự đặc biệt).'
      : '';

  const holderNameError =
    cleanedHolderName.length > 0 && cleanedHolderName.length < 2
      ? 'Tên chủ tài khoản tối thiểu 2 ký tự.'
      : '';

  const existingActiveBankForBranch =
    scope === 'Branch' && form.branchId
      ? banks.find((b) => b.branchId === form.branchId && b.isActive && b.id !== editingItem?.id)
      : undefined;

  const shouldPreviewQr =
    isOpen && !editingItem && scope === 'Branch' && bankSetupMode === 'manual';

  useEffect(() => {
    if (!shouldPreviewQr) {
      setDebouncedPreviewInput(null);
      return;
    }
    if (!isValidBankAccountNumber(cleanedAccountNumber) || cleanedHolderName.length < 2) {
      setDebouncedPreviewInput(null);
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedPreviewInput({
        bankCode: form.bankCode,
        accountNumber: cleanedAccountNumber,
        accountHolderName: cleanedHolderName,
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [shouldPreviewQr, form.bankCode, cleanedAccountNumber, cleanedHolderName]);

  const previewQrUrl = debouncedPreviewInput ? buildVietQrPreviewUrl(debouncedPreviewInput) : null;
  const needsManualQrCheck = !editingItem && scope === 'Branch' && bankSetupMode === 'manual';
  const missingBranchForScoped = scope === 'Branch' && !form.branchId;
  const isSubmitDisabled =
    saving ||
    !form.accountName.trim() ||
    !isValidBankAccountNumber(cleanedAccountNumber) ||
    cleanedHolderName.length < 2 ||
    missingBranchForScoped ||
    (needsManualQrCheck && !manualAccountVerified);

  const handleSelectScope = (nextScope: FinanceAccountScope) => {
    onChangeManualVerified(false);
    if (nextScope === 'Shared') {
      onSelectBankSetupMode('manual');
      onChangeForm({
        ...form,
        branchId: null,
        isDefaultForVietQr: false,
        isActive: true,
      });
      return;
    }

    const defaultBranchId = form.branchId ?? branches[0]?.id ?? null;
    onChangeForm({
      ...form,
      branchId: defaultBranchId,
      isDefaultForVietQr: bankSetupMode === 'manual',
      isActive: bankSetupMode === 'manual',
    });
  };

  const handleSelectBankCode = (code: string) => {
    const bank = availableBanks.find((item) => item.code === code);
    onChangeManualVerified(false);
    if (scope === 'Branch' && bankSetupMode === 'sepay' && bank && !isSepaySupportedBank(bank.code)) {
      return;
    }
    onChangeForm({
      ...form,
      bankCode: bank?.code ?? code,
      bankName: bank?.shortName ?? form.bankName,
    });
  };

  const title = editingItem ? 'Sửa tài khoản ngân hàng' : 'Thêm tài khoản ngân hàng';
  const submitLabel = resolveSubmitLabel(editingItem, scope, bankSetupMode);

  return (
    <ModalShell
      open={isOpen}
      onClose={onClose}
      titleId="fa-bank-modal-title"
      title={title}
      size="md"
      isBusy={saving}
      onSubmit={onSubmit}
      footer={
        <>
          <button
            type="button"
            className="fa-btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Hủy
          </button>
          <button type="submit" className="fa-btn-primary" disabled={isSubmitDisabled}>
            {saving && <Loader2 className="fa-spin" size={15} />}
            <span>{submitLabel}</span>
          </button>
        </>
      }
    >
      <div className="fa-form-grid">
        <div className="fa-mode-picker fa-grid-wide">
          <span className="fa-field-label">
            Phạm vi sử dụng <span className="fa-required">*</span>
          </span>
          <div className="fa-mode-picker-grid">
            <button
              type="button"
              className={`fa-mode-option ${scope === 'Branch' ? 'active' : ''}`}
              onClick={() => handleSelectScope('Branch')}
            >
              <b className="fa-mode-title">
                <Building2 size={14} /> Gắn 1 chi nhánh (VietQR / SePay)
              </b>
              <small>Nhận chuyển khoản thanh toán POS tại chi nhánh</small>
            </button>
            <button
              type="button"
              className={`fa-mode-option ${scope === 'Shared' ? 'active' : ''}`}
              onClick={() => handleSelectScope('Shared')}
            >
              <b className="fa-mode-title">
                <Globe size={14} /> Dùng chung toàn cửa hàng
              </b>
              <small>Dùng cho Sổ quỹ, nộp thuế, trả lương và chuyển quỹ</small>
            </button>
          </div>
        </div>

        {!editingItem && scope === 'Branch' && (
          <div className="fa-mode-picker fa-grid-wide">
            <span className="fa-field-label">Hình thức xác nhận POS</span>
            <div className="fa-mode-picker-grid">
              <button
                type="button"
                className={`fa-mode-option ${bankSetupMode === 'manual' ? 'active' : ''}`}
                onClick={() => onSelectBankSetupMode('manual')}
              >
                <b>VietQR thủ công</b>
                <small>Dùng ngay, tự kiểm tra tiền về và xác nhận trên POS</small>
              </button>
              <button
                type="button"
                className={`fa-mode-option ${bankSetupMode === 'sepay' ? 'active' : ''}`}
                onClick={() => onSelectBankSetupMode('sepay')}
              >
                <b>SePay tự động</b>
                <small>Tự gạch nợ qua SePay ({SEPAY_SUPPORTED_BANKS.length} ngân hàng)</small>
              </button>
            </div>
          </div>
        )}

        <label className="fa-field fa-grid-wide">
          <span className="fa-field-label">
            Tên hiển thị <span className="fa-required">*</span>
          </span>
          <input
            type="text"
            className="fa-input"
            required
            maxLength={150}
            placeholder="VD: Vietcombank Quầy 1 hoặc Tài khoản tổng cửa hàng"
            value={form.accountName}
            onChange={(e) => onChangeForm({ ...form, accountName: e.target.value })}
          />
        </label>

        <div className="fa-field">
          <span className="fa-field-label">
            Ngân hàng <span className="fa-required">*</span>
          </span>
          <SelectDropdown
            id="fa-bank-code-select"
            ariaLabel="Chọn ngân hàng"
            fullWidth
            value={form.bankCode ?? 'VCB'}
            options={bankOptions}
            onChange={handleSelectBankCode}
          />
        </div>

        <label className="fa-field">
          <span className="fa-field-label">
            Số tài khoản <span className="fa-required">*</span>
          </span>
          <input
            type="text"
            className="fa-input"
            required
            inputMode="numeric"
            maxLength={19}
            placeholder="6–19 chữ số"
            value={form.accountNumber ?? ''}
            onChange={(e) => {
              onChangeManualVerified(false);
              onChangeForm({ ...form, accountNumber: sanitizeBankAccountNumber(e.target.value) });
            }}
          />
          {accountNumberError && <span className="fa-field-error">{accountNumberError}</span>}
        </label>

        <label className="fa-field fa-grid-wide">
          <span className="fa-field-label">
            Chủ tài khoản <span className="fa-required">*</span>
          </span>
          <input
            type="text"
            className="fa-input"
            required
            maxLength={100}
            placeholder="NGUYEN VAN A"
            value={form.accountHolderName ?? ''}
            onChange={(e) => {
              onChangeManualVerified(false);
              onChangeForm({
                ...form,
                accountHolderName: normalizeAccountHolderName(e.target.value),
              });
            }}
          />
          {holderNameError && <span className="fa-field-error">{holderNameError}</span>}
        </label>

        {scope === 'Branch' && (
          <div className="fa-field fa-grid-wide">
            <span className="fa-field-label">
              Chi nhánh áp dụng <span className="fa-required">*</span>
            </span>
            <SelectDropdown
              id="fa-bank-branch-select"
              ariaLabel="Chọn chi nhánh áp dụng"
              fullWidth
              value={form.branchId ?? ''}
              options={branchOptions}
              onChange={(branchId) => onChangeForm({ ...form, branchId: branchId || null })}
            />
          </div>
        )}

        {!editingItem && existingActiveBankForBranch && (
          <div className="fa-branch-replace-note fa-grid-wide">
            <AlertTriangle size={15} />
            <span>
              Chi nhánh này đang dùng <b>{existingActiveBankForBranch.accountName}</b> (
              {resolveBankDisplayName(
                existingActiveBankForBranch.bankCode,
                existingActiveBankForBranch.bankName
              )}{' '}
              · {existingActiveBankForBranch.maskedAccountNumber ?? '—'}). Khi kích hoạt tài khoản
              mới, tài khoản cũ phải có số dư 0 đ và sẽ tự động tạm ngưng.
            </span>
          </div>
        )}

        {shouldPreviewQr && previewQrUrl && (
          <div className="fa-qr-preview-box fa-grid-wide">
            <img src={previewQrUrl} alt="VietQR xem trước" className="fa-qr-preview-img" />
            <div className="fa-qr-preview-info">
              <b>Quét thử mã QR</b>
              <p>
                Mở ứng dụng ngân hàng quét thử để kiểm tra đúng tên chủ tài khoản{' '}
                <b>{cleanedHolderName}</b>.
              </p>
              <label className="fa-qr-confirm-check">
                <input
                  type="checkbox"
                  checked={manualAccountVerified}
                  onChange={(e) => onChangeManualVerified(e.target.checked)}
                />
                <span>Xác nhận đúng số tài khoản</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
