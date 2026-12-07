import React, { useEffect, useState } from 'react';
import { X, Pencil, AlertCircle, Save } from 'lucide-react';
import type { ProductionOrderItem } from '../../types/production.types';
import { productionApi } from '../../api/productionApi';
import './EditProductionOrderModal.css';

interface EditProductionOrderModalProps {
  order: ProductionOrderItem | null;
  onClose: () => void;
  onUpdated: (order: ProductionOrderItem) => Promise<void> | void;
}

/** Chuyển chuỗi thời gian ISO sang giá trị `YYYY-MM-DDTHH:mm` theo múi giờ local cho input `datetime-local`. */
const toDateTimeLocalValue = (iso?: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Modal cập nhật phiếu sản xuất (`EditProductionOrderModal`).
 * Chỉ cho phép chỉnh sửa ngày tạo (`createdAt`) và ghi chú (`note`), giữ nguyên sản phẩm, số lượng và tồn kho.
 */
export const EditProductionOrderModal: React.FC<EditProductionOrderModalProps> = ({
  order,
  onClose,
  onUpdated,
}) => {
  const [createdAtInput, setCreatedAtInput] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    if (!order) return;
    setCreatedAtInput(toDateTimeLocalValue(order.createdAt));
    setNote(order.note ?? '');
    setErrorMessage('');
    setIsSubmitting(false);
  }, [order]);

  if (!order) return null;

  /** Kiểm tra dữ liệu ngày tạo/ghi chú và gửi yêu cầu PUT `/api/productions/{id}` lên Backend. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!createdAtInput.trim()) {
      setErrorMessage('Vui lòng chọn thời gian tạo phiếu.');
      return;
    }

    const parsedDate = new Date(createdAtInput);
    if (Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Thời gian tạo phiếu không hợp lệ.');
      return;
    }

    try {
      setIsSubmitting(true);
      const updated = await productionApi.updateProductionOrder(order.id, {
        createdAt: parsedDate.toISOString(),
        note: note.trim() || null,
      });
      await onUpdated(updated);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Không thể cập nhật phiếu sản xuất.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="custom-modal-backdrop" onClick={() => !isSubmitting && onClose()}>
      <div className="custom-modal-box epom-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="custom-modal-header epom-header">
          <div className="epom-header-left">
            <Pencil size={18} color="#0F766E" />
            <h3 className="epom-title">Sửa phiếu sản xuất</h3>
            <span className="epom-code-badge">{order.code}</span>
          </div>
          <button
            type="button"
            className="custom-modal-close"
            onClick={onClose}
            disabled={isSubmitting}
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="epom-body">
            <div className="epom-summary-card">
              <div className="epom-summary-row">
                <span className="epom-summary-label">Sản phẩm</span>
                <span className="epom-summary-value">
                  {order.productCode ? `${order.productCode} - ` : ''}
                  {order.productName}
                </span>
              </div>
              <div className="epom-summary-row">
                <span className="epom-summary-label">Số lượng sản xuất</span>
                <span className="epom-summary-value">
                  {order.quantity.toLocaleString('vi-VN')} {order.baseUnit}
                </span>
              </div>
            </div>

            <div className="epom-field-card">
              <div className="epom-field">
                <label htmlFor="edit-production-created-at" className="epom-label">
                  Thời gian tạo <span className="epom-required">*</span>
                </label>
                <input
                  id="edit-production-created-at"
                  type="datetime-local"
                  className="epom-input"
                  value={createdAtInput}
                  onChange={(e) => setCreatedAtInput(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="epom-field">
                <label htmlFor="edit-production-note" className="epom-label">
                  Ghi chú
                </label>
                <textarea
                  id="edit-production-note"
                  className="epom-textarea"
                  rows={3}
                  maxLength={1000}
                  placeholder="Nhập ghi chú cho phiếu sản xuất..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {errorMessage && (
              <div role="alert" className="epom-error">
                <AlertCircle size={15} />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          <div className="epom-footer">
            <button
              type="button"
              className="btn-secondary-white epom-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn-primary-teal epom-btn"
              disabled={isSubmitting}
            >
              <Save size={15} />
              <span>{isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
