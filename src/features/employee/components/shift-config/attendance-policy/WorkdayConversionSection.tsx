/**
 * Section 1 của `AttendanceConfigModal`: Thiết lập số giờ của 1 ngày công chuẩn
 * và danh sách các mức bậc thang quy đổi giờ làm thực tế sang số ngày công.
 */
import React from 'react';
import { Info, Plus, Trash2 } from 'lucide-react';
import type { WorkHourConversionRule } from '../../../api/attendancePolicyApi';
import { getRuleItemErrors } from './attendancePolicyValidators';

interface WorkdayConversionSectionProps {
  standardDayHours: number;
  isConvertHoursToDays: boolean;
  rules: WorkHourConversionRule[];
  standardDayHoursError: string | null;
  rulesError: string | null;
  showStandardDayHoursError: boolean;
  showRulesError: boolean;
  onChangeStandardDayHours: (value: number) => void;
  onBlurStandardDayHours: () => void;
  onToggleConvertHoursToDays: (checked: boolean) => void;
  onAddRule: () => void;
  onRemoveRule: (id: string) => void;
  onUpdateRule: (id: string, updates: Partial<WorkHourConversionRule>) => void;
}

export const WorkdayConversionSection: React.FC<WorkdayConversionSectionProps> = ({
  standardDayHours,
  isConvertHoursToDays,
  rules,
  standardDayHoursError,
  rulesError,
  showStandardDayHoursError,
  showRulesError,
  onChangeStandardDayHours,
  onBlurStandardDayHours,
  onToggleConvertHoursToDays,
  onAddRule,
  onRemoveRule,
  onUpdateRule,
}) => {
  return (
    <div style={{ borderBottom: '1px solid #F1F5F9', paddingBottom: 22 }}>
      <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
        Thiết lập số giờ tính công
      </div>

      {/* Dòng 1: Số giờ của 1 ngày công chuẩn */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
            color: '#334155',
          }}
        >
          <span>Số giờ của 1 ngày công chuẩn là</span>
          <input
            type="number"
            min={0.5}
            max={24}
            step={0.5}
            value={standardDayHours}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              onChangeStandardDayHours(isNaN(val) ? ('' as any) : val);
            }}
            onBlur={onBlurStandardDayHours}
            style={{
              width: 70,
              height: 34,
              textAlign: 'center',
              border: `1px solid ${showStandardDayHoursError ? '#EF4444' : '#CBD5E1'}`,
              boxShadow: showStandardDayHoursError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
              borderRadius: 6,
              fontSize: 13.5,
              fontWeight: 600,
              color: '#0F172A',
              outline: 'none',
              background: '#FFFFFF',
            }}
          />
          <span>giờ</span>
          <span
            title="Số giờ làm việc tiêu chuẩn tương ứng với 1 ngày công hoàn chỉnh (thường là 8 giờ)."
            style={{
              cursor: 'help',
              display: 'inline-flex',
              alignItems: 'center',
              color: '#94A3B8',
            }}
          >
            <Info size={15} />
          </span>
        </div>
        {showStandardDayHoursError && (
          <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>•</span>
            <span>{standardDayHoursError}</span>
          </div>
        )}
      </div>

      {/* Dòng 2: Checkbox Quy đổi số giờ làm thành số ngày công */}
      <div style={{ marginBottom: 14 }}>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13.5,
            fontWeight: 600,
            color: '#1E293B',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={isConvertHoursToDays}
            onChange={(e) => onToggleConvertHoursToDays(e.target.checked)}
            style={{
              width: 16,
              height: 16,
              accentColor: 'var(--blue-primary, #0F766E)',
              cursor: 'pointer',
            }}
          />
          <span>Quy đổi số giờ làm thành số ngày công</span>
          <span
            title="Tự động quy đổi số giờ thực tế làm việc thành nửa công hoặc 1 công theo các mốc quy định."
            style={{
              cursor: 'help',
              display: 'inline-flex',
              alignItems: 'center',
              color: '#94A3B8',
            }}
          >
            <Info size={15} />
          </span>
        </label>
      </div>

      {/* Danh sách các mức quy đổi khi bật checkbox */}
      {isConvertHoursToDays && (
        <div style={{ paddingLeft: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {rules.map((rule, index) => {
            const ruleErrors = getRuleItemErrors(rule);

            return (
              <div
                key={rule.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  color: '#334155',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontWeight: 600, color: '#0F766E', minWidth: 48 }}>
                  Mức {index + 1}:
                </span>
                <span>Từ</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={rule.fromHours}
                  disabled={index >= 1}
                  aria-label={`Mức ${index + 1} từ giờ`}
                  onChange={(e) =>
                    onUpdateRule(rule.id, { fromHours: Number(e.target.value) || 0 })
                  }
                  style={{
                    width: 55,
                    height: 32,
                    textAlign: 'center',
                    border: `1px solid ${showRulesError && ruleErrors.isFromInvalid ? '#EF4444' : '#CBD5E1'}`,
                    boxShadow: showRulesError && ruleErrors.isFromInvalid ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                    borderRadius: 6,
                    fontSize: 13,
                    outline: 'none',
                    backgroundColor: index >= 1 ? '#F1F5F9' : '#FFFFFF',
                    color: index >= 1 ? '#64748B' : '#0F172A',
                    cursor: index >= 1 ? 'not-allowed' : 'text',
                  }}
                />
                <span>giờ</span>

                {rule.fromMinutes !== undefined && (
                  <>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={rule.fromMinutes}
                      disabled={index >= 1}
                      aria-label={`Mức ${index + 1} từ phút`}
                      onChange={(e) =>
                        onUpdateRule(rule.id, {
                          fromMinutes: Number(e.target.value) || 0,
                        })
                      }
                      style={{
                        width: 55,
                        height: 32,
                        textAlign: 'center',
                        border: `1px solid ${showRulesError && ruleErrors.isFromInvalid ? '#EF4444' : '#CBD5E1'}`,
                        boxShadow: showRulesError && ruleErrors.isFromInvalid ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                        borderRadius: 6,
                        fontSize: 13,
                        outline: 'none',
                        backgroundColor: index >= 1 ? '#F1F5F9' : '#FFFFFF',
                        color: index >= 1 ? '#64748B' : '#0F172A',
                        cursor: index >= 1 ? 'not-allowed' : 'text',
                      }}
                    />
                    <span>phút</span>
                  </>
                )}

                {rule.type === 'range' ? (
                  <>
                    <span style={{ marginLeft: 4 }}>đến dưới</span>
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={rule.toHours ?? 4}
                      aria-label={`Mức ${index + 1} đến dưới giờ`}
                      onChange={(e) =>
                        onUpdateRule(rule.id, { toHours: Number(e.target.value) || 0 })
                      }
                      style={{
                        width: 55,
                        height: 32,
                        textAlign: 'center',
                        border: `1px solid ${showRulesError && (ruleErrors.isToInvalid || ruleErrors.isRangeOrderInvalid) ? '#EF4444' : '#CBD5E1'}`,
                        boxShadow:
                          showRulesError && (ruleErrors.isToInvalid || ruleErrors.isRangeOrderInvalid)
                            ? '0 0 0 2px rgba(239, 68, 68, 0.15)'
                            : 'none',
                        borderRadius: 6,
                        fontSize: 13,
                        outline: 'none',
                      }}
                    />
                    <span>giờ</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={rule.toMinutes ?? 30}
                      aria-label={`Mức ${index + 1} đến dưới phút`}
                      onChange={(e) =>
                        onUpdateRule(rule.id, { toMinutes: Number(e.target.value) || 0 })
                      }
                      style={{
                        width: 55,
                        height: 32,
                        textAlign: 'center',
                        border: `1px solid ${showRulesError && (ruleErrors.isToInvalid || ruleErrors.isRangeOrderInvalid) ? '#EF4444' : '#CBD5E1'}`,
                        boxShadow:
                          showRulesError && (ruleErrors.isToInvalid || ruleErrors.isRangeOrderInvalid)
                            ? '0 0 0 2px rgba(239, 68, 68, 0.15)'
                            : 'none',
                        borderRadius: 6,
                        fontSize: 13,
                        outline: 'none',
                      }}
                    />
                    <span>phút</span>
                  </>
                ) : (
                  <span style={{ marginLeft: 4 }}>trở lên</span>
                )}

                <span style={{ margin: '0 4px', color: '#64748B' }}>:</span>
                <span style={{ color: '#334155' }}>ghi nhận</span>
                <input
                  type="number"
                  min={0.01}
                  max={5}
                  step={0.01}
                  value={rule.workUnits}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateRule(rule.id, {
                      workUnits: isNaN(val) ? ('' as any) : val,
                      workUnitsLabel: isNaN(val) ? '' : `${val} công`,
                    });
                  }}
                  style={{
                    width: 60,
                    height: 32,
                    textAlign: 'center',
                    border: `1px solid ${showRulesError && ruleErrors.isWorkUnitsInvalid ? '#EF4444' : '#CBD5E1'}`,
                    boxShadow: showRulesError && ruleErrors.isWorkUnitsInvalid ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                    borderRadius: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#0F172A',
                    outline: 'none',
                  }}
                />
                <span style={{ fontWeight: 600, color: '#0F172A' }}>công</span>

                {index >= 2 && (
                  <button
                    type="button"
                    onClick={() => onRemoveRule(rule.id)}
                    style={{
                      marginLeft: 'auto',
                      border: 'none',
                      background: 'transparent',
                      color: '#EF4444',
                      cursor: 'pointer',
                      padding: 4,
                      borderRadius: 4,
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                    title={`Xóa Mức ${index + 1}`}
                    aria-label={`Xóa Mức ${index + 1}`}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })}

          <div>
            <button
              type="button"
              onClick={onAddRule}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 14px',
                fontSize: 12.5,
                fontWeight: 500,
                color: '#334155',
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                borderRadius: 6,
                cursor: 'pointer',
                marginTop: 4,
                transition: 'all 0.15s ease',
              }}
              onMouseOver={(e) => (e.currentTarget.style.borderColor = '#94A3B8')}
              onMouseOut={(e) => (e.currentTarget.style.borderColor = '#CBD5E1')}
            >
              <Plus size={14} />
              <span>Thêm mức quy đổi</span>
            </button>
          </div>

          {showRulesError && rulesError && (
            <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>•</span>
              <span>{rulesError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
