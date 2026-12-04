import { useState, useEffect, useRef } from 'react';
import type { FC } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Minus,
  Download,
  ArrowLeftRight,
  ChevronDown,
  Banknote,
  Landmark,
} from 'lucide-react';
import type { CashbookFundTab } from './CashbookFundCards';

interface CashbookHeaderActionsProps {
  activeFund: CashbookFundTab;
  disableTransfer: boolean;
  onExportExcel: () => void;
  onOpenTransfer: () => void;
  onOpenVoucherDialog: (mode: 'RECEIPT' | 'PAYMENT', fundFilter: 'CASH' | 'BANK') => void;
}

/**
 * Cụm nút thao tác nghiệp vụ trên đầu trang Sổ quỹ:
 * Xuất Excel, Chuyển giữa hai két (Két sắt <-> Két quầy), Lập phiếu chi / thu (Két sắt hoặc Ngân hàng).
 */
export const CashbookHeaderActions: FC<CashbookHeaderActionsProps> = ({
  activeFund,
  disableTransfer,
  onExportExcel,
  onOpenTransfer,
  onOpenVoucherDialog,
}) => {
  const [openFundMenu, setOpenFundMenu] = useState<'PAYMENT' | 'RECEIPT' | null>(null);
  const actionsWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (actionsWrapRef.current && !actionsWrapRef.current.contains(event.target as Node)) {
        setOpenFundMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setOpenFundMenu(null);
  }, [activeFund]);

  // Nếu đang lọc trực tiếp Két sắt hoặc Ngân hàng thì mở thẳng hộp thoại tương ứng
  const handleVoucherTrigger = (mode: 'PAYMENT' | 'RECEIPT') => {
    if (activeFund === 'SAFE') {
      onOpenVoucherDialog(mode, 'CASH');
      return;
    }
    if (activeFund === 'BANK') {
      onOpenVoucherDialog(mode, 'BANK');
      return;
    }
    setOpenFundMenu((prev) => (prev === mode ? null : mode));
  };

  return (
    <div ref={actionsWrapRef} className="cb-owner-actions">
      <button type="button" className="po-btn po-btn-secondary" onClick={onExportExcel}>
        <Download size={14} />
        <span>Xuất Excel</span>
      </button>

      <button
        type="button"
        className="po-btn po-btn-secondary"
        disabled={disableTransfer}
        onClick={onOpenTransfer}
      >
        <ArrowLeftRight size={15} />
        <span>Chuyển giữa hai két</span>
      </button>

      {activeFund === 'TILL' ? (
        <Link className="po-btn po-btn-primary" to="/store-owner/pos-cash-control">
          Quản lý thu chi theo ca
        </Link>
      ) : (
        <>
          <VoucherActionMenu
            mode="PAYMENT"
            isAllMode={activeFund === 'ALL'}
            isOpen={openFundMenu === 'PAYMENT'}
            onTrigger={() => handleVoucherTrigger('PAYMENT')}
            onSelect={(fund) => {
              setOpenFundMenu(null);
              onOpenVoucherDialog('PAYMENT', fund);
            }}
          />
          <VoucherActionMenu
            mode="RECEIPT"
            isAllMode={activeFund === 'ALL'}
            isOpen={openFundMenu === 'RECEIPT'}
            onTrigger={() => handleVoucherTrigger('RECEIPT')}
            onSelect={(fund) => {
              setOpenFundMenu(null);
              onOpenVoucherDialog('RECEIPT', fund);
            }}
          />
        </>
      )}
    </div>
  );
};

interface VoucherActionMenuProps {
  mode: 'PAYMENT' | 'RECEIPT';
  isAllMode: boolean;
  isOpen: boolean;
  onTrigger: () => void;
  onSelect: (fund: 'CASH' | 'BANK') => void;
}

const VoucherActionMenu: FC<VoucherActionMenuProps> = ({
  mode,
  isAllMode,
  isOpen,
  onTrigger,
  onSelect,
}) => {
  const isPayment = mode === 'PAYMENT';
  const iconColor = isPayment ? '#dc2626' : '#0f766e';

  return (
    <div className="cb-fund-menu-wrap">
      <button
        type="button"
        className={`po-btn ${isPayment ? 'po-btn-secondary' : 'po-btn-primary'}`}
        style={isPayment ? { color: '#dc2626', borderColor: '#fecaca' } : undefined}
        aria-haspopup={isAllMode ? 'menu' : undefined}
        aria-expanded={isAllMode ? isOpen : undefined}
        onClick={onTrigger}
      >
        {isPayment ? <Minus size={14} /> : <Plus size={14} />}
        <span>{isPayment ? 'Lập phiếu chi' : 'Lập phiếu thu'}</span>
        {isAllMode && <ChevronDown size={13} />}
      </button>

      {isAllMode && isOpen && (
        <div className="cb-fund-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => onSelect('CASH')}>
            <Banknote size={14} color={iconColor} />
            <span>Két sắt chi nhánh</span>
          </button>
          <button type="button" role="menuitem" onClick={() => onSelect('BANK')}>
            <Landmark size={14} color={iconColor} />
            <span>Ngân hàng</span>
          </button>
        </div>
      )}
    </div>
  );
};
