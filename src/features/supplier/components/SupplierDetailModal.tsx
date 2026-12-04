import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SupplierDetailPage } from '../pages/SupplierDetailPage';
import type { SupplierSummary } from '../types/supplier.types';

interface Props {
  supplier: SupplierSummary;
  onClose: () => void;
  onSupplierUpdated: (supplier: SupplierSummary) => void;
  onToggleStatus: (supplier: SupplierSummary) => void;
  onDelete: (supplier: SupplierSummary) => void;
}

/** Mở hồ sơ NCC thành dialog trên danh sách, giữ các tab hiện có và trả focus khi đóng. */
export function SupplierDetailModal({ supplier, onClose, ...actions }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  /** Dialog native giữ focus trong popup; khi đóng trả lại focus cho nút mở hồ sơ. */
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', '');
    return () => {
      dialog?.close?.();
      document.body.style.overflow = overflow;
      previousFocus?.focus();
    };
  }, []);

  return createPortal(
    <dialog ref={dialogRef} className="supplier-detail-dialog" aria-label={`Chi tiết nhà cung cấp ${supplier.name}`}
      onKeyDownCapture={event => {
        // Chặn hành vi Escape mặc định của dialog trước khi form con tự đóng.
        // Không stopPropagation: listener của form con vẫn nhận phím để xử lý.
        if (event.key === 'Escape' && dialogRef.current?.querySelector('.modal-overlay, [role="dialog"]')) {
          event.preventDefault();
        }
      }}
      onCancel={event => {
        event.preventDefault();
        // Escape ở form sửa/thanh toán chỉ đóng form con, không đóng cả hồ sơ.
        if (!dialogRef.current?.querySelector('.modal-overlay, [role="dialog"]')) onClose();
      }}>
      <SupplierDetailPage supplier={supplier} onBack={onClose} embedded {...actions} />
    </dialog>,
    document.body
  );
}
