import { useEffect, useState, type FC, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  FinanceAccountItem,
  FinanceAccountType,
  SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import {
  SEPAY_SUPPORTED_BANKS,
  VIETQR_BANKS,
  buildVietQrPreviewUrl,
  isValidBankAccountNumber,
  normalizeAccountHolderName,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';
import { createInitialAccountForm } from '../utils/financeAccountHelpers';
import { AccountModalShell } from './AccountModalShell';

export type BankSetupMode = 'manual' | 'sepay';

interface FinanceAccountModalProps {
  isOpen: boolean;
  editingItem: FinanceAccountItem | null;
  form: SaveFinanceAccountPayload;
  bankSetupMode: BankSetupMode;
  manualAccountVerified: boolean;
  banks: FinanceAccountItem[];
  drawers?: FinanceAccountItem[];
  branches: BranchItemResponse[];
  saving: boolean;
  onChangeForm: (next: SaveFinanceAccountPayload) => void;
  onSelectBankSetupMode: (mode: BankSetupMode) => void;
  onChangeManualVerified: (verified: boolean) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}

/**
 * Hộp thoại Thêm mới / Sửa Tài khoản ngân hàng, Két sắt hoặc Két quầy.
 * Hỗ trợ xem trước mã VietQR khi cấu hình tài khoản ngân hàng thủ công.
 */
export const FinanceAccountModal: FC<FinanceAccountModalProps> = ({
  isOpen,
  editingItem,
  form,
  bankSetupMode,
  manualAccountVerified,
  banks,
  drawers = [],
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

  const isBankForm = form.accountType === 'Bank';
  const availableFormBanks = bankSetupMode === 'sepay' ? SEPAY_SUPPORTED_BANKS : VIETQR_BANKS;
  const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
  const cleanedHolderName = (form.accountHolderName ?? '').trim();

  // Kiểm tra định dạng STK, tên chủ tài khoản và phát hiện chi nhánh đã có tài khoản ngân hàng khác đang bật
  const accountNumberError =
    isBankForm &&
    cleanedAccountNumber.length > 0 &&
    !isValidBankAccountNumber(cleanedAccountNumber)
      ? 'Số tài khoản chỉ gồm 6–19 chữ số (không nhập chữ cái, khoảng trắng hoặc ký tự đặc biệt).'
      : '';

  const holderNameError =
    isBankForm && cleanedHolderName.length > 0 && cleanedHolderName.length < 2
      ? 'Tên chủ tài khoản tối thiểu 2 ký tự.'
      : '';

  const existingActiveBankForBranch =
    isBankForm && form.branchId
      ? banks.find((b) => b.branchId === form.branchId && b.isActive && b.id !== editingItem?.id)
      : undefined;

  const branchTills =
    form.accountType === 'Till' && form.branchId
      ? drawers.filter((d) => d.accountType === 'Till' && d.branchId === form.branchId)
      : [];

  const existingActiveSafeForBranch =
    !editingItem && form.accountType === 'Safe' && form.branchId
      ? drawers.find((d) => d.accountType === 'Safe' && d.branchId === form.branchId && d.isActive)
      : undefined;

  // Debounce 400ms để sinh URL ảnh VietQR xem trước khi cấu hình tài khoản ngân hàng chế độ thủ công
  useEffect(() => {
    if (!isOpen || !isBankForm || bankSetupMode !== 'manual') {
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
  }, [isOpen, isBankForm, form.bankCode, bankSetupMode, cleanedAccountNumber, cleanedHolderName]);

  if (!isOpen) return null;

  const previewQrUrl = debouncedPreviewInput ? buildVietQrPreviewUrl(debouncedPreviewInput) : null;

  // Khóa nút lưu khi nhập tài khoản ngân hàng chưa hợp lệ, chưa xác nhận VietQR hoặc chi nhánh đã có Két sắt
  const isBankSubmitDisabled =
    isBankForm &&
    (!isValidBankAccountNumber(cleanedAccountNumber) ||
      cleanedHolderName.length < 2 ||
      (!editingItem && bankSetupMode === 'manual' && !manualAccountVerified));
  const isSafeDuplicateDisabled = Boolean(existingActiveSafeForBranch);

  const title = editingItem
    ? isBankForm
      ? 'Sửa tài khoản ngân hàng'
      : 'Sửa két quỹ'
    : isBankForm
    ? 'Thêm tài khoản ngân hàng'
    : 'Thêm két quỹ';

  let submitLabel = 'Lưu két quỹ';
  if (editingItem) {
    submitLabel = 'Lưu thay đổi';
  } else if (isBankForm) {
    submitLabel = bankSetupMode === 'manual' ? 'Lưu tài khoản' : 'Lưu & kết nối SePay';
  }

  return (
    <AccountModalShell title={title} onClose={onClose}>
      <form onSubmit={onSubmit} className="fa-form-shell">
        <div className="fa-form">
          <label>
            Tên nhận diện
            <input
              required
              placeholder={
                isBankForm
                  ? 'VD: Vietcombank chi nhánh chính'
                  : form.accountType === 'Safe'
                  ? 'VD: Két sắt chi nhánh'
                  : `VD: Két quầy ${branchTills.length + 1}`
              }
              value={form.accountName}
              onChange={(e) => onChangeForm({ ...form, accountName: e.target.value })}
            />
          </label>

          <label>
            Loại
            <select
              disabled={Boolean(editingItem)}
              value={form.accountType}
              onChange={(e) => {
                const nextType = e.target.value as FinanceAccountType;
                const nextBase = createInitialAccountForm(nextType, form.branchId ?? branches[0]?.id ?? null);
                onChangeForm({ ...nextBase, accountName: form.accountName });
              }}
            >
              <option value="Bank">Tài khoản ngân hàng</option>
              <option value="Till">Két quầy (Bán hàng POS)</option>
              <option value="Safe">Két sắt (Bảo mật chi nhánh)</option>
            </select>
          </label>

          {isBankForm ? (
            <>
              {!editingItem && (
                <div className="fa-radio-field wide">
                  <span className="fa-field-label">Hình thức xác nhận</span>
                  <div className="fa-radio-row" role="radiogroup" aria-label="Hình thức xác nhận">
                    <label className="fa-radio-item">
                      <input
                        type="radio"
                        name="bankSetupMode"
                        checked={bankSetupMode === 'manual'}
                        onChange={() => onSelectBankSetupMode('manual')}
                      />
                      <span>VietQR thủ công</span>
                    </label>
                    <label className="fa-radio-item">
                      <input
                        type="radio"
                        name="bankSetupMode"
                        checked={bankSetupMode === 'sepay'}
                        onChange={() => onSelectBankSetupMode('sepay')}
                      />
                      <span>SePay tự động</span>
                    </label>
                  </div>
                  <span className="fa-field-hint">
                    {bankSetupMode === 'manual'
                      ? 'Thu ngân tự kiểm tra tiền về và bấm xác nhận trên POS.'
                      : `Tự động gạch nợ khi có chuyển khoản qua SePay (hỗ trợ ${SEPAY_SUPPORTED_BANKS.length} ngân hàng).`}
                  </span>
                </div>
              )}

              <label>
                Ngân hàng
                <select
                  value={form.bankCode ?? 'VCB'}
                  onChange={(e) => {
                    const bank = availableFormBanks.find((x) => x.code === e.target.value);
                    onChangeManualVerified(false);
                    onChangeForm({ ...form, bankCode: bank?.code, bankName: bank?.shortName });
                  }}
                >
                  {availableFormBanks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.shortName.toUpperCase() === b.code.toUpperCase()
                        ? b.shortName
                        : `${b.shortName} (${b.code})`}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Số tài khoản
                <input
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

              <label>
                Chủ tài khoản
                <input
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

              <label>
                Chi nhánh
                <select
                  required
                  value={form.branchId ?? ''}
                  onChange={(e) => onChangeForm({ ...form, branchId: e.target.value || null })}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              {!editingItem && existingActiveBankForBranch && (
                <div className="fa-branch-replace-note wide">
                  Chi nhánh này đang dùng <b>{existingActiveBankForBranch.accountName}</b> (
                  {resolveBankDisplayName(
                    existingActiveBankForBranch.bankCode,
                    existingActiveBankForBranch.bankName
                  )}{' '}
                  · {existingActiveBankForBranch.maskedAccountNumber}). Kích hoạt tài khoản mới sẽ
                  tự tạm ngưng tài khoản cũ.
                </div>
              )}

              {!editingItem && bankSetupMode === 'manual' && previewQrUrl && (
                <div className="fa-qr-preview-box wide">
                  <img src={previewQrUrl} alt="VietQR xem trước" className="fa-qr-preview-img" />
                  <div className="fa-qr-preview-info">
                    <b>Quét thử mã QR</b>
                    <p>
                      Mở app ngân hàng quét thử để kiểm tra đúng tên chủ tài khoản{' '}
                      <b>{cleanedHolderName}</b>.
                    </p>
                    <label className="fa-qr-confirm-check">
                      <input
                        type="checkbox"
                        checked={manualAccountVerified}
                        onChange={(e) => onChangeManualVerified(e.target.checked)}
                      />
                      <span>Tôi đã kiểm tra và xác nhận đúng số tài khoản</span>
                    </label>
                  </div>
                </div>
              )}
            </>
          ) : (
            <label className="wide">
              Chi nhánh
              <select
                required
                value={form.branchId ?? ''}
                onChange={(e) => onChangeForm({ ...form, branchId: e.target.value })}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {form.accountType === 'Safe' && existingActiveSafeForBranch && (
            <div className="fa-branch-replace-note wide">
              Chi nhánh này đã có két sắt đang hoạt động (<b>{existingActiveSafeForBranch.accountName}</b>).
              Mỗi chi nhánh chỉ duy trì đúng 01 Két sắt; nếu cần thêm quầy bán hàng, hãy chọn loại <b>Két quầy</b>.
            </div>
          )}

          {form.accountType === 'Safe' && !existingActiveSafeForBranch && (
            <div className="fa-form-note wide">
              <b>Két sắt:</b> Dùng để cất giữ tiền nộp ca, chốt doanh thu và chi đổi trả/nhập hàng (mỗi chi nhánh 01 két sắt).
            </div>
          )}

          {form.accountType === 'Till' && (
            <div className="fa-form-note wide">
              <b>Két quầy:</b> Dùng cho thu ngân mở ca và thu chi tiền mặt tại quầy POS. Chi nhánh hiện có{' '}
              <b>{branchTills.length}</b> két quầy — có thể tạo thêm nhiều két quầy để nhiều nhân viên mở ca song song.
            </div>
          )}
        </div>

        <footer className="fa-modal-footer">
          <button type="button" className="fa-btn-cancel" onClick={onClose}>
            Hủy
          </button>
          <button
            type="submit"
            className="fa-primary"
            disabled={saving || isBankSubmitDisabled || isSafeDuplicateDisabled}
          >
            {saving && <Loader2 className="fa-spin" size={15} />}
            <span>{submitLabel}</span>
          </button>
        </footer>
      </form>
    </AccountModalShell>
  );
};
