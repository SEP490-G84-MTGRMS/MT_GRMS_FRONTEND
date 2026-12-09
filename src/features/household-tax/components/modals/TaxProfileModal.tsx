import { useState, type FC, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { ModalShell } from '../../../../components/common';
import type { TaxProfileResponse, UpdateTaxProfileRequest } from '../../types/householdTax';
import { getFallbackInvoiceSymbol, INVOICE_SYMBOL_REGEX, TAX_CODE_REGEX } from './taxModalConstants';

interface TaxProfileModalProps {
  open: boolean;
  profile: TaxProfileResponse | undefined;
  isSaving: boolean;
  onClose: () => void;
  onSave: (req: UpdateTaxProfileRequest) => Promise<void>;
}

const TaxProfileModalForm: FC<Omit<TaxProfileModalProps, 'open'>> = ({
  profile,
  isSaving,
  onClose,
  onSave,
}) => {
  const [taxCode, setTaxCode] = useState(profile?.taxCode ?? '');
  const [taxAuthorityName, setTaxAuthorityName] = useState(profile?.taxAuthorityName ?? '');
  const [taxSignerName, setTaxSignerName] = useState(profile?.taxSignerName ?? '');
  const [defaultInvoiceSymbol, setDefaultInvoiceSymbol] = useState(
    profile?.defaultInvoiceSymbol || getFallbackInvoiceSymbol(),
  );
  const [taxApprovedDate, setTaxApprovedDate] = useState(profile?.taxApprovedDate ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedTaxCode = taxCode.trim();
    if (trimmedTaxCode && !TAX_CODE_REGEX.test(trimmedTaxCode)) {
      setErrorMsg('Mã số thuế phải gồm 10, 12 (CCCD) hoặc 13 chữ số (có thể kèm hậu tố -001).');
      return;
    }
    const trimmedSymbol = defaultInvoiceSymbol.trim().toUpperCase();
    if (!trimmedSymbol || trimmedSymbol.length > 10 || !INVOICE_SYMBOL_REGEX.test(trimmedSymbol)) {
      setErrorMsg('Ký hiệu hóa đơn hộ kinh doanh phải bắt đầu bằng 2C, hai chữ số năm và chữ ký hiệu (ví dụ: 2C26MMT).');
      return;
    }
    try {
      await onSave({
        taxCode: trimmedTaxCode || null,
        taxAuthorityName: taxAuthorityName.trim() || null,
        taxSignerName: taxSignerName.trim() || null,
        defaultInvoiceSymbol: trimmedSymbol,
        taxApprovedDate: taxApprovedDate.trim() || null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu hồ sơ thuế.');
    }
  };

  return (
    <ModalShell
      open
      onClose={onClose}
      titleId="tax-profile-title"
      title="Hồ sơ khai thuế & Ký hiệu hóa đơn"
      subtitle="Thông tin dùng để điền sẵn trên Tờ khai, Sổ doanh thu và gói Hóa đơn điện tử."
      isBusy={isSaving}
      onSubmit={(e) => void handleSubmit(e)}
      footer={
        <>
          <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="tax-btn tax-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : 'Lưu hồ sơ thuế'}
          </button>
        </>
      }
    >
      {errorMsg && (
        <div className="tax-alert-error" role="alert">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {profile && (
        <div className="tax-readonly-box">
          <div><strong>Người nộp thuế:</strong> {profile.taxpayerName || '—'}</div>
          <div><strong>Địa chỉ kinh doanh:</strong> {profile.businessLocation || '—'}</div>
          {(!profile.taxpayerName || !profile.businessLocation) && (
            <div>
              <Link to="/store-owner/settings" onClick={onClose}>
                Cập nhật tại Cài đặt cửa hàng
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="tax-form-grid">
        <div className="tax-field-group">
          <label className="tax-label" htmlFor="tax-code-input">Mã số thuế (MST / CCCD)</label>
          <input
            id="tax-code-input"
            type="text"
            maxLength={50}
            className="tax-input"
            placeholder="Ví dụ: 0109887766 hoặc 12 số CCCD"
            value={taxCode}
            onChange={(e) => setTaxCode(e.target.value)}
          />
          <small className="tax-field-hint">Nhập MST 10/13 số hoặc CCCD 12 số. Tự động đồng bộ với Cài đặt cửa hàng.</small>
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="tax-authority-input">Cơ quan thuế quản lý</label>
          <input
            id="tax-authority-input"
            type="text"
            maxLength={200}
            className="tax-input"
            placeholder="Ví dụ: Chi cục Thuế khu vực Quận 1"
            value={taxAuthorityName}
            onChange={(e) => setTaxAuthorityName(e.target.value)}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="tax-signer-input">Họ tên người ký tờ khai</label>
          <input
            id="tax-signer-input"
            type="text"
            maxLength={150}
            className="tax-input"
            placeholder="Ví dụ: Nguyễn Văn An"
            value={taxSignerName}
            onChange={(e) => setTaxSignerName(e.target.value)}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="invoice-symbol-input">
            Ký hiệu hóa đơn mặc định <span className="tax-req">*</span>
          </label>
          <input
            id="invoice-symbol-input"
            type="text"
            maxLength={10}
            className="tax-input"
            placeholder="Ví dụ: 2C26MMT"
            value={defaultInvoiceSymbol}
            onChange={(e) => setDefaultInvoiceSymbol(e.target.value)}
          />
          <small className="tax-field-hint">Theo định dạng hóa đơn bán hàng mẫu 2 (bắt đầu bằng 2C).</small>
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="tax-approved-date">Ngày cơ quan thuế chấp nhận</label>
          <input
            id="tax-approved-date"
            type="date"
            className="tax-input"
            value={taxApprovedDate}
            onChange={(e) => setTaxApprovedDate(e.target.value)}
          />
          <small className="tax-field-hint">Hóa đơn không được lập trước ngày này.</small>
        </div>
      </div>
    </ModalShell>
  );
};

export const TaxProfileModal: FC<TaxProfileModalProps> = ({ open, profile, isSaving, onClose, onSave }) => {
  if (!open) return null;
  const formKey = `${profile?.taxCode ?? ''}-${profile?.taxAuthorityName ?? ''}-${profile?.taxSignerName ?? ''}-${profile?.defaultInvoiceSymbol ?? ''}-${profile?.taxApprovedDate ?? ''}`;
  return <TaxProfileModalForm key={formKey} profile={profile} isSaving={isSaving} onClose={onClose} onSave={onSave} />;
};
