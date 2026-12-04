import { useState, useMemo, useRef, useEffect } from 'react';
import type { FC } from 'react';
import { ChevronDown, Plus, Check } from 'lucide-react';
import type { VoucherKindOption } from './voucherKinds';

interface VoucherKindPickerProps {
  options: VoucherKindOption[];
  selectedCode: string;
  onChange: (option: VoucherKindOption) => void;
  onAddCustomKind?: (option: VoucherKindOption) => void;
  placeholder?: string;
}

/**
 * Dropdown chọn Loại thu / Loại chi kiểu KiotViet:
 * - Tìm kiếm nhanh danh mục có sẵn (Chi phí điện, nước, thuê mặt bằng...).
 * - Cho phép tạo nhanh Loại thu/chi tùy chỉnh ngay trong dropdown với cờ thuế mặc định.
 */
export const VoucherKindPicker: FC<VoucherKindPickerProps> = ({
  options,
  selectedCode,
  onChange,
  onAddCustomKind,
  placeholder = 'Chọn loại thu/chi',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customTaxIncluded, setCustomTaxIncluded] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setIsAddingNew(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.code === selectedCode),
    [options, selectedCode]
  );

  const filteredOptions = useMemo(() => {
    const kw = search.trim().toLowerCase();
    if (!kw) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(kw) || opt.code.toLowerCase().includes(kw)
    );
  }, [options, search]);

  const handleSaveCustom = () => {
    const trimmed = customLabel.trim();
    if (!trimmed) return;

    const newOption: VoucherKindOption = {
      code: `CUSTOM_${Date.now()}`,
      label: trimmed,
      defaultTaxIncluded: customTaxIncluded,
      isCustom: true,
    };
    onAddCustomKind?.(newOption);
    onChange(newOption);
    setCustomLabel('');
    setIsAddingNew(false);
    setIsOpen(false);
  };

  return (
    <div className="kv-picker" ref={containerRef}>
      <button
        type="button"
        className="kv-picker-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
      >
        <span>{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown size={16} />
      </button>

      {isOpen && (
        <div className="kv-picker-dropdown">
          {!isAddingNew ? (
            <>
              <input
                type="text"
                className="kv-input"
                placeholder="Tìm loại phiếu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
              />
              <div className="kv-picker-list">
                {filteredOptions.map((opt) => {
                  const isActive = opt.code === selectedCode;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      className={`kv-picker-item${isActive ? ' kv-picker-item--active' : ''}`}
                      onClick={() => {
                        onChange(opt);
                        setIsOpen(false);
                      }}
                    >
                      <span>{opt.label}</span>
                      {isActive && <Check size={14} />}
                    </button>
                  );
                })}
                {filteredOptions.length === 0 && (
                  <div style={{ padding: '8px 10px', fontSize: 13, color: '#64748b' }}>
                    Không tìm thấy loại phù hợp
                  </div>
                )}
              </div>
              {onAddCustomKind && (
                <div className="kv-picker-footer">
                  <button
                    type="button"
                    className="kv-picker-item"
                    style={{ color: '#0f766e', fontWeight: 600 }}
                    onClick={() => setIsAddingNew(true)}
                  >
                    <span>+ Tạo loại mới</span>
                    <Plus size={14} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 4 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                Thêm loại thu/chi mới
              </div>
              <input
                type="text"
                className="kv-input"
                placeholder="Ví dụ: Chi phí vệ sinh, Phí giao hàng..."
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                autoFocus
              />
              <label className="kv-checkbox-row" style={{ padding: '8px 10px', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={customTaxIncluded}
                  onChange={(e) => setCustomTaxIncluded(e.target.checked)}
                />
                <span>Mặc định tính vào chi phí được trừ / doanh thu tính thuế</span>
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="kv-btn kv-btn--secondary"
                  style={{ padding: '6px 12px', fontSize: 13 }}
                  onClick={() => setIsAddingNew(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="kv-btn kv-btn--primary"
                  style={{ padding: '6px 12px', fontSize: 13 }}
                  onClick={handleSaveCustom}
                >
                  Lưu loại
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
