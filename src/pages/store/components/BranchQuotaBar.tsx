// src/pages/store/components/BranchQuotaBar.tsx
import type { FC } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import type { BranchQuotaResponse } from '../api/branchManagementApi';

interface BranchQuotaBarProps {
  quota: BranchQuotaResponse | null;
  isLoading: boolean;
  onOpenCreateModal: () => void;
  onOpenUpgradeModal: () => void;
  onGoToSubscriptions: () => void;
  onBuyBranchAddon?: () => void;
}

export const BranchQuotaBar: FC<BranchQuotaBarProps> = ({
  quota,
  isLoading,
  onOpenCreateModal,
  onOpenUpgradeModal,
  onGoToSubscriptions,
  onBuyBranchAddon,
}) => {
  if (isLoading || !quota) {
    return (
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: 12,
          padding: '16px 20px',
          border: '1px solid #EDF2F9',
          marginBottom: 14,
          opacity: 0.6,
        }}
      >
        <div style={{ width: 200, height: 20, background: '#E2E8F0', borderRadius: 4, marginBottom: 12 }} />
        <div style={{ width: '100%', height: 8, background: '#F1F5F9', borderRadius: 4 }} />
      </div>
    );
  }

  const { usedBranches, maxBranches, canAddMore, currentPlanCode, currentPlanName } = quota;
  const normalizedCode = (currentPlanCode || '').trim().toUpperCase();
  let isProPlan = false;
  if (normalizedCode === 'PRO') {
    isProPlan = true;
  } else if (!normalizedCode && (currentPlanName || '').toLowerCase().includes('pro')) {
    isProPlan = true;
  }
  const percentage = maxBranches > 0 ? Math.min(100, Math.round((usedBranches / maxBranches) * 100)) : 0;
  const isNearLimit = percentage >= 80;
  const quotaAccent = canAddMore ? '#0F766E' : '#B45309';

  const handleAddClick = () => {
    if (canAddMore) {
      onOpenCreateModal();
    } else if (isProPlan && onBuyBranchAddon) {
      onBuyBranchAddon();
    } else {
      onOpenUpgradeModal();
    }
  };

  return (
    <div
      style={{
        background: '#FFFFFF',
        borderRadius: 12,
        padding: '16px 20px',
        border: '1px solid #E2E8F0',
        boxShadow: 'none',
        marginBottom: 14,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A' }}>
            Hạn mức chi nhánh
          </div>
          <div style={{ fontSize: 13, color: '#64748B', marginTop: 2 }}>
            {canAddMore ? (
              <span>
                Đang dùng <strong>{usedBranches}/{maxBranches}</strong> chi nhánh (còn{' '}
                <strong style={{ color: quotaAccent }}>{maxBranches - usedBranches}</strong>)
              </span>
            ) : (
              <span style={{ color: '#92400E', fontWeight: 600 }}>
                {usedBranches > maxBranches
                  ? `Vượt hạn mức: ${usedBranches}/${maxBranches} chi nhánh`
                  : `Đã dùng tối đa ${usedBranches}/${maxBranches} chi nhánh`}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!canAddMore &&
            (isProPlan ? (
              <button
                type="button"
                onClick={onBuyBranchAddon ?? onGoToSubscriptions}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 18px',
                  borderRadius: 8,
                  border: '1px solid #0F766E',
                  background: '#FFFFFF',
                  color: '#0F766E',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span>Mua thêm chi nhánh</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToSubscriptions}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 18px',
                  borderRadius: 8,
                  border: '1px solid #0F766E',
                  background: '#FFFFFF',
                  color: '#0F766E',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Sparkles size={16} />
                <span>Nâng cấp gói</span>
              </button>
            ))}

          <button
            type="button"
            onClick={handleAddClick}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 20px',
              borderRadius: 8,
              background: '#0F766E',
              color: '#FFFFFF',
              border: 'none',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: 'none',
            }}
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>Thêm chi nhánh mới</span>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div
        style={{
          width: '100%',
          height: 8,
          borderRadius: 4,
          background: '#F1F5F9',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div
          style={{
            width: `${percentage}%`,
            height: '100%',
            borderRadius: 4,
            background: isNearLimit ? '#D97706' : '#0F766E',
          }}
        />
      </div>
    </div>
  );
};

