import { useState, type FC, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalShell, SelectDropdown } from '../../../../components/common';
import type {
  CreateEInvoiceFromOrderRequest,
  EInvoiceBuyerType,
  EInvoiceDto,
  SePayPaymentMethod,
  TaxRevenueBookRowDto,
  UpdateEInvoiceBuyerRequest,
} from '../../types/householdTax';
import {
  BUYER_TAX_CODE_REGEX,
  CCCD_REGEX,
  INVOICE_SYMBOL_REGEX,
  parsePaymentMethodCode,
  PAYMENT_METHOD_OPTIONS,
  syncInvoiceSymbolYear,
  TAX_FIELD_MAX_LENGTHS,
  todayIsoDate,
} from './taxModalConstants';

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
  const initialPayment = parsePaymentMethodCode(
    isEdit && invoice ? invoice.paymentMethod : orderRow?.paymentMethod,
  );
  const initialDate =
    isEdit && invoice
      ? invoice.invoiceDate.slice(0, 10)
      : (orderRow?.documentDate.slice(0, 10) || todayIsoDate());
  const rawInitialSymbol = isEdit && invoice ? invoice.invoiceSymbol || defaultSymbol : defaultSymbol;
  const initialSymbol = isEdit
    ? rawInitialSymbol
    : (syncInvoiceSymbolYear(rawInitialSymbol, initialDate) ?? rawInitialSymbol);

  const [invoiceSymbol, setInvoiceSymbol] = useState(initialSymbol);
  const [isSymbolCustomized, setIsSymbolCustomized] = useState(
    !INVOICE_SYMBOL_REGEX.test(initialSymbol.trim()),
  );
  const [invoiceDate, setInvoiceDate] = useState(initialDate);
  const [paymentMethod, setPaymentMethod] = useState<SePayPaymentMethod | ''>(initialPayment);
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
  const [buyerCode] = useState(isEdit && invoice ? (invoice.buyerCode ?? '') : '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleInvoiceDateChange = (nextDate: string) => {
    setInvoiceDate(nextDate);
    if (!isSymbolCustomized) {
      const synced = syncInvoiceSymbolYear(invoiceSymbol, nextDate);
      if (synced) {
        setInvoiceSymbol(synced);
      }
    }
  };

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

    const normalizedSymbol = invoiceSymbol.trim().toUpperCase();
    if (!normalizedSymbol || normalizedSymbol.length > 10 || !INVOICE_SYMBOL_REGEX.test(normalizedSymbol)) {
      setErrorMsg('Ký hiệu hóa đơn hộ kinh doanh phải bắt đầu bằng 2C, hai chữ số năm và chữ ký hiệu (ví dụ: 2C26MMT).');
      return;
    }
    if (!invoiceDate.trim()) {
      setErrorMsg('Vui lòng chọn ngày lập hóa đơn.');
      return;
    }
    if (!paymentMethod) {
      setErrorMsg('Vui lòng chọn hình thức thanh toán trước khi lưu hóa đơn điện tử.');
      return;
    }

    if (buyerType === 'Company') {
      if (!buyerLegalName.trim()) {
        setErrorMsg('Khách hàng doanh nghiệp cần nhập Tên đơn vị.');
        return;
      }
      if (!buyerTaxCode.trim() || !BUYER_TAX_CODE_REGEX.test(buyerTaxCode.trim())) {
        setErrorMsg('Mã số thuế doanh nghiệp phải gồm đúng 10 hoặc 13 chữ số.');
        return;
      }
      if (!buyerAddress.trim()) {
        setErrorMsg('Khách hàng doanh nghiệp cần nhập Địa chỉ xuất hóa đơn.');
        return;
      }
    } else {
      if (!buyerName.trim()) {
        setErrorMsg('Vui lòng nhập Họ tên người mua.');
        return;
      }
      if (buyerNationalId.trim() && !CCCD_REGEX.test(buyerNationalId.trim())) {
        setErrorMsg('Số căn cước công dân của người mua phải gồm đúng 12 chữ số.');
        return;
      }
    }

    try {
      const cleanedBuyerName =
        buyerType === 'Company' && buyerName.trim() === 'Khách lẻ không lấy hóa đơn'
          ? null
          : buyerName.trim() || null;

      const payload: UpdateEInvoiceBuyerRequest = {
        invoiceSymbol: normalizedSymbol,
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
        buyerCode: buyerCode.trim() || null,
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
    <ModalShell
      open
      onClose={onClose}
      titleId="buyer-modal-title"
      title={
        isEdit
          ? `Cập nhật thông tin hóa đơn ${invoice?.referenceCode ?? ''}`
          : `Lập hóa đơn điện tử từ đơn ${orderRow?.documentCode ?? ''}`
      }
      subtitle="Kiểm tra kỹ thông tin người mua để đảm bảo hợp lệ khi xuất gói tệp nộp cổng hóa đơn."
      isBusy={isSaving}
      onSubmit={(e) => void handleSubmit(e)}
      footer={
        <>
          <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="tax-btn tax-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Tạo hóa đơn điện tử'}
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

      <div className="tax-form-grid tax-form-grid--3">
        <div className="tax-field-group">
          <label className="tax-label" htmlFor="einvoice-symbol">
            Ký hiệu hóa đơn <span className="tax-req">*</span>
          </label>
          <input
            id="einvoice-symbol"
            type="text"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.invoiceSymbol}
            value={invoiceSymbol}
            onChange={(e) => {
              const nextVal = e.target.value;
              setInvoiceSymbol(nextVal);
              setIsSymbolCustomized(!INVOICE_SYMBOL_REGEX.test(nextVal.trim()));
            }}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="einvoice-date">
            Ngày lập hóa đơn <span className="tax-req">*</span>
          </label>
          <input
            id="einvoice-date"
            type="date"
            className="tax-input"
            value={invoiceDate}
            onChange={(e) => handleInvoiceDateChange(e.target.value)}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="einvoice-payment">
            Hình thức thanh toán <span className="tax-req">*</span>
          </label>
          <SelectDropdown
            id="einvoice-payment"
            ariaLabel="Hình thức thanh toán"
            fullWidth
            value={paymentMethod}
            options={
              paymentMethod
                ? PAYMENT_METHOD_OPTIONS
                : [{ value: '', label: 'Chọn hình thức thanh toán...' }, ...PAYMENT_METHOD_OPTIONS]
            }
            onChange={(next) => setPaymentMethod(next as SePayPaymentMethod | '')}
          />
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
                Tên đơn vị <span className="tax-req">*</span>
              </label>
              <input
                id="buyer-legal-name"
                type="text"
                className="tax-input"
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerLegalName}
                placeholder="Ví dụ: Công ty TNHH Thương mại Minh Tâm"
                value={buyerLegalName}
                onChange={(e) => setBuyerLegalName(e.target.value)}
              />
            </div>
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="buyer-tax-code">
                Mã số thuế <span className="tax-req">*</span>
              </label>
              <input
                id="buyer-tax-code"
                type="text"
                className="tax-input"
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerTaxCode}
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
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerName}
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
                Họ tên người mua <span className="tax-req">*</span>
              </label>
              <input
                id="buyer-personal-name"
                type="text"
                className="tax-input"
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerName}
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
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerNationalId}
                placeholder="12 chữ số (nếu khách cung cấp)"
                value={buyerNationalId}
                onChange={(e) => setBuyerNationalId(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="tax-field-group tax-field-span-2">
          <label className="tax-label" htmlFor="buyer-address">
            Địa chỉ người mua {buyerType === 'Company' && <span className="tax-req">*</span>}
          </label>
          <input
            id="buyer-address"
            type="text"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerAddress}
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
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerEmail}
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
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerPhone}
            placeholder="0901234567"
            value={buyerPhone}
            onChange={(e) => setBuyerPhone(e.target.value)}
          />
        </div>
      </div>
    </ModalShell>
  );
};

export const EInvoiceBuyerModal: FC<EInvoiceBuyerModalProps> = ({ open, ...rest }) => {
  if (!open) return null;
  const key = `${rest.mode}-${rest.invoice?.id ?? rest.orderRow?.sourceId ?? 'new'}-${rest.defaultSymbol}`;
  return <EInvoiceBuyerModalForm key={key} {...rest} />;
};
