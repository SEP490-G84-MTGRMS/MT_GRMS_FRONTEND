/**
 * Modal Thêm mới / Chỉnh sửa cấu hình ca làm việc mẫu.
 * Dùng chung cho cả `ShiftConfigPage` và `WorkSchedulePage`.
 */
import React from 'react';
import { Info, X, AlertCircle } from 'lucide-react';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import type { Branch } from '../../../types';
import { BranchMultiSelectDropdown } from '../shared/BranchMultiSelectDropdown';
import { useShiftConfigForm } from './useShiftConfigForm';
import '../../../employee.css';

export interface ShiftConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string;
  branchName?: string;
  branches?: Branch[];
  shiftToEdit?: ShiftConfigDto | null;
  existingShifts?: ShiftConfigDto[];
  onSaved?: (savedShift?: ShiftConfigDto) => void;
}

export const ShiftConfigModal: React.FC<ShiftConfigModalProps> = ({
  isOpen,
  onClose,
  branchId,
  branches: passedBranches,
  shiftToEdit,
  existingShifts = [],
  onSaved,
}) => {
  const {
    allBranches,
    shiftCode,
    setShiftCode,
    shiftName,
    setShiftName,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    description,
    setDescription,
    selectedBranchIds,
    durationInfo,
    touched,
    hasSubmitted,
    markTouched,
    errors,
    submitting,
    errorMessage,
    handleToggleBranch,
    handleRemoveBranch,
    handleSelectAllBranches,
    handleClearAllBranches,
    handleSubmit,
  } = useShiftConfigForm({
    isOpen,
    onClose,
    branchId,
    branches: passedBranches,
    shiftToEdit,
    existingShifts,
    onSaved,
  });

  if (!isOpen) return null;

  const showShiftNameError = Boolean((touched.shiftName || hasSubmitted) && errors.shiftName);
  const showShiftCodeError = Boolean((touched.shiftCode || hasSubmitted) && errors.shiftCode);
  const showTimeError = Boolean((touched.startTime || touched.endTime || hasSubmitted) && errors.time);
  const showBranchError = Boolean((touched.branches || hasSubmitted) && errors.branches);
  const showDescriptionError = Boolean((touched.description || hasSubmitted) && errors.description);

  return (
    <div className="emp-modal-overlay" style={{ zIndex: 1200 }}>
      <div
        className="emp-modal-card"
        style={{
          borderRadius: 16,
          boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.25)',
          overflow: 'visible',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 24px 14px',
            borderBottom: '1px solid #F1F5F9',
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#1E293B' }}>
            {shiftToEdit ? 'Chỉnh sửa ca làm việc' : 'Thêm ca làm việc'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#64748B',
              fontSize: 18,
              padding: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          noValidate
          style={{
            overflow: 'visible',
            display: 'flex',
            flexDirection: 'column',
            flex: '1 1 auto',
            minHeight: 0,
            justifyContent: 'space-between',
          }}
        >
          <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18, overflow: 'visible' }}>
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
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Hàng 1: Tên ca làm việc */}
            <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ paddingTop: 8 }}>
                <label style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                  Tên ca làm việc <span style={{ color: '#EF4444' }}>*</span>
                </label>
              </div>
              <div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="VD: Ca Sáng, Ca Chiều, Ca Tối..."
                    value={shiftName}
                    maxLength={100}
                    onChange={(e) => {
                      setShiftName(e.target.value);
                      if (!touched.shiftName) markTouched('shiftName');
                    }}
                    onBlur={() => markTouched('shiftName')}
                    style={{
                      width: '100%',
                      height: 40,
                      padding: '0 55px 0 12px',
                      borderRadius: 8,
                      border: `1px solid ${showShiftNameError ? '#EF4444' : '#CBD5E1'}`,
                      boxShadow: showShiftNameError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                      fontSize: 14,
                      color: '#1E293B',
                      outline: 'none',
                    }}
                    autoFocus
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 11,
                      color: shiftName.length >= 100 ? '#EF4444' : '#94A3B8',
                      pointerEvents: 'none',
                    }}
                  >
                    {shiftName.length}/100
                  </span>
                </div>
                {showShiftNameError && (
                  <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>•</span>
                    <span>{errors.shiftName}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 2: Mã ca */}
            <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ paddingTop: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>Mã ca</span>
                <span style={{ fontSize: 12, color: '#94A3B8', marginLeft: 4 }}>(tùy chọn)</span>
              </div>
              <div>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="VD: CA_SANG, CA_TOI... (để trống tự sinh CA001)"
                    value={shiftCode}
                    maxLength={30}
                    onChange={(e) => {
                      setShiftCode(e.target.value.toUpperCase());
                      if (!touched.shiftCode) markTouched('shiftCode');
                    }}
                    onBlur={() => markTouched('shiftCode')}
                    style={{
                      width: '100%',
                      height: 40,
                      padding: '0 50px 0 12px',
                      borderRadius: 8,
                      border: `1px solid ${showShiftCodeError ? '#EF4444' : '#CBD5E1'}`,
                      boxShadow: showShiftCodeError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                      fontSize: 14,
                      color: '#1E293B',
                      outline: 'none',
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 11,
                      color: shiftCode.length >= 30 ? '#EF4444' : '#94A3B8',
                      pointerEvents: 'none',
                    }}
                  >
                    {shiftCode.length}/30
                  </span>
                </div>
                {showShiftCodeError && (
                  <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>•</span>
                    <span>{errors.shiftCode}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 3: Giờ làm việc */}
            <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, paddingTop: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                  Giờ làm việc <span style={{ color: '#EF4444' }}>*</span>
                </span>
                <span
                  title="Khung giờ nhân viên thực hiện ca làm việc (tối thiểu 0.5h, tối đa 24h)"
                  style={{ cursor: 'pointer', display: 'flex' }}
                >
                  <Info size={15} color="#94A3B8" />
                </span>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ position: 'relative', width: 205 }}>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        if (!touched.startTime) markTouched('startTime');
                      }}
                      onBlur={() => markTouched('startTime')}
                      style={{
                        width: '100%',
                        height: 38,
                        padding: '0 6px 0 10px',
                        borderRadius: 8,
                        border: `1px solid ${showTimeError ? '#EF4444' : '#CBD5E1'}`,
                        boxShadow: showTimeError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                        fontSize: 14,
                        fontWeight: 500,
                        color: '#1E293B',
                        background: '#FFFFFF',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <span style={{ fontSize: 13, color: '#475569', fontWeight: 500 }}>Đến</span>

                  <div style={{ position: 'relative', width: 205 }}>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        if (!touched.endTime) markTouched('endTime');
                      }}
                      onBlur={() => markTouched('endTime')}
                      style={{
                        width: '100%',
                        height: 38,
                        padding: '0 6px 0 10px',
                        borderRadius: 8,
                        border: `1px solid ${showTimeError ? '#EF4444' : '#CBD5E1'}`,
                        boxShadow: showTimeError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                        fontSize: 14,
                        fontWeight: 500,
                        color: '#1E293B',
                        background: '#FFFFFF',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: durationInfo.hours < 0.5 || durationInfo.hours > 24 ? '#EF4444' : '#0F766E',
                      marginLeft: 6,
                    }}
                  >
                    {durationInfo.text}
                  </span>
                </div>
                {showTimeError && (
                  <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>•</span>
                    <span>{errors.time}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Hàng 4: Phạm vi áp dụng */}
            <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'flex-start', gap: 12 }}>
              <label style={{ fontSize: 14, fontWeight: 600, color: '#334155', paddingTop: 6 }}>
                Phạm vi áp dụng <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <BranchMultiSelectDropdown
                branches={allBranches}
                selectedBranchIds={selectedBranchIds}
                onToggleBranch={handleToggleBranch}
                onRemoveBranch={handleRemoveBranch}
                onSelectAll={handleSelectAllBranches}
                onClearAll={handleClearAllBranches}
                onInteract={() => {
                  if (!touched.branches) markTouched('branches');
                }}
                error={errors.branches}
                showError={showBranchError}
              />
            </div>

            {/* Hàng 5: Mô tả ca */}
            <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ paddingTop: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>Mô tả ca</span>
                <span style={{ fontSize: 12, color: '#94A3B8', marginLeft: 4 }}>(tùy chọn)</span>
              </div>
              <div>
                <div style={{ position: 'relative' }}>
                  <textarea
                    placeholder="Mô tả công việc hoặc ghi chú cho ca làm việc này..."
                    value={description}
                    maxLength={255}
                    rows={2}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (!touched.description) markTouched('description');
                    }}
                    onBlur={() => markTouched('description')}
                    style={{
                      width: '100%',
                      padding: '8px 50px 8px 12px',
                      borderRadius: 8,
                      border: `1px solid ${showDescriptionError ? '#EF4444' : '#CBD5E1'}`,
                      boxShadow: showDescriptionError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                      fontSize: 13,
                      color: '#1E293B',
                      outline: 'none',
                      resize: 'vertical',
                      minHeight: 58,
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: 10,
                      bottom: 8,
                      fontSize: 11,
                      color: description.length >= 255 ? '#EF4444' : '#94A3B8',
                      pointerEvents: 'none',
                    }}
                  >
                    {description.length}/255
                  </span>
                </div>
                {showDescriptionError && (
                  <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>•</span>
                    <span>{errors.description}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              padding: '14px 24px',
              borderTop: '1px solid #F1F5F9',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              background: '#F8FAFC',
              borderRadius: '0 0 16px 16px',
            }}
          >
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={submitting}
              style={{ padding: '0 18px', height: 38 }}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="emp-btn emp-btn-primary"
              disabled={submitting}
              style={{
                padding: '0 24px',
                height: 38,
                background: 'var(--blue-primary, #0F766E)',
                borderColor: 'var(--blue-primary, #0F766E)',
                fontWeight: 600,
              }}
            >
              {submitting ? 'Đang lưu...' : shiftToEdit ? 'Lưu thay đổi' : 'Thêm ca'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
