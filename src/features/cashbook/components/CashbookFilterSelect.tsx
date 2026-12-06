import { useState, useRef, useEffect } from 'react';
import type { FC } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface CashbookFilterSelectProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options: readonly FilterSelectOption[];
  onChange: (value: string) => void;
  minWidth?: number;
  direction?: 'down' | 'up';
  compact?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
}

/**
 * Dropdown lọc tùy biến dùng thay native <select>:
 * - Căn giữa chữ tuyệt đối theo chiều dọc bằng flexbox.
 * - Menu xổ xuống bo nhẹ, đổ bóng dịu, đóng khi bấm ra ngoài hoặc nhấn Escape.
 * - Hỗ trợ chế độ `fullWidth` để dùng đồng bộ ngay trong các hộp thoại (modal) Sổ quỹ.
 */
export const CashbookFilterSelect: FC<CashbookFilterSelectProps> = ({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  minWidth,
  direction = 'down',
  compact = false,
  fullWidth = false,
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeOption = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`cb-select${fullWidth ? ' cb-select--full' : ''}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        style={minWidth ? { minWidth } : undefined}
        className={`cb-select-trigger${compact ? ' cb-select-trigger--compact' : ''}${
          fullWidth ? ' cb-select-trigger--full' : ''
        }${isOpen ? ' cb-select-trigger--open' : ''}`}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
      >
        <span className="cb-select-label">{activeOption?.label ?? ''}</span>
        <ChevronDown
          size={14}
          className={`cb-select-chevron${isOpen ? ' cb-select-chevron--open' : ''}`}
        />
      </button>

      {isOpen && !disabled && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`cb-select-menu${direction === 'up' ? ' cb-select-menu--up' : ''}${
            fullWidth ? ' cb-select-menu--full' : ''
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                type="button"
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                className={`cb-select-option${isSelected ? ' cb-select-option--active' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={13} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
