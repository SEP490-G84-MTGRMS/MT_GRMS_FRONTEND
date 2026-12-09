import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, FC } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface StocktakeExpiryDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  height?: number;
  fontSize?: number;
  onChange: (nextIsoDate: string) => void;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const parseIsoDate = (val: string): { year: number; month: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((val || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
};

const normalizeRawToIso = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const viMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (viMatch) {
    return `${viMatch[3]}-${pad2(Number(viMatch[2]))}-${pad2(Number(viMatch[1]))}`;
  }
  return null;
};

export const StocktakeExpiryDatePicker: FC<StocktakeExpiryDatePickerProps> = ({
  id,
  value,
  placeholder = 'Chọn ngày (dd/mm/yyyy)',
  ariaLabel,
  disabled = false,
  height = 38,
  fontSize = 13,
  onChange,
}) => {
  const now = new Date();
  const nowYear = now.getFullYear();
  const parsed = parseIsoDate(value);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(parsed?.year ?? nowYear);
  const [viewMonth, setViewMonth] = useState<number>(parsed?.month ?? now.getMonth());
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const popoverWidth = 296;
    const estimatedHeight = 292;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight
        ? Math.max(8, rect.top - estimatedHeight - 4)
        : rect.bottom + 4;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - popoverWidth - 8));
    setPopoverPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onReposition = () => updatePosition();

    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const current = parseIsoDate(value);
      setViewYear(current?.year ?? nowYear);
      setViewMonth(current?.month ?? now.getMonth());
    }
    setOpen((prev) => !prev);
  };

  const handleDirectInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const iso = normalizeRawToIso(e.target.value);
    if (iso !== null) {
      onChange(iso);
    }
  };

  const minYear = Math.min(nowYear - 3, parsed?.year ?? nowYear);
  const maxYear = Math.max(nowYear + 15, parsed?.year ?? nowYear);
  const years: number[] = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    years.push(y);
  }

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayJs = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstDayJs + 6) % 7; // Mon=0..Sun=6

  const calendarCells: Array<number | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      if (viewYear > minYear) {
        setViewMonth(11);
        setViewYear((y) => y - 1);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      if (viewYear < maxYear) {
        setViewMonth(0);
        setViewYear((y) => y + 1);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    onChange(`${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`);
    setOpen(false);
  };

  const handleSelectToday = () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    setViewYear(y);
    setViewMonth(m);
    onChange(`${y}-${pad2(m + 1)}-${pad2(d)}`);
    setOpen(false);
  };

  const displayText = parsed
    ? `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${parsed.year}`
    : '';

  return (
    <div ref={wrapRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <div style={{ position: 'relative', width: '100%' }}>
        <input
          id={id}
          type="text"
          readOnly
          disabled={disabled}
          aria-label={ariaLabel}
          value={displayText}
          placeholder={placeholder}
          onClick={handleToggle}
          onChange={handleDirectInputChange}
          style={{
            width: '100%',
            height,
            paddingLeft: 12,
            paddingRight: 34,
            borderRadius: 8,
            border: open
              ? '1px solid var(--blue-primary, #0f766e)'
              : '1px solid #cbd5e1',
            backgroundColor: disabled ? '#f8fafc' : '#ffffff',
            color: '#0f172a',
            fontSize,
            fontFamily: displayText
              ? "'JetBrains Mono', Consolas, monospace"
              : 'inherit',
            fontWeight: displayText ? 600 : 400,
            cursor: disabled ? 'not-allowed' : 'pointer',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={handleToggle}
          aria-label="Mở lịch chọn hạn sử dụng"
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            border: 'none',
            background: 'transparent',
            padding: 2,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#64748b',
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          <Calendar size={15} />
        </button>
      </div>

      {open && !disabled && (
        <div
          ref={popoverRef}
          role="group"
          aria-label="Bảng chọn hạn sử dụng"
          style={{
            position: 'fixed',
            top: popoverPos.top,
            left: popoverPos.left,
            zIndex: 1300,
            width: 296,
            backgroundColor: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 8,
            boxShadow: '0 16px 38px rgba(15, 23, 42, 0.18)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxSizing: 'border-box',
          }}
        >
          {/* Thanh chọn Tháng / Năm bằng Select giống các màn hình khác */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#334155',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={14} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
              <select
                value={viewMonth}
                aria-label="Chọn tháng hạn sử dụng"
                onChange={(e) => setViewMonth(Number(e.target.value))}
                style={{
                  flex: 1,
                  height: 28,
                  padding: '0 6px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {Array.from({ length: 12 }, (_, m) => (
                  <option key={m} value={m}>
                    Tháng {m + 1}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                aria-label="Chọn năm hạn sử dụng"
                onChange={(e) => setViewYear(Number(e.target.value))}
                style={{
                  width: 80,
                  height: 28,
                  padding: '0 6px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#334155',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Lưới ngày trong tháng */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'center',
              fontSize: 12,
            }}
          >
            <thead>
              <tr>
                {WEEKDAYS.map((wd) => (
                  <th
                    key={wd}
                    style={{
                      padding: '4px 0',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#64748b',
                    }}
                  >
                    {wd}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.ceil(calendarCells.length / 7) }, (_, rowIdx) => (
                <tr key={rowIdx}>
                  {Array.from({ length: 7 }, (_, colIdx) => {
                    const dayNum = calendarCells[rowIdx * 7 + colIdx] ?? null;
                    if (!dayNum) {
                      return <td key={colIdx} style={{ padding: 2 }} />;
                    }
                    const isSelected =
                      Boolean(parsed) &&
                      viewYear === parsed?.year &&
                      viewMonth === parsed?.month &&
                      dayNum === parsed?.day;
                    return (
                      <td key={colIdx} style={{ padding: 2 }}>
                        <button
                          type="button"
                          onClick={() => handleSelectDay(dayNum)}
                          style={{
                            width: 32,
                            height: 28,
                            borderRadius: 6,
                            border: 'none',
                            backgroundColor: isSelected
                              ? 'var(--blue-primary, #0f766e)'
                              : 'transparent',
                            color: isSelected ? '#ffffff' : '#0f172a',
                            fontWeight: isSelected ? 700 : 500,
                            fontSize: 12,
                            cursor: 'pointer',
                          }}
                        >
                          {dayNum}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 8,
              borderTop: '1px solid #f1f5f9',
            }}
          >
            <button
              type="button"
              onClick={handleSelectToday}
              style={{
                height: 28,
                padding: '0 10px',
                borderRadius: 6,
                border: '1px solid #ccfbf1',
                backgroundColor: '#f0fdfa',
                color: 'var(--blue-primary, #0f766e)',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                height: 28,
                padding: '0 14px',
                borderRadius: 6,
                border: 'none',
                backgroundColor: 'var(--blue-primary, #0f766e)',
                color: '#ffffff',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
