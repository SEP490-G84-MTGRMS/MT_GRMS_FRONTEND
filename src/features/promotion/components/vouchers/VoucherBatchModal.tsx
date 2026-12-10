import { useState, useEffect, type FC } from 'react';
import { X } from 'lucide-react';
import type {
  VoucherBatchItem,
  VoucherDiscountType,
} from '../../types/promotion.types';
import {
  promotionApi,
  extractPromotionApiError,
  stripVoucherConfigTag,
} from '../../api/promotionApi';

interface VoucherBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (batchName: string, isEdit: boolean) => Promise<void> | void;
  editingBatch?: VoucherBatchItem | null;
  branches?: Array<{ id: string; name: string }>;
}

/** Modal tạo mới hoặc chỉnh sửa đợt phát hành voucher (hỗ trợ giới hạn chi nhánh và cấu hình gộp khuyến mãi). */
export const VoucherBatchModal: FC<VoucherBatchModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  editingBatch,
  branches = [],
}) => {
  const [name, setName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [prefix, setPrefix] = useState('VOUCHER');
  const [discountType, setDiscountType] = useState<VoucherDiscountType>('FIXED_AMOUNT');
  const [discountValue, setDiscountValue] = useState(20000);
  const [minOrderValue, setMinOrderValue] = useState(150000);
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(undefined);
  const [totalQuantity, setTotalQuantity] = useState(50);
  const [startDate, setStartDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [endDate, setEndDate] = useState(
    () => new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-CA')
  );
  const [description, setDescription] = useState('');
  const [allowWithPromotions, setAllowWithPromotions] = useState(true);
  const [targetBranch, setTargetBranch] = useState('ALL');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setValidationErrors([]);
    if (editingBatch) {
      setName(editingBatch.name);
      setBatchCode(editingBatch.batchCode);
      setPrefix(editingBatch.prefix);
      setDiscountType(editingBatch.discountType);
      setDiscountValue(editingBatch.discountValue);
      setMinOrderValue(editingBatch.minOrderValue);
      setMaxDiscount(editingBatch.maxDiscount ?? undefined);
      setTotalQuantity(editingBatch.totalQuantity);
      setStartDate(editingBatch.startDate);
      setEndDate(editingBatch.endDate);
      setDescription(stripVoucherConfigTag(editingBatch.description));
      setAllowWithPromotions(editingBatch.allowWithPromotions !== false);
      setTargetBranch(editingBatch.branches?.[0] || 'ALL');
    } else {
      setName('');
      setBatchCode('');
      setPrefix('VOUCHER');
      setDiscountType('FIXED_AMOUNT');
      setDiscountValue(20000);
      setMinOrderValue(150000);
      setMaxDiscount(undefined);
      setTotalQuantity(50);
      setStartDate(new Date().toLocaleDateString('en-CA'));
      setEndDate(new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-CA'));
      setDescription('');
      setAllowWithPromotions(true);
      setTargetBranch('ALL');
    }
  }, [editingBatch, isOpen]);

  if (!isOpen) return null;

  /** Validate biểu mẫu, gắn múi giờ VN (+07:00) cho ngày hiệu lực và gọi API tạo/cập nhật đợt voucher. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: string[] = [];
    const isEdit = Boolean(editingBatch);
    if (!name.trim() || name.trim().length > 150) errors.push('Tên đợt voucher phải có từ 1 đến 150 ký tự');
    if (!isEdit && batchCode.trim() && (batchCode.trim().length > 50 || !/^[A-Za-z0-9_-]+$/.test(batchCode.trim()))) {
      errors.push('Mã đợt tối đa 50 ký tự và chỉ gồm chữ, số, _ hoặc -');
    }
    if (!isEdit && (!prefix.trim() || prefix.trim().length > 20 || !/^[A-Za-z0-9_-]+$/.test(prefix.trim()))) {
      errors.push('Tiền tố phải có từ 1 đến 20 ký tự và chỉ gồm chữ, số, _ hoặc -');
    }
    if (discountValue <= 0) errors.push('Giá trị giảm phải lớn hơn 0');
    if (discountType === 'PERCENT' && discountValue > 100) errors.push('Tỷ lệ giảm không được vượt quá 100%');
    if (minOrderValue < 0) errors.push('Đơn tối thiểu không được âm');
    if (maxDiscount != null && maxDiscount <= 0) errors.push('Giảm tối đa phải lớn hơn 0 hoặc để trống');
    if (!isEdit && (!Number.isInteger(totalQuantity) || totalQuantity < 1 || totalQuantity > 10000)) {
      errors.push('Số lượng mã phải là số nguyên từ 1 đến 10.000');
    }
    const today = new Date().toLocaleDateString('en-CA');
    if (!isEdit && startDate < today) errors.push('Ngày bắt đầu không được là ngày trong quá khứ');
    if (!startDate || !endDate || new Date(endDate) <= new Date(startDate)) errors.push('Ngày hết hạn phải sau ngày bắt đầu');
    if (description.trim().length > 1000) errors.push('Ghi chú không quá 1.000 ký tự');
    if (errors.length) {
      setValidationErrors(errors);
      return;
    }
    setValidationErrors([]);

    const cleanDescription = stripVoucherConfigTag(description);
    const trimmedName = name.trim();
    const effectiveStartDate = `${startDate}T00:00:00+07:00`;
    const effectiveEndDate = `${endDate}T23:59:59+07:00`;

    try {
      setIsSubmitting(true);
      if (editingBatch) {
        await promotionApi.updateVoucherBatch(editingBatch.id, {
          name: trimmedName,
          discountType,
          discountValue: Number(discountValue),
          minOrderValue: Number(minOrderValue),
          maxDiscountAmount: maxDiscount ? Number(maxDiscount) : undefined,
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          description: cleanDescription,
          allowWithPromotions,
          targetBranches: targetBranch,
        });
      } else {
        const effectiveBatchCode =
          batchCode.trim().toUpperCase() ||
          `DOT-${prefix.trim().toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

        await promotionApi.createVoucherBatch({
          batchCode: effectiveBatchCode,
          name: trimmedName,
          discountType,
          discountValue: Number(discountValue),
          minOrderValue: Number(minOrderValue),
          maxDiscountAmount: maxDiscount ? Number(maxDiscount) : undefined,
          totalQuantity: Number(totalQuantity),
          startDate: effectiveStartDate,
          endDate: effectiveEndDate,
          prefix: prefix.trim().toUpperCase(),
          description: cleanDescription,
          allowWithPromotions,
          targetBranches: targetBranch,
        });
      }

      await onSaved(trimmedName, isEdit);
      onClose();
    } catch (err: unknown) {
      // Giữ nguyên modal mở và hiển thị rõ lỗi trả về từ BE ngay trong form
      setValidationErrors([extractPromotionApiError(err, 'Không thể lưu đợt voucher vào cơ sở dữ liệu.')]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="promo-modal-overlay">
      <div className="promo-modal-dialog">
        <div className="promo-modal-header">
          <h3>{editingBatch ? 'Chỉnh sửa đợt voucher' : 'Tạo đợt voucher'}</h3>
          <button type="button" onClick={onClose} className="promo-modal-close" title="Đóng" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="promo-modal-form">
          <div className="promo-modal-body">
            {validationErrors.length > 0 && (
              <div role="alert" className="promo-validation-summary">
                <strong>Vui lòng kiểm tra lại thông tin:</strong>
                <ul>
                  {validationErrors.map((error) => <li key={error}>{error}</li>)}
                </ul>
              </div>
            )}
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label form-label-required">Tên đợt Voucher</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Tri ân khách hàng tháng 10..."
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mã đợt (tùy chọn)</label>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  placeholder="Tự sinh nếu để trống"
                  className="form-input font-mono"
                  disabled={Boolean(editingBatch)}
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="form-group">
                <label className="form-label form-label-required">Tiền tố mã</label>
                <input
                  type="text"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="VD: SALE, CHAO, VIP"
                  className="form-input font-mono font-bold"
                  disabled={Boolean(editingBatch)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">Hình thức giảm</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as VoucherDiscountType)}
                  className="form-select-control"
                >
                  <option value="FIXED_AMOUNT">Số tiền cố định (VNĐ)</option>
                  <option value="PERCENT">Phần trăm đơn hàng (%)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">
                  {discountType === 'PERCENT' ? 'Tỷ lệ giảm (%)' : 'Giá trị giảm (VNĐ)'}
                </label>
                <input
                  type="number"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="form-input font-bold"
                  required
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="form-group">
                <label className="form-label form-label-required">Đơn tối thiểu (VNĐ)</label>
                <input
                  type="number"
                  value={minOrderValue}
                  onChange={(e) => setMinOrderValue(Number(e.target.value))}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Giảm tối đa (VNĐ)</label>
                <input
                  type="number"
                  value={maxDiscount ?? ''}
                  onChange={(e) => setMaxDiscount(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="Không giới hạn"
                  className="form-input"
                  min={1}
                />
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">Số lượng mã</label>
                <input
                  type="number"
                  value={totalQuantity}
                  onChange={(e) => setTotalQuantity(Number(e.target.value))}
                  min={editingBatch ? 0 : 1}
                  className="form-input font-bold"
                  disabled={Boolean(editingBatch)}
                  required={!editingBatch}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label form-label-required">Ngày bắt đầu</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label form-label-required">Ngày hết hạn</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Chi nhánh áp dụng</label>
              <select
                value={targetBranch}
                onChange={(e) => setTargetBranch(e.target.value)}
                className="form-select-control"
              >
                <option value="ALL">Toàn hệ thống</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="promo-modal-check-row">
                <input
                  type="checkbox"
                  checked={allowWithPromotions}
                  onChange={(e) => setAllowWithPromotions(e.target.checked)}
                />
                <span>
                  <strong>Cho phép áp dụng cùng khuyến mãi khác (Gộp KM)</strong>
                  <small>
                    Nếu bỏ chọn, mã voucher sẽ không áp dụng được khi đơn hàng đang hưởng khuyến mãi.
                  </small>
                </span>
              </label>
            </div>

            <div className="form-group promo-form-group-last">
              <label className="form-label">Ghi chú</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú mục đích phát hành..."
                rows={2}
                className="form-textarea"
              />
            </div>
          </div>

          <div className="promo-modal-footer">
            <button type="button" onClick={onClose} className="promo-btn-secondary" disabled={isSubmitting}>
              Hủy
            </button>
            <button type="submit" disabled={isSubmitting} className="promo-btn-primary">
              {isSubmitting ? 'Đang lưu...' : editingBatch ? 'Lưu thay đổi' : 'Tạo đợt voucher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
