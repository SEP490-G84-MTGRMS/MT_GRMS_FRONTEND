import { useEffect, useState, type FC, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { SelectDropdown } from '../../../components/common';
import type {
  FinanceAccountItem,
  FinanceAccountType,
  SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import {
  VIETQR_BANKS,
  buildVietQrPreviewUrl,
  isValidBankAccountNumber,
  normalizeAccountHolderName,
  resolveBankDisplayName,
  sanitizeBankAccountNumber,
} from '../../../utils/vietQrHelper';
import { createInitialAccountForm } from '../utils/financeAccountHelpers';
import { AccountModalShell } from './AccountModalShell';

interface FinanceAccountModalProps {
  isOpen: boolean;
  editingItem: FinanceAccountItem | null;
  form: SaveFinanceAccountPayload;
  manualAccountVerified: boolean;
  banks: FinanceAccountItem[];
  drawers?: FinanceAccountItem[];
  branches: BranchItemResponse[];
  saving: boolean;
  onChangeForm: (next: SaveFinanceAccountPayload) => void;
  onChangeManualVerified: (verified: boolean) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}

/**
 * Hộp thoại Thêm mới / Sửa Tài khoản ngân hàng (VietQR động), Két sắt hoặc Két quầy.
 * Hỗ trợ xem trước mã VietQR khi thêm mới và tự khóa trường định danh (chỉ cho đổi tên) khi đã phát sinh giao dịch.
 */
export const FinanceAccountModal: FC<FinanceAccountModalProps> = ({
  isOpen,
  editingItem,
  form,
  manualAccountVerified,
  banks,
  drawers = [],
  branches,
  saving,
  onChangeForm,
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
  const isIdentityLocked = Boolean(editingItem && editingItem.canEditIdentity === false);
  const cleanedAccountNumber = sanitizeBankAccountNumber(form.accountNumber ?? '');
  const cleanedHolderName = (form.accountHolderName ?? '').trim();

  const accountNumberError =
    isBankForm &&
    !isIdentityLocked &&
    cleanedAccountNumber.length > 0 &&
    !isValidBankAccountNumber(cleanedAccountNumber)
      ? 'Số tài khoản chỉ gồm 6–19 chữ số (không nhập chữ cái, khoảng trắng hoặc ký tự đặc biệt).'
      : '';

  const holderNameError =
    isBankForm && !isIdentityLocked && cleanedHolderName.length > 0 && cleanedHolderName.length < 2
      ? 'Tên chủ tài khoản tối thiểu 2 ký tự.'
      : '';

  const existingDefaultBankForBranch =
    isBankForm && form.branchId
      ? banks.find(
          (b) => b.branchId === form.branchId && b.isActive && b.isDefaultForVietQr && b.id !== editingItem?.id
        ) ?? banks.find((b) => b.branchId === form.branchId && b.isActive && b.id !== editingItem?.id)
      : undefined;

  const branchTills =
    form.accountType === 'Till' && form.branchId
      ? drawers.filter((d) => d.accountType === 'Till' && d.branchId === form.branchId)
      : [];

  const existingActiveSafeForBranch =
    !editingItem && form.accountType === 'Safe' && form.branchId
      ? drawers.find((d) => d.accountType === 'Safe' && d.branchId === form.branchId && d.isActive)
      : undefined;
  useEffect(() => {
    if (!isOpen || !isBankForm || Boolean(editingItem)) {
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
  }, [isOpen, isBankForm, editingItem, form.bankCode, cleanedAccountNumber, cleanedHolderName]);

  if (!isOpen) return null;

  const previewQrUrl = debouncedPreviewInput ? buildVietQrPreviewUrl(debouncedPreviewInput) : null;

  const isSubmitDisabled = isIdentityLocked
    ? form.accountName.trim().length === 0
    : isBankForm &&
      (!isValidBankAccountNumber(cleanedAccountNumber) ||
        cleanedHolderName.length < 2 ||
        (!editingItem && !manualAccountVerified));
  const isSafeDuplicateDisabled = Boolean(existingActiveSafeForBranch);

  let title = isBankForm ? 'Thêm tài khoản ngân hàng' : 'Thêm két quỹ';
  if (editingItem) {
    if (isIdentityLocked) {
      title = 'Đổi tên nhận diện';
    } else {
      title = isBankForm ? 'Sửa tài khoản ngân hàng' : 'Sửa két quỹ';
    }
  }

  let submitLabel = isBankForm ? 'Lưu tài khoản' : 'Lưu két quỹ';
  if (editingItem) {
    submitLabel = 'Lưu thay đổi';
  }

  let namePlaceholder = `VD: Két quầy ${branchTills.length + 1}`;
  if (isBankForm) {
    namePlaceholder = 'VD: Vietcombank chi nhánh chính';
  } else if (form.accountType === 'Safe') {
    namePlaceholder = 'VD: Két sắt chi nhánh';
  }

  return (
    <AccountModalShell title={title} onClose={onClose}>
      <form onSubmit={onSubmit} className="fa-form-shell">
        <div className="fa-form">
          {isIdentityLocked && (
            <div className="fa-form-note wide">
              Tài khoản/két đã phát sinh giao dịch nên hệ thống khóa thông tin định danh và chỉ cho
              phép đổi <b>Tên nhận diện</b>.
            </div>
          )}

          <label>
            Tên nhận diện
            <input
              required
              maxLength={150}
              placeholder={namePlaceholder}
              value={form.accountName}
              onChange={(e) => onChangeForm({ ...form, accountName: e.target.value })}
            />
          </label>

          <div className="fa-field">
            <span className="fa-field-label">Loại</span>
            <SelectDropdown
              ariaLabel="Loại quỹ"
              fullWidth
              portal
              disabled={Boolean(editingItem)}
              value={form.accountType}
              options={[
                { value: 'Bank', label: 'Tài khoản ngân hàng' },
                { value: 'Till', label: 'Két quầy (Bán hàng POS)' },
                { value: 'Safe', label: 'Két sắt (Bảo mật chi nhánh)' },
              ]}
              onChange={(val) => {
                const nextType = val as FinanceAccountType;
                const nextBase = createInitialAccountForm(nextType, form.branchId ?? branches[0]?.id ?? null);
                onChangeForm({ ...nextBase, accountName: form.accountName });
              }}
            />
          </div>

          {isBankForm ? (
            <>
              <div className="fa-field">
                <span className="fa-field-label">Ngân hàng</span>
                <SelectDropdown
                  ariaLabel="Ngân hàng"
                  fullWidth
                  portal
                  disabled={isIdentityLocked}
                  value={form.bankCode ?? 'VCB'}
                  options={VIETQR_BANKS.map((b) => ({
                    value: b.code,
                    label:
                      b.shortName.toUpperCase() === b.code.toUpperCase()
                        ? b.shortName
                        : `${b.shortName} (${b.code})`,
                  }))}
                  onChange={(val) => {
                    const bank = VIETQR_BANKS.find((x) => x.code === val);
                    onChangeManualVerified(false);
                    onChangeForm({ ...form, bankCode: bank?.code, bankName: bank?.shortName });
                  }}
                />
              </div>

              <label>
                Số tài khoản
                <input
                  required={!isIdentityLocked}
                  disabled={isIdentityLocked}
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
                  required={!isIdentityLocked}
                  disabled={isIdentityLocked}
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

              <div className="fa-field">
                <span className="fa-field-label">Chi nhánh</span>
                <SelectDropdown
                  ariaLabel="Chi nhánh tài khoản ngân hàng"
                  fullWidth
                  portal
                  disabled={isIdentityLocked}
                  value={form.branchId ?? ''}
                  options={[
                    { value: '', label: 'Toàn cửa hàng (dùng chung mọi chi nhánh)' },
                    ...branches.map((b) => ({ value: b.id, label: b.name })),
                  ]}
                  onChange={(val) => onChangeForm({ ...form, branchId: val || null })}
                />
              </div>

              {!form.branchId && (
                <div className="fa-form-note wide">
                  <b>Tài khoản toàn cửa hàng:</b> Dùng chung cho Sổ quỹ, Chuyển quỹ nội bộ và có thể
                  chọn nhận chuyển khoản VietQR tại quầy POS của mọi chi nhánh.
                </div>
              )}

              {!editingItem && existingDefaultBankForBranch && (
                <div className="fa-branch-replace-note wide">
                  Chi nhánh này đang ưu tiên nhận VietQR qua <b>{existingDefaultBankForBranch.accountName}</b> (
                  {resolveBankDisplayName(
                    existingDefaultBankForBranch.bankCode,
                    existingDefaultBankForBranch.bankName
                  )}{' '}
                  · {existingDefaultBankForBranch.accountNumber || existingDefaultBankForBranch.maskedAccountNumber}). Lưu tài khoản mới sẽ chuyển mặc
                  định nhận VietQR sang tài khoản mới; tài khoản cũ vẫn giữ trạng thái Đang hoạt động trên
                  POS và Sổ quỹ.
                </div>
              )}

              {!editingItem && previewQrUrl && (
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
            <div className="fa-field wide">
              <span className="fa-field-label">Chi nhánh</span>
              <SelectDropdown
                ariaLabel="Chi nhánh két quỹ"
                fullWidth
                portal
                disabled={isIdentityLocked}
                value={form.branchId ?? ''}
                options={branches.map((b) => ({ value: b.id, label: b.name }))}
                onChange={(val) => onChangeForm({ ...form, branchId: val })}
              />
            </div>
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
            disabled={saving || isSubmitDisabled || isSafeDuplicateDisabled}
          >
            {saving && <Loader2 className="fa-spin" size={15} />}
            <span>{submitLabel}</span>
          </button>
        </footer>
      </form>
    </AccountModalShell>
  );
};
