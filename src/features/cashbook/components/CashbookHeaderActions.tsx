import type { FC } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Minus, ArrowLeftRight } from 'lucide-react';
import type { CashbookFundTab } from '../types/cashbook.types';

interface CashbookHeaderActionsProps {
  activeFund: CashbookFundTab;
  disableTransfer: boolean;
  onOpenTransfer: () => void;
  onOpenVoucherDialog: (mode: 'RECEIPT' | 'PAYMENT', preferredFund?: 'CASH' | 'BANK') => void;
}

/**
 * Cụm nút thao tác nghiệp vụ trên đầu trang Sổ quỹ:
 * Chuyển quỹ nội bộ và mở thẳng hộp thoại Lập phiếu chi / Lập phiếu thu (không qua menu chọn quỹ 2 bước).
 */
export const CashbookHeaderActions: FC<CashbookHeaderActionsProps> = ({
  activeFund,
  disableTransfer,
  onOpenTransfer,
  onOpenVoucherDialog,
}) => {
  const preferredFund =
    activeFund === 'SAFE' ? 'CASH' : activeFund === 'BANK' ? 'BANK' : undefined;

  return (
    <div className="cb-owner-actions">
      <button
        type="button"
        className="cb-btn cb-btn--secondary"
        disabled={disableTransfer}
        onClick={onOpenTransfer}
      >
        <ArrowLeftRight size={15} />
        <span>Chuyển quỹ nội bộ</span>
      </button>

      {/* Quy tắc 2 két: trên tab Két quầy (TILL) không lập phiếu thủ công, điều hướng sang Quản lý ca */}
      {activeFund === 'TILL' ? (
        <Link className="cb-btn cb-btn--primary" to="/store-owner/pos-cash-control">
          Quản lý thu chi theo ca
        </Link>
      ) : (
        <>
          <button
            type="button"
            className="cb-btn cb-btn--danger-outline"
            onClick={() => onOpenVoucherDialog('PAYMENT', preferredFund)}
          >
            <Minus size={14} />
            <span>Lập phiếu chi</span>
          </button>
          <button
            type="button"
            className="cb-btn cb-btn--primary"
            onClick={() => onOpenVoucherDialog('RECEIPT', preferredFund)}
          >
            <Plus size={14} />
            <span>Lập phiếu thu</span>
          </button>
        </>
      )}
    </div>
  );
};
