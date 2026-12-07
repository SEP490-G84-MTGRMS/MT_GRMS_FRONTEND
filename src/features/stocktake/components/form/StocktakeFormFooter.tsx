import type { FC } from 'react';
import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';

interface StocktakeFormFooterProps {
  notes: string;
  isSaving?: boolean;
  disabled?: boolean;
  totalLinesCount?: number;
  totalVarianceValue?: number;
  onNotesChange: (val: string) => void;
  onCancel: () => void;
  onSaveDraft: () => void;
  onComplete: () => void;
}

const formatCurrency = (val: number): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(val || 0));

export const StocktakeFormFooter: FC<StocktakeFormFooterProps> = ({
  notes,
  isSaving = false,
  disabled = false,
  totalLinesCount = 0,
  totalVarianceValue = 0,
  onNotesChange,
  onCancel,
  onSaveDraft,
  onComplete,
}) => {
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        boxSizing: 'border-box',
      }}
    >
      {/* Ghi chú phiếu kiểm kê — tự giãn đầy khoảng trống giữa Thông tin & Hành động */}
      <div
        style={{
          flex: 1,
          minHeight: 110,
          padding: '12px 16px',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          boxSizing: 'border-box',
        }}
      >
        <span
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            color: '#475569',
            textTransform: 'uppercase',
            letterSpacing: 0.3,
          }}
        >
          Ghi chú phiếu kiểm kê
        </span>
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          disabled={disabled || isSaving}
          placeholder="Ghi chú kiểm kê, khu vực đếm, lý do chênh lệch..."
          style={{
            width: '100%',
            flex: 1,
            minHeight: 72,
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            fontSize: 12.5,
            color: '#0f172a',
            backgroundColor: disabled ? '#f8fafc' : '#ffffff',
            boxSizing: 'border-box',
            outline: 'none',
            resize: 'none',
            lineHeight: 1.45,
          }}
        />
      </div>

      {/* Tóm tắt giá trị lệch & Hành động — neo phẳng đáy cột phải bằng mép dưới bảng trái */}
      <div
        style={{
          flexShrink: 0,
          padding: '14px 16px',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            paddingBottom: 10,
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              Tổng giá trị chênh lệch
            </span>
            <span style={{ fontSize: 11.5, color: '#64748b' }}>
              {totalLinesCount} mặt hàng
            </span>
          </div>
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 18,
              fontWeight: 800,
              color:
                totalVarianceValue < 0
                  ? '#dc2626'
                  : totalVarianceValue > 0
                    ? '#0066ff'
                    : '#0f766e',
              whiteSpace: 'nowrap',
            }}
          >
            {totalVarianceValue > 0
              ? `+${formatCurrency(totalVarianceValue)} đ`
              : `${formatCurrency(totalVarianceValue)} đ`}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            disabled={isSaving || disabled}
            onClick={onComplete}
            style={{
              width: '100%',
              height: 40,
              padding: '0 16px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: 'var(--blue-primary, #0f766e)',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 700,
              cursor: isSaving || disabled ? 'not-allowed' : 'pointer',
              opacity: isSaving || disabled ? 0.65 : 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: '0 2px 6px rgba(15, 118, 110, 0.25)',
            }}
            title="Hoàn tất kiểm kê và tự động cân bằng tồn kho theo thực tế"
          >
            <CheckCircle2 size={15} />
            <span>HOÀN TẤT KIỂM KÊ</span>
          </button>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            <button
              type="button"
              disabled={isSaving || disabled}
              onClick={onSaveDraft}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid #fde68a',
                backgroundColor: '#fffdf5',
                color: '#b45309',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: isSaving || disabled ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              title="Lưu nháp phiếu kiểm kê để tiếp tục đếm sau"
            >
              <Save size={14} />
              <span>Lưu nháp</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <ArrowLeft size={14} />
              <span>Hủy bỏ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
