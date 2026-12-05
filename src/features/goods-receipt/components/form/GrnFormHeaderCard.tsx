import type { CSSProperties, FC, ReactNode } from 'react';
import type {
  PaymentMethod,
  PaymentTerm,
  UserRole,
} from '../../types/grn.types';
import { GrnSupplierCombobox, type GrnSupplierOption } from './GrnSupplierCombobox';
import { GrnDateTimePicker } from './GrnDateTimePicker';

export interface GrnBranchOption {
  id: string;
  label: string;
}

interface GrnFormHeaderCardProps {
  grnNo: string;
  branchId: string;
  branches?: GrnBranchOption[];
  suppliers?: GrnSupplierOption[];
  supplierId?: string;
  supplierName: string;
  receiptTime: string;
  invoiceNo: string;
  paymentTerm: PaymentTerm;
  paymentMethod: PaymentMethod;
  discountAmount?: number;
  subTotal?: number;
  role: UserRole;
  employeeBranchId?: string;
  readOnly?: boolean;
  onBranchChange: (branchId: string) => void;
  onSupplierSelect?: (supplier: GrnSupplierOption) => void;
  onOpenCreateSupplier?: () => void;
  onReceiptTimeChange?: (val: string) => void;
  onInvoiceNoChange: (val: string) => void;
  onPaymentTermChange: (val: PaymentTerm) => void;
  onPaymentMethodChange: (val: PaymentMethod) => void;
  onDiscountAmountChange?: (val: number) => void;
}

const controlBase: CSSProperties = {
  width: '100%',
  height: 30,
  padding: '0 8px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  boxSizing: 'border-box',
  outline: 'none',
  minWidth: 0,
};

const InlineFieldRow: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '118px minmax(0, 1fr)',
      alignItems: 'center',
      gap: 8,
    }}
  >
    <span
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: '#475569',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
      title={label}
    >
      {label}
    </span>
    <div style={{ minWidth: 0 }}>{children}</div>
  </div>
);

export const isValidCreditPaymentTerm = (raw: string): boolean => {
  const trimmed = String(raw || '').trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return Number.isInteger(num) && num > 1;
};

export const GrnFormHeaderCard: FC<GrnFormHeaderCardProps> = ({
  grnNo,
  branchId,
  branches = [],
  suppliers = [],
  supplierId = '',
  supplierName,
  receiptTime,
  invoiceNo,
  paymentTerm,
  paymentMethod,
  discountAmount = 0,
  subTotal = 0,
  role,
  employeeBranchId = '',
  readOnly = false,
  onBranchChange,
  onSupplierSelect,
  onOpenCreateSupplier,
  onReceiptTimeChange,
  onInvoiceNoChange,
  onPaymentTermChange,
  onPaymentMethodChange,
  onDiscountAmountChange,
}) => {
  const paymentTermInvalid =
    paymentMethod === 'Credit' && !isValidCreditPaymentTerm(paymentTerm);
  const isBranchLocked = readOnly || (role === 'employee' && Boolean(employeeBranchId));

  return (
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
          fontSize: 12,
          fontWeight: 700,
          color: '#0f172a',
          textTransform: 'uppercase',
          letterSpacing: 0.3,
          paddingBottom: 8,
          marginBottom: 8,
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        <span>Thông tin phiếu nhập hàng</span>
        <span
          style={{
            fontFamily: "'JetBrains Mono', Consolas, monospace",
            fontSize: 11,
            fontWeight: 700,
            color: '#0f766e',
            backgroundColor: '#f0fdfa',
            border: '1px solid #ccfbf1',
            borderRadius: 6,
            padding: '2px 7px',
            textTransform: 'none',
          }}
        >
          {grnNo}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <InlineFieldRow label="Chi nhánh nhận">
          <select
            value={branchId}
            onChange={(e) => onBranchChange(e.target.value)}
            disabled={isBranchLocked}
            style={{
              ...controlBase,
              fontWeight: 600,
              color: '#0f172a',
              backgroundColor: isBranchLocked ? '#f8fafc' : '#ffffff',
              cursor: isBranchLocked ? 'default' : 'pointer',
            }}
          >
            {branches.length === 0 && <option value="">Đang tải...</option>}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </InlineFieldRow>

        <InlineFieldRow label="Nhà cung cấp">
          <GrnSupplierCombobox
            suppliers={suppliers}
            selectedId={supplierId}
            selectedName={supplierName}
            readOnly={readOnly}
            onSelect={(sup) => onSupplierSelect?.(sup)}
            onOpenCreateSupplier={onOpenCreateSupplier}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Ngày / giờ nhập">
          <GrnDateTimePicker
            value={receiptTime}
            onChange={(next) => onReceiptTimeChange?.(next)}
            disabled={readOnly}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Hóa đơn đầu vào">
          <input
            type="text"
            value={invoiceNo}
            onChange={(e) => onInvoiceNoChange(e.target.value)}
            disabled={readOnly}
            placeholder="VD: HD-998822"
            style={{
              ...controlBase,
              color: '#0f172a',
              backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
            }}
          />
        </InlineFieldRow>

        <div style={{ borderTop: '1px dashed #e2e8f0', margin: '2px 0' }} />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minHeight: 24,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>
            Tổng tiền hàng
          </span>
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 13,
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            {new Intl.NumberFormat('vi-VN').format(Math.round(subTotal))} đ
          </span>
        </div>

        <InlineFieldRow label="Giảm giá">
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              inputMode="numeric"
              disabled={readOnly}
              value={String(discountAmount ?? 0)}
              aria-label="Giảm giá toàn phiếu"
              placeholder="0"
              onChange={(e) => {
                const cleaned = e.target.value
                  .replace(/\D/g, '')
                  .replace(/^0+(?=\d)/, '');
                const raw = cleaned === '' ? 0 : Number(cleaned);
                const clamped = subTotal > 0 ? Math.min(subTotal, raw) : 0;
                onDiscountAmountChange?.(clamped);
              }}
              style={{
                ...controlBase,
                paddingRight: 26,
                textAlign: 'right',
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontWeight: 700,
                color: readOnly ? '#475569' : '#dc2626',
                backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
              }}
            />
            <span
              style={{
                position: 'absolute',
                right: 9,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 11.5,
                fontWeight: 600,
                color: '#64748b',
                pointerEvents: 'none',
              }}
            >
              đ
            </span>
          </div>
        </InlineFieldRow>

        <InlineFieldRow label="Thanh toán">
          <select
            value={paymentMethod}
            onChange={(e) => onPaymentMethodChange(e.target.value as PaymentMethod)}
            disabled={readOnly}
            style={{
              ...controlBase,
              fontWeight: 500,
              backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
              cursor: readOnly ? 'default' : 'pointer',
            }}
          >
            <option value="Credit">Công nợ</option>
            <option value="Cash">Tiền mặt</option>
            <option value="Bank">Chuyển khoản</option>
          </select>
        </InlineFieldRow>

        {paymentMethod === 'Credit' && (
          <InlineFieldRow label="Hạn thanh toán">
            <div>
              <div style={{ position: 'relative' }}>
                <input
                  type="number"
                  min={2}
                  step={1}
                  inputMode="numeric"
                  value={paymentTerm}
                  onChange={(e) => onPaymentTermChange(e.target.value)}
                  disabled={readOnly}
                  placeholder="> 1"
                  aria-invalid={paymentTermInvalid}
                  style={{
                    ...controlBase,
                    paddingRight: 38,
                    textAlign: 'right',
                    fontWeight: 600,
                    color: '#0f172a',
                    borderColor: paymentTermInvalid ? '#dc2626' : '#cbd5e1',
                    backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
                  }}
                />
                <span
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: 11,
                    color: '#64748b',
                    pointerEvents: 'none',
                  }}
                >
                  ngày
                </span>
              </div>
              {paymentTermInvalid && (
                <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 500 }}>
                  Phải &gt; 1 ngày.
                </span>
              )}
            </div>
          </InlineFieldRow>
        )}
      </div>
    </div>
  );
};
