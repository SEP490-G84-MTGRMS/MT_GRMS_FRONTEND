import { useState, useEffect } from 'react';
import type { FC, FormEvent } from 'react';
import { Loader2, AlertCircle, Sparkles, X } from 'lucide-react';
import type { Product } from '../../types/pos.types';
import { posOrderApi, extractPosApiError } from '../../api/posOrderApi';
import { getTodayVnIso } from '../PosCartTable';

interface Props {
  isOpen: boolean;
  branchId: string;
  initialName?: string;
  onClose: () => void;
  onCreated: (product: Product) => void;
}

/** Modal thêm nhanh hàng hóa ngay tại quầy POS kèm nhập tồn ban đầu (không cho bán âm) và tự gợi ý theo mã vạch. */
export const QuickAddProductModal: FC<Props> = ({
  isOpen,
  branchId,
  initialName = '',
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState(initialName);
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [unit, setUnit] = useState('Cái');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [initialStock, setInitialStock] = useState('10');
  const [hasBatches, setHasBatches] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [sellRawByWeight, setSellRawByWeight] = useState(false);
  const [suggestedCategoryId, setSuggestedCategoryId] = useState<string | undefined>(undefined);
  const [suggestionHint, setSuggestionHint] = useState<string | null>(null);
  const [isLookingUpSuggestion, setIsLookingUpSuggestion] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /** Gọi API gợi ý thông tin sản phẩm mẫu theo mã vạch từ dữ liệu chi nhánh khác trong gian hàng. */
  const lookupBarcodeSuggestion = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed || !branchId) return;
    try {
      setIsLookingUpSuggestion(true);
      const suggestion = await posOrderApi.suggestProductByBarcode(trimmed, branchId);
      if (!suggestion) {
        setSuggestionHint(null);
        return;
      }
      if (!name.trim()) {
        setName(suggestion.name);
      }
      setUnit(suggestion.baseUnit || 'Cái');
      if (suggestion.sellingPrice > 0) {
        setSellingPrice(String(suggestion.sellingPrice));
      }
      if (suggestion.costPrice > 0) {
        setCostPrice(String(suggestion.costPrice));
      }
      setHasBatches(Boolean(suggestion.hasBatches));
      setSellRawByWeight(Boolean(suggestion.sellRawByWeight));
      setSuggestedCategoryId(suggestion.categoryId || undefined);
      setSuggestionHint(`Đã tự động gợi ý "${suggestion.name}" từ dữ liệu mẫu hệ thống.`);
    } catch {
      setSuggestionHint(null);
    } finally {
      setIsLookingUpSuggestion(false);
    }
  };

  // Khởi tạo lại form khi mở modal và tự nhận diện nếu từ khóa truyền vào giống mã vạch để gọi gợi ý
  useEffect(() => {
    if (!isOpen) return;
    const trimmedInitial = initialName.trim();
    const looksLikeBarcode = /^[0-9A-Za-z-_]{6,}$/.test(trimmedInitial) && !/\s/.test(trimmedInitial);
    const resolvedBarcode = looksLikeBarcode ? trimmedInitial : '';
    const resolvedName = looksLikeBarcode ? '' : trimmedInitial;

    setName(resolvedName);
    setSku('');
    setBarcode(resolvedBarcode);
    setUnit('Cái');
    setSellingPrice('');
    setCostPrice('');
    setInitialStock('10');
    setHasBatches(false);
    setExpiryDate('');
    setSellRawByWeight(false);
    setSuggestedCategoryId(undefined);
    setSuggestionHint(null);
    setErrorMessage(null);

    if (resolvedBarcode) {
      void lookupBarcodeSuggestion(resolvedBarcode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialName, branchId]);

  if (!isOpen) return null;

  /** Kiểm tra giá bán, giá vốn, tồn ban đầu, hạn sử dụng (nếu theo lô) và gọi API tạo nhanh sản phẩm. */
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    const trimmedName = name.trim();
    const parsedPrice = sellingPrice.trim() === '' ? NaN : Number(sellingPrice);
    const parsedCost = costPrice.trim() === '' ? NaN : Number(costPrice);
    const rawStock = Number(initialStock);
    if (!sellRawByWeight && (!Number.isFinite(rawStock) || !Number.isInteger(rawStock))) {
      setErrorMessage('Sản phẩm không bán lẻ theo cân phải nhập số lượng tồn ban đầu là số nguyên.');
      return;
    }
    const parsedStock = sellRawByWeight ? Math.round(rawStock * 1000) / 1000 : rawStock;
    const trimmedUnit = unit.trim() || 'Cái';

    if (!branchId) {
      setErrorMessage('Không xác định được chi nhánh hiện tại để lưu sản phẩm.');
      return;
    }
    if (!trimmedName) {
      setErrorMessage('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMessage('Vui lòng nhập giá bán lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost <= 0) {
      setErrorMessage('Vui lòng nhập giá vốn lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock <= 0) {
      setErrorMessage('Hệ thống không cho phép bán âm. Vui lòng nhập số lượng tồn ban đầu lớn hơn 0.');
      return;
    }
    if (hasBatches) {
      const expIso = expiryDate.trim().slice(0, 10);
      if (!expIso) {
        setErrorMessage('Sản phẩm quản lý theo lô bắt buộc nhập hạn sử dụng.');
        return;
      }
      if (expIso < getTodayVnIso()) {
        setErrorMessage('Hạn sử dụng không được nằm trong quá khứ.');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const createdProduct = await posOrderApi.quickCreateProduct({
        branchId,
        name: trimmedName,
        sku: sku.trim() || undefined,
        barcode: barcode.trim() || undefined,
        baseUnit: trimmedUnit,
        sellingPrice: parsedPrice,
        costPrice: parsedCost,
        initialStock: parsedStock,
        categoryId: suggestedCategoryId,
        hasBatches,
        expiryDate: hasBatches ? expiryDate.trim().slice(0, 10) : null,
        sellRawByWeight,
      });

      onCreated(createdProduct);
      onClose();
    } catch (err: unknown) {
      setErrorMessage(extractPosApiError(err, 'Không thể tạo sản phẩm mới tại quầy.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pos-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pos-modal-dialog pos-kv-clean-modal" style={{ maxWidth: 640 }}>
        <div className="pos-kv-clean-modal-header">
          <h3>Thêm nhanh sản phẩm</h3>
          <button type="button" className="pos-kv-clean-modal-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="pos-kv-clean-modal-body">
            {errorMessage && (
              <div role="alert" className="pos-add-customer-error" style={{ marginBottom: 14 }}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{errorMessage}</span>
              </div>
            )}

            {suggestionHint && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  marginBottom: 14,
                  borderRadius: 6,
                  background: '#ecfdf5',
                  color: '#065f46',
                  fontSize: 13,
                  border: '1px solid #a7f3d0',
                }}
              >
                <Sparkles size={15} style={{ flexShrink: 0 }} />
                <span>{suggestionHint}</span>
              </div>
            )}

            <div className="pos-kv-form-grid">
              <div className="pos-kv-form-col">
                <div className="pos-kv-field">
                  <label>Mã hàng</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Tự động tạo"
                    className="pos-kv-line-input"
                  />
                </div>
                <div className="pos-kv-field">
                  <label>Tên sản phẩm *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Bắt buộc"
                    className="pos-kv-line-input"
                    autoFocus
                  />
                </div>
                <div className="pos-kv-field">
                  <label>Mã vạch</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      onBlur={() => {
                        if (barcode.trim() && !name.trim()) {
                          void lookupBarcodeSuggestion(barcode);
                        }
                      }}
                      placeholder="Nhập / quét mã"
                      className="pos-kv-line-input"
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    {barcode.trim() && (
                      <button
                        type="button"
                        onClick={() => void lookupBarcodeSuggestion(barcode)}
                        disabled={isLookingUpSuggestion}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#0d7c66',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: '2px 4px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        {isLookingUpSuggestion ? 'Đang tìm...' : 'Gợi ý'}
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ paddingTop: 4 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                    <input
                      type="checkbox"
                      checked={sellRawByWeight}
                      onChange={(e) => setSellRawByWeight(e.target.checked)}
                      style={{ accentColor: '#0d7c66' }}
                    />
                    <span>Bán lẻ theo cân</span>
                  </label>
                </div>
                <div style={{ paddingTop: 2 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                    <input
                      type="checkbox"
                      checked={hasBatches}
                      onChange={(e) => {
                        setHasBatches(e.target.checked);
                        if (!e.target.checked) setExpiryDate('');
                      }}
                      style={{ accentColor: '#0d7c66' }}
                    />
                    <span>Quản lý hạn sử dụng</span>
                  </label>
                </div>
                {hasBatches && (
                  <div className="pos-kv-field">
                    <label>Hạn sử dụng *</label>
                    <input
                      type="date"
                      min={getTodayVnIso()}
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="pos-kv-line-input"
                    />
                  </div>
                )}
              </div>

              <div className="pos-kv-form-col">
                <div className="pos-kv-field">
                  <label>Đơn vị tính</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Cái, Hộp, Chai, Kg..."
                    className="pos-kv-line-input"
                  />
                </div>
                <div className="pos-kv-field">
                  <label>Giá bán *</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="Bắt buộc (> 0)"
                    className="pos-kv-line-input"
                  />
                </div>
                <div className="pos-kv-field">
                  <label>Giá vốn *</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="Bắt buộc (> 0)"
                    className="pos-kv-line-input"
                  />
                </div>
                <div className="pos-kv-field">
                  <label>Tồn ban đầu *</label>
                  <input
                    type="number"
                    min={sellRawByWeight ? 0.01 : 1}
                    step={sellRawByWeight ? 'any' : 1}
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                    placeholder="10"
                    className="pos-kv-line-input"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pos-kv-clean-modal-footer">
            <button type="button" className="pos-kv-btn-cancel" onClick={onClose} disabled={isSubmitting}>
              Bỏ qua
            </button>
            <button type="submit" className="pos-kv-btn-save" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>Lưu &amp; thêm</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
