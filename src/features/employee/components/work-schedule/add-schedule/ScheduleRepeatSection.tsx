/**
 * Section 2 của `AddScheduleModal`: Bật/tắt lặp lại hàng tuần, hiển thị tóm tắt chuỗi lịch hiện có,
 * chọn các thứ lặp trong tuần và chọn ngày kết thúc bắt buộc.
 */
import React from 'react';
import type { RecurringSeriesResponse } from '../../../api/scheduleApi';
import type { ActiveDayItem, DayOfWeekKey } from './scheduleConflictUtils';

interface ScheduleRepeatSectionProps {
  isEditMode: boolean;
  isRepeating: boolean;
  isLoadingRecurringSeries: boolean;
  recurringSeriesInfo: RecurringSeriesResponse | null;
  activeDaysList: ActiveDayItem[];
  selectedDays: DayOfWeekKey[];
  repeatSummaryText: string;
  calculatedStartDate: string;
  endDate: string;
  onToggleRepeating: (checked: boolean) => void;
  onToggleDay: (day: DayOfWeekKey) => void;
  onToggleSelectAllDays: () => void;
  onChangeEndDate: (value: string) => void;
}

export const ScheduleRepeatSection: React.FC<ScheduleRepeatSectionProps> = ({
  isEditMode,
  isRepeating,
  isLoadingRecurringSeries,
  recurringSeriesInfo,
  activeDaysList,
  selectedDays,
  repeatSummaryText,
  calculatedStartDate,
  endDate,
  onToggleRepeating,
  onToggleDay,
  onToggleSelectAllDays,
  onChangeEndDate,
}) => {
  return (
    <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>Lặp lại hàng tuần</div>
        <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 22, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={isRepeating}
            onChange={(e) => onToggleRepeating(e.target.checked)}
            style={{ opacity: 0, width: 0, height: 0 }}
          />
          <span
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: isRepeating ? '#0F766E' : '#CBD5E1',
              borderRadius: 22,
              transition: '0.2s',
            }}
          />
          <span
            style={{
              position: 'absolute',
              height: 16,
              width: 16,
              left: isRepeating ? 19 : 3,
              bottom: 3,
              background: '#FFFFFF',
              borderRadius: '50%',
              transition: '0.2s',
            }}
          />
        </label>
      </div>

      <div
        style={{
          fontSize: 12,
          color: isRepeating ? '#64748B' : '#0F766E',
          marginTop: 2,
          fontWeight: isRepeating ? 400 : 600,
        }}
      >
        {isRepeating
          ? isEditMode
            ? 'Lịch làm việc sẽ được cập nhật lặp lại vào các ngày được chọn từ tuần này trở đi'
            : 'Lịch làm việc sẽ được tự động lặp lại vào các ngày trong tuần'
          : isEditMode
            ? '✓ Chỉ cập nhật duy nhất ca làm việc này (không ảnh hưởng các tuần sau)'
            : '✓ Chế độ chỉ tạo 1 ca duy nhất vào ngày được chọn'}
      </div>

      {isRepeating && (
        <div style={{ marginTop: 14 }}>
          {(isLoadingRecurringSeries || recurringSeriesInfo) && (
            <div
              data-testid="recurring-series-summary"
              style={{
                marginBottom: 10,
                padding: '8px 12px',
                borderRadius: 6,
                background: '#F0FDFA',
                border: '1px solid #99F6E4',
                fontSize: 12,
                color: '#115E59',
                lineHeight: 1.5,
              }}
            >
              {isLoadingRecurringSeries ? (
                <span>Đang tải danh sách ca lặp lại hàng tuần...</span>
              ) : recurringSeriesInfo && recurringSeriesInfo.schedules.length > 0 ? (
                <div>
                  <span style={{ fontWeight: 700 }}>
                    Đang lặp {recurringSeriesInfo.schedules.length} ca
                  </span>
                  {recurringSeriesInfo.repeatDays.length > 0 && (
                    <span> ({recurringSeriesInfo.repeatDays.join(', ')})</span>
                  )}
                  {recurringSeriesInfo.plannedStartTime && recurringSeriesInfo.plannedEndTime && (
                    <span>
                      {' '}• {String(recurringSeriesInfo.plannedStartTime).slice(0, 5)} -{' '}
                      {String(recurringSeriesInfo.plannedEndTime).slice(0, 5)}
                    </span>
                  )}
                  {recurringSeriesInfo.startDate && recurringSeriesInfo.endDate && (
                    <span>
                      {' '}• Từ{' '}
                      {String(recurringSeriesInfo.startDate).slice(0, 10).split('-').reverse().join('/')} đến{' '}
                      {String(recurringSeriesInfo.endDate).slice(0, 10).split('-').reverse().join('/')}
                    </span>
                  )}
                </div>
              ) : (
                <span>
                  Chưa có chuỗi ca lặp lại nào cho ca này — các thứ được chọn bên dưới sẽ được áp dụng khi lưu.
                </span>
              )}
            </div>
          )}

          {/* Danh sách nút chọn thứ */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {activeDaysList.map((d) => {
              const isSelected = selectedDays.includes(d.key);
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => onToggleDay(d.key)}
                  style={{
                    padding: '6px 12px',
                    border: isSelected ? '2px solid #0F766E' : '1px solid #CBD5E1',
                    borderRadius: 4,
                    background: isSelected ? '#F0FDFA' : '#FFFFFF',
                    color: isSelected ? '#0F766E' : '#334155',
                    fontWeight: isSelected ? 700 : 500,
                    fontSize: 12,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {d.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onToggleSelectAllDays}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#0F766E',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                marginLeft: 6,
                textDecoration: 'underline',
              }}
            >
              {selectedDays.length === activeDaysList.length ? 'Bỏ chọn' : 'Chọn tất cả'}
            </button>
          </div>

          <div style={{ fontSize: 12, color: '#475569', marginTop: 8, fontStyle: 'italic' }}>
            {repeatSummaryText}
          </div>

          {/* Ngày kết thúc bắt buộc */}
          <div
            style={{
              marginTop: 14,
              padding: '12px 14px',
              background: '#F8FAFC',
              borderRadius: 8,
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <label
                htmlFor="recurring-end-date-input"
                style={{ fontSize: 13, fontWeight: 600, color: '#1E293B' }}
              >
                Ngày kết thúc <span style={{ color: '#EF4444' }}>*</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, color: '#64748B' }}>Đến ngày:</span>
                <input
                  id="recurring-end-date-input"
                  type="date"
                  value={endDate}
                  min={calculatedStartDate}
                  onChange={(e) => onChangeEndDate(e.target.value)}
                  className="emp-form-input"
                  style={{ height: 32, width: 150, fontSize: 13 }}
                  required
                />
              </div>
            </div>

            <div style={{ marginTop: 8, fontSize: 12, lineHeight: '18px' }}>
              {endDate ? (
                <div style={{ color: '#0F766E', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0F766E', display: 'inline-block' }} />
                  Hệ thống sẽ tạo lịch đến ngày <strong>{endDate.split('-').reverse().join('/')}</strong>.
                </div>
              ) : (
                <div style={{ color: '#D97706', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#F59E0B', display: 'inline-block' }} />
                  Vui lòng chọn ngày kết thúc (từ ngày {calculatedStartDate.split('-').reverse().join('/')} trở đi).
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
