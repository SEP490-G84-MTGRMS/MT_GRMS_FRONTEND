import type { FC } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { ReturnRecord } from '../../api/posOrderApi';

interface ReturnRecordDetailModalProps {
  record: ReturnRecord | null;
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
  onClose,
  onExchangeAgain,
}) => {
  if (!record) return null;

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
          <button type="button" className="inv-return-btn-close" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
