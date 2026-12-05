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
import type { CashbookFundTab } from '../types/cashbook.types';

interface CashbookHeaderActionsProps {
  activeFund: CashbookFundTab;
  disableTransfer: boolean;
  isExporting?: boolean;
  onExportExcel: () => void;
  onOpenTransfer: () => void;
  onOpenVoucherDialog: (mode: 'RECEIPT' | 'PAYMENT', fundFilter: 'CASH' | 'BANK') => void;
}

/**
 * Cụm nút thao tác nghiệp vụ trên đầu trang Sổ quỹ:
 * Xuất Excel (toàn bộ kỳ lọc), Chuyển giữa hai két (SAFE <-> TILL), và Lập phiếu chi / phiếu thu.
 */
export const CashbookHeaderActions: FC<CashbookHeaderActionsProps> = ({
  activeFund,
  disableTransfer,
  isExporting = false,
  onExportExcel,
  onOpenTransfer,
  onOpenVoucherDialog,
}) => {
  const [openFundMenu, setOpenFundMenu] = useState<'PAYMENT' | 'RECEIPT' | null>(null);
  const actionsWrapRef = useRef<HTMLDivElement>(null);

  // Tự đóng dropdown chọn Két sắt / Ngân hàng khi bấm ra ngoài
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

  // Nếu đang lọc trực tiếp Két sắt hoặc Ngân hàng thì mở thẳng hộp thoại tương ứng, khỏi phải chọn lại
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
      <button
        type="button"
        className="cb-btn cb-btn--secondary"
        disabled={isExporting}
        onClick={onExportExcel}
      >
        <Download size={14} />
        <span>{isExporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
      </button>

      <button
        type="button"
        className="cb-btn cb-btn--secondary"
        disabled={disableTransfer}
        onClick={onOpenTransfer}
      >
        <ArrowLeftRight size={15} />
        <span>Chuyển giữa hai két</span>
      </button>

      {/* Quy tắc 2 két: trên tab Két quầy (TILL) không cho lập phiếu thủ công, điều hướng sang Quản lý ca */}
      {activeFund === 'TILL' ? (
        <Link className="cb-btn cb-btn--primary" to="/store-owner/pos-cash-control">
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
        className={`cb-btn ${isPayment ? 'cb-btn--danger-outline' : 'cb-btn--primary'}`}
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
