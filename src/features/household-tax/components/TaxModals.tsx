import { useState, type FC, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { formatDate, formatMoney } from '../../finance/utils/formatters';
import type {
  CreateAdjustmentEInvoiceRequest,
  CreateEInvoiceFromOrderRequest,
  EInvoiceAdjustmentType,
  EInvoiceBuyerType,
  EInvoiceDetailDto,
  EInvoiceDto,
  SePayPaymentMethod,
  TaxProfileResponse,
  TaxRevenueBookRowDto,
  UpdateEInvoiceBuyerRequest,
  UpdateTaxProfileRequest,
} from '../types/householdTax';

const PAYMENT_OPTIONS: ReadonlyArray<{ value: SePayPaymentMethod; label: string }> = [
  { value: 'TM', label: 'Tiền mặt' },
  { value: 'CK', label: 'Chuyển khoản' },
  { value: 'TM/CK', label: 'Tiền mặt / Chuyển khoản' },
  { value: 'KHAC', label: 'Hình thức khác' },
];

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* ── 1. Modal Hồ sơ khai thuế & Ký hiệu hóa đơn ── */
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
  const [taxAuthorityName, setTaxAuthorityName] = useState(profile?.taxAuthorityName ?? '');
  const [taxSignerName, setTaxSignerName] = useState(profile?.taxSignerName ?? '');
  const [defaultInvoiceSymbol, setDefaultInvoiceSymbol] = useState(
    profile?.defaultInvoiceSymbol || '2C26MMT',
  );
  const [taxApprovedDate, setTaxApprovedDate] = useState(profile?.taxApprovedDate ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!defaultInvoiceSymbol.trim()) {
      setErrorMsg('Vui lòng nhập ký hiệu hóa đơn mặc định (ví dụ: 2C26MMT).');
      return;
    }
    try {
      await onSave({
        taxAuthorityName: taxAuthorityName.trim() || null,
        taxSignerName: taxSignerName.trim() || null,
        defaultInvoiceSymbol: defaultInvoiceSymbol.trim().toUpperCase(),
        taxApprovedDate: taxApprovedDate.trim() || null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu hồ sơ thuế.');
    }
  };

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tax-profile-title">
      <form className="tax-modal-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="tax-modal-header">
          <div>
            <h3 id="tax-profile-title">Hồ sơ khai thuế &amp; Ký hiệu hóa đơn</h3>
            <p className="tax-modal-subtitle">
              Thông tin dùng để điền sẵn trên Tờ khai 01/CNKD, Sổ doanh thu và gói Hóa đơn điện tử.
            </p>
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {errorMsg && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {profile && (
            <div className="tax-readonly-box">
              <div><strong>Người nộp thuế:</strong> {profile.taxpayerName || 'Chưa cập nhật'}</div>
              <div><strong>Mã số thuế:</strong> {profile.taxCode || 'Chưa cập nhật trong Cài đặt cửa hàng'}</div>
              <div><strong>Địa chỉ kinh doanh:</strong> {profile.businessLocation || 'Chưa cập nhật'}</div>
            </div>
          )}

          <div className="tax-form-grid">
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="tax-authority-input">Cơ quan thuế quản lý</label>
              <input
                id="tax-authority-input"
                type="text"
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
                className="tax-input"
                placeholder="Ví dụ: Nguyễn Văn An"
                value={taxSignerName}
                onChange={(e) => setTaxSignerName(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="invoice-symbol-input">
                Ký hiệu hóa đơn mặc định <span className="req">*</span>
              </label>
              <input
                id="invoice-symbol-input"
                type="text"
                className="tax-input"
                placeholder="Ví dụ: 2C26MMT"
                value={defaultInvoiceSymbol}
                onChange={(e) => setDefaultInvoiceSymbol(e.target.value)}
              />
              <small className="tax-field-hint">Theo định dạng hóa đơn bán hàng mẫu 2 (ký tự đầu là số 2).</small>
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
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="kv-btn kv-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : 'Lưu hồ sơ thuế'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const TaxProfileModal: FC<TaxProfileModalProps> = ({ open, profile, isSaving, onClose, onSave }) => {
  if (!open) return null;
  const formKey = `${profile?.taxAuthorityName ?? ''}-${profile?.defaultInvoiceSymbol ?? ''}-${profile?.taxApprovedDate ?? ''}`;
  return <TaxProfileModalForm key={formKey} profile={profile} isSaving={isSaving} onClose={onClose} onSave={onSave} />;
};

/* ── 2. Modal Loại trừ đơn hàng nội bộ ── */
interface ExcludeOrderModalProps {
  row: TaxRevenueBookRowDto | null;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => Promise<void>;
}

const ExcludeOrderModalForm: FC<{
  row: TaxRevenueBookRowDto;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => Promise<void>;
}> = ({ row, isSaving, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!reason.trim()) {
      setErrorMsg('Vui lòng nhập rõ lý do loại trừ (ví dụ: Đơn test nội bộ hoặc hủy nhầm).');
      return;
    }
    try {
      await onConfirm(row.sourceId, reason.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể loại trừ đơn hàng.');
    }
  };

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="exclude-order-title">
      <form className="tax-modal-card tax-modal-card--sm" onSubmit={(e) => void handleSubmit(e)}>
        <div className="tax-modal-header">
          <div>
            <h3 id="exclude-order-title">Loại trừ đơn hàng khỏi sổ thuế</h3>
            <p className="tax-modal-subtitle">
              Chứng từ <strong>{row.documentCode}</strong> · Doanh thu thuần {formatMoney(row.netAmount)}
            </p>
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {errorMsg && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="tax-info-banner">
            <Info size={16} />
            <span>
              Đơn hàng bị loại trừ sẽ không cộng vào Doanh thu chịu thuế trên Tờ khai, nhưng vẫn lưu lại dấu vết để đối chiếu khi cần khôi phục.
            </span>
          </div>

          <div className="tax-field-group">
            <label className="tax-label" htmlFor="exclude-reason-input">
              Lý do loại trừ <span className="req">*</span>
            </label>
            <textarea
              id="exclude-reason-input"
              className="tax-textarea"
              rows={3}
              placeholder="Ví dụ: Đơn thử nghiệm máy POS nội bộ ngày khai trương"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="kv-btn kv-btn--danger" disabled={isSaving}>
            {isSaving ? 'Đang xử lý...' : 'Xác nhận loại trừ'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const ExcludeOrderModal: FC<ExcludeOrderModalProps> = ({ row, isSaving, onClose, onConfirm }) => {
  if (!row) return null;
  return <ExcludeOrderModalForm key={row.sourceId} row={row} isSaving={isSaving} onClose={onClose} onConfirm={onConfirm} />;
};

/* ── 3. Modal Tạo / Sửa thông tin người mua Hóa đơn điện tử ── */
interface EInvoiceBuyerModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  orderRow?: TaxRevenueBookRowDto | null;
  invoice?: EInvoiceDto | null;
  defaultSymbol: string;
  isSaving: boolean;
  onClose: () => void;
  onCreate: (req: CreateEInvoiceFromOrderRequest) => Promise<void>;
  onUpdate: (id: string, req: UpdateEInvoiceBuyerRequest) => Promise<void>;
}

const EInvoiceBuyerModalForm: FC<Omit<EInvoiceBuyerModalProps, 'open'>> = ({
  mode,
  orderRow,
  invoice,
  defaultSymbol,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}) => {
  const isEdit = mode === 'edit' && Boolean(invoice);
  const initialPayment: SePayPaymentMethod = isEdit && invoice
    ? invoice.paymentMethod
    : ((orderRow?.paymentMethod as SePayPaymentMethod | null) ?? 'TM');

  const [invoiceSymbol, setInvoiceSymbol] = useState(
    isEdit && invoice ? invoice.invoiceSymbol || defaultSymbol : defaultSymbol,
  );
  const [invoiceDate, setInvoiceDate] = useState(
    isEdit && invoice
      ? invoice.invoiceDate.slice(0, 10)
      : (orderRow?.documentDate.slice(0, 10) || todayIsoDate()),
  );
  const [paymentMethod, setPaymentMethod] = useState<SePayPaymentMethod>(initialPayment);
  const [buyerType, setBuyerType] = useState<EInvoiceBuyerType>(
    isEdit && invoice ? invoice.buyerType : 'Personal',
  );
  const [buyerName, setBuyerName] = useState(
    isEdit && invoice ? (invoice.buyerName ?? '') : 'Khách lẻ không lấy hóa đơn',
  );
  const [buyerLegalName, setBuyerLegalName] = useState(isEdit && invoice ? (invoice.buyerLegalName ?? '') : '');
  const [buyerTaxCode, setBuyerTaxCode] = useState(isEdit && invoice ? (invoice.buyerTaxCode ?? '') : '');
  const [buyerNationalId, setBuyerNationalId] = useState(isEdit && invoice ? (invoice.buyerNationalId ?? '') : '');
  const [buyerAddress, setBuyerAddress] = useState(isEdit && invoice ? (invoice.buyerAddress ?? '') : '');
  const [buyerEmail, setBuyerEmail] = useState(isEdit && invoice ? (invoice.buyerEmail ?? '') : '');
  const [buyerPhone, setBuyerPhone] = useState(isEdit && invoice ? (invoice.buyerPhone ?? '') : '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBuyerTypeChange = (nextType: EInvoiceBuyerType) => {
    setBuyerType(nextType);
    if (nextType === 'Company' && buyerName === 'Khách lẻ không lấy hóa đơn') {
      setBuyerName('');
    } else if (nextType === 'Personal' && !buyerName.trim() && !isEdit) {
      setBuyerName('Khách lẻ không lấy hóa đơn');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (buyerType === 'Company') {
      if (!buyerLegalName.trim()) {
        setErrorMsg('Khách hàng doanh nghiệp cần nhập Tên đơn vị.');
        return;
      }
      if (!buyerTaxCode.trim()) {
        setErrorMsg('Khách hàng doanh nghiệp cần nhập Mã số thuế.');
        return;
      }
      if (!buyerAddress.trim()) {
        setErrorMsg('Khách hàng doanh nghiệp cần nhập Địa chỉ xuất hóa đơn.');
        return;
      }
    } else if (!buyerName.trim() && !buyerNationalId.trim()) {
      setErrorMsg('Vui lòng nhập Tên người mua hoặc Số căn cước công dân.');
      return;
    }

    try {
      const cleanedBuyerName =
        buyerType === 'Company' && buyerName.trim() === 'Khách lẻ không lấy hóa đơn'
          ? null
          : buyerName.trim() || null;

      const payload: UpdateEInvoiceBuyerRequest = {
        invoiceSymbol: invoiceSymbol.trim().toUpperCase(),
        invoiceDate,
        paymentMethod,
        buyerType,
        buyerName: cleanedBuyerName,
        buyerLegalName: buyerType === 'Company' ? buyerLegalName.trim() || null : null,
        buyerTaxCode: buyerType === 'Company' ? buyerTaxCode.trim() || null : null,
        buyerNationalId: buyerType === 'Personal' ? buyerNationalId.trim() || null : null,
        buyerAddress: buyerAddress.trim() || null,
        buyerEmail: buyerEmail.trim() || null,
        buyerPhone: buyerPhone.trim() || null,
      };

      if (isEdit && invoice) {
        await onUpdate(invoice.id, payload);
      } else if (orderRow) {
        await onCreate({ orderId: orderRow.sourceId, ...payload });
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu hóa đơn điện tử.');
    }
  };

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="buyer-modal-title">
      <form className="tax-modal-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="tax-modal-header">
          <div>
            <h3 id="buyer-modal-title">
              {isEdit
                ? `Cập nhật thông tin hóa đơn ${invoice?.referenceCode ?? ''}`
                : `Lập hóa đơn điện tử từ đơn ${orderRow?.documentCode ?? ''}`}
            </h3>
            <p className="tax-modal-subtitle">
              Kiểm tra kỹ thông tin người mua để đảm bảo hợp lệ khi xuất gói tệp nộp cổng hóa đơn.
            </p>
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {errorMsg && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="tax-form-grid tax-form-grid--3">
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="einvoice-symbol">Ký hiệu hóa đơn</label>
              <input
                id="einvoice-symbol"
                type="text"
                className="tax-input"
                value={invoiceSymbol}
                onChange={(e) => setInvoiceSymbol(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="einvoice-date">Ngày lập hóa đơn</label>
              <input
                id="einvoice-date"
                type="date"
                className="tax-input"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="einvoice-payment">Hình thức thanh toán</label>
              <select
                id="einvoice-payment"
                className="tax-select"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as SePayPaymentMethod)}
              >
                {PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="tax-field-group">
            <span className="tax-label">Đối tượng người mua</span>
            <div className="tax-radio-row">
              <label className="tax-radio-chip">
                <input
                  type="radio"
                  name="buyerType"
                  checked={buyerType === 'Personal'}
                  onChange={() => handleBuyerTypeChange('Personal')}
                />
                <span>Khách lẻ / Cá nhân</span>
              </label>
              <label className="tax-radio-chip">
                <input
                  type="radio"
                  name="buyerType"
                  checked={buyerType === 'Company'}
                  onChange={() => handleBuyerTypeChange('Company')}
                />
                <span>Tổ chức / Doanh nghiệp</span>
              </label>
            </div>
          </div>

          <div className="tax-form-grid">
            {buyerType === 'Company' ? (
              <>
                <div className="tax-field-group tax-field-span-2">
                  <label className="tax-label" htmlFor="buyer-legal-name">
                    Tên đơn vị <span className="req">*</span>
                  </label>
                  <input
                    id="buyer-legal-name"
                    type="text"
                    className="tax-input"
                    placeholder="Ví dụ: Công ty TNHH Thương mại Minh Tâm"
                    value={buyerLegalName}
                    onChange={(e) => setBuyerLegalName(e.target.value)}
                  />
                </div>
                <div className="tax-field-group">
                  <label className="tax-label" htmlFor="buyer-tax-code">
                    Mã số thuế <span className="req">*</span>
                  </label>
                  <input
                    id="buyer-tax-code"
                    type="text"
                    className="tax-input"
                    placeholder="Ví dụ: 0312345678"
                    value={buyerTaxCode}
                    onChange={(e) => setBuyerTaxCode(e.target.value)}
                  />
                </div>
                <div className="tax-field-group">
                  <label className="tax-label" htmlFor="buyer-contact-name">Họ tên người mua hàng</label>
                  <input
                    id="buyer-contact-name"
                    type="text"
                    className="tax-input"
                    placeholder="Không bắt buộc"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="tax-field-group">
                  <label className="tax-label" htmlFor="buyer-personal-name">
                    Họ tên người mua <span className="req">*</span>
                  </label>
                  <input
                    id="buyer-personal-name"
                    type="text"
                    className="tax-input"
                    placeholder="Ví dụ: Khách lẻ không lấy hóa đơn"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                  />
                </div>
                <div className="tax-field-group">
                  <label className="tax-label" htmlFor="buyer-cccd">Số căn cước công dân</label>
                  <input
                    id="buyer-cccd"
                    type="text"
                    className="tax-input"
                    placeholder="12 chữ số (nếu khách cung cấp)"
                    value={buyerNationalId}
                    onChange={(e) => setBuyerNationalId(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="tax-field-group tax-field-span-2">
              <label className="tax-label" htmlFor="buyer-address">
                Địa chỉ người mua {buyerType === 'Company' && <span className="req">*</span>}
              </label>
              <input
                id="buyer-address"
                type="text"
                className="tax-input"
                placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="buyer-email">Thư điện tử nhận hóa đơn</label>
              <input
                id="buyer-email"
                type="email"
                className="tax-input"
                placeholder="khachhang@congty.vn"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="buyer-phone">Số điện thoại</label>
              <input
                id="buyer-phone"
                type="text"
                className="tax-input"
                placeholder="0901234567"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="kv-btn kv-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Tạo hóa đơn điện tử'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const EInvoiceBuyerModal: FC<EInvoiceBuyerModalProps> = ({ open, ...rest }) => {
  if (!open) return null;
  const key = `${rest.mode}-${rest.invoice?.id ?? rest.orderRow?.sourceId ?? 'new'}-${rest.defaultSymbol}`;
  return <EInvoiceBuyerModalForm key={key} {...rest} />;
};

/* ── 4. Modal Lập hóa đơn điều chỉnh ── */
interface EInvoiceAdjustmentModalProps {
  originInvoice: EInvoiceDto | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (req: CreateAdjustmentEInvoiceRequest) => Promise<void>;
}

const EInvoiceAdjustmentModalForm: FC<{
  originInvoice: EInvoiceDto;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (req: CreateAdjustmentEInvoiceRequest) => Promise<void>;
}> = ({ originInvoice, isSaving, onClose, onSubmit }) => {
  const [adjustmentType, setAdjustmentType] = useState<EInvoiceAdjustmentType>('Increase');
  const [amountInput, setAmountInput] = useState('');
  const [vatTaxable, setVatTaxable] = useState(originInvoice.vatTaxable);
  const [invoiceDate, setInvoiceDate] = useState(todayIsoDate());
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [buyerAddress, setBuyerAddress] = useState(originInvoice.buyerAddress ?? '');
  const [buyerName, setBuyerName] = useState(originInvoice.buyerName ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isInfoOnly = adjustmentType === 'Info';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedAmount = isInfoOnly ? 0 : Number(amountInput.replace(/[^\d.-]/g, ''));
    if (!isInfoOnly && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setErrorMsg('Số tiền điều chỉnh tăng hoặc giảm phải lớn hơn 0 đồng.');
      return;
    }
    if (!adjustmentReason.trim()) {
      setErrorMsg('Vui lòng nhập nội dung hoặc lý do điều chỉnh hóa đơn.');
      return;
    }

    try {
      await onSubmit({
        originalInvoiceId: originInvoice.id,
        adjustmentType,
        amount: parsedAmount,
        vatTaxable,
        invoiceDate,
        adjustmentReason: adjustmentReason.trim(),
        paymentMethod: originInvoice.paymentMethod,
        buyerType: originInvoice.buyerType,
        buyerName: buyerName.trim() || originInvoice.buyerName,
        buyerLegalName: originInvoice.buyerLegalName,
        buyerTaxCode: originInvoice.buyerTaxCode,
        buyerNationalId: originInvoice.buyerNationalId,
        buyerAddress: buyerAddress.trim() || originInvoice.buyerAddress,
        buyerEmail: originInvoice.buyerEmail,
        buyerPhone: originInvoice.buyerPhone,
        buyerCode: originInvoice.buyerCode,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lập hóa đơn điều chỉnh.');
    }
  };

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="adjust-modal-title">
      <form className="tax-modal-card" onSubmit={(e) => void handleSubmit(e)}>
        <div className="tax-modal-header">
          <div>
            <h3 id="adjust-modal-title">Lập hóa đơn điều chỉnh</h3>
            <p className="tax-modal-subtitle">
              Điều chỉnh cho hóa đơn gốc <strong>{originInvoice.referenceCode}</strong> (Số {originInvoice.invoiceNumber ?? 'chưa ghi'})
            </p>
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {errorMsg && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="tax-field-group">
            <span className="tax-label">Loại điều chỉnh</span>
            <div className="tax-radio-row">
              <label className="tax-radio-chip">
                <input
                  type="radio"
                  name="adjustmentType"
                  checked={adjustmentType === 'Increase'}
                  onChange={() => setAdjustmentType('Increase')}
                />
                <span>Điều chỉnh tăng</span>
              </label>
              <label className="tax-radio-chip">
                <input
                  type="radio"
                  name="adjustmentType"
                  checked={adjustmentType === 'Decrease'}
                  onChange={() => setAdjustmentType('Decrease')}
                />
                <span>Điều chỉnh giảm</span>
              </label>
              <label className="tax-radio-chip">
                <input
                  type="radio"
                  name="adjustmentType"
                  checked={adjustmentType === 'Info'}
                  onChange={() => {
                    setAdjustmentType('Info');
                    setAmountInput('0');
                  }}
                />
                <span>Điều chỉnh thông tin</span>
              </label>
            </div>
          </div>

          <div className="tax-form-grid">
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-amount">
                Số tiền điều chỉnh (VNĐ) {!isInfoOnly && <span className="req">*</span>}
              </label>
              <input
                id="adjust-amount"
                type="number"
                min={0}
                step={1000}
                disabled={isInfoOnly}
                className="tax-input"
                placeholder={isInfoOnly ? 'Khóa 0 đồng khi chỉnh thông tin' : 'Ví dụ: 50000'}
                value={isInfoOnly ? '0' : amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
              />
              {isInfoOnly && (
                <small className="tax-field-hint">Điều chỉnh thông tin không làm thay đổi doanh thu tính thuế (tự động khóa 0 đồng).</small>
              )}
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-date">Ngày lập hóa đơn điều chỉnh</label>
              <input
                id="adjust-date"
                type="date"
                className="tax-input"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>

            <div className="tax-field-group tax-field-span-2">
              <label className="tax-checkbox-label">
                <input
                  type="checkbox"
                  checked={vatTaxable}
                  disabled={isInfoOnly}
                  onChange={(e) => setVatTaxable(e.target.checked)}
                />
                <span>Khoản điều chỉnh thuộc nhóm hàng hóa chịu thuế giá trị gia tăng 1%</span>
              </label>
            </div>

            <div className="tax-field-group tax-field-span-2">
              <label className="tax-label" htmlFor="adjust-reason">
                Lý do / Nội dung điều chỉnh <span className="req">*</span>
              </label>
              <textarea
                id="adjust-reason"
                className="tax-textarea"
                rows={3}
                placeholder="Ví dụ: Điều chỉnh sai sót địa chỉ người mua hoặc bổ sung tiền hàng giao thiếu"
                value={adjustmentReason}
                onChange={(e) => setAdjustmentReason(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-buyer-name">Tên người mua (cập nhật nếu sai)</label>
              <input
                id="adjust-buyer-name"
                type="text"
                className="tax-input"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
              />
            </div>

            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-buyer-address">Địa chỉ người mua (cập nhật nếu sai)</label>
              <input
                id="adjust-buyer-address"
                type="text"
                className="tax-input"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="kv-btn kv-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang tạo...' : 'Tạo hóa đơn điều chỉnh'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const EInvoiceAdjustmentModal: FC<EInvoiceAdjustmentModalProps> = ({
  originInvoice,
  isSaving,
  onClose,
  onSubmit,
}) => {
  if (!originInvoice) return null;
  return (
    <EInvoiceAdjustmentModalForm
      key={originInvoice.id}
      originInvoice={originInvoice}
      isSaving={isSaving}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
};

/* ── 5. Modal Xác nhận đã nộp cổng Hóa đơn điện tử ── */
interface MarkSubmittedModalProps {
  invoice: EInvoiceDto | null;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (id: string, invoiceNumber: string | null) => Promise<void>;
}

const MarkSubmittedModalForm: FC<{
  invoice: EInvoiceDto;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (id: string, invoiceNumber: string | null) => Promise<void>;
}> = ({ invoice, isSaving, onClose, onConfirm }) => {
  const [invoiceNumber, setInvoiceNumber] = useState(invoice.invoiceNumber ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = invoiceNumber.trim();
    if (trimmed && !/^\d{1,8}$/.test(trimmed)) {
      setErrorMsg('Số hóa đơn chỉ được gồm từ 1 đến 8 chữ số (ví dụ: 00000123).');
      return;
    }
    try {
      await onConfirm(invoice.id, trimmed || null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xác nhận đã nộp.');
    }
  };

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="submit-einvoice-title">
      <form className="tax-modal-card tax-modal-card--sm" onSubmit={(e) => void handleSubmit(e)}>
        <div className="tax-modal-header">
          <div>
            <h3 id="submit-einvoice-title">Xác nhận đã nộp hóa đơn</h3>
            <p className="tax-modal-subtitle">
              Mã tham chiếu <strong>{invoice.referenceCode}</strong> · Ký hiệu {invoice.invoiceSymbol}
            </p>
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {errorMsg && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="tax-info-banner">
            <CheckCircle2 size={16} />
            <span>
              Sau khi xác nhận Đã nộp, hóa đơn sẽ được khóa thông tin người mua. Mọi thay đổi về sau phải lập Hóa đơn điều chỉnh.
            </span>
          </div>

          <div className="tax-field-group">
            <label className="tax-label" htmlFor="submitted-invoice-number">Số hóa đơn cơ quan thuế cấp (nếu có)</label>
            <input
              id="submitted-invoice-number"
              type="text"
              className="tax-input"
              maxLength={8}
              placeholder="Ví dụ: 00000123"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
            />
          </div>
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="kv-btn kv-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang xác nhận...' : 'Xác nhận đã nộp'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const MarkSubmittedModal: FC<MarkSubmittedModalProps> = ({ invoice, isSaving, onClose, onConfirm }) => {
  if (!invoice) return null;
  return <MarkSubmittedModalForm key={invoice.id} invoice={invoice} isSaving={isSaving} onClose={onClose} onConfirm={onConfirm} />;
};

/* ── 6. Modal Xem chi tiết Hóa đơn điện tử ── */
interface EInvoiceDetailModalProps {
  open: boolean;
  detail: EInvoiceDetailDto | null;
  isLoading: boolean;
  onClose: () => void;
}

export const EInvoiceDetailModal: FC<EInvoiceDetailModalProps> = ({
  open,
  detail,
  isLoading,
  onClose,
}) => {
  if (!open) return null;

  const inv = detail?.invoice;

  return (
    <div className="tax-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="detail-einvoice-title">
      <div className="tax-modal-card tax-modal-card--lg">
        <div className="tax-modal-header">
          <div>
            <h3 id="detail-einvoice-title">
              Chi tiết hóa đơn điện tử {inv ? `· ${inv.referenceCode}` : ''}
            </h3>
            {inv && (
              <p className="tax-modal-subtitle">
                Ký hiệu: {inv.invoiceSymbol} · Số hóa đơn: {inv.invoiceNumber || 'Chưa cấp'} · Ngày lập: {formatDate(inv.invoiceDate)}
              </p>
            )}
          </div>
          <button type="button" className="tax-modal-close" onClick={onClose} aria-label="Đóng hộp thoại">
            <X size={18} />
          </button>
        </div>

        <div className="tax-modal-body">
          {isLoading || !inv ? (
            <div className="tax-empty-state">Đang tải chi tiết hóa đơn điện tử...</div>
          ) : (
            <div className="tax-stack-md">
              {!inv.isValidForSePay && inv.validationErrors.length > 0 && (
                <div className="tax-alert-error" role="alert">
                  <AlertTriangle size={16} />
                  <div>
                    <strong>Hóa đơn chưa đạt chuẩn xuất tệp:</strong>
                    <ul className="tax-bullet-list">
                      {inv.validationErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="tax-readonly-box tax-detail-grid">
                <div><strong>Khách hàng:</strong> {inv.buyerLegalName || inv.buyerName || 'Khách lẻ'}</div>
                <div><strong>Mã số thuế / CCCD:</strong> {inv.buyerTaxCode || inv.buyerNationalId || 'Không có'}</div>
                <div><strong>Địa chỉ:</strong> {inv.buyerAddress || 'Không có'}</div>
                <div><strong>Thanh toán:</strong> {PAYMENT_OPTIONS.find((p) => p.value === inv.paymentMethod)?.label || inv.paymentMethod}</div>
                <div><strong>Chi nhánh:</strong> {inv.branchName || 'Mặc định'}</div>
                <div><strong>Tổng tiền thanh toán:</strong> {formatMoney(inv.amount)}</div>
              </div>

              {inv.adjustmentReason && (
                <div className="tax-info-banner">
                  <Info size={16} />
                  <span>
                    <strong>Lý do điều chỉnh:</strong> {inv.adjustmentReason}
                  </span>
                </div>
              )}

              <div className="tax-table-scroll">
                <table className="tax-data-table">
                  <thead>
                    <tr>
                      <th>STT</th>
                      <th>Tên hàng hóa / Nội dung</th>
                      <th>ĐVT</th>
                      <th className="num">SL</th>
                      <th className="num">Đơn giá</th>
                      <th className="num">Chiết khấu</th>
                      <th className="num">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="tax-empty-cell">Không có dòng hàng hóa chi tiết.</td>
                      </tr>
                    ) : (
                      detail.items.map((item) => (
                        <tr key={item.lineNumber}>
                          <td>{item.lineNumber}</td>
                          <td>
                            <div className="tax-cell-strong">{item.itemName}</div>
                            {item.lineType === 2 && <span className="tax-badge tax-badge--info">Hàng khuyến mãi</span>}
                            {item.lineType === 4 && <span className="tax-badge tax-badge--neutral">Diễn giải điều chỉnh</span>}
                          </td>
                          <td>{item.unitName || '—'}</td>
                          <td className="num">{item.quantity}</td>
                          <td className="num">{formatMoney(item.unitPrice)}</td>
                          <td className="num">{formatMoney(item.discountAmount)}</td>
                          <td className="num"><strong>{formatMoney(item.lineTotal)}</strong></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="tax-modal-footer">
          <button type="button" className="kv-btn kv-btn--secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
