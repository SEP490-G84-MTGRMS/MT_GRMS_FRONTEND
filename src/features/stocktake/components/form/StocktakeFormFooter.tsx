import type { FC } from 'react';
import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';

interface StocktakeFormFooterProps {
  notes: string;
  isSaving?: boolean;
  disabled?: boolean;
  onNotesChange: (val: string) => void;
  onCancel: () => void;
  onSaveDraft: () => void;
  onComplete: () => void;
}

export const StocktakeFormFooter: FC<StocktakeFormFooterProps> = ({
  notes,
  isSaving = false,
  disabled = false,
  onNotesChange,
  onCancel,
  onSaveDraft,
  onComplete,
}) => {
  return (
    <div
      style={{
        flexShrink: 0,
        borderTop: '1px solid #e2e8f0',
        backgroundColor: '#ffffff',
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
      }}
    >
      <div style={{ padding: '12px 16px' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            width: '100%',
            maxWidth: 720,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Ghi chú phiếu kiểm kê</span>
          <textarea
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            disabled={disabled || isSaving}
            placeholder="Ghi chú kiểm kê, khu vực đếm, lý do chênh lệch..."
            rows={2}
            style={{
              width: '100%',
              minHeight: 60,
              padding: '8px 12px',
              borderRadius: 12,
              border: '1px solid #cbd5e1',
              fontSize: 12.5,
              color: '#0f172a',
              backgroundColor: disabled ? '#f8fafc' : '#ffffff',
              boxSizing: 'border-box',
              outline: 'none',
              resize: 'vertical',
              lineHeight: 1.4,
            }}
          />
        </div>
      </div>

      <div
        style={{
          borderTop: '1px solid #e2e8f0',
          backgroundColor: '#ffffff',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <button
          type="button"
          onClick={onCancel}
          style={{
            height: 36,
            padding: '0 16px',
            borderRadius: 9999,
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <ArrowLeft size={14} />
          <span>Hủy bỏ</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            disabled={isSaving || disabled}
            onClick={onSaveDraft}
            style={{
              height: 36,
              padding: '0 16px',
              borderRadius: 9999,
              border: '1px solid #dbe9fe',
              backgroundColor: '#f0f6ff',
              color: '#0066ff',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: isSaving || disabled ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Save size={14} />
            <span>Lưu tạm</span>
          </button>

          <button
            type="button"
            disabled={isSaving || disabled}
            onClick={onComplete}
            style={{
              height: 36,
              padding: '0 20px',
              borderRadius: 9999,
              border: 'none',
              backgroundColor: '#0066ff',
              color: '#ffffff',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: isSaving || disabled ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <CheckCircle2 size={14} />
            <span>Hoàn thành &amp; Cân bằng kho</span>
          </button>
        </div>
      </div>
    </div>
  );
};
