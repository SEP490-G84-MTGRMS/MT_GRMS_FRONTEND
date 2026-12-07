import { useState, useRef, useEffect, type FC } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import './SelectDropdown.css';

export interface SelectDropdownOption {
  value: string;
  label: string;
}

export interface SelectDropdownProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options: readonly SelectDropdownOption[];
  onChange: (value: string) => void;
  minWidth?: number;
  direction?: 'down' | 'up';
  compact?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
}

/**
 * Shared accessible dropdown component replacing native <select> across toolbars and modals.
 */
export const SelectDropdown: FC<SelectDropdownProps> = ({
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
    <div ref={rootRef} className={`app-select${fullWidth ? ' app-select--full' : ''}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={activeOption?.label}
        style={minWidth ? { minWidth } : undefined}
        className={`app-select-trigger${compact ? ' app-select-trigger--compact' : ''}${
          fullWidth ? ' app-select-trigger--full' : ''
        }${isOpen ? ' app-select-trigger--open' : ''}`}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
      >
        <span className="app-select-label">{activeOption?.label ?? ''}</span>
        <ChevronDown
          size={14}
          className={`app-select-chevron${isOpen ? ' app-select-chevron--open' : ''}`}
        />
      </button>

      {isOpen && !disabled && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`app-select-menu${direction === 'up' ? ' app-select-menu--up' : ''}${
            fullWidth ? ' app-select-menu--full' : ''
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
                title={opt.label}
                className={`app-select-option${isSelected ? ' app-select-option--active' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
              >
                <span className="app-select-option-label">{opt.label}</span>
                {isSelected && <Check size={13} className="app-select-option-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
