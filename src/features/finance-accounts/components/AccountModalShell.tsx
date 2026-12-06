import type { FC, ReactNode } from 'react';
import { X } from 'lucide-react';

interface AccountModalShellProps {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** Khung hộp thoại dùng chung cho trang cấu hình Tài khoản ngân hàng & Két quỹ */
export const AccountModalShell: FC<AccountModalShellProps> = ({
  title,
  wide,
  onClose,
  children,
}) => (
  <div
    className="fa-overlay"
    onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <section
      className="fa-modal"
      role="dialog"
      aria-modal="true"
      style={wide ? { width: 'min(880px, 96vw)' } : undefined}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng">
          <X />
        </button>
      </header>
      {children}
    </section>
  </div>
);
