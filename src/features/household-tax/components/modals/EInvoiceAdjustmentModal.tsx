import { useState, type FC, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalShell, MoneyInput } from '../../../../components/common';
import { MAX_SAFE_MONEY_AMOUNT } from '../../../../components/common/MoneyInput';
import type {
  CreateAdjustmentEInvoiceRequest,
  EInvoiceAdjustmentType,
  EInvoiceDto,
} from '../../types/householdTax';
import {
  BUYER_TAX_CODE_REGEX,
  CCCD_REGEX,
  TAX_FIELD_MAX_LENGTHS,
  todayIsoDate,
} from './taxModalConstants';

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
  const originDate = originInvoice.invoiceDate.slice(0, 10);
  const today = todayIsoDate();
  const [adjustmentType, setAdjustmentType] = useState<EInvoiceAdjustmentType>('Increase');
  const [amountValue, setAmountValue] = useState<number>(0);
  const [vatTaxable, setVatTaxable] = useState(originInvoice.vatTaxable);
  const [invoiceDate, setInvoiceDate] = useState(originDate > today ? originDate : today);
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [buyerName, setBuyerName] = useState(originInvoice.buyerName ?? '');
  const [buyerLegalName, setBuyerLegalName] = useState(originInvoice.buyerLegalName ?? '');
  const [buyerTaxCode, setBuyerTaxCode] = useState(originInvoice.buyerTaxCode ?? '');
  const [buyerNationalId, setBuyerNationalId] = useState(originInvoice.buyerNationalId ?? '');
  const [buyerAddress, setBuyerAddress] = useState(originInvoice.buyerAddress ?? '');
  const [buyerEmail, setBuyerEmail] = useState(originInvoice.buyerEmail ?? '');
  const [buyerPhone, setBuyerPhone] = useState(originInvoice.buyerPhone ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isInfoOnly = adjustmentType === 'Info';
  const isCompany = originInvoice.buyerType === 'Company';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const effectiveAmount = isInfoOnly ? 0 : amountValue;
    if (!isInfoOnly && (!Number.isFinite(effectiveAmount) || effectiveAmount <= 0)) {
      setErrorMsg('Số tiền điều chỉnh tăng hoặc giảm phải lớn hơn 0 đồng.');
      return;
    }
    if (!isInfoOnly && effectiveAmount > MAX_SAFE_MONEY_AMOUNT) {
      setErrorMsg(`Số tiền điều chỉnh không được vượt quá ${MAX_SAFE_MONEY_AMOUNT.toLocaleString('vi-VN')} đồng.`);
      return;
    }
    const trimmedDate = invoiceDate.trim();
    if (!trimmedDate) {
      setErrorMsg('Vui lòng chọn ngày lập hóa đơn điều chỉnh.');
      return;
    }
    if (originDate && trimmedDate < originDate) {
      setErrorMsg('Ngày lập hóa đơn điều chỉnh không được sớm hơn ngày phát hành hóa đơn gốc.');
      return;
    }
    if (!adjustmentReason.trim()) {
      setErrorMsg('Vui lòng nhập nội dung hoặc lý do điều chỉnh hóa đơn.');
      return;
    }
    if (isCompany) {
      if (!buyerLegalName.trim()) {
        setErrorMsg('Tên đơn vị mua hàng không được để trống.');
        return;
      }
      if (!buyerTaxCode.trim() || !BUYER_TAX_CODE_REGEX.test(buyerTaxCode.trim())) {
        setErrorMsg('Mã số thuế doanh nghiệp phải gồm đúng 10 hoặc 13 chữ số.');
        return;
      }
      if (!buyerAddress.trim()) {
        setErrorMsg('Địa chỉ doanh nghiệp không được để trống.');
        return;
      }
    } else if (buyerNationalId.trim() && !CCCD_REGEX.test(buyerNationalId.trim())) {
      setErrorMsg('Số căn cước công dân phải gồm đúng 12 chữ số.');
      return;
    }

    try {
      await onSubmit({
        originalInvoiceId: originInvoice.id,
        adjustmentType,
        amount: effectiveAmount,
        vatTaxable,
        invoiceDate,
        adjustmentReason: adjustmentReason.trim(),
        paymentMethod: originInvoice.paymentMethod,
        buyerType: originInvoice.buyerType,
        buyerName: buyerName.trim() || null,
        buyerLegalName: isCompany ? buyerLegalName.trim() || null : null,
        buyerTaxCode: isCompany ? buyerTaxCode.trim() || null : null,
        buyerNationalId: !isCompany ? buyerNationalId.trim() || null : null,
        buyerAddress: buyerAddress.trim() || null,
        buyerEmail: buyerEmail.trim() || null,
        buyerPhone: buyerPhone.trim() || null,
        buyerCode: originInvoice.buyerCode,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lập hóa đơn điều chỉnh.');
    }
  };

  return (
    <ModalShell
      open
      onClose={onClose}
      titleId="adjust-modal-title"
      title="Lập hóa đơn điều chỉnh"
      subtitle={
        <>
          Điều chỉnh cho hóa đơn gốc <strong>{originInvoice.referenceCode}</strong> (Số {originInvoice.invoiceNumber ?? 'chưa ghi'})
        </>
      }
      isBusy={isSaving}
      onSubmit={(e) => void handleSubmit(e)}
      footer={
        <>
          <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="tax-btn tax-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang tạo...' : 'Tạo hóa đơn điều chỉnh'}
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
                setAmountValue(0);
              }}
            />
            <span>Điều chỉnh thông tin</span>
          </label>
        </div>
      </div>

      <div className="tax-form-grid">
        <div className="tax-field-group">
          <label className="tax-label" htmlFor="adjust-amount">
            Số tiền điều chỉnh (VNĐ) {!isInfoOnly && <span className="tax-req">*</span>}
          </label>
          <MoneyInput
            id="adjust-amount"
            value={isInfoOnly ? 0 : amountValue}
            disabled={isInfoOnly}
            showWords={!isInfoOnly}
            className="tax-money-input"
            placeholder={isInfoOnly ? 'Khóa 0 đồng khi chỉnh thông tin' : 'Ví dụ: 50.000'}
            onChange={(val) => setAmountValue(val)}
          />
          {isInfoOnly && (
            <small className="tax-field-hint">Điều chỉnh thông tin không làm thay đổi doanh thu tính thuế (tự động khóa 0 đồng).</small>
          )}
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="adjust-date">
            Ngày lập hóa đơn điều chỉnh <span className="tax-req">*</span>
          </label>
          <input
            id="adjust-date"
            type="date"
            className="tax-input"
            min={originDate || undefined}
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
            Lý do / Nội dung điều chỉnh <span className="tax-req">*</span>
          </label>
          <textarea
            id="adjust-reason"
            className="tax-textarea"
            rows={3}
            maxLength={TAX_FIELD_MAX_LENGTHS.adjustmentReason}
            placeholder="Ví dụ: Điều chỉnh sai sót địa chỉ người mua hoặc bổ sung tiền hàng giao thiếu"
            value={adjustmentReason}
            onChange={(e) => setAdjustmentReason(e.target.value)}
          />
        </div>

        {isCompany && (
          <>
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-legal-name">
                Tên đơn vị <span className="tax-req">*</span>
              </label>
              <input
                id="adjust-legal-name"
                type="text"
                className="tax-input"
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerLegalName}
                value={buyerLegalName}
                onChange={(e) => setBuyerLegalName(e.target.value)}
              />
            </div>
            <div className="tax-field-group">
              <label className="tax-label" htmlFor="adjust-tax-code">
                Mã số thuế đơn vị <span className="tax-req">*</span>
              </label>
              <input
                id="adjust-tax-code"
                type="text"
                className="tax-input"
                maxLength={TAX_FIELD_MAX_LENGTHS.buyerTaxCode}
                value={buyerTaxCode}
                onChange={(e) => setBuyerTaxCode(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="adjust-buyer-name">Tên người mua (cập nhật nếu sai)</label>
          <input
            id="adjust-buyer-name"
            type="text"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerName}
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
          />
        </div>

        {!isCompany && (
          <div className="tax-field-group">
            <label className="tax-label" htmlFor="adjust-cccd">Số CCCD (12 chữ số)</label>
            <input
              id="adjust-cccd"
              type="text"
              className="tax-input"
              maxLength={TAX_FIELD_MAX_LENGTHS.buyerNationalId}
              value={buyerNationalId}
              onChange={(e) => setBuyerNationalId(e.target.value)}
            />
          </div>
        )}

        <div className="tax-field-group tax-field-span-2">
          <label className="tax-label" htmlFor="adjust-buyer-address">
            Địa chỉ người mua {isCompany && <span className="tax-req">*</span>}
          </label>
          <input
            id="adjust-buyer-address"
            type="text"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerAddress}
            value={buyerAddress}
            onChange={(e) => setBuyerAddress(e.target.value)}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="adjust-buyer-email">Thư điện tử</label>
          <input
            id="adjust-buyer-email"
            type="email"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerEmail}
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
          />
        </div>

        <div className="tax-field-group">
          <label className="tax-label" htmlFor="adjust-buyer-phone">Số điện thoại</label>
          <input
            id="adjust-buyer-phone"
            type="text"
            className="tax-input"
            maxLength={TAX_FIELD_MAX_LENGTHS.buyerPhone}
            value={buyerPhone}
            onChange={(e) => setBuyerPhone(e.target.value)}
          />
        </div>
      </div>
    </ModalShell>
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
