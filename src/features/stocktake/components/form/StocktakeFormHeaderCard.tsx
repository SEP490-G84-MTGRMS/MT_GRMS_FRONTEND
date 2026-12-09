import type { CSSProperties, FC, ReactNode } from 'react';
import { GrnDateTimePicker } from '../../../goods-receipt/components/form/GrnDateTimePicker';
import { SelectDropdown } from '../../../../components/common';
import {
  STOCKTAKE_MANUAL_REASON_OPTIONS,
  getStocktakeReasonMeta,
  normalizeStocktakeReasonType,
} from '../../utils/stocktakeReasonTypes';

interface StocktakeFormHeaderCardProps {
  stocktakeCode: string;
  createdBy: string;
  stocktakeTime: string;
  reasonType?: string;
  statusLabel: string;
  disabled?: boolean;
  reasonDisabled?: boolean;
  totalLines?: number;
  discrepancyLines?: number;
  totalSystemQty?: number;
  totalActualQty?: number;
  totalVarianceQty?: number;
  onStocktakeTimeChange: (next: string) => void;
  onReasonTypeChange?: (next: string) => void;
}

const controlBase: CSSProperties = {
  width: '100%',
  height: 34,
  padding: '0 10px',
  borderRadius: 8,
  border: '1px solid #cbd5e1',
  fontSize: 12.5,
  boxSizing: 'border-box',
  outline: 'none',
  minWidth: 0,
};

const InlineFieldRow: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '116px minmax(0, 1fr)',
      alignItems: 'center',
      gap: 10,
    }}
  >
    <span
      style={{
        fontSize: 12.5,
        fontWeight: 600,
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

const fmtNum = (val: number): string =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(val || 0);

export const StocktakeFormHeaderCard: FC<StocktakeFormHeaderCardProps> = ({
  stocktakeCode,
  createdBy,
  stocktakeTime,
  reasonType = 'PERIODIC',
  statusLabel,
  disabled = false,
  reasonDisabled = false,
  totalLines = 0,
  totalSystemQty = 0,
  totalActualQty = 0,
  totalVarianceQty = 0,
  onStocktakeTimeChange,
  onReasonTypeChange,
}) => {
  const normalizedReasonType = normalizeStocktakeReasonType(reasonType);
  const isCustomerReturnReason = normalizedReasonType === 'CUSTOMER_RETURN';
  const reasonOptions = isCustomerReturnReason
    ? [{ value: 'CUSTOMER_RETURN', label: getStocktakeReasonMeta('CUSTOMER_RETURN').label }]
    : STOCKTAKE_MANUAL_REASON_OPTIONS;
  const statTileStyle: CSSProperties = {
    padding: '8px 10px',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    border: '1px solid #edf2f7',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    minWidth: 0,
  };

  return (
    <div
      style={{
        padding: '14px 16px',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        boxSizing: 'border-box',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: 12.5,
          fontWeight: 800,
          color: '#0f172a',
          textTransform: 'uppercase',
          letterSpacing: 0.3,
          paddingBottom: 10,
          marginBottom: 12,
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        <span>Thông tin phiếu kiểm kê</span>
        {stocktakeCode ? (
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 11,
              fontWeight: 700,
              color: '#0f766e',
              backgroundColor: '#f0fdfa',
              border: '1px solid #ccfbf1',
              borderRadius: 6,
              padding: '2px 8px',
              textTransform: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            {stocktakeCode}
          </span>
        ) : null}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <InlineFieldRow label="Người lập phiếu">
          <input
            type="text"
            value={createdBy}
            readOnly
            style={{
              ...controlBase,
              color: '#334155',
              backgroundColor: '#f8fafc',
              borderColor: '#e2e8f0',
            }}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Ngày / giờ kiểm">
          <GrnDateTimePicker
            value={stocktakeTime}
            disabled={disabled}
            onChange={onStocktakeTimeChange}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Loại kiểm kê">
          <SelectDropdown
            id="stocktake-reason-type"
            ariaLabel="Loại phiếu kiểm kê"
            value={normalizedReasonType}
            options={reasonOptions}
            fullWidth
            portal
            disabled={disabled || reasonDisabled || isCustomerReturnReason}
            triggerStyle={{ height: 34, borderRadius: 8, fontSize: 12.5 }}
            onChange={(value) => onReasonTypeChange?.(value)}
          />
        </InlineFieldRow>

        <InlineFieldRow label="Trạng thái">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: 26,
                padding: '0 10px',
                borderRadius: 6,
                backgroundColor: '#f0fdfa',
                border: '1px solid #ccfbf1',
                color: '#0f766e',
                fontSize: 12,
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              {statusLabel}
            </span>
          </div>
        </InlineFieldRow>

        {/* Bảng chỉ số kiểm kê 2x2 gọn đẹp */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            marginTop: 6,
            paddingTop: 10,
            borderTop: '1px solid #f1f5f9',
          }}
        >
          <div style={statTileStyle}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
              Tổng dòng kiểm
            </span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontVariantNumeric: 'tabular-nums',
                fontSize: 14,
                fontWeight: 800,
                color: '#0f172a',
                textAlign: 'right',
                display: 'block',
              }}
            >
              {fmtNum(totalLines)}{' '}
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>dòng</span>
            </span>
          </div>

          <div style={statTileStyle}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
              Tồn hệ thống
            </span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontVariantNumeric: 'tabular-nums',
                fontSize: 14,
                fontWeight: 800,
                color: '#334155',
                textAlign: 'right',
                display: 'block',
              }}
            >
              {fmtNum(totalSystemQty)}
            </span>
          </div>

          <div style={statTileStyle}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
              Tồn thực tế
            </span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontVariantNumeric: 'tabular-nums',
                fontSize: 14,
                fontWeight: 800,
                color: '#0f766e',
                textAlign: 'right',
                display: 'block',
              }}
            >
              {fmtNum(totalActualQty)}
            </span>
          </div>

          <div style={statTileStyle}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
              Chênh lệch SL
            </span>
            <span
              style={{
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                fontVariantNumeric: 'tabular-nums',
                fontSize: 14,
                fontWeight: 800,
                textAlign: 'right',
                display: 'block',
                color:
                  totalVarianceQty < 0
                    ? '#dc2626'
                    : totalVarianceQty > 0
                      ? '#0066ff'
                      : '#15803d',
              }}
            >
              {totalVarianceQty > 0 ? `+${fmtNum(totalVarianceQty)}` : fmtNum(totalVarianceQty)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
