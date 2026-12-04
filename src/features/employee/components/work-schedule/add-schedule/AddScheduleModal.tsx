/**
 * Modal Phân ca làm việc / Cập nhật ca làm việc (`AddScheduleModal`).
 * Điều phối 3 khu vực: Chọn ca mẫu, Lặp lại hàng tuần, Áp dụng cho nhân viên khác
 * và popup xác nhận phạm vi khi hủy ca (`ScheduleScopeConfirmModal`).
 */
import React from 'react';
import { isLeaveSchedule } from '../../../api/scheduleApi';
import { ScheduleScopeConfirmModal } from '../ScheduleScopeConfirmModal';
import { useAddScheduleForm, type AddScheduleModalProps } from './useAddScheduleForm';
import { ScheduleShiftSelector } from './ScheduleShiftSelector';
import { ScheduleRepeatSection } from './ScheduleRepeatSection';
import { ApplyToOthersSection } from './ApplyToOthersSection';

export type { AddScheduleModalProps };

export const AddScheduleModal: React.FC<AddScheduleModalProps> = (props) => {
  const { isOpen, onClose, employees, editingAssignment, onDelete } = props;
  const {
    isEditMode,
    showScopeModal,
    setShowScopeModal,
    scopeAction,
    setScopeAction,
    employeeId,
    setEmployeeId,
    currentEmp,
    currentEmpBranchId,
    activeShifts,
    isLoadingShifts,
    selectedShiftId,
    setSelectedShiftId,
    currentSelectedShift,
    isRepeating,
    selectedDays,
    endDate,
    setEndDate,
    recurringSeriesInfo,
    isLoadingRecurringSeries,
    activeDaysList,
    calculatedStartDate,
    displayDateFormatted,
    currentDayInfo,
    repeatSummaryText,
    applyToOthers,
    setApplyToOthers,
    otherEmployeeSearch,
    setOtherEmployeeSearch,
    selectedOtherEmpIds,
    candidateOtherEmployees,
    isSubmitting,
    submitError,
    setSubmitError,
    handleToggleDay,
    handleToggleSelectAllDays,
    handleToggleRepeating,
    handleToggleOtherEmp,
    handleRemoveOtherEmp,
    handleSubmit,
    handleConfirmScopedDelete,
  } = useAddScheduleForm(props);

  if (!isOpen) return null;

  return (
    <div className="emp-modal-overlay">
      <div className="emp-modal-card" style={{ padding: 0, overflow: 'hidden' }}>
        {/* Header Modal */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            background: '#FFFFFF',
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0F172A' }}>
                {isEditMode ? 'Cập nhật ca làm việc' : 'Phân ca làm việc'}
              </h3>
              {isEditMode && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    background: '#F0FDFA',
                    color: '#0F766E',
                    border: '1px solid #99F6E4',
                    padding: '2px 8px',
                    borderRadius: 9999,
                  }}
                >
                  Chỉnh sửa
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: 13,
                color: '#64748B',
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              {!isEditMode ? (
                <select
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setSubmitError(null);
                  }}
                  style={{
                    fontWeight: 600,
                    color: '#0F766E',
                    border: '1px solid #CBD5E1',
                    borderRadius: 4,
                    padding: '2px 6px',
                    fontSize: 13,
                    background: '#FFFFFF',
                    cursor: 'pointer',
                  }}
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              ) : (
                <span style={{ fontWeight: 600, color: '#334155' }}>{currentEmp?.fullName}</span>
              )}
              <span style={{ margin: '0 8px', color: '#CBD5E1' }}>|</span>
              <span>{currentDayInfo}</span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn"
            onClick={onClose}
            style={{ width: 28, height: 28, fontSize: 18 }}
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div
            className="emp-modal-body"
            style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}
          >
            <ScheduleShiftSelector
              activeShifts={activeShifts}
              selectedShiftId={selectedShiftId}
              currentSelectedShift={currentSelectedShift}
              isLoadingShifts={isLoadingShifts}
              onSelectShift={setSelectedShiftId}
            />

            <ScheduleRepeatSection
              isEditMode={isEditMode}
              isRepeating={isRepeating}
              isLoadingRecurringSeries={isLoadingRecurringSeries}
              recurringSeriesInfo={recurringSeriesInfo}
              activeDaysList={activeDaysList}
              selectedDays={selectedDays}
              repeatSummaryText={repeatSummaryText}
              calculatedStartDate={calculatedStartDate}
              endDate={endDate}
              onToggleRepeating={handleToggleRepeating}
              onToggleDay={handleToggleDay}
              onToggleSelectAllDays={handleToggleSelectAllDays}
              onChangeEndDate={(val) => {
                setEndDate(val);
                setSubmitError(null);
              }}
            />

            {!isEditMode && (
              <ApplyToOthersSection
                currentEmp={currentEmp}
                employees={employees}
                applyToOthers={applyToOthers}
                otherEmployeeSearch={otherEmployeeSearch}
                selectedOtherEmpIds={selectedOtherEmpIds}
                candidateOtherEmployees={candidateOtherEmployees}
                onToggleApplyToOthers={setApplyToOthers}
                onChangeSearch={setOtherEmployeeSearch}
                onToggleOtherEmp={handleToggleOtherEmp}
                onRemoveOtherEmp={handleRemoveOtherEmp}
              />
            )}

            {submitError && (
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  padding: '10px 14px',
                  borderRadius: 8,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginTop: 10,
                }}
              >
                <span>{submitError}</span>
                <button
                  type="button"
                  onClick={() => setSubmitError(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#991B1B',
                    cursor: 'pointer',
                    fontSize: 16,
                    padding: 0,
                    lineHeight: 1,
                  }}
                >
                  &times;
                </button>
              </div>
            )}
          </div>

          {/* Footer */}
          <div
            className="emp-modal-footer"
            style={{
              padding: '14px 24px',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: isEditMode && onDelete ? 'space-between' : 'flex-end',
              alignItems: 'center',
              gap: 10,
              background: '#F8FAFC',
            }}
          >
            {isEditMode && onDelete && (!editingAssignment || !isLeaveSchedule(editingAssignment)) && (
              <button
                type="button"
                className="emp-btn"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  height: 36,
                  fontSize: 13,
                  fontWeight: 600,
                  padding: '0 12px',
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
                onClick={() => {
                  if (editingAssignment) {
                    setScopeAction('delete');
                    setShowScopeModal(true);
                  }
                }}
              >
                Hủy ca này
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="emp-btn emp-btn-secondary"
                onClick={onClose}
                disabled={isSubmitting}
                style={{ minWidth: 80, height: 36, fontSize: 13 }}
              >
                Bỏ qua
              </button>
              <button
                type="submit"
                className="emp-btn emp-btn-primary"
                disabled={isSubmitting}
                style={{
                  minWidth: 80,
                  height: 36,
                  fontSize: 13,
                  opacity: isSubmitting ? 0.7 : 1,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting ? 'Đang lưu...' : isEditMode ? 'Cập nhật' : 'Lưu'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <ScheduleScopeConfirmModal
        isOpen={showScopeModal}
        onClose={() => setShowScopeModal(false)}
        actionType={scopeAction}
        employeeId={currentEmp?.id || editingAssignment?.employeeId}
        branchId={currentEmpBranchId || editingAssignment?.branchId}
        shiftId={editingAssignment?.shiftId}
        shiftName={editingAssignment?.shiftName}
        dayOfWeek={editingAssignment?.dayOfWeek}
        dateStr={displayDateFormatted}
        startDateStr={displayDateFormatted}
        selectedDays={
          isRepeating ? selectedDays : [selectedDays[0] || editingAssignment?.dayOfWeek || 'T2']
        }
        onConfirm={handleConfirmScopedDelete}
      />
    </div>
  );
};
