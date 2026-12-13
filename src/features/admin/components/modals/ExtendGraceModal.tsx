import { useEffect, useId, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Tenant } from '../../types/admin.types';
import { SelectDropdown, type SelectDropdownOption } from '../../../../components/common/SelectDropdown';

interface ExtendGraceModalProps {
  tenant: Tenant | null;
  isOpen: boolean;
  planOptions: SelectDropdownOption[];
  onClose: () => void;
  onSubmit: (
    tenant: Tenant,
    days: number,
    reason: string,
    planCode?: string,
  ) => Promise<string | null> | string | null | void;
}

const MIN_REASON_LENGTH = 10;

const DURATION_OPTIONS: SelectDropdownOption[] = [
  { value: '7', label: '+7 ngày' },
  { value: '15', label: '+15 ngày' },
  { value: '30', label: '+30 ngày (1 tháng)' },
  { value: '90', label: '+90 ngày (3 tháng)' },
  { value: '180', label: '+180 ngày (6 tháng)' },
  { value: '365', label: '+365 ngày (1 năm)' },
];

export const ExtendGraceModal: FC<ExtendGraceModalProps> = ({
  tenant,
  isOpen,
  planOptions,
  onClose,
  onSubmit,
}) => {
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('');
  const [days, setDays] = useState<string>('30');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const reasonInputId = useId();
  const titleId = useId();

  useEffect(() => {
    if (isOpen) {
      setSelectedPlanCode('');
      setDays('30');
      setReason('');
      setSubmitError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, tenant?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !tenant) return null;

  const trimmedReasonLength = reason.trim().length;
  const isReasonValid = trimmedReasonLength >= MIN_REASON_LENGTH;
  const isReasonTooShort = trimmedReasonLength > 0 && !isReasonValid;
  const remainingChars = Math.max(0, MIN_REASON_LENGTH - trimmedReasonLength);
  const canSubmit = isReasonValid && !isSubmitting;

  const allPlanOptions: SelectDropdownOption[] = [
    { value: '', label: 'Giữ nguyên gói hiện tại (chỉ gia hạn ân hạn)' },
    ...planOptions,
  ];

  const handleClose = () => {
    if (isSubmitting) return;
    setSelectedPlanCode('');
    setDays('30');
    setReason('');
    setSubmitError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const planCodeToSend = selectedPlanCode ? selectedPlanCode : undefined;
      const errorMessage = await onSubmit(tenant, Number(days), reason.trim(), planCodeToSend);
      if (errorMessage) {
        setSubmitError(errorMessage);
        return;
      }
      setSelectedPlanCode('');
      setDays('30');
      setReason('');
      setSubmitError(null);
      onClose();
    } catch (err: unknown) {
      const fallback = err instanceof Error ? err.message : 'Không thể cấp gói / gia hạn. Vui lòng thử lại.';
      setSubmitError(fallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="admin-modal-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
      }}
    >
      <div
        className="admin-modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 480,
          borderRadius: 14,
          border: '1px solid #E2E8F0',
          backgroundColor: '#FFFFFF',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #F1F5F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h2 id={titleId} style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
              Cấp gói / Gia hạn
            </h2>
            <div style={{ marginTop: 3, fontSize: 12.5, color: '#64748B' }}>
              {tenant.name} ({tenant.subdomain})
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94A3B8',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              padding: 4,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Loại gói cấp
              </label>
              <SelectDropdown
                ariaLabel="Chọn loại gói cấp"
                value={selectedPlanCode}
                options={allPlanOptions}
                onChange={(val) => {
                  setSelectedPlanCode(val);
                  if (submitError) setSubmitError(null);
                }}
                fullWidth
                portal
                triggerStyle={{ height: 40, borderRadius: 8 }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Thời gian <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <SelectDropdown
                ariaLabel="Chọn thời gian gia hạn"
                value={days}
                options={DURATION_OPTIONS}
                onChange={(val) => {
                  setDays(val);
                  if (submitError) setSubmitError(null);
                }}
                fullWidth
                portal
                triggerStyle={{ height: 40, borderRadius: 8 }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label htmlFor={reasonInputId} style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                  Lý do <span style={{ color: '#DC2626' }}>*</span>
                </label>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: isReasonValid ? '#0F766E' : isReasonTooShort ? '#DC2626' : '#64748B',
                  }}
                >
                  {isReasonValid
                    ? `${trimmedReasonLength} ký tự (hợp lệ)`
                    : `${trimmedReasonLength}/${MIN_REASON_LENGTH} ký tự tối thiểu`}
                </span>
              </div>
              <textarea
                id={reasonInputId}
                className={isReasonTooShort ? 'admin-modal-textarea-error' : undefined}
                minLength={MIN_REASON_LENGTH}
                maxLength={500}
                value={reason}
                disabled={isSubmitting}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="Nhập lý do cấp gói / gia hạn (ít nhất 10 ký tự)"
                required
                rows={3}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: isReasonTooShort ? '1px solid #DC2626' : '1px solid #CBD5E1',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  outline: 'none',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
              {isReasonTooShort && (
                <span style={{ fontSize: 12, color: '#DC2626', fontWeight: 500 }}>
                  Cần nhập thêm {remainingChars} ký tự nữa (tối thiểu {MIN_REASON_LENGTH} ký tự) để bật nút Lưu.
                </span>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: 12.5,
                  fontWeight: 500,
                }}
              >
                {submitError}
              </div>
            )}
          </div>

          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid #F1F5F9',
              backgroundColor: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span style={{ fontSize: 11.5, color: isReasonTooShort ? '#DC2626' : '#64748B' }}>
              {!isReasonValid ? `Nhập tối thiểu ${MIN_REASON_LENGTH} ký tự lý do để lưu.` : ''}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-btn-square"
                onClick={handleClose}
                disabled={isSubmitting}
                style={{ borderRadius: 8, padding: '8px 18px' }}
              >
                Hủy bỏ
              </button>
              <button
                disabled={!canSubmit}
                type="submit"
                className="admin-btn admin-btn-primary admin-btn-square"
                style={{
                  borderRadius: 8,
                  padding: '8px 20px',
                  backgroundColor: canSubmit ? '#0F766E' : '#E2E8F0',
                  borderColor: canSubmit ? '#0F766E' : '#E2E8F0',
                  color: canSubmit ? '#FFFFFF' : '#94A3B8',
                  cursor: canSubmit ? 'pointer' : 'not-allowed',
                }}
              >
                {isSubmitting ? 'Đang lưu...' : 'Lưu Gia Hạn'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
