import type { FC } from 'react';
import { Receipt, Printer, X, AlertTriangle } from 'lucide-react';
import type { ReceiptData } from '../types/pos.types';
import { printThermalElementById } from '../../../utils/printHtmlDocument';

interface PosReceiptModalProps {
  isOpen: boolean;
  receiptData: ReceiptData | null;
  onClose: () => void;
}

/** Định dạng tiền VNĐ chuẩn dấu chấm phân tách hàng nghìn. */
const formatMoney = (value: number): string => Math.round(value || 0).toLocaleString('vi-VN');

/** Lấy nhãn tiếng Việt cho từng phần thanh toán trên hóa đơn nhiệt. */
const getReceiptSplitLabel = (method: 'CASH' | 'BANK' | 'CREDIT'): string => {
  if (method === 'CASH') return 'Tiền mặt:';
  if (method === 'BANK') return 'Chuyển khoản:';
  return 'Ghi nợ:';
};

/** Chuẩn hóa dòng người bán khớp đúng form bill nhiệt (Chủ cửa hàng hoặc Thu ngân). */
const formatCashierLine = (cashierName?: string): string => {
  const trimmed = (cashierName || '').trim();
  if (!trimmed) {
    return 'Thu ngân: Thu ngân POS';
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('chủ cửa hàng') || lower.startsWith('chu cua hang') || lower.startsWith('owner')) {
    return trimmed;
  }
  return `Thu ngân: ${trimmed}`;
};

/** Modal xem trước và in hóa đơn nhiệt khổ 58mm trực tiếp qua trình duyệt (dùng chung cho POS và Quản lý hóa đơn). */
export const PosReceiptModal: FC<PosReceiptModalProps> = ({
  isOpen,
  receiptData,
  onClose,
}) => {
  if (!isOpen || !receiptData) return null;

  /** Mở hộp thoại in trình duyệt ngay lập tức với mẫu bill nhiệt 58mm chuẩn. */
  const handleBrowserPrint = () => {
    printThermalElementById('pos-receipt-print-area', `Hóa đơn ${receiptData.orderCode}`, {
      paperWidthMm: 58,
    });
  };

  // Gộp tiêu đề cửa hàng / chi nhánh gọn gàng giống bill nhiệt thực tế (tránh lặp tên cửa hàng 2 dòng)
  const rawStoreName = (receiptData.storeName || '').trim();
  const rawBranchName = (receiptData.branchName || '').trim();
  let primaryStoreTitle = rawStoreName || 'SIÊU THỊ MINI';
  let secondaryBranchLine = '';
  if (rawBranchName) {
    if (!rawStoreName || rawBranchName.toLowerCase().includes(rawStoreName.toLowerCase())) {
      primaryStoreTitle = rawBranchName;
    } else if (rawBranchName.toLowerCase() !== rawStoreName.toLowerCase()) {
      secondaryBranchLine = rawBranchName;
    }
  }

  const totalQty = receiptData.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
  const hotline = receiptData.hotline || receiptData.storePhone || '';
  const hasNamedCustomer = Boolean(
    receiptData.customer &&
      receiptData.customer.name.trim().toLowerCase() !== 'khách lẻ' &&
      receiptData.customer.name.trim().toLowerCase() !== 'khách hàng lẻ'
  );

  const paymentSplits = receiptData.paymentSplits || [];
  const cashSplitAmount = paymentSplits
    .filter((s) => s.method === 'CASH')
    .reduce((sum, s) => sum + s.amount, 0);
  const splitCashChange =
    cashSplitAmount > 0 && receiptData.cashTendered
      ? Math.max(0, receiptData.cashTendered - cashSplitAmount)
      : 0;
  const splitDebtAmount = paymentSplits
    .filter((s) => s.method === 'CREDIT')
    .reduce((sum, s) => sum + s.amount, 0);
  const creditPrepaidCash = receiptData.debtAmount
    ? Math.max(0, Math.min(receiptData.finalAmount - receiptData.debtAmount, receiptData.cashTendered ?? 0))
    : 0;
  const cashPaid = receiptData.cashTendered && receiptData.cashTendered > 0
    ? receiptData.cashTendered
    : receiptData.finalAmount;
  const cashChange = Math.max(0, cashPaid - receiptData.finalAmount);

  return (
    <div className="pos-modal-overlay" onClick={onClose}>
      <div className="pos-modal-dialog pos-receipt-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pos-modal-header">
          <div className="pos-receipt-header-title">
            <Receipt size={18} className="pos-receipt-header-icon" />
            <h2 className="pos-modal-title">Hóa Đơn Bán Lẻ</h2>
          </div>
          <button type="button" className="pos-modal-close-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="pos-modal-body pos-receipt-body">
          {/* Mẫu bill nhiệt khổ 58mm chuẩn (48mm vùng in, bố cục 2 dòng/món giống máy in POS-58) */}
          <div className="pos-receipt-paper printable-receipt" id="pos-receipt-print-area">
            {/* 1. Header Cửa Hàng */}
            <div className="pos-receipt-center">
              <div className="pos-receipt-store-name">{primaryStoreTitle}</div>
              {secondaryBranchLine && (
                <div className="pos-receipt-store-sub">{secondaryBranchLine}</div>
              )}
              {receiptData.storeAddress && (
                <div className="pos-receipt-store-sub">Địa chỉ: {receiptData.storeAddress}</div>
              )}
              {hotline && (
                <div className="pos-receipt-store-sub">Hotline: {hotline}</div>
              )}
              <div className="pos-receipt-title">HÓA ĐƠN BÁN LẺ</div>
            </div>

            {/* 2. Thông tin mã hóa đơn, ngày bán và người lập */}
            <div className="pos-receipt-meta">
              <div>HĐ: {receiptData.orderCode}</div>
              <div className="pos-receipt-row">
                <span className="pos-receipt-nowrap">Ngày bán:</span>
                <span className="pos-receipt-right">{receiptData.createdAt}</span>
              </div>
              <div>{formatCashierLine(receiptData.cashierName)}</div>
            </div>

            {receiptData.giftStockWarning && (
              <div className="pos-receipt-gift-warning no-print">
                <AlertTriangle size={13} className="pos-receipt-nowrap" />
                <span>{receiptData.giftStockWarning}</span>
              </div>
            )}

            {/* 3. Danh sách mặt hàng (layout 2 dòng chuẩn POS-58) */}
            <div className="pos-receipt-divider" />
            <div className="pos-receipt-row pos-receipt-row-bold">
              <span>STT&nbsp;&nbsp;Tên hàng</span>
              <span className="pos-receipt-nowrap">Thành tiền</span>
            </div>
            <div className="pos-receipt-col-sub">Đơn giá / Số lượng / ĐVT</div>
            <div className="pos-receipt-divider" />

            <div className="pos-receipt-items">
              {receiptData.items.map((item, idx) => (
                <div key={`${item.name}-${idx}`}>
                  <div className="pos-receipt-item-name">
                    {idx + 1}. {item.isGift ? `[Quà KM] ${item.name}` : item.name}
                  </div>
                  <div className="pos-receipt-row pos-receipt-item-price">
                    <span>
                      {item.quantity}
                      {item.unitName ? ` ${item.unitName}` : ''} x{' '}
                      {item.isGift ? '0 (Tặng KM)' : formatMoney(item.unitPrice)}
                    </span>
                    <span className="pos-receipt-right pos-receipt-nowrap">
                      {item.isGift ? '0' : formatMoney(item.totalAmount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pos-receipt-divider" />
            <div className="pos-receipt-row pos-receipt-row-bold">
              <span>Tổng cộng: {totalQty}</span>
              <span className="pos-receipt-right pos-receipt-nowrap">
                {formatMoney(receiptData.totalItemAmount)}
              </span>
            </div>
            <div className="pos-receipt-divider" />

            {/* 4. Chiết khấu, Khuyến mãi, Tổng phải trả & Chi tiết thanh toán */}
            <div>
              {Boolean(receiptData.itemDiscountAmount && receiptData.itemDiscountAmount > 0) && (
                <div className="pos-receipt-row">
                  <span>Chiết khấu SP:</span>
                  <span className="pos-receipt-right pos-receipt-nowrap">
                    -{formatMoney(receiptData.itemDiscountAmount || 0)} đ
                  </span>
                </div>
              )}

              {(receiptData.orderDiscountAmount > 0 || Boolean(receiptData.appliedPromotionSummary)) && (
                <div>
                  <div className="pos-receipt-row">
                    <span>Khuyến mãi đơn:</span>
                    <span className="pos-receipt-right pos-receipt-nowrap">
                      {receiptData.orderDiscountAmount > 0
                        ? `-${formatMoney(receiptData.orderDiscountAmount)} đ`
                        : ''}
                    </span>
                  </div>
                  {receiptData.appliedPromotionSummary && (
                    <div className="pos-receipt-promo-note">
                      CTKM: {receiptData.appliedPromotionSummary}
                    </div>
                  )}
                </div>
              )}

              {(Boolean(receiptData.voucherDiscountAmount && receiptData.voucherDiscountAmount > 0) ||
                Boolean(receiptData.appliedVoucherCode)) && (
                <div className="pos-receipt-row">
                  <span>
                    Voucher{receiptData.appliedVoucherCode ? ` (${receiptData.appliedVoucherCode})` : ''}:
                  </span>
                  <span className="pos-receipt-right pos-receipt-nowrap">
                    -{formatMoney(receiptData.voucherDiscountAmount || 0)} đ
                  </span>
                </div>
              )}

              {receiptData.pointsDiscountAmount > 0 && (
                <div className="pos-receipt-row">
                  <span>
                    Đổi {receiptData.pointsRedeemed || 0} điểm:
                  </span>
                  <span className="pos-receipt-right pos-receipt-nowrap">
                    -{formatMoney(receiptData.pointsDiscountAmount)} đ
                  </span>
                </div>
              )}

              <div className="pos-receipt-row pos-receipt-row-total">
                <span>TỔNG PHẢI TRẢ:</span>
                <span className="pos-receipt-right pos-receipt-nowrap">
                  {formatMoney(receiptData.finalAmount)} đ
                </span>
              </div>

              <div className="pos-receipt-row">
                <span>Tiền khách trả:</span>
                <span className="pos-receipt-right">({receiptData.paymentMethodText})</span>
              </div>

              {paymentSplits.length > 0 && (
                <>
                  {paymentSplits.map((sp, i) => (
                    <div key={`${sp.method}-${i}`} className="pos-receipt-row pos-receipt-row-indent">
                      <span>{getReceiptSplitLabel(sp.method)}</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(sp.amount)} đ
                      </span>
                    </div>
                  ))}
                  {splitCashChange > 0 && (
                    <div className="pos-receipt-row pos-receipt-row-indent">
                      <span>Tiền thừa trả khách:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(splitCashChange)} đ
                      </span>
                    </div>
                  )}
                  {splitDebtAmount > 0 && (
                    <div className="pos-receipt-row pos-receipt-row-indent pos-receipt-row-bold">
                      <span>Còn nợ:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(splitDebtAmount)} đ
                      </span>
                    </div>
                  )}
                </>
              )}

              {paymentSplits.length === 0 && receiptData.paymentMethodText.includes('Tiền mặt') && (
                <>
                  <div className="pos-receipt-row pos-receipt-row-indent">
                    <span>Tiền mặt:</span>
                    <span className="pos-receipt-right pos-receipt-nowrap">
                      {formatMoney(cashPaid)} đ
                    </span>
                  </div>
                  <div className="pos-receipt-row pos-receipt-row-indent">
                    <span>Tiền còn dư:</span>
                    <span className="pos-receipt-right pos-receipt-nowrap">
                      {formatMoney(cashChange)} đ
                    </span>
                  </div>
                </>
              )}

              {paymentSplits.length === 0 &&
                !receiptData.paymentMethodText.includes('Tiền mặt') &&
                Boolean(receiptData.debtAmount) && (
                  <>
                    {creditPrepaidCash > 0 && (
                      <div className="pos-receipt-row pos-receipt-row-indent">
                        <span>Đã trả trước (Tiền mặt):</span>
                        <span className="pos-receipt-right pos-receipt-nowrap">
                          {formatMoney(creditPrepaidCash)} đ
                        </span>
                      </div>
                    )}
                    <div className="pos-receipt-row pos-receipt-row-indent">
                      <span>Ghi nợ đơn:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(receiptData.debtAmount || 0)} đ
                      </span>
                    </div>
                    <div className="pos-receipt-row pos-receipt-row-indent pos-receipt-row-bold">
                      <span>Còn nợ:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(receiptData.debtAmount || 0)} đ
                      </span>
                    </div>
                  </>
                )}

              {paymentSplits.length === 0 &&
                !receiptData.paymentMethodText.includes('Tiền mặt') &&
                !receiptData.debtAmount && (
                  <>
                    <div className="pos-receipt-row pos-receipt-row-indent">
                      <span>Chuyển khoản:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {formatMoney(receiptData.finalAmount)} đ
                      </span>
                    </div>
                    <div className="pos-receipt-row pos-receipt-row-indent">
                      <span>Tiền còn dư:</span>
                      <span className="pos-receipt-right pos-receipt-nowrap">0 đ</span>
                    </div>
                  </>
                )}
            </div>

            {/* 5. Thông Tin Khách Hàng */}
            <div className="pos-receipt-divider" />
            {hasNamedCustomer && receiptData.customer ? (
              <div className="pos-receipt-customer">
                <div className="pos-receipt-section-title">THÔNG TIN KHÁCH HÀNG</div>
                <div>Tên khách hàng: {receiptData.customer.name}</div>
                <div>Địa chỉ: {receiptData.customer.address || '---'}</div>
                <div>Số điện thoại: {receiptData.customer.phone || '---'}</div>
                <div>Tổng điểm tích lũy: {receiptData.customer.loyaltyPoints ?? 0} điểm</div>
                {receiptData.pointsAdjustmentLabel && (
                  <div>Điều chỉnh điểm: {receiptData.pointsAdjustmentLabel}</div>
                )}
              </div>
            ) : (
              <div className="pos-receipt-customer">
                <div>Khách hàng: Khách hàng lẻ (Không tích điểm)</div>
              </div>
            )}

            {/* 6. Chân hóa đơn */}
            <div className="pos-receipt-divider" />
            <div className="pos-receipt-footer-thanks">CẢM ƠN QUÝ KHÁCH &amp; HẸN GẶP LẠI!</div>
          </div>
        </div>

        <div className="pos-modal-footer pos-receipt-modal-footer">
          <div className="pos-receipt-modal-actions">
            <button type="button" className="pos-btn-secondary-pill" onClick={onClose}>
              Đóng
            </button>
            <button type="button" className="pos-btn-primary-pill" onClick={handleBrowserPrint}>
              <Printer size={15} />
              <span>In bill</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
