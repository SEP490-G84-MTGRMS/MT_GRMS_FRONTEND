import { useState } from 'react';
import type { FC, FormEvent } from 'react';
import type { Tenant } from '../../types/admin.types';
import { SelectDropdown, type SelectDropdownOption } from '../../../../components/common/SelectDropdown';

interface ExtendGraceModalProps {
  tenant: Tenant | null;
  isOpen: boolean;
  planOptions: SelectDropdownOption[];
  onClose: () => void;
  onSubmit: (tenant: Tenant, days: number, reason: string, planCode?: string) => void;
}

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

  if (!isOpen || !tenant) return null;

  const isReasonValid = reason.trim().length >= 10;

  const allPlanOptions: SelectDropdownOption[] = [
    { value: '', label: 'Giữ nguyên gói hiện tại (chỉ gia hạn ân hạn)' },
    ...planOptions,
  ];

  const handleClose = () => {
    setSelectedPlanCode('');
    setDays('30');
    setReason('');
    onClose();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isReasonValid) return;

    const planCodeToSend = selectedPlanCode ? selectedPlanCode : undefined;
    onSubmit(tenant, Number(days), reason.trim(), planCodeToSend);
    handleClose();
  };

  return (
    <div className="admin-modal-backdrop" onClick={handleClose} role="dialog" aria-modal="true">
      <div
        className="admin-modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 480, borderRadius: 14, overflow: 'visible' }}
      >
        <form onSubmit={handleSubmit}>
          <div className="admin-modal-body" style={{ padding: '20px 22px', gap: 14 }}>
            <div style={{ fontSize: 13.5, color: '#334155' }}>
              Khách hàng: <b>{tenant.name}</b> ({tenant.subdomain})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Loại gói cấp
              </label>
              <SelectDropdown
                ariaLabel="Chọn loại gói cấp"
                value={selectedPlanCode}
                options={allPlanOptions}
                onChange={setSelectedPlanCode}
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
                onChange={setDays}
                fullWidth
                portal
                triggerStyle={{ height: 40, borderRadius: 8 }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Lý do <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <textarea
                minLength={10}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do cấp gói / gia hạn (ít nhất 10 ký tự)"
                required
                rows={3}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
            </div>
          </div>

          <div
            className="admin-modal-footer"
            style={{
              padding: '14px 22px',
              borderTop: '1px solid #F1F5F9',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button
              type="button"
              className="admin-btn admin-btn-secondary admin-btn-square"
              onClick={handleClose}
              style={{ borderRadius: 8, padding: '8px 18px' }}
            >
              Hủy bỏ
            </button>
            <button
              disabled={!isReasonValid}
              type="submit"
              className="admin-btn admin-btn-primary admin-btn-square"
              style={{
                borderRadius: 8,
                padding: '8px 20px',
                backgroundColor: isReasonValid ? '#0F766E' : '#E2E8F0',
                borderColor: isReasonValid ? '#0F766E' : '#E2E8F0',
                color: isReasonValid ? '#FFFFFF' : '#94A3B8',
              }}
            >
              Lưu Gia Hạn
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
