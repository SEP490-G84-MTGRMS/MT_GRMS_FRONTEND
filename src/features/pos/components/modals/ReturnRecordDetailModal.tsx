import type { FC } from 'react';
import { Printer, RotateCcw, X } from 'lucide-react';
import type { ReturnRecord } from '../../api/posOrderApi';
import { printThermalElementById } from '../../../../utils/printHtmlDocument';

interface ReturnReceiptStoreInfo {
  storeName?: string;
  branchName?: string;
  address?: string;
  phone?: string;
}

interface ReturnRecordDetailModalProps {
  record: ReturnRecord | null;
  storeInfo?: ReturnReceiptStoreInfo;
  onClose: () => void;
  onExchangeAgain: (record: ReturnRecord) => void;
}

/** Tạo nhãn dòng tổng kết bù trừ tiền trên phiếu đổi/trả. */
const getReturnNetSummaryLabel = (record: ReturnRecord): string => {
  if (record.netAmount < 0) return `Hoàn khách · ${record.paymentMethodLabel}`;
  if (record.netAmount > 0) return `Khách trả thêm · ${record.paymentMethodLabel}`;
  return 'Chênh lệch';
};

/** Modal xem chi tiết một phiếu Đổi/Trả hàng và cho phép thực hiện đổi/trả tiếp. */
export const ReturnRecordDetailModal: FC<ReturnRecordDetailModalProps> = ({
  record,
  storeInfo,
  onClose,
  onExchangeAgain,
}) => {
  if (!record) return null;

  const isExchange = record.newItems.length > 0;
  const slipTitle = isExchange ? 'PHIẾU ĐỔI HÀNG' : 'PHIẾU TRẢ HÀNG';
  const rawStoreName = (storeInfo?.storeName || '').trim();
  const rawBranchName = (storeInfo?.branchName || '').trim();
  let primaryStoreTitle = rawStoreName || 'SIÊU THỊ MINI';
  let secondaryBranchLine = '';
  if (rawBranchName) {
    if (!rawStoreName || rawBranchName.toLowerCase().includes(rawStoreName.toLowerCase())) {
      primaryStoreTitle = rawBranchName;
    } else if (rawBranchName.toLowerCase() !== rawStoreName.toLowerCase()) {
      secondaryBranchLine = rawBranchName;
    }
  }

  /** In phiếu Đổi/Trả hàng khổ nhiệt 58mm tách biệt khỏi hóa đơn bán gốc. */
  const handlePrintReturnSlip = () => {
    printThermalElementById(
      'pos-return-receipt-print-area',
      `${isExchange ? 'Phiếu đổi hàng' : 'Phiếu trả hàng'} ${record.code}`,
      { paperWidthMm: 58 }
    );
  };

  return (
    <div className="pos-modal-overlay" onClick={onClose}>
      <div
        className="pos-modal-dialog inv-return-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inv-return-modal-head">
          <div className="inv-min-w-0">
            <h3 className="inv-return-modal-title">
              <span>{record.newItems.length > 0 ? 'Phiếu đổi hàng' : 'Phiếu trả hàng'}</span>
              <span className="inv-return-modal-code">{record.code}</span>
            </h3>
            <div className="inv-return-modal-sub">
              <span>
                Đơn gốc <strong>{record.sourceOrderCode}</strong>
              </span>
              {record.createdAt && (
                <>
                  <span>·</span>
                  <span>{record.createdAt}</span>
                </>
              )}
              <span>·</span>
              <span>{record.cashierName}</span>
            </div>
          </div>
          <button
            type="button"
            className="inv-return-modal-close"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="inv-return-modal-body">
          {(record.reasonLabel || record.extraNote) && (
            <div className="inv-return-note-bar">
              {record.reasonLabel && (
                <span>
                  <strong className="inv-text-dark">Lý do:</strong> {record.reasonLabel}
                </span>
              )}
              {record.reasonLabel && record.extraNote && (
                <span className="inv-text-divider">|</span>
              )}
              {record.extraNote && <span>{record.extraNote}</span>}
            </div>
          )}

          {/* Hàng khách trả */}
          <div className="inv-return-section">
            <div className="inv-return-section-label">Hàng khách trả</div>
            <table className="inv-return-table">
              <thead>
                <tr>
                  <th className="inv-th-left">Sản phẩm</th>
                  <th className="inv-th-right inv-w-92">SL</th>
                  <th className="inv-th-right inv-w-112">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {record.returnedItems.length > 0 ? (
                  record.returnedItems.map((it, idx) => {
                    const isFaulty = /lỗi|hỏng|hết hạn/i.test(it.conditionLabel);
                    return (
                      <tr key={`${it.productName}-${idx}`}>
                        <td>
                          <div className="inv-item-name">{it.productName}</div>
                          {it.conditionLabel && it.conditionLabel !== '—' && (
                            <div className={`inv-return-item-sub ${isFaulty ? 'is-faulty' : ''}`}>
                              {it.conditionLabel}
                            </div>
                          )}
                        </td>
                        <td className="inv-td-qty-nowrap">{it.qtyText}</td>
                        <td className="inv-td-amount-nowrap">{it.amountText}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={3} className="inv-return-empty-cell">
                      Tổng giá trị hàng trả:{' '}
                      <strong>{record.returnedAmount.toLocaleString('vi-VN')} đ</strong>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Hàng đổi mới */}
          {record.newItems.length > 0 && (
            <div className="inv-return-section">
              <div className="inv-return-section-label">Hàng đổi mới</div>
              <table className="inv-return-table">
                <thead>
                  <tr>
                    <th className="inv-th-left">Sản phẩm</th>
                    <th className="inv-th-right inv-w-92">SL</th>
                    <th className="inv-th-right inv-w-112">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {record.newItems.map((it, idx) => (
                    <tr key={it.itemId || `${it.productName}-${idx}`}>
                      <td>
                        <div className="inv-item-name">{it.productName}</div>
                        {(it.batchCode || it.quantity > 1) && (
                          <div className="inv-return-item-sub">
                            {it.batchCode ? `Lô ${it.batchCode}` : ''}
                            {it.batchCode && it.quantity > 1 ? ' · ' : ''}
                            {it.quantity > 1
                              ? `${it.unitPrice.toLocaleString('vi-VN')} đ/${it.unitName}`
                              : ''}
                          </div>
                        )}
                      </td>
                      <td className="inv-td-qty-nowrap">
                        <span>
                          {it.quantity} {it.unitName}
                        </span>
                        {it.returnedQty > 0 && (
                          <div className="inv-tag-return inv-tag-return--stacked">
                            Đã trả {Number(it.returnedQty.toFixed(3))}
                          </div>
                        )}
                      </td>
                      <td className="inv-td-amount-nowrap">
                        {Math.round(it.totalAmount).toLocaleString('vi-VN')} đ
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Tóm tắt thanh toán */}
          <div className="inv-return-summary">
            <div className="inv-return-summary-row">
              <span>Tiền hàng trả</span>
              <span>{record.returnedAmount.toLocaleString('vi-VN')} đ</span>
            </div>
            {record.newGoodsAmount > 0 && (
              <div className="inv-return-summary-row">
                <span>Tiền hàng đổi mới</span>
                <span>{record.newGoodsAmount.toLocaleString('vi-VN')} đ</span>
              </div>
            )}
            <div className="inv-return-summary-row inv-return-summary-row--final">
              <span>{getReturnNetSummaryLabel(record)}</span>
              <strong className={record.netAmount < 0 ? 'inv-text-danger' : 'inv-text-teal'}>
                {Math.abs(record.netAmount).toLocaleString('vi-VN')} đ
              </strong>
            </div>
          </div>
        </div>

        <div className="inv-return-modal-foot">
          {record.canExchangeAgain && (
            <button
              type="button"
              className="inv-return-btn-secondary"
              onClick={() => onExchangeAgain(record)}
            >
              <RotateCcw size={13} />
              <span>Đổi/Trả tiếp</span>
            </button>
          )}
          <button
            type="button"
            className="inv-return-btn-print"
            onClick={handlePrintReturnSlip}
          >
            <Printer size={13} />
            <span>In phiếu</span>
          </button>
          <button type="button" className="inv-return-btn-close" onClick={onClose}>
            Đóng
          </button>
        </div>

        {/* Mẫu phiếu Đổi/Trả khổ nhiệt 58mm ẩn trên giao diện, chỉ dùng khi bấm In phiếu */}
        <div
          id="pos-return-receipt-print-area"
          className="pos-receipt-paper printable-receipt inv-return-print-source"
        >
          <div className="pos-receipt-center">
            <div className="pos-receipt-store-name">{primaryStoreTitle}</div>
            {secondaryBranchLine && <div className="pos-receipt-store-sub">{secondaryBranchLine}</div>}
            {storeInfo?.address && <div className="pos-receipt-store-sub">Địa chỉ: {storeInfo.address}</div>}
            {storeInfo?.phone && <div className="pos-receipt-store-sub">Hotline: {storeInfo.phone}</div>}
            <div className="pos-receipt-title">{slipTitle}</div>
          </div>

          <div className="pos-receipt-meta">
            <div>Số phiếu: {record.code}</div>
            <div>Đơn gốc: {record.sourceOrderCode}</div>
            {record.createdAt && (
              <div className="pos-receipt-row">
                <span className="pos-receipt-nowrap">Ngày lập:</span>
                <span className="pos-receipt-right">{record.createdAt}</span>
              </div>
            )}
            <div>Người lập: {record.cashierName}</div>
            {record.reasonLabel && <div>Lý do: {record.reasonLabel}</div>}
          </div>

          <div className="pos-receipt-divider" />
          <div className="pos-receipt-section-title">Hàng khách trả</div>
          <div className="pos-receipt-items">
            {record.returnedItems.length > 0 ? (
              record.returnedItems.map((it, idx) => (
                <div key={`ret-print-${it.productName}-${idx}`}>
                  <div className="pos-receipt-item-name">
                    {idx + 1}. {it.productName}
                  </div>
                  <div className="pos-receipt-row pos-receipt-item-price">
                    <span>
                      {it.qtyText}
                      {it.conditionLabel && it.conditionLabel !== '—' ? ` (${it.conditionLabel})` : ''}
                    </span>
                    <span className="pos-receipt-right pos-receipt-nowrap">{it.amountText}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="pos-receipt-row">
                <span>Tổng giá trị hàng trả</span>
                <span className="pos-receipt-right pos-receipt-nowrap">
                  {record.returnedAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
            )}
          </div>

          {isExchange && (
            <>
              <div className="pos-receipt-divider" />
              <div className="pos-receipt-section-title">Hàng đổi mới</div>
              <div className="pos-receipt-items">
                {record.newItems.map((it, idx) => (
                  <div key={`new-print-${it.itemId || idx}`}>
                    <div className="pos-receipt-item-name">
                      {idx + 1}. {it.productName}
                    </div>
                    <div className="pos-receipt-row pos-receipt-item-price">
                      <span>
                        {it.quantity} {it.unitName} x {Math.round(it.unitPrice).toLocaleString('vi-VN')}
                      </span>
                      <span className="pos-receipt-right pos-receipt-nowrap">
                        {Math.round(it.totalAmount).toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="pos-receipt-divider" />
          <div className="pos-receipt-row">
            <span>Tiền hàng trả:</span>
            <span className="pos-receipt-right pos-receipt-nowrap">
              {record.returnedAmount.toLocaleString('vi-VN')} đ
            </span>
          </div>
          {record.newGoodsAmount > 0 && (
            <div className="pos-receipt-row">
              <span>Tiền hàng đổi mới:</span>
              <span className="pos-receipt-right pos-receipt-nowrap">
                {record.newGoodsAmount.toLocaleString('vi-VN')} đ
              </span>
            </div>
          )}
          <div className="pos-receipt-row pos-receipt-row-total">
            <span>{getReturnNetSummaryLabel(record)}:</span>
            <span className="pos-receipt-right pos-receipt-nowrap">
              {Math.abs(record.netAmount).toLocaleString('vi-VN')} đ
            </span>
          </div>

          <div className="pos-receipt-divider" />
          <div className="pos-receipt-footer-thanks">CẢM ƠN QUÝ KHÁCH!</div>
        </div>
      </div>
    </div>
  );
};
