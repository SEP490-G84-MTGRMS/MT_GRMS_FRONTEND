import { useEffect, useLayoutEffect, useRef, useState, type FC } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface TaxDatePickerProps {
  value: string;
  min?: string;
  max?: string;
  placeholder: string;
  ariaLabel: string;
  title?: string;
  onChange: (nextIsoDate: string) => void;
}

interface YearMonth {
  year: number;
  month: number; // 0-indexed
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const POPOVER_WIDTH = 276;
const POPOVER_HEIGHT = 296;

const pad2 = (n: number): string => String(n).padStart(2, '0');

const toIsoDate = (year: number, month: number, day: number): string =>
  `${year}-${pad2(month + 1)}-${pad2(day)}`;

const formatDisplayDate = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};

const parseRawDate = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const vi = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (!vi) return null;
  const day = Number(vi[1]);
  const month = Number(vi[2]);
  const year = Number(vi[3]);
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    return null;
  }
  return toIsoDate(year, month - 1, day);
};

const resolveInitialView = (value: string, min?: string, max?: string): YearMonth => {
  const candidate = value || min || max;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((candidate ?? '').trim());
  if (m) {
    const today = new Date();
    const y = Number(m[1]);
    return { year: y, month: value ? Number(m[2]) - 1 : today.getMonth() };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
};

const buildCalendarDays = (year: number, month: number): Array<number | null> => {
  const firstDay = new Date(year, month, 1).getDay();
  const leadingBlanks = (firstDay + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = Array.from({ length: leadingBlanks }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(d);
  }
  return cells;
};

/**
 * Custom Vietnamese calendar date picker with portal popover so users can always
 * pick dates from a visual calendar grid across all browsers and embedded webviews.
 */
export const TaxDatePicker: FC<TaxDatePickerProps> = ({
  value,
  min,
  max,
  placeholder,
  ariaLabel,
  title,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => formatDisplayDate(value));
  const [view, setView] = useState<YearMonth>(() => resolveInitialView(value, min, max));
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(formatDisplayDate(value));
  }, [value]);

  const computePos = () => {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < POPOVER_HEIGHT && rect.top > POPOVER_HEIGHT
        ? Math.max(8, rect.top - POPOVER_HEIGHT - 4)
        : rect.bottom + 4;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - POPOVER_WIDTH - 8));
    setPos({ top, left });
  };

  useLayoutEffect(() => {
    if (open) computePos();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!wrapRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', computePos);
    window.addEventListener('scroll', computePos, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', computePos);
      window.removeEventListener('scroll', computePos, true);
    };
  }, [open]);

  const isDisabledIso = (iso: string): boolean => {
    if (min && iso < min) return true;
    if (max && iso > max) return true;
    return false;
  };

  const commitIso = (iso: string) => {
    if (iso && isDisabledIso(iso)) return;
    onChange(iso);
    setDraft(formatDisplayDate(iso));
    setOpen(false);
  };

  const handleOpen = () => {
    setView(resolveInitialView(value, min, max));
    setOpen(true);
  };

  const handleInputChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseRawDate(raw);
    if (parsed !== null && (!parsed || !isDisabledIso(parsed))) {
      onChange(parsed);
      if (parsed) setView(resolveInitialView(parsed, min, max));
    }
  };

  const shiftMonth = (delta: number) => {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());
  const cells = buildCalendarDays(view.year, view.month);

  return (
    <div ref={wrapRef} className="tax-datepicker-wrap" title={title}>
      <input
        type="text"
        className="tax-input tax-datepicker-input"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={draft}
        onClick={handleOpen}
        onChange={(e) => handleInputChange(e.target.value)}
        onBlur={() => setDraft(formatDisplayDate(value))}
      />
      <button
        type="button"
        className="tax-datepicker-trigger"
        aria-label={`Mở lịch ${ariaLabel.toLowerCase()}`}
        onClick={() => (open ? setOpen(false) : handleOpen())}
      >
        <Calendar size={14} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            className="tax-datepicker-popover"
            role="dialog"
            aria-label={`Bảng chọn ${ariaLabel.toLowerCase()}`}
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="tax-datepicker-header">
              <button
                type="button"
                className="tax-datepicker-nav"
                aria-label="Tháng trước"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft size={15} />
              </button>
              <span className="tax-datepicker-month">
                Tháng {view.month + 1} / {view.year}
              </span>
              <button
                type="button"
                className="tax-datepicker-nav"
                aria-label="Tháng sau"
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className="tax-datepicker-weekdays">
              {WEEKDAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className="tax-datepicker-grid">
              {cells.map((day, idx) => {
                if (day === null) {
                  return <span key={`blank-${idx}`} className="tax-datepicker-blank" />;
                }
                const iso = toIsoDate(view.year, view.month, day);
                const disabled = isDisabledIso(iso);
                const selected = value === iso;
                const isToday = todayIso === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={disabled}
                    className={`tax-datepicker-day${selected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`}
                    onClick={() => commitIso(iso)}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="tax-datepicker-footer">
              <button
                type="button"
                className="tax-datepicker-foot-btn"
                disabled={isDisabledIso(todayIso)}
                onClick={() => commitIso(todayIso)}
              >
                Hôm nay
              </button>
              <button
                type="button"
                className="tax-datepicker-foot-btn tax-datepicker-foot-btn--clear"
                disabled={!value}
                onClick={() => commitIso('')}
              >
                Xóa ngày
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
