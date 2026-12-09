import type { TransferOrder } from '../types';
import { formatDateTimeVN, formatDateVN } from './transferDate';
import { escapePrintHtml, printHtmlMarkup } from '../../../utils/printHtmlDocument';

const formatVnd = (amount: number): string => `${Math.round(amount || 0).toLocaleString('vi-VN')} đ`;

/** Returns standardized Vietnamese display label for a transfer order status. */
export const getTransferStatusDisplayLabel = (transfer: TransferOrder): string => {
  switch (transfer.status) {
    case 'Pending':
      return 'Chờ xuất kho';
    case 'InTransit':
      return 'Đang chuyển';
    case 'Completed':
      return transfer.hasDiscrepancy ? 'Hoàn tất có chênh lệch' : 'Hoàn tất';
    case 'Cancelled':
      return 'Đã hủy';
    case 'Returned':
      return 'Đã hoàn trả kho nguồn';
  }
};

/** Prints an A4 inter-branch transfer voucher including the ĐVT (Unit) column. */
export const printTransferA4 = (
  transfer: TransferOrder,
  options: {
    tenantTitle: string;
    isOwner: boolean;
    showReconciliationColumns: boolean;
  }
): void => {
  const { tenantTitle, isOwner, showReconciliationColumns } = options;
  const isReturned = transfer.status === 'Returned';
  const statusLabel = getTransferStatusDisplayLabel(transfer);
  const receiveDateDisplay = isReturned
    ? 'Không nhận (đã hoàn trả kho nguồn)'
    : transfer.receiveDate || 'Chưa nhận';

  const totalSent = transfer.items.reduce((sum, it) => sum + it.sentQty, 0);
  const totalReceivedGood = transfer.items.reduce((sum, it) => sum + (it.receivedQty ?? 0), 0);
  const totalShortage = transfer.items.reduce(
    (sum, it) => sum + Math.max(0, Number((it.sentQty - (it.receivedQty ?? 0)).toFixed(3))),
    0
  );

  const rowsHtml = transfer.items
    .map((item, idx) => {
      const recv = item.receivedQty ?? 0;
      const diff = transfer.status === 'Completed'
        ? Math.max(0, Number((item.sentQty - recv).toFixed(3)))
        : 0;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="font-family:monospace;">${escapePrintHtml(item.productCode)}</td>
          <td>${escapePrintHtml(item.productName)}</td>
          <td style="text-align:center;">${escapePrintHtml(item.unitName || '—')}</td>
          <td style="text-align:center;">${escapePrintHtml(item.batchNumber || '—')}</td>
          <td style="text-align:center;">${item.expiryDate ? escapePrintHtml(formatDateVN(item.expiryDate, '—')) : '—'}</td>
          <td style="text-align:right;font-weight:700;">${item.sentQty}</td>
          ${
            showReconciliationColumns
              ? `<td style="text-align:right;">${recv}</td>
                 <td style="text-align:right;">${diff}</td>`
              : ''
          }
          ${
            isOwner
              ? `<td style="text-align:right;">${escapePrintHtml(formatVnd(item.unitPrice))}</td>
                 <td style="text-align:right;font-weight:700;">${escapePrintHtml(formatVnd(item.amount))}</td>`
              : ''
          }
        </tr>
      `;
    })
    .join('');

  const safeCreator = transfer.createdBy && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(transfer.createdBy.trim())
    ? transfer.createdBy
    : '—';

  const html = `
    <div class="a4-print-sheet">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
        <div>
          <div style="font-size:11pt;font-weight:800;text-transform:uppercase;color:#0f766e;">${escapePrintHtml(tenantTitle)}</div>
          <div style="font-size:9pt;color:#475569;margin-top:2px;">Chứng từ điều chuyển hàng hóa nội bộ</div>
        </div>
        <div style="text-align:right;font-size:9pt;color:#475569;">
          <div>Mã phiếu: <strong style="color:#0f172a;">${escapePrintHtml(transfer.transferCode)}</strong></div>
          <div>Trạng thái: <strong>${escapePrintHtml(statusLabel)}</strong></div>
        </div>
      </div>

      <div style="text-align:center;margin:10px 0 14px;">
        <h1 style="margin:0;font-size:14pt;font-weight:800;text-transform:uppercase;">PHIẾU ĐIỀU CHUYỂN KHO NỘI BỘ</h1>
        <div style="font-size:9.5pt;font-style:italic;color:#475569;margin-top:3px;">
          Ngày lập: ${escapePrintHtml(formatDateTimeVN(transfer.transferDate))}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;font-size:9.5pt;margin-bottom:14px;padding:10px 12px;border:1px solid #cbd5e1;background:#f8fafc;">
        <div><strong>Chi nhánh xuất:</strong> ${escapePrintHtml(transfer.fromBranchName)}</div>
        <div><strong>Chi nhánh nhận:</strong> ${escapePrintHtml(transfer.toBranchName)}</div>
        <div><strong>Người tạo phiếu:</strong> ${escapePrintHtml(safeCreator)}</div>
        <div><strong>Thời điểm nhận:</strong> ${escapePrintHtml(receiveDateDisplay)}</div>
        ${transfer.dispatchedByName ? `<div><strong>Người xuất kho:</strong> ${escapePrintHtml(transfer.dispatchedByName)}</div>` : ''}
        ${transfer.receivedByName ? `<div><strong>Người nhận hàng:</strong> ${escapePrintHtml(transfer.receivedByName)}</div>` : ''}
        ${transfer.note ? `<div style="grid-column:1 / -1;"><strong>Ghi chú:</strong> ${escapePrintHtml(transfer.note)}</div>` : ''}
      </div>

      <table style="font-size:9pt;margin-bottom:14px;">
        <thead>
          <tr>
            <th style="width:32px;text-align:center;">STT</th>
            <th style="width:86px;">Mã SP</th>
            <th>Tên sản phẩm</th>
            <th style="width:54px;text-align:center;">ĐVT</th>
            <th style="width:72px;text-align:center;">Số lô</th>
            <th style="width:74px;text-align:center;">HSD</th>
            <th style="width:54px;text-align:right;">SL gửi</th>
            ${
              showReconciliationColumns
                ? `<th style="width:64px;text-align:right;">Nhận đạt</th>
                   <th style="width:64px;text-align:right;">Chênh lệch</th>`
                : ''
            }
            ${
              isOwner
                ? `<th style="width:88px;text-align:right;">Đơn giá</th>
                   <th style="width:98px;text-align:right;">Thành tiền</th>`
                : ''
            }
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
        <div style="min-width:260px;font-size:9.5pt;line-height:1.7;">
          <div style="display:flex;justify-content:space-between;"><span>Tổng số lượng gửi:</span><strong>${totalSent}</strong></div>
          ${
            showReconciliationColumns
              ? `<div style="display:flex;justify-content:space-between;"><span>Tổng số lượng nhận đạt:</span><strong>${totalReceivedGood}</strong></div>
                 ${totalShortage > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Tổng chênh lệch (hỏng/thiếu):</span><strong>${totalShortage}</strong></div>` : ''}`
              : ''
          }
          ${
            isOwner
              ? `<div style="display:flex;justify-content:space-between;border-top:1px solid #334155;padding-top:4px;margin-top:4px;font-size:10.5pt;">
                   <strong>Tổng giá trị chuyển:</strong>
                   <strong style="color:#0f766e;">${escapePrintHtml(formatVnd(transfer.totalAmount))}</strong>
                 </div>`
              : ''
          }
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;text-align:center;font-size:9.5pt;margin-top:26px;">
        <div>
          <strong>Người lập phiếu</strong>
          <div style="font-size:8.5pt;color:#64748b;">(Ký, ghi rõ họ tên)</div>
          <div style="height:54px;"></div>
        </div>
        <div>
          <strong>Người xuất kho</strong>
          <div style="font-size:8.5pt;color:#64748b;">(Ký, ghi rõ họ tên)</div>
          <div style="height:54px;"></div>
        </div>
        <div>
          <strong>Người nhận hàng</strong>
          <div style="font-size:8.5pt;color:#64748b;">(Ký, ghi rõ họ tên)</div>
          <div style="height:54px;"></div>
        </div>
      </div>
    </div>
  `;

  printHtmlMarkup(html, {
    title: `Phiếu điều chuyển ${transfer.transferCode}`,
  });
};
