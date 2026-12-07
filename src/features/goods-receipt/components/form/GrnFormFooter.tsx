import type { FC } from 'react';
import { ArrowLeft, Save, CheckCircle2 } from 'lucide-react';

interface GrnFormFooterProps {
  notes: string;
  readOnly?: boolean;
  isSaving?: boolean;
  totalAmount?: number;
  totalItemsCount?: number;
  onNotesChange: (val: string) => void;
  onCancel: () => void;
  onSaveDraft: () => void;
  onComplete: () => void;
}

const formatCurrency = (val: number): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(val || 0));

export const GrnFormFooter: FC<GrnFormFooterProps> = ({
  notes,
  readOnly = false,
  isSaving = false,
  totalAmount = 0,
  totalItemsCount = 0,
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
      {/* Ghi chú */}
      <div
        style={{
          flex: 1,
          minHeight: 120,
          padding: '10px 14px',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          boxSizing: 'border-box',
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: '#475569',
            textTransform: 'uppercase',
            letterSpacing: 0.3,
            flexShrink: 0,
          }}
        >
          Ghi chú phiếu nhập
        </span>
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          disabled={readOnly}
          placeholder="Tình trạng giao hàng, thỏa thuận chiết khấu, ghi chú NCC..."
          rows={4}
          style={{
            width: '100%',
            flex: 1,
            minHeight: 88,
            padding: '8px 10px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            fontSize: 12,
            color: '#0f172a',
            backgroundColor: readOnly ? '#f8fafc' : '#ffffff',
            boxSizing: 'border-box',
            outline: 'none',
            resize: 'vertical',
            lineHeight: 1.45,
          }}
        />
      </div>

      {/* Tóm tắt thanh toán & Hành động */}
      <div
        style={{
          flexShrink: 0,
          padding: '10px 14px',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            paddingBottom: 8,
            borderBottom: '1px solid #f1f5f9',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
              Tổng tiền cần trả NCC
            </span>
            <span style={{ fontSize: 11, color: '#64748b' }}>
              {totalItemsCount} mặt hàng
            </span>
          </div>
          <span
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              fontSize: 17,
              fontWeight: 800,
              color: '#0f766e',
              whiteSpace: 'nowrap',
            }}
          >
            {formatCurrency(totalAmount)} đ
          </span>
        </div>

        {!readOnly ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              disabled={isSaving}
              onClick={onComplete}
              style={{
                width: '100%',
                height: 36,
                padding: '0 14px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: 'var(--blue-primary, #0f766e)',
                color: '#ffffff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: isSaving ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                boxShadow: '0 2px 6px rgba(15, 118, 110, 0.25)',
              }}
              title="Xác nhận nhập kho chính thức, tăng tồn kho và chốt công nợ"
            >
              <CheckCircle2 size={15} />
              <span>HOÀN TẤT NHẬP KHO</span>
            </button>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 6,
              }}
            >
              <button
                type="button"
                disabled={isSaving}
                onClick={onSaveDraft}
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 7,
                  border: '1px solid #fde68a',
                  backgroundColor: '#fffdf5',
                  color: '#b45309',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
                title="Lưu lại tiến độ kiểm đếm hiện tại để tiếp tục sau"
              >
                <Save size={13} />
                <span>Lưu nháp</span>
              </button>

              <button
                type="button"
                onClick={onCancel}
                style={{
                  height: 32,
                  padding: '0 10px',
                  borderRadius: 7,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <ArrowLeft size={13} />
                <span>Hủy bỏ</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            style={{
              width: '100%',
              height: 36,
              padding: '0 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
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
            <span>Quay lại danh sách</span>
          </button>
        )}
      </div>
    </div>
  );
};
