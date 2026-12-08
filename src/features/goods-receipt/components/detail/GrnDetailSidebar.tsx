import type { FC, ReactNode } from 'react';
import type { BackendGoodsReceiptDto } from '../../api/goodsReceiptApi';
import {
  formatDateTimeVi,
  formatPaymentMethodLabel,
  formatVnd,
  getGrnStatusBadgeMeta,
  normalizeGrnStatus,
} from '../../lib/grnDisplayUtils';

interface GrnDetailSidebarProps {
  receipt: BackendGoodsReceiptDto;
}

const InfoRow: FC<{ label: string; children: ReactNode; alignTop?: boolean }> = ({
  label,
  children,
  alignTop = false,
}) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '118px minmax(0, 1fr)',
      alignItems: alignTop ? 'start' : 'center',
      gap: 8,
      padding: '4px 0',
    }}
  >
    <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>{label}</span>
    <div style={{ fontSize: 12.5, color: '#0f172a', fontWeight: 600, minWidth: 0, wordBreak: 'break-word' }}>
      {children}
    </div>
  </div>
);

const PaymentRow: FC<{
  label: string;
  value: string;
  valueColor?: string;
  bold?: boolean;
  large?: boolean;
}> = ({ label, value, valueColor = '#0f172a', bold = false, large = false }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 10,
      padding: '4px 0',
    }}
  >
    <span style={{ fontSize: large ? 12.5 : 12, fontWeight: bold ? 700 : 500, color: bold ? '#0f172a' : '#475569' }}>
      {label}
    </span>
    <span
      style={{
        fontFamily: "'JetBrains Mono', Consolas, monospace",
        fontSize: large ? 15.5 : 12.5,
        fontWeight: bold ? 800 : 600,
        color: valueColor,
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </span>
  </div>
);

export const GrnDetailSidebar: FC<GrnDetailSidebarProps> = ({ receipt }) => {
  const status = normalizeGrnStatus(receipt.status);
  const badge = getGrnStatusBadgeMeta(status);
  const debtAmount =
    receipt.debtAmount !== undefined && receipt.debtAmount !== null
      ? Math.max(0, Number(receipt.debtAmount))
      : Math.max(0, (Number(receipt.grandTotal) || 0) - (Number(receipt.paidAmount) || 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Card 1: Thông tin chung */}
      <div
        style={{
          padding: '10px 14px',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingBottom: 8,
            marginBottom: 6,
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#0f172a',
              textTransform: 'uppercase',
              letterSpacing: 0.3,
            }}
          >
            Thông tin chung
          </span>
          <span
            style={{
              padding: '2px 9px',
              borderRadius: 6,
              fontSize: 11.5,
              fontWeight: 700,
              color: badge.color,
              backgroundColor: badge.bg,
              border: `1px solid ${badge.border}`,
              whiteSpace: 'nowrap',
            }}
          >
            {badge.label}
          </span>
        </div>

        <InfoRow label="Mã phiếu nhập">
          <span style={{ fontFamily: "'JetBrains Mono', Consolas, monospace", color: '#0d9488' }}>
            {receipt.code}
          </span>
        </InfoRow>
        <InfoRow label="Chi nhánh nhận">{receipt.branchName || '—'}</InfoRow>
        <InfoRow label="Nhà cung cấp">
          <span>{receipt.supplierName || 'Không có'}</span>
          {receipt.supplierCode && (
            <span style={{ color: '#64748b', fontWeight: 500, marginLeft: 4 }}>
              ({receipt.supplierCode})
            </span>
          )}
        </InfoRow>
        <InfoRow label="Người nhập">{receipt.createdByName?.trim() || '—'}</InfoRow>
        <InfoRow label="Ngày giờ nhập">{formatDateTimeVi(receipt.createdAt)}</InfoRow>
        <InfoRow label="Số hóa đơn đầu vào">
          {receipt.invoiceNo?.trim() ? (
            <span style={{ fontFamily: "'JetBrains Mono', Consolas, monospace" }}>
              {receipt.invoiceNo}
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontWeight: 400 }}>—</span>
          )}
        </InfoRow>
        <InfoRow label="Ghi chú" alignTop>
          {receipt.note?.trim() ? (
            <span style={{ fontWeight: 400, color: '#334155', whiteSpace: 'pre-wrap' }}>
              {receipt.note}
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontWeight: 400 }}>—</span>
          )}
        </InfoRow>

        {status === 'CANCELLED' && (
          <div
            style={{
              marginTop: 8,
              padding: '8px 10px',
              borderRadius: 8,
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              fontSize: 12,
              color: '#991b1b',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 2 }}>
              Phiếu đã bị hủy{receipt.cancelledAtUtc ? ` lúc ${formatDateTimeVi(receipt.cancelledAtUtc)}` : ''}
            </div>
            <div>
              <strong>Lý do hủy:</strong> {receipt.cancellationReason?.trim() || '—'}
            </div>
          </div>
        )}
      </div>

      {/* Card 2: Thông tin thanh toán */}
      <div
        style={{
          padding: '10px 14px',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            paddingBottom: 8,
            marginBottom: 6,
            borderBottom: '1px solid #f1f5f9',
            fontSize: 12,
            fontWeight: 700,
            color: '#0f172a',
            textTransform: 'uppercase',
            letterSpacing: 0.3,
          }}
        >
          Thông tin thanh toán
        </div>

        <PaymentRow label="Tổng tiền hàng" value={`${formatVnd(receipt.subTotal)} đ`} />
        <PaymentRow
          label="Giảm giá toàn phiếu"
          value={`${formatVnd(receipt.discountAmount)} đ`}
          valueColor={receipt.discountAmount > 0 ? '#dc2626' : '#64748b'}
        />

        <div style={{ borderTop: '1px dashed #e2e8f0', margin: '6px 0' }} />

        <PaymentRow
          label="Tổng tiền cần trả NCC"
          value={`${formatVnd(receipt.grandTotal)} đ`}
          valueColor="#0f766e"
          bold
          large
        />

        <PaymentRow
          label="Đã trả NCC lúc nhập"
          value={`${formatVnd(receipt.paidAmount)} đ`}
          valueColor={receipt.paidAmount > 0 ? '#0066FF' : '#475569'}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '4px 0',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>Phương thức thanh toán</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>
            {formatPaymentMethodLabel(receipt.paymentMethod, receipt.paidAmount)}
          </span>
        </div>

        <div style={{ borderTop: '1px solid #f1f5f9', margin: '6px 0' }} />

        <PaymentRow
          label="Công nợ phát sinh"
          value={`${formatVnd(debtAmount)} đ`}
          valueColor={debtAmount > 0 ? '#b45309' : '#15803d'}
          bold
        />
      </div>
    </div>
  );
};
