/**
 * Modal Thiết lập chính sách chấm công theo từng chi nhánh (Số giờ ngày công chuẩn,
 * bậc quy đổi giờ làm -> ngày công, ngưỡng dung sai đi muộn/về sớm và sao chép đa chi nhánh).
 * Dùng chung cho `ShiftConfigPage` và `CreatePayslipModal`.
 */
import React from 'react';
import { X, Settings, Building2, Copy, RotateCw, AlertTriangle } from 'lucide-react';
import type { Branch } from '../../../types';
import type {
  AttendanceConfig,
  AttendanceConfigsByBranch,
  WorkHourConversionRule,
} from './attendancePolicyRules';
import { useAttendancePolicyForm } from './useAttendancePolicyForm';
import { WorkdayConversionSection } from './WorkdayConversionSection';
import { LateEarlyThresholdSection } from './LateEarlyThresholdSection';
import { CopyPolicySubModal } from './CopyPolicySubModal';

export type { WorkHourConversionRule, AttendanceConfig, AttendanceConfigsByBranch };

export interface AttendanceConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  branches: Branch[];
  initialBranchId?: string;
  onSaveSuccess?: (branchId: string, savedConfig: AttendanceConfig) => void;
}

export const AttendanceConfigModal: React.FC<AttendanceConfigModalProps> = ({
  isOpen,
  onClose,
  branches,
  initialBranchId,
  onSaveSuccess,
}) => {
  const {
    selectedBranchId,
    currentBranchName,
    currentConfig,
    setCurrentConfig,
    rules,
    isLoading,
    isSubmitting,
    isCopying,
    errorMessage,
    touched,
    hasSubmitted,
    markTouched,
    errors,
    showCopyModal,
    setShowCopyModal,
    targetBranchIds,
    copySearch,
    setCopySearch,
    copyFeedback,
    handleSwitchBranch,
    handleToggleConvertHoursToDays,
    handleAddRule,
    handleRemoveRule,
    handleUpdateRule,
    handleOpenCopyModal,
    handleToggleTargetBranch,
    handleToggleSelectAllCopyTargets,
    handleConfirmCopy,
    handleSubmit,
  } = useAttendancePolicyForm({
    isOpen,
    onClose,
    branches,
    initialBranchId,
    onSaveSuccess,
  });

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1050,
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !showCopyModal) onClose();
      }}
    >
      <div
        style={{
          width: 840,
          maxWidth: '95vw',
          maxHeight: '92vh',
          backgroundColor: '#FFFFFF',
          borderRadius: 12,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out',
          position: 'relative',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: '#E6FFFA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0F766E',
              }}
            >
              <Settings size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
                Thiết lập chấm công theo chi nhánh
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748B' }}>
                Cấu hình số giờ tính công, quy tắc quy đổi và dung sai đi muộn / làm thêm cho từng chi nhánh
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              padding: 6,
              borderRadius: 6,
              cursor: 'pointer',
              color: '#64748B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Thanh chọn chi nhánh cấu hình & nút Sao chép */}
        <div
          style={{
            background: '#F8FAFC',
            padding: '12px 24px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Building2 size={18} color="#0F766E" />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#1E293B' }}>
              Chi nhánh cấu hình:
            </span>
            <select
              value={selectedBranchId}
              onChange={(e) => handleSwitchBranch(e.target.value)}
              className="emp-form-select"
              style={{
                height: 34,
                padding: '0 12px',
                minWidth: 240,
                fontSize: 13,
                fontWeight: 600,
                color: '#0F766E',
                borderColor: '#CBD5E1',
                background: '#FFFFFF',
              }}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {branches.length > 1 && (
            <button
              type="button"
              onClick={handleOpenCopyModal}
              disabled={isLoading || isSubmitting}
              className="emp-btn emp-btn-secondary"
              style={{
                height: 32,
                fontSize: 12,
                padding: '0 12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 500,
                opacity: isLoading || isSubmitting ? 0.6 : 1,
                cursor: isLoading || isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              <Copy size={14} />
              <span>Sao chép sang chi nhánh khác</span>
            </button>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div
            style={{
              padding: '20px 28px',
              overflowY: 'auto',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: 22,
            }}
          >
            {errorMessage && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 14px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: 8,
                  color: '#DC2626',
                  fontSize: 13,
                }}
              >
                <AlertTriangle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {isLoading ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: '#64748B' }}>
                <RotateCw size={28} className="spin-icon" style={{ margin: '0 auto 10px', opacity: 0.6 }} />
                <div>Đang tải cấu hình chấm công chi nhánh...</div>
              </div>
            ) : (
              <>
                <WorkdayConversionSection
                  standardDayHours={currentConfig.standardDayHours}
                  isConvertHoursToDays={currentConfig.isConvertHoursToDays}
                  rules={rules}
                  standardDayHoursError={errors.standardDayHours}
                  rulesError={errors.rules}
                  showStandardDayHoursError={Boolean(
                    (touched.standardDayHours || hasSubmitted) && errors.standardDayHours
                  )}
                  showRulesError={Boolean(touched.rules || hasSubmitted)}
                  onChangeStandardDayHours={(val) => {
                    setCurrentConfig((prev) => ({ ...prev, standardDayHours: val }));
                    if (!touched.standardDayHours) markTouched('standardDayHours');
                  }}
                  onBlurStandardDayHours={() => markTouched('standardDayHours')}
                  onToggleConvertHoursToDays={handleToggleConvertHoursToDays}
                  onAddRule={handleAddRule}
                  onRemoveRule={handleRemoveRule}
                  onUpdateRule={handleUpdateRule}
                />

                <LateEarlyThresholdSection
                  enableLateThreshold={currentConfig.enableLateThreshold}
                  lateThresholdMinutes={currentConfig.lateThresholdMinutes}
                  enableEarlyLeaveThreshold={currentConfig.enableEarlyLeaveThreshold}
                  earlyLeaveThresholdMinutes={currentConfig.earlyLeaveThresholdMinutes}
                  lateThresholdError={errors.lateThreshold}
                  earlyLeaveThresholdError={errors.earlyLeaveThreshold}
                  showLateThresholdError={Boolean(
                    (touched.lateThreshold || hasSubmitted) && errors.lateThreshold
                  )}
                  showEarlyLeaveThresholdError={Boolean(
                    (touched.earlyLeaveThreshold || hasSubmitted) && errors.earlyLeaveThreshold
                  )}
                  onToggleLateThreshold={(enabled) => {
                    setCurrentConfig((prev) => ({ ...prev, enableLateThreshold: enabled }));
                    if (!touched.lateThreshold) markTouched('lateThreshold');
                  }}
                  onChangeLateMinutes={(val) => {
                    setCurrentConfig((prev) => ({ ...prev, lateThresholdMinutes: val }));
                    if (!touched.lateThreshold) markTouched('lateThreshold');
                  }}
                  onBlurLateMinutes={() => markTouched('lateThreshold')}
                  onToggleEarlyLeaveThreshold={(enabled) => {
                    setCurrentConfig((prev) => ({ ...prev, enableEarlyLeaveThreshold: enabled }));
                    if (!touched.earlyLeaveThreshold) markTouched('earlyLeaveThreshold');
                  }}
                  onChangeEarlyLeaveMinutes={(val) => {
                    setCurrentConfig((prev) => ({ ...prev, earlyLeaveThresholdMinutes: val }));
                    if (!touched.earlyLeaveThreshold) markTouched('earlyLeaveThreshold');
                  }}
                  onBlurEarlyLeaveMinutes={() => markTouched('earlyLeaveThreshold')}
                />
              </>
            )}
          </div>

          {/* Footer */}
          <div
            style={{
              padding: '14px 24px',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#F8FAFC',
            }}
          >
            <div style={{ fontSize: 12.5, color: '#64748B' }}>
              Cấu hình đang thao tác trên: <strong style={{ color: '#0F766E' }}>{currentBranchName}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="emp-btn emp-btn-secondary"
                style={{ minWidth: 90 }}
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isLoading || isSubmitting}
                className="emp-btn emp-btn-primary"
                style={{
                  minWidth: 120,
                  background: 'var(--blue-primary, #0F766E)',
                  borderColor: 'var(--blue-primary, #0F766E)',
                  opacity: isLoading || isSubmitting ? 0.7 : 1,
                  cursor: isLoading || isSubmitting ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                }}
              >
                {isSubmitting ? 'Đang lưu...' : 'Lưu cài đặt'}
              </button>
            </div>
          </div>
        </form>

        {/* Sub-modal Sao chép sang chi nhánh khác */}
        <CopyPolicySubModal
          isOpen={showCopyModal}
          branches={branches}
          sourceBranchId={selectedBranchId}
          sourceBranchName={currentBranchName}
          targetBranchIds={targetBranchIds}
          copySearch={copySearch}
          isCopying={isCopying}
          copyFeedback={copyFeedback}
          onChangeCopySearch={setCopySearch}
          onToggleTargetBranch={handleToggleTargetBranch}
          onToggleSelectAll={handleToggleSelectAllCopyTargets}
          onClose={() => setShowCopyModal(false)}
          onConfirmCopy={handleConfirmCopy}
        />
      </div>
    </div>
  );
};
