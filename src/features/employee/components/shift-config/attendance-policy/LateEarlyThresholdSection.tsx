/**
 * Section 2 của `AttendanceConfigModal`: Cài đặt ngưỡng dung sai đi muộn và về sớm (0–240 phút).
 */
import React from 'react';
import { Info } from 'lucide-react';

interface LateEarlyThresholdSectionProps {
  enableLateThreshold: boolean;
  lateThresholdMinutes: number;
  enableEarlyLeaveThreshold: boolean;
  earlyLeaveThresholdMinutes: number;
  lateThresholdError: string | null;
  earlyLeaveThresholdError: string | null;
  showLateThresholdError: boolean;
  showEarlyLeaveThresholdError: boolean;
  onToggleLateThreshold: (enabled: boolean) => void;
  onChangeLateMinutes: (minutes: number) => void;
  onBlurLateMinutes: () => void;
  onToggleEarlyLeaveThreshold: (enabled: boolean) => void;
  onChangeEarlyLeaveMinutes: (minutes: number) => void;
  onBlurEarlyLeaveMinutes: () => void;
}

export const LateEarlyThresholdSection: React.FC<LateEarlyThresholdSectionProps> = ({
  enableLateThreshold,
  lateThresholdMinutes,
  enableEarlyLeaveThreshold,
  earlyLeaveThresholdMinutes,
  lateThresholdError,
  earlyLeaveThresholdError,
  showLateThresholdError,
  showEarlyLeaveThresholdError,
  onToggleLateThreshold,
  onChangeLateMinutes,
  onBlurLateMinutes,
  onToggleEarlyLeaveThreshold,
  onChangeEarlyLeaveMinutes,
  onBlurEarlyLeaveMinutes,
}) => {
  return (
    <div style={{ borderBottom: '1px solid #F1F5F9', paddingBottom: 22 }}>
      <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
        Cài đặt đi muộn - về sớm
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Tính đi muộn sau */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 160,
                cursor: 'pointer',
                color: '#334155',
              }}
            >
              <input
                type="checkbox"
                checked={enableLateThreshold}
                onChange={(e) => onToggleLateThreshold(e.target.checked)}
                style={{
                  width: 16,
                  height: 16,
                  accentColor: 'var(--blue-primary, #0F766E)',
                  cursor: 'pointer',
                }}
              />
              <span>Tính đi muộn sau</span>
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={lateThresholdMinutes}
              disabled={!enableLateThreshold}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                onChangeLateMinutes(isNaN(val) ? ('' as any) : val);
              }}
              onBlur={onBlurLateMinutes}
              style={{
                width: 70,
                height: 32,
                textAlign: 'center',
                border: `1px solid ${showLateThresholdError ? '#EF4444' : '#CBD5E1'}`,
                boxShadow: showLateThresholdError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                borderRadius: 6,
                fontSize: 13,
                outline: 'none',
                backgroundColor: enableLateThreshold ? '#FFFFFF' : '#F1F5F9',
              }}
            />
            <span style={{ color: '#334155' }}>phút</span>
            <span
              title="Số phút trễ tối đa cho phép trước khi bắt đầu ghi nhận vi phạm đi muộn (từ 0 đến 240 phút)."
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
          {showLateThresholdError && (
            <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>•</span>
              <span>{lateThresholdError}</span>
            </div>
          )}
        </div>

        {/* Tính về sớm trước */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 160,
                cursor: 'pointer',
                color: '#334155',
              }}
            >
              <input
                type="checkbox"
                checked={enableEarlyLeaveThreshold}
                onChange={(e) => onToggleEarlyLeaveThreshold(e.target.checked)}
                style={{
                  width: 16,
                  height: 16,
                  accentColor: 'var(--blue-primary, #0F766E)',
                  cursor: 'pointer',
                }}
              />
              <span>Tính về sớm trước</span>
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={earlyLeaveThresholdMinutes}
              disabled={!enableEarlyLeaveThreshold}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                onChangeEarlyLeaveMinutes(isNaN(val) ? ('' as any) : val);
              }}
              onBlur={onBlurEarlyLeaveMinutes}
              style={{
                width: 70,
                height: 32,
                textAlign: 'center',
                border: `1px solid ${showEarlyLeaveThresholdError ? '#EF4444' : '#CBD5E1'}`,
                boxShadow: showEarlyLeaveThresholdError ? '0 0 0 2px rgba(239, 68, 68, 0.15)' : 'none',
                borderRadius: 6,
                fontSize: 13,
                outline: 'none',
                backgroundColor: enableEarlyLeaveThreshold ? '#FFFFFF' : '#F1F5F9',
              }}
            />
            <span style={{ color: '#334155' }}>phút</span>
            <span
              title="Số phút về sớm tối đa cho phép trước giờ tan ca mà không bị tính về sớm (từ 0 đến 240 phút)."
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
          {showEarlyLeaveThresholdError && (
            <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>•</span>
              <span>{earlyLeaveThresholdError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
