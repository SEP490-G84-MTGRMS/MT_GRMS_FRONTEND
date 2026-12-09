import { useState, useRef, useEffect, useCallback, type FC, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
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
  menuMinWidth?: number;
  direction?: 'down' | 'up';
  compact?: boolean;
  fullWidth?: boolean;
  active?: boolean;
  portal?: boolean;
  disabled?: boolean;
  title?: string;
  triggerStyle?: CSSProperties;
  triggerClassName?: string;
}

/**
 * Shared accessible dropdown component replacing native <select> across toolbars, tables, and modals.
 */
export const SelectDropdown: FC<SelectDropdownProps> = ({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  minWidth,
  menuMinWidth,
  direction = 'down',
  compact = false,
  fullWidth = false,
  active = false,
  portal = false,
  disabled = false,
  title,
  triggerStyle,
  triggerClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [portalStyle, setPortalStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePortalPosition = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const gap = 4;
    const desiredMinW = Math.max(menuMinWidth ?? 120, rect.width);
    const clampedLeft = Math.max(margin, Math.min(rect.left, viewportW - desiredMinW - margin));
    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = direction === 'up' || (spaceBelow < 160 && spaceAbove > spaceBelow);
    const availableH = Math.max(100, Math.min(260, (openUpward ? spaceAbove : spaceBelow) - gap));

    setPortalStyle({
      position: 'fixed',
      left: clampedLeft,
      top: openUpward ? 'auto' : rect.bottom + gap,
      bottom: openUpward ? viewportH - rect.top + gap : 'auto',
      minWidth: desiredMinW,
      maxWidth: viewportW - margin * 2,
      maxHeight: availableH,
      overflowY: 'auto',
      zIndex: 10050,
    });
  }, [direction, menuMinWidth]);

  useEffect(() => {
    if (!isOpen) {
      setPortalStyle(null);
      return;
    }

    if (portal) {
      updatePortalPosition();
    }

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    if (portal) {
      window.addEventListener('resize', updatePortalPosition);
      window.addEventListener('scroll', updatePortalPosition, true);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (portal) {
        window.removeEventListener('resize', updatePortalPosition);
        window.removeEventListener('scroll', updatePortalPosition, true);
      }
    };
  }, [isOpen, portal, updatePortalPosition]);

  const activeOption = options.find((opt) => opt.value === value) ?? options[0];

  const menuContent = (
    <div
      ref={menuRef}
      role="listbox"
      aria-label={ariaLabel}
      style={portal ? (portalStyle ?? undefined) : menuMinWidth ? { minWidth: menuMinWidth } : undefined}
      className={`app-select-menu${!portal && direction === 'up' ? ' app-select-menu--up' : ''}${
        !portal && fullWidth ? ' app-select-menu--full' : ''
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
  );

  const combinedTriggerStyle: CSSProperties | undefined =
    minWidth || triggerStyle ? { ...(minWidth ? { minWidth } : {}), ...triggerStyle } : undefined;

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
        title={title ?? activeOption?.label ?? ''}
        style={combinedTriggerStyle}
        className={`app-select-trigger${compact ? ' app-select-trigger--compact' : ''}${
          fullWidth ? ' app-select-trigger--full' : ''
        }${active ? ' app-select-trigger--active' : ''}${
          isOpen ? ' app-select-trigger--open' : ''
        }${triggerClassName ? ` ${triggerClassName}` : ''}`}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
      >
        <span className="app-select-label">{activeOption?.label ?? ''}</span>
        <ChevronDown
          size={compact ? 12 : 14}
          className={`app-select-chevron${isOpen ? ' app-select-chevron--open' : ''}`}
        />
      </button>

      {isOpen && !disabled && (
        portal ? (portalStyle ? createPortal(menuContent, document.body) : null) : menuContent
      )}
    </div>
  );
};
