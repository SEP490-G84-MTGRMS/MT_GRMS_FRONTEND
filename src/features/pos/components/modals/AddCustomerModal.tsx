import { useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Loader2, AlertCircle, X } from 'lucide-react';
import type { Customer } from '../../types/pos.types';
import { customerApi } from '../../../customer-crm/api/customerApi';
import { extractPosApiError } from '../../api/posOrderApi';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (customer: Customer) => void;
}

/** Modal tạo mới khách hàng nhanh ngay trên màn hình bán hàng POS (gọi POST /api/customers). */
export const AddCustomerModal: FC<Props> = ({ isOpen, onClose, onSave }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  /** Kiểm tra dữ liệu đầu vào và gọi API tạo khách hàng mới, sau đó chọn luôn cho đơn hàng hiện tại. */
  const handleSubmit = async () => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const trimmedName = name.trim();
    const normalizedPhone = phone.trim().replace(/[\s().-]/g, '');
    const trimmedEmail = email.trim();
    const trimmedAddress = address.trim();

    if (!trimmedName || !normalizedPhone) {
      setErrorMessage('Vui lòng nhập Tên khách hàng và Điện thoại.');
      return;
    }

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setErrorMessage('Tên khách hàng phải có từ 2 đến 100 ký tự.');
      return;
    }

    if (!/^(0|\+84)[35789]\d{8}$/.test(normalizedPhone)) {
      setErrorMessage('Số điện thoại Việt Nam không đúng định dạng (10 số, bắt đầu 03/05/07/08/09).');
      return;
    }

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Email không đúng định dạng.');
      return;
    }

    if (trimmedAddress.length > 255) {
      setErrorMessage('Địa chỉ tối đa 255 ký tự.');
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await customerApi.createCustomer({
        fullName: trimmedName,
        phoneNumber: normalizedPhone,
        email: trimmedEmail || undefined,
        address: trimmedAddress || undefined,
      });

      const createdMeta = created as { code?: string; customerCode?: string };
      const newCust: Customer = {
        id: created.id,
        code: createdMeta.code || createdMeta.customerCode || `KH${Math.floor(100000 + Math.random() * 900000)}`,
        name: created.fullName || trimmedName,
        phone: created.phoneNumber || normalizedPhone,
        email: created.email || trimmedEmail || undefined,
        address: created.address || trimmedAddress || undefined,
        loyaltyPoints: created.loyaltyPoints ?? 0,
        debtCount: 0,
        currentDebt: created.currentDebtAR ?? 0,
      };

      onSave(newCust);
      setName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setErrorMessage(null);
      onClose();
    } catch (err: unknown) {
      setErrorMessage(extractPosApiError(err, 'Không thể lưu khách hàng. Vui lòng thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleSubmit();
  };

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog pos-kv-clean-modal" style={{ maxWidth: 480 }}>
        <div className="pos-kv-clean-modal-header">
          <h3>Thêm khách hàng</h3>
          <button
            type="button"
            className="pos-kv-clean-modal-close"
            onClick={onClose}
            aria-label="Đóng"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleFormSubmit}>
          <div className="pos-kv-clean-modal-body">
            {errorMessage && (
              <div role="alert" className="pos-add-customer-error" style={{ marginBottom: 16 }}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pos-kv-form-col">
              <div className="pos-kv-field">
                <label>Tên khách hàng *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  placeholder="Bắt buộc"
                  className="pos-kv-line-input"
                  autoFocus
                />
              </div>

              <div className="pos-kv-field">
                <label>Điện thoại *</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={20}
                  autoComplete="tel"
                  placeholder="VD: 0912345678"
                  className="pos-kv-line-input"
                />
              </div>

              <div className="pos-kv-field">
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={100}
                  placeholder="Không bắt buộc"
                  className="pos-kv-line-input"
                />
              </div>

              <div className="pos-kv-field">
                <label>Địa chỉ</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  maxLength={255}
                  placeholder="Số nhà, đường, phường/xã, quận/huyện"
                  className="pos-kv-line-input"
                />
              </div>
            </div>
          </div>

          <div className="pos-kv-clean-modal-footer">
            <button
              type="button"
              className="pos-kv-btn-cancel"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Bỏ qua
            </button>
            <button
              type="submit"
              className="pos-kv-btn-save"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>Lưu</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
