import type { FC } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { ModalShell } from '../../../../components/common';
import { formatDate, formatMoney } from '../../../../utils/formatters';
import type { EInvoiceDetailDto } from '../../types/householdTax';
import { formatPaymentMethodLabel } from './taxModalConstants';

interface EInvoiceDetailModalProps {
  open: boolean;
  detail: EInvoiceDetailDto | null;
  isLoading: boolean;
  onClose: () => void;
}

export const EInvoiceDetailModal: FC<EInvoiceDetailModalProps> = ({
  open,
  detail,
  isLoading,
  onClose,
}) => {
  const inv = detail?.invoice;

  return (
    <ModalShell
      open={open}
      size="lg"
      onClose={onClose}
      titleId="detail-einvoice-title"
      title={`Chi tiết hóa đơn điện tử ${inv ? `· ${inv.referenceCode}` : ''}`}
      subtitle={
        inv
          ? `Ký hiệu: ${inv.invoiceSymbol} · Số hóa đơn: ${inv.invoiceNumber || 'Chưa cấp'} · Ngày lập: ${formatDate(inv.invoiceDate)}`
          : undefined
      }
      footer={
        <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      {isLoading || !inv ? (
        <div className="tax-empty-state">Đang tải chi tiết hóa đơn điện tử...</div>
      ) : (
        <div className="tax-stack-md">
          {!inv.isValidForSePay && inv.validationErrors.length > 0 && (
            <div className="tax-alert-error" role="alert">
              <AlertTriangle size={16} />
              <div>
                <strong>Hóa đơn chưa đạt chuẩn xuất tệp:</strong>
                <ul className="tax-bullet-list">
                  {inv.validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="tax-readonly-box tax-detail-grid">
            <div><strong>Khách hàng:</strong> {inv.buyerLegalName || inv.buyerName || '—'}</div>
            <div><strong>Mã số thuế / CCCD:</strong> {inv.buyerTaxCode || inv.buyerNationalId || '—'}</div>
            <div><strong>Địa chỉ:</strong> {inv.buyerAddress || '—'}</div>
            <div><strong>Thanh toán:</strong> {formatPaymentMethodLabel(inv.paymentMethod)}</div>
            <div><strong>Chi nhánh:</strong> {inv.branchName || '—'}</div>
            <div><strong>Tổng tiền thanh toán:</strong> {formatMoney(inv.amount)}</div>
          </div>

          {inv.adjustmentReason && (
            <div className="tax-info-banner">
              <Info size={16} />
              <span>
                <strong>Lý do điều chỉnh:</strong> {inv.adjustmentReason}
              </span>
            </div>
          )}

          <div className="tax-table-scroll">
            <table className="tax-data-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Tên hàng hóa / Nội dung</th>
                  <th>ĐVT</th>
                  <th className="num">SL</th>
                  <th className="num">Đơn giá</th>
                  <th className="num">Chiết khấu</th>
                  <th className="num">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="tax-empty-cell">Không có dòng hàng hóa chi tiết.</td>
                  </tr>
                ) : (
                  detail.items.map((item) => (
                    <tr key={item.lineNumber}>
                      <td>{item.lineNumber}</td>
                      <td>
                        <div className="tax-cell-strong">{item.itemName}</div>
                        {item.lineType === 2 && <span className="tax-badge tax-badge--info">Hàng khuyến mãi</span>}
                        {item.lineType === 4 && <span className="tax-badge tax-badge--neutral">Diễn giải điều chỉnh</span>}
                      </td>
                      <td>{item.unitName || '—'}</td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{formatMoney(item.unitPrice)}</td>
                      <td className="num">{formatMoney(item.discountAmount)}</td>
                      <td className="num"><strong>{formatMoney(item.lineTotal)}</strong></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ModalShell>
  );
};
