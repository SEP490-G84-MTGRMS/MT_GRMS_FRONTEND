import React from 'react';
import { Check } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '../../../components/common';
import type { Branch } from '../types';

export interface TransferCreateSummaryPanelProps {
  branches: Branch[];
  fromBranchId: string;
  toBranchId: string;
  totalQty: number;
  note: string;
  isSaving: boolean;
  onChangeFromBranch: (branchId: string) => void;
  onChangeToBranch: (branchId: string) => void;
  onChangeNote: (note: string) => void;
  onSubmit: () => void;
}

/**
 * Right-hand transfer metadata and submission sidebar on CreateTransferPage
 * using shared SelectDropdown controls for source and destination branches.
 */
export const TransferCreateSummaryPanel: React.FC<TransferCreateSummaryPanelProps> = ({
  branches,
  fromBranchId,
  toBranchId,
  totalQty,
  note,
  isSaving,
  onChangeFromBranch,
  onChangeToBranch,
  onChangeNote,
  onSubmit,
}) => {
  const fromBranchOptions: SelectDropdownOption[] = branches.map((b) => ({
    value: b.id,
    label: b.name,
  }));

  const toBranchOptions: SelectDropdownOption[] = branches
    .filter((b) => b.id !== fromBranchId)
    .map((b) => ({
      value: b.id,
      label: b.name,
    }));

  return (
    <div
      className="trf-card"
      style={{
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div className="filter-group-card" style={{ borderTop: 'none', paddingTop: 0 }}>
        <label className="filter-group-title" style={{ display: 'block', marginBottom: 6 }}>
          Kho chuyển đi:
        </label>
        <SelectDropdown
          ariaLabel="Kho chuyển đi"
          value={fromBranchId}
          options={fromBranchOptions}
          onChange={onChangeFromBranch}
          fullWidth
          disabled={branches.length === 0}
        />
      </div>

      <div className="filter-group-card" style={{ paddingTop: 10 }}>
        <label className="filter-group-title" style={{ display: 'block', marginBottom: 6 }}>
          Mã chuyển hàng:
        </label>
        <input
          type="text"
          className="filter-input"
          placeholder="Mã phiếu tự động"
          value="Tự động cấp khi lưu"
          readOnly
          style={{ backgroundColor: '#f8fafc' }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: '#64748b' }}>Trạng thái:</span>
        <span style={{ fontWeight: 700, color: '#0F766E', fontSize: 13 }}>Chờ xuất kho</span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: '#64748b' }}>Tổng số lượng:</span>
        <span style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{totalQty}</span>
      </div>

      <div className="filter-group-card" style={{ paddingTop: 10 }}>
        <label className="filter-group-title" style={{ display: 'block', marginBottom: 6 }}>
          Chuyển tới *:
        </label>
        <SelectDropdown
          ariaLabel="Chuyển tới"
          value={toBranchId}
          options={toBranchOptions}
          onChange={onChangeToBranch}
          fullWidth
          disabled={toBranchOptions.length === 0}
        />
      </div>

      <div className="filter-group-card" style={{ paddingTop: 10 }}>
        <label className="filter-group-title" style={{ display: 'block', marginBottom: 6 }}>
          Ghi chú:
        </label>
        <textarea
          className="filter-input"
          maxLength={500}
          style={{ width: '100%', minHeight: 80, borderRadius: 6, resize: 'vertical', boxSizing: 'border-box' }}
          placeholder="Nhập ghi chú luân chuyển kho, lý do điều chuyển..."
          value={note}
          onChange={(e) => onChangeNote(e.target.value)}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginTop: 6 }}>
        <button
          type="button"
          className="trf-btn trf-btn--primary"
          disabled={isSaving}
          onClick={onSubmit}
        >
          <Check size={15} /> Gửi phiếu điều chuyển
        </button>
      </div>
    </div>
  );
};
