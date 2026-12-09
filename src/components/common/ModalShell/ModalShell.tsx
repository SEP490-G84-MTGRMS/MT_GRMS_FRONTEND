import { useEffect, useRef, type FC, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import './ModalShell.css';

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: ReactNode;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  isBusy?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}

/**
 * Shared modal shell with consistent backdrop click, Escape closing, focus management,
 * and sticky header/footer with scrollable body.
 */
export const ModalShell: FC<ModalShellProps> = ({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  size = 'md',
  isBusy = false,
  children,
  footer,
  onSubmit,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousActive = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const target = cardRef.current?.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])',
      );
      target?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        event.stopPropagation();
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && cardRef.current) {
        const focusables = Array.from(
          cardRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previousActive?.focus?.();
    };
  }, [open, isBusy, onClose]);

  if (!open) return null;

  const sizeClass =
    size === 'sm' ? ' app-modal-card--sm' : size === 'lg' ? ' app-modal-card--lg' : '';

  const content = (
    <>
      <div className="app-modal-header">
        <div>
          <h3 id={titleId}>{title}</h3>
          {subtitle && <p className="app-modal-subtitle">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="app-modal-close"
          onClick={onClose}
          disabled={isBusy}
          aria-label="Đóng hộp thoại"
        >
          <X size={18} />
        </button>
      </div>

      <div className="app-modal-body">{children}</div>

      {footer && <div className="app-modal-footer">{footer}</div>}
    </>
  );

  return (
    <div
      className="app-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        ref={cardRef}
        className={`app-modal-card${sizeClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {onSubmit ? (
          <form className="app-modal-form" onSubmit={onSubmit} noValidate>
            {content}
          </form>
        ) : (
          content
        )}
      </div>
    </div>
  );
};
