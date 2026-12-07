import { useState, useMemo, useRef, useEffect } from 'react';
import type { FC } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { VoucherKindOption } from './voucherKinds';

interface VoucherKindPickerProps {
  options: VoucherKindOption[];
  selectedCode: string;
  onChange: (option: VoucherKindOption) => void;
  placeholder?: string;
}

/**
 * Dropdown tìm kiếm và chọn Loại thu / Loại chi từ bộ danh mục chuẩn của Sổ quỹ.
 */
export const VoucherKindPicker: FC<VoucherKindPickerProps> = ({
  options,
  selectedCode,
  onChange,
  placeholder = 'Chọn loại thu/chi',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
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
        </div>
      )}
    </div>
  );
};
