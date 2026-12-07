import { useState, useMemo, type FC } from 'react';
import { Printer, X, AlertTriangle } from 'lucide-react';
import type { VoucherBatchItem, VoucherCodeItem, VoucherCodeStatus } from '../../types/promotion.types';
import { printThermalElementById } from '../../../../utils/printHtmlDocument';
import { useAuthStore } from '../../../../stores/useAuthStore';
import {
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../../stores/useActiveBranchStore';

interface VoucherPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: VoucherBatchItem;
  initialCode?: VoucherCodeItem | null;
  availableCodes?: VoucherCodeItem[];
}

/** Lấy ngày hôm nay theo múi giờ local dạng YYYY-MM-DD để so sánh hạn dùng chính xác. */
const getTodayLocalDateStr = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/** Lấy nhãn trạng thái tiếng Việt ngắn cho dropdown chọn mã voucher. */
const getVoucherCodeStatusOptionLabel = (status: VoucherCodeStatus): string => {
  if (status === 'UNUSED') return 'Chưa dùng';
  if (status === 'USED') return 'ĐÃ DÙNG';
  if (status === 'EXPIRED') return 'HẾT HẠN';
  return 'ĐANG KHÓA';
};

/** Lấy nhãn trạng thái hiển thị trực tiếp trên phiếu in nhiệt voucher. */
const getVoucherSlipStatusLabel = (status: VoucherCodeStatus): string => {
  if (status === 'USED') return 'ĐÃ SỬ DỤNG';
  if (status === 'EXPIRED') return 'HẾT HẠN';
  if (status === 'LOCKED') return 'ĐANG KHÓA';
  return 'CHƯA DÙNG - CÒN HIỆU LỰC';
};

/** Modal xem trước và in phiếu Voucher khổ nhiệt 58mm trực tiếp qua trình duyệt web. */
export const VoucherPrintModal: FC<VoucherPrintModalProps> = ({
  isOpen,
  onClose,
  batch,
  initialCode,
  availableCodes = [],
}) => {
  const { user } = useAuthStore();
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);

  const [printMode, setPrintMode] = useState<'SINGLE' | 'BATCH'>(initialCode ? 'SINGLE' : 'BATCH');
  const [selectedCode, setSelectedCode] = useState<VoucherCodeItem | null>(
    initialCode || availableCodes[0] || null
  );

  const unusedCodes = useMemo(
    () => availableCodes.filter((c) => c.status === 'UNUSED'),
    [availableCodes]
  );

  const [batchPrintQty, setBatchPrintQty] = useState<number>(() => {
    const count = availableCodes.filter((c) => c.status === 'UNUSED').length;
    return count > 0 ? count : 10;
  });

  const tenantName = useMemo(() => {
    if (user?.tenantName && user.tenantName.trim()) {
      return user.tenantName.trim();
    }
    try {
      const raw = localStorage.getItem('auth_user');
      if (raw) {
        const parsed = JSON.parse(raw) as { tenantName?: string };
        if (parsed?.tenantName && parsed.tenantName.trim()) {
          return parsed.tenantName.trim();
        }
      }
    } catch {
      // Bỏ qua nếu localStorage bị khóa
    }
    return 'CỬA HÀNG BÁN LẺ';
  }, [user]);

  const activeBranch = useMemo(() => {
    const resolved = storeActiveBranch ?? readSessionActiveBranch();
    return resolved && resolved.id && resolved.id !== 'ALL' ? resolved : null;
  }, [storeActiveBranch]);

  const codesToPrint: VoucherCodeItem[] = useMemo(() => {
    if (printMode === 'SINGLE') {
      return selectedCode ? [selectedCode] : [];
    }
    const maxQty = Math.max(1, unusedCodes.length);
    const targetQty = Math.max(1, Math.min(batchPrintQty, maxQty));
    return unusedCodes.slice(0, targetQty);
  }, [printMode, selectedCode, batchPrintQty, unusedCodes]);

  const validationWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (!batch) return warnings;

    if (batch.status === 'PAUSED') {
      warnings.push(
        'Đợt voucher này đang TẠM DỪNG lưu hành. Phiếu in ra sẽ không thể áp dụng tại quầy POS cho đến khi đợt được kích hoạt lại!'
      );
    }

    const todayStr = getTodayLocalDateStr();
    if (batch.status === 'EXPIRED' || (batch.endDate && batch.endDate < todayStr)) {
      warnings.push(
        'Đợt voucher này ĐÃ HẾT HẠN sử dụng. Khách hàng sẽ không thể dùng mã này khi thanh toán!'
      );
    }

    if (printMode === 'SINGLE' && selectedCode) {
      if (selectedCode.status === 'USED') {
        warnings.push(
          `Mã [${selectedCode.code}] ĐÃ ĐƯỢC SỬ DỤNG${selectedCode.orderCode ? ` trên hóa đơn ${selectedCode.orderCode}` : ''}${selectedCode.usedAt ? ` lúc ${selectedCode.usedAt}` : ''}. Phiếu in ra sẽ đóng dấu [ĐÃ SỬ DỤNG - VÔ HIỆU HÓA].`
        );
      } else if (selectedCode.status === 'EXPIRED') {
        warnings.push(`Mã [${selectedCode.code}] ĐÃ HẾT HẠN sử dụng.`);
      } else if (selectedCode.status === 'LOCKED') {
        warnings.push(`Mã [${selectedCode.code}] đang ở trạng thái KHÓA.`);
      }
    }

    if (printMode === 'BATCH') {
      if (unusedCodes.length === 0) {
        warnings.push('Đợt này hiện không còn mã nào ở trạng thái "Chưa dùng" để in hàng loạt!');
      } else if (batchPrintQty > unusedCodes.length) {
        warnings.push(
          `Số lượng yêu cầu in (${batchPrintQty}) nhiều hơn số mã chưa dùng còn lại (${unusedCodes.length}). Hệ thống sẽ in tối đa ${unusedCodes.length} mã.`
        );
      }
    }

    return warnings;
  }, [batch, printMode, selectedCode, unusedCodes, batchPrintQty]);

  if (!isOpen || !batch) return null;

  const storeDisplayName = tenantName.toUpperCase();
  const storeDisplayAddress = activeBranch?.address || '';
  const tenantHotline = (user as { tenantHotline?: string } | null)?.tenantHotline || '';
  const storeDisplayPhone = tenantHotline || user?.phone || '';

  /** Mở hộp thoại in trình duyệt khổ 58mm ngay lập tức với toàn bộ phiếu voucher đã chọn. */
  const handleBrowserPrint = () => {
    if (codesToPrint.length === 0) return;
    printThermalElementById('voucher-thermal-print-area', `Phiếu Voucher ${batch.batchCode}`, {
      paperWidthMm: 58,
    });
  };

  return (
    <div className="promo-modal-overlay promo-vprint-overlay" onClick={onClose}>
      <div className="promo-modal-dialog promo-vprint-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header Modal */}
        <div className="promo-modal-header promo-vprint-header">
          <div className="promo-vprint-header-main">
            <div className="promo-vprint-header-icon">
              <Printer size={18} />
            </div>
            <div>
              <h3 className="promo-vprint-title">In phiếu Voucher (Khổ nhiệt 58mm)</h3>
              <div className="promo-vprint-subtitle">
                Đợt: <strong>{batch.name}</strong> ({batch.batchCode})
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="promo-modal-close" title="Đóng" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {/* Chế độ in: 1 mã hoặc hàng loạt */}
        <div className="promo-vprint-tabs">
          <button
            type="button"
            onClick={() => setPrintMode('SINGLE')}
            className={`promo-vprint-tab ${printMode === 'SINGLE' ? 'is-active' : ''}`}
          >
            In từng mã {selectedCode ? `[${selectedCode.code}]` : ''}
          </button>
          <button
            type="button"
            onClick={() => setPrintMode('BATCH')}
            className={`promo-vprint-tab ${printMode === 'BATCH' ? 'is-active' : ''}`}
          >
            In hàng loạt mã chưa dùng ({unusedCodes.length} mã khả dụng)
          </button>
        </div>

        {/* Thân modal */}
        <div className="promo-vprint-body">
          {validationWarnings.length > 0 && (
            <div className="promo-vprint-warnings">
              {validationWarnings.map((warn, idx) => (
                <div key={idx} className="promo-vprint-warning-item">
                  <AlertTriangle size={15} className="promo-vprint-warning-icon" />
                  <span>{warn}</span>
                </div>
              ))}
            </div>
          )}

          {printMode === 'BATCH' && (
            <div className="promo-vprint-batch-box">
              <div>
                <label className="promo-vprint-batch-label">Số lượng phiếu muốn in (khổ 58mm):</label>
                <span className="promo-vprint-batch-sub">
                  Đang có {unusedCodes.length} mã voucher chưa sử dụng sẵn sàng để in
                </span>
              </div>
              <div className="promo-vprint-qty-controls">
                {[10, 20, 50]
                  .filter((n) => n < unusedCodes.length)
                  .map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setBatchPrintQty(num)}
                      className={`promo-vprint-qty-btn ${batchPrintQty === num ? 'is-active' : ''}`}
                    >
                      {num}
                    </button>
                  ))}
                {unusedCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBatchPrintQty(unusedCodes.length)}
                    className={`promo-vprint-qty-btn ${batchPrintQty === unusedCodes.length ? 'is-all-active' : ''}`}
                    title="In toàn bộ các mã chưa sử dụng trong đợt này"
                  >
                    Tất cả ({unusedCodes.length})
                  </button>
                )}
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, unusedCodes.length)}
                  value={batchPrintQty}
                  onChange={(e) =>
                    setBatchPrintQty(
                      Math.max(1, Math.min(Math.max(1, unusedCodes.length), Number(e.target.value) || 1))
                    )
                  }
                  className="promo-vprint-qty-input"
                />
              </div>
            </div>
          )}

          {printMode === 'SINGLE' && (
            <div className="promo-vprint-single-box">
              <label className="promo-vprint-single-label">Chọn mã voucher cần in:</label>
              <select
                value={selectedCode?.id || ''}
                onChange={(e) => {
                  const found = availableCodes.find((c) => c.id === e.target.value);
                  setSelectedCode(found || null);
                }}
                className="promo-vprint-single-select"
              >
                {availableCodes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — [{getVoucherCodeStatusOptionLabel(c.status)}]
                    {c.customerName ? ` (${c.customerName})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="promo-vprint-preview-wrap">
            <div className="promo-vprint-preview-caption">
              XEM TRƯỚC PHIẾU IN NHIỆT KHỔ 58MM:
            </div>

            {codesToPrint.length === 0 ? (
              <div className="promo-vprint-empty">Không có mã nào phù hợp để in.</div>
            ) : (
              <div id="voucher-thermal-print-area" className="promo-vprint-area">
                {codesToPrint.map((codeItem, index) => {
                  const isUsed = codeItem.status === 'USED';
                  const isExpired = codeItem.status === 'EXPIRED';
                  const previewHiddenClass = index >= 3 ? 'promo-voucher-preview-hidden' : '';

                  return (
                    <div
                      key={codeItem.id || index}
                      className={`pos-58-voucher-paper printable-receipt ${previewHiddenClass}`}
                    >
                      {isUsed && (
                        <div className="promo-vprint-watermark is-used">
                          ĐÃ SỬ DỤNG
                          <br />
                          VÔ HIỆU HÓA
                        </div>
                      )}
                      {isExpired && (
                        <div className="promo-vprint-watermark is-expired">HẾT HẠN</div>
                      )}

                      <div className="promo-vprint-slip-head">
                        <div className="promo-vprint-store-name">{storeDisplayName}</div>
                        {activeBranch?.name && (
                          <div className="promo-vprint-store-branch">Cơ sở: {activeBranch.name}</div>
                        )}
                        {storeDisplayAddress && (
                          <div className="promo-vprint-store-line">Địa chỉ: {storeDisplayAddress}</div>
                        )}
                        {storeDisplayPhone && (
                          <div className="promo-vprint-store-line">Hotline: {storeDisplayPhone}</div>
                        )}
                      </div>

                      <div className="promo-vprint-slip-title">
                        <div className="promo-vprint-slip-title-main">*** PHIẾU VOUCHER ***</div>
                        <div className="promo-vprint-slip-batch">Đợt: {batch.name}</div>
                      </div>

                      <div className="promo-vprint-code-box">
                        <div className="promo-vprint-code-label">MÃ VOUCHER</div>
                        <div className="promo-vprint-code-value">{codeItem.code}</div>
                        <div className={`promo-vprint-code-status ${isUsed ? 'is-used' : ''}`}>
                          [{getVoucherSlipStatusLabel(codeItem.status)}]
                        </div>
                      </div>

                      <div className="promo-vprint-details">
                        <div className="promo-vprint-row">
                          <span>Ưu đãi:</span>
                          <strong className="promo-vprint-row-discount">
                            {batch.discountType === 'PERCENT'
                              ? `Giảm ${batch.discountValue}%`
                              : `Giảm ${batch.discountValue.toLocaleString('vi-VN')} đ`}
                          </strong>
                        </div>
                        {batch.minOrderValue > 0 && (
                          <div className="promo-vprint-row">
                            <span>Đơn tối thiểu:</span>
                            <span>{batch.minOrderValue.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                        {batch.maxDiscount && (
                          <div className="promo-vprint-row">
                            <span>Giảm tối đa:</span>
                            <span>{batch.maxDiscount.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                        <div className="promo-vprint-row">
                          <span>Phạm vi:</span>
                          <strong className="promo-vprint-row-scope">Toàn hệ thống chi nhánh</strong>
                        </div>
                        <div className="promo-vprint-row">
                          <span>Hạn dùng đến:</span>
                          <span>{batch.endDate}</span>
                        </div>
                        {codeItem.customerName && (
                          <div className="promo-vprint-row promo-vprint-row-scope">
                            <span>Cấp riêng cho:</span>
                            <span>{codeItem.customerName}</span>
                          </div>
                        )}
                        {isUsed && (
                          <div className="promo-vprint-used-note">
                            <div>
                              Đã dùng trên HĐ: <strong>{codeItem.orderCode || 'HD-POS'}</strong>
                            </div>
                            {codeItem.usedAt && <div>Thời điểm: {codeItem.usedAt}</div>}
                          </div>
                        )}
                      </div>

                      <div className="promo-vprint-terms">
                        <div>* Điều kiện sử dụng:</div>
                        <div>- Áp dụng tại toàn bộ các chi nhánh trong hệ thống.</div>
                        <div>- Xuất trình mã cho thu ngân khi thanh toán tại quầy POS.</div>
                        <div>- Mỗi mã chỉ có giá trị sử dụng 01 lần.</div>
                        <div>- Không có giá trị quy đổi thành tiền mặt.</div>
                      </div>

                      <div className="promo-vprint-thanks">CẢM ƠN QUÝ KHÁCH &amp; HẸN GẶP LẠI!</div>
                    </div>
                  );
                })}
              </div>
            )}

            {codesToPrint.length > 3 && (
              <div className="no-print promo-vprint-more-note">
                ... và {codesToPrint.length - 3} phiếu voucher khác sẽ được in liên tục cùng lượt in.
              </div>
            )}
          </div>
        </div>

        <div className="promo-vprint-footer">
          <div className="promo-vprint-footer-count">
            Tổng số phiếu sẽ in: <strong>{codesToPrint.length}</strong> phiếu
          </div>
          <div className="promo-vprint-footer-actions">
            <button type="button" onClick={onClose} className="promo-vprint-btn-close">
              Đóng
            </button>
            <button
              type="button"
              onClick={handleBrowserPrint}
              disabled={codesToPrint.length === 0}
              className="promo-vprint-btn-print"
            >
              <Printer size={16} />
              <span>In phiếu voucher</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
