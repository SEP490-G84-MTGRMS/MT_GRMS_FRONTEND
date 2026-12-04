/**
 * Sub-modal sao chép toàn bộ chính sách chấm công từ chi nhánh đang chọn
 * sang một hoặc nhiều chi nhánh đích trong hệ thống.
 */
import React from 'react';
import { X, Copy, Check, AlertTriangle } from 'lucide-react';
import type { Branch } from '../../../types';
import { matchesAnyVietnameseSearch } from '../../../lib/vietnamTime';
import type { CopyFeedbackState } from './useAttendancePolicyForm';

interface CopyPolicySubModalProps {
  isOpen: boolean;
  branches: Branch[];
  sourceBranchId: string;
  sourceBranchName: string;
  targetBranchIds: string[];
  copySearch: string;
  isCopying: boolean;
  copyFeedback: CopyFeedbackState | null;
  onChangeCopySearch: (value: string) => void;
  onToggleTargetBranch: (branchId: string) => void;
  onToggleSelectAll: () => void;
  onClose: () => void;
  onConfirmCopy: () => void;
}

export const CopyPolicySubModal: React.FC<CopyPolicySubModalProps> = ({
  isOpen,
  branches,
  sourceBranchId,
  sourceBranchName,
  targetBranchIds,
  copySearch,
  isCopying,
  copyFeedback,
  onChangeCopySearch,
  onToggleTargetBranch,
  onToggleSelectAll,
  onClose,
  onConfirmCopy,
}) => {
  if (!isOpen) return null;

  const filteredOtherBranches = branches
    .filter((b) => b.id !== sourceBranchId)
    .filter((b) => matchesAnyVietnameseSearch([b.name], copySearch));

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
        padding: 20,
      }}
    >
      <div
        style={{
          width: 480,
          maxWidth: '90%',
          background: '#FFFFFF',
          borderRadius: 10,
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Copy size={16} color="#0F766E" />
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
              Sao chép cấu hình sang chi nhánh khác
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 20px', maxHeight: 330, overflowY: 'auto' }}>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: '#475569' }}>
            Sao chép toàn bộ thông số chấm công của <strong>"{sourceBranchName}"</strong> sang các chi nhánh được chọn:
          </p>

          {/* Ô tìm kiếm chi nhánh đích kèm character counter */}
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <input
              type="text"
              placeholder="Tìm nhanh chi nhánh đích..."
              value={copySearch}
              maxLength={50}
              onChange={(e) => onChangeCopySearch(e.target.value)}
              style={{
                width: '100%',
                height: 34,
                padding: '0 45px 0 10px',
                border: '1px solid #CBD5E1',
                borderRadius: 6,
                fontSize: 12.5,
                outline: 'none',
              }}
            />
            <span
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 10.5,
                color: copySearch.length >= 50 ? '#EF4444' : '#94A3B8',
                pointerEvents: 'none',
              }}
            >
              {copySearch.length}/50
            </span>
          </div>

          <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              type="button"
              onClick={onToggleSelectAll}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#0F766E',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Chọn / Bỏ chọn tất cả
            </button>
            <span style={{ fontSize: 12, color: '#64748B' }}>
              Đã chọn: <strong style={{ color: '#0F766E' }}>{targetBranchIds.length}</strong> chi nhánh
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredOtherBranches.map((b) => {
              const isChecked = targetBranchIds.includes(b.id);
              return (
                <label
                  key={b.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 12px',
                    borderRadius: 6,
                    background: isChecked ? '#F0FDFA' : '#F8FAFC',
                    border: `1px solid ${isChecked ? '#99F6E4' : '#E2E8F0'}`,
                    cursor: 'pointer',
                    fontSize: 13,
                    color: '#1E293B',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleTargetBranch(b.id)}
                    style={{ width: 16, height: 16, accentColor: '#0F766E', cursor: 'pointer' }}
                  />
                  <span style={{ fontWeight: 500 }}>{b.name}</span>
                </label>
              );
            })}
          </div>

          {copyFeedback && (
            <div
              style={{
                marginTop: 12,
                padding: '8px 12px',
                background: copyFeedback.type === 'error' ? '#FEF2F2' : '#DCFCE7',
                border: copyFeedback.type === 'error' ? '1px solid #FECACA' : 'none',
                color: copyFeedback.type === 'error' ? '#DC2626' : '#166534',
                borderRadius: 6,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {copyFeedback.type === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
              <span>{copyFeedback.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 10,
            background: '#F8FAFC',
          }}
        >
          <button
            type="button"
            className="emp-btn emp-btn-secondary"
            onClick={onClose}
            style={{ height: 32, fontSize: 12 }}
          >
            Hủy
          </button>
          <button
            type="button"
            className="emp-btn emp-btn-primary"
            onClick={onConfirmCopy}
            disabled={isCopying || targetBranchIds.length === 0}
            style={{
              height: 32,
              fontSize: 12,
              background: '#0F766E',
              borderColor: '#0F766E',
              opacity: isCopying || targetBranchIds.length === 0 ? 0.6 : 1,
              cursor: isCopying || targetBranchIds.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {isCopying ? 'Đang sao chép...' : `Sao chép (${targetBranchIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
