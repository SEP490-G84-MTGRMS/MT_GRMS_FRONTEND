import { useState, useRef, useEffect } from 'react';
import type { FC } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface CashbookFilterSelectProps {
  ariaLabel: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
  minWidth?: number;
  direction?: 'down' | 'up';
  compact?: boolean;
}

/**
 * Dropdown lọc tùy biến dùng thay native <select>:
 * - Căn giữa chữ tuyệt đối theo chiều dọc bằng flexbox.
 * - Menu xổ xuống bo nhẹ, đổ bóng dịu, đóng khi bấm ra ngoài hoặc nhấn Escape.
 */
export const CashbookFilterSelect: FC<CashbookFilterSelectProps> = ({
  ariaLabel,
  value,
  options,
  onChange,
  minWidth,
  direction = 'down',
  compact = false,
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
    <div ref={rootRef} className="cb-select">
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        style={minWidth ? { minWidth } : undefined}
        className={`cb-select-trigger${compact ? ' cb-select-trigger--compact' : ''}${
          isOpen ? ' cb-select-trigger--open' : ''
        }`}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <span className="cb-select-label">{activeOption?.label ?? ''}</span>
        <ChevronDown
          size={13}
          className={`cb-select-chevron${isOpen ? ' cb-select-chevron--open' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`cb-select-menu${direction === 'up' ? ' cb-select-menu--up' : ''}`}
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
