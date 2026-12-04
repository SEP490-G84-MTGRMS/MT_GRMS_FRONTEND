/**
 * Lưới ma trận lịch làm việc tuần cho `WorkSchedulePage`, hỗ trợ 2 chế độ hiển thị:
 * 1) Theo nhân viên (`by_employee`): mỗi dòng là một nhân viên, mỗi ô là danh sách ca + nút thêm nhanh `+`;
 * 2) Theo ca làm việc (`by_shift`): mỗi dòng là một ca mẫu, mỗi ô là danh sách nhân viên được phân ca.
 */
import React from 'react';
import { User, X } from 'lucide-react';
import type { Employee, WorkShiftDefinition, ScheduleAssignment } from '../../../types';
import { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import { isLeaveSchedule } from '../../../api/scheduleApi';
import { TablePagination } from '../../../../../components/common';
import type { ScheduleMenuPosition } from '../../../hooks/useWorkSchedule';
import type { WeekDayHeader } from './weekDateUtils';
import type { DayOfWeekKey } from '../add-schedule/scheduleConflictUtils';
import { ScheduleItemContextMenu } from './ScheduleItemContextMenu';

interface WorkScheduleGridProps {
  viewMode: 'by_employee' | 'by_shift';
  isEmployeeRole: boolean;
  isLoading: boolean;
  user?: { id?: string; fullName?: string; email?: string } | null;
  daysHeader: WeekDayHeader[];
  assignments: ScheduleAssignment[];
  filteredEmployeesCount: number;
  paginatedEmployees: Employee[];
  currentPage: number;
  pageSize: number;
  filteredShiftsCount: number;
  paginatedShifts: WorkShiftDefinition[];
  shiftCurrentPage: number;
  shiftPageSize: number;
  openMenuScheduleId: string | null;
  menuPosition: ScheduleMenuPosition | null;
  onSetOpenMenuScheduleId: (id: string | null) => void;
  onSetMenuPosition: (pos: ScheduleMenuPosition | null) => void;
  onSelectDetailEmployee: (emp: Employee) => void;
  onOpenCell: (empId: string, day: DayOfWeekKey) => void;
  onEditAssignment: (assignment: ScheduleAssignment) => void;
  onDeleteAssignment: (assignId: string, e?: React.MouseEvent) => void;
  onOpenCreateRequest: (item: ScheduleAssignment, type: ScheduleRequestType) => void;
  onOpenHistory: (item: ScheduleAssignment) => void;
  onEmployeePageChange: (page: number) => void;
  onEmployeePageSizeChange: (size: number) => void;
  onShiftPageChange: (page: number) => void;
  onShiftPageSizeChange: (size: number) => void;
}

export const WorkScheduleGrid: React.FC<WorkScheduleGridProps> = ({
  viewMode,
  isEmployeeRole,
  isLoading,
  user,
  daysHeader,
  assignments,
  filteredEmployeesCount,
  paginatedEmployees,
  currentPage,
  pageSize,
  filteredShiftsCount,
  paginatedShifts,
  shiftCurrentPage,
  shiftPageSize,
  openMenuScheduleId,
  menuPosition,
  onSetOpenMenuScheduleId,
  onSetMenuPosition,
  onSelectDetailEmployee,
  onOpenCell,
  onEditAssignment,
  onDeleteAssignment,
  onOpenCreateRequest,
  onOpenHistory,
  onEmployeePageChange,
  onEmployeePageSizeChange,
  onShiftPageChange,
  onShiftPageSizeChange,
}) => {
  const computeAndOpenMenu = (
    e: React.MouseEvent<HTMLDivElement>,
    menuKey: string,
    isMenuOpen: boolean,
    isRightAligned: boolean,
    isLastRow: boolean
  ) => {
    if (isMenuOpen) {
      onSetOpenMenuScheduleId(null);
      onSetMenuPosition(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedMenuHeight = isEmployeeRole ? 245 : 285;
    const openUpward =
      (isLastRow || window.innerHeight - rect.bottom < estimatedMenuHeight + 16) &&
      rect.top > estimatedMenuHeight;
    onSetMenuPosition({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: isRightAligned ? undefined : Math.max(8, rect.left),
      right: isRightAligned ? Math.max(8, window.innerWidth - rect.right) : undefined,
    });
    onSetOpenMenuScheduleId(menuKey);
  };

  if (viewMode === 'by_employee') {
    return (
      <div className="emp-table-container">
        <table className="emp-table" style={{ textAlign: 'center', tableLayout: 'fixed', width: '100%' }}>
          <thead>
            <tr>
              <th style={{ width: 200, textAlign: 'left' }}>Nhân viên</th>
              {daysHeader.map((d) => (
                <th
                  key={d.key}
                  style={{
                    background: d.isToday ? '#E0F2FE' : undefined,
                    color: d.isToday ? '#0369A1' : undefined,
                    textAlign: 'center',
                  }}
                >
                  <div>{d.label}</div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{d.date}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredEmployeesCount === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '36px 0', color: '#64748B' }}>
                  Không có nhân viên nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              paginatedEmployees.map((emp, empRowIndex) => (
                <tr key={emp.id} style={{ height: 68 }}>
                  <td
                    style={{
                      textAlign: 'left',
                      verticalAlign: 'middle',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                    }}
                    onClick={() => onSelectDetailEmployee(emp)}
                    title="Nhấn để xem chi tiết lịch làm việc của nhân viên này"
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        padding: '4px 6px',
                        borderRadius: 8,
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F0FDFA')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          color: '#0F766E',
                          fontSize: 13,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {emp.fullName}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>
                        {emp.employeeCode}
                      </div>
                    </div>
                  </td>

                  {daysHeader.map((day, dayIndex) => {
                    const isRightAligned = dayIndex >= 4;
                    const matched = assignments.filter(
                      (a) => a && (isEmployeeRole || a.employeeId === emp.id) && a.dayOfWeek === day.key
                    );

                    return (
                      <td
                        key={day.key}
                        style={{
                          background: day.isToday ? '#F0F9FF' : undefined,
                          verticalAlign: 'middle',
                          padding: 6,
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
                          {matched.map((item) => {
                            const isOnLeave = isLeaveSchedule(item);
                            const isMenuOpen = openMenuScheduleId === item.id;
                            const isLastRow =
                              paginatedEmployees.length > 1 && empRowIndex === paginatedEmployees.length - 1;

                            return (
                              <div key={item.id} style={{ position: 'relative', width: '90%' }}>
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isEmployeeRole) {
                                      onEditAssignment(item);
                                      return;
                                    }
                                    computeAndOpenMenu(e, item.id, isMenuOpen, isRightAligned, isLastRow);
                                  }}
                                  style={{
                                    background: isOnLeave ? '#F3E8FF' : `${item.shiftColor}18`,
                                    border: isOnLeave ? '1px dashed #A855F7' : 'none',
                                    color: isOnLeave ? '#7E22CE' : item.shiftColor,
                                    borderRadius: 6,
                                    padding: '4px 8px',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    width: '100%',
                                    justifyContent: 'space-between',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                  }}
                                  title={
                                    !isEmployeeRole
                                      ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                      : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                  }
                                >
                                  <span>{isOnLeave ? `[Nghỉ] ${item.shiftName}` : item.shiftName}</span>
                                  {!isEmployeeRole && !isOnLeave && (
                                    <button
                                      type="button"
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: item.shiftColor,
                                        cursor: 'pointer',
                                        padding: 2,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 22,
                                        height: 22,
                                        borderRadius: 4,
                                        transition: 'all 0.15s ease',
                                        flexShrink: 0,
                                      }}
                                      onMouseEnter={(e) =>
                                        (e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.08)')
                                      }
                                      onMouseLeave={(e) =>
                                        (e.currentTarget.style.backgroundColor = 'transparent')
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteAssignment(item.id, e);
                                      }}
                                      title="Hủy ca"
                                    >
                                      <X size={15} strokeWidth={2.5} />
                                    </button>
                                  )}
                                </div>

                                {isMenuOpen && menuPosition && (
                                  <ScheduleItemContextMenu
                                    item={item}
                                    headerTitle={item.shiftName}
                                    headerTime={item.shiftTime}
                                    position={menuPosition}
                                    isEmployeeRole={isEmployeeRole}
                                    isMyShift
                                    onClose={() => onSetOpenMenuScheduleId(null)}
                                    onCreateRequest={onOpenCreateRequest}
                                    onOpenHistory={onOpenHistory}
                                    onEditAssignment={onEditAssignment}
                                  />
                                )}
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            style={{
                              background: 'transparent',
                              border: '1px dashed #CBD5E1',
                              borderRadius: 6,
                              width: 26,
                              height: 24,
                              cursor: 'pointer',
                              color: '#94A3B8',
                              fontSize: 14,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            onClick={() => onOpenCell(emp.id, day.key)}
                            title="Thêm lịch làm việc"
                          >
                            +
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>

        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={filteredEmployeesCount}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={onEmployeePageChange}
          onPageSizeChange={onEmployeePageSizeChange}
          itemLabel="nhân viên"
          isLoading={isLoading}
        />
      </div>
    );
  }

  // Chế độ xem 2: Theo ca làm việc (`by_shift`)
  return (
    <div className="emp-table-container">
      <table className="emp-table" style={{ textAlign: 'center', tableLayout: 'fixed', width: '100%' }}>
        <thead>
          <tr>
            <th style={{ width: 230, textAlign: 'left' }}>Ca làm việc</th>
            {daysHeader.map((d) => (
              <th
                key={d.key}
                style={{
                  background: d.isToday ? '#E0F2FE' : undefined,
                  color: d.isToday ? '#0369A1' : undefined,
                  textAlign: 'center',
                }}
              >
                <div>{d.label}</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{d.date}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filteredShiftsCount === 0 ? (
            <tr>
              <td colSpan={8} style={{ textAlign: 'center', padding: '36px 0', color: '#64748B' }}>
                Chưa có ca làm việc nào được cấu hình cho chi nhánh này.
              </td>
            </tr>
          ) : (
            paginatedShifts.map((sh, shiftRowIndex) => (
              <tr key={sh.id} style={{ height: 80 }}>
                <td style={{ textAlign: 'left', verticalAlign: 'middle', padding: '12px 16px' }}>
                  <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 14 }}>{sh.name}</div>
                  <div style={{ fontSize: 11, color: '#64748B', marginTop: 4, fontWeight: 500 }}>
                    {sh.id === 'custom'
                      ? 'Thời gian linh hoạt theo phân ca'
                      : `${sh.startTime} - ${sh.endTime} (${sh.totalHours}h)`}
                  </div>
                </td>

                {daysHeader.map((day, dayIndex) => {
                  const isRightAligned = dayIndex >= 4;
                  const assignedEmps = assignments.filter(
                    (a) =>
                      a &&
                      (a.shiftId === sh.id || a.shiftName.toLowerCase() === sh.name.toLowerCase()) &&
                      a.dayOfWeek === day.key
                  );

                  return (
                    <td
                      key={day.key}
                      style={{
                        background: day.isToday ? '#F0F9FF' : undefined,
                        verticalAlign: 'middle',
                        padding: '8px 6px',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                        {assignedEmps.map((item) => {
                          if (!item) return null;
                          const isOnLeave = isLeaveSchedule(item);
                          const menuKey = `shift_${item.id}`;
                          const isMenuOpen = openMenuScheduleId === menuKey;
                          const isLastRow =
                            paginatedShifts.length > 1 && shiftRowIndex === paginatedShifts.length - 1;
                          const isMyShift =
                            !isEmployeeRole ||
                            Boolean(
                              (user?.id && item.employeeId === user.id) ||
                                (user?.fullName &&
                                  item.employeeName?.trim().toLowerCase() ===
                                    user.fullName.trim().toLowerCase()) ||
                                (user?.email &&
                                  item.employeeCode?.trim().toLowerCase() ===
                                    user.email.split('@')[0].trim().toLowerCase())
                            );

                          return (
                            <div key={item.id} style={{ position: 'relative', width: '92%', maxWidth: 165 }}>
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!isEmployeeRole) {
                                    onEditAssignment(item);
                                    return;
                                  }
                                  computeAndOpenMenu(e, menuKey, isMenuOpen, isRightAligned, isLastRow);
                                }}
                                style={{
                                  background: isOnLeave ? '#F3E8FF' : '#F0FDFA',
                                  border: isOnLeave ? '1px dashed #A855F7' : '1px solid #99F6E4',
                                  borderRadius: 8,
                                  padding: '5px 8px',
                                  width: '100%',
                                  cursor: 'pointer',
                                  textAlign: 'center',
                                  transition: 'all 0.15s ease',
                                  boxShadow: '0 1px 2px rgba(15, 118, 110, 0.05)',
                                }}
                                title={
                                  !isEmployeeRole
                                    ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                    : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                }
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 4,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: isOnLeave ? '#7E22CE' : '#0F766E',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  <User size={13} color={isOnLeave ? '#7E22CE' : '#0F766E'} />
                                  <span>
                                    {isOnLeave ? `[Nghỉ] ${item.employeeName || ''}` : item.employeeName || ''}
                                  </span>
                                </div>
                                {sh.id === 'custom' && item.shiftTime && (
                                  <div
                                    style={{
                                      fontSize: 10,
                                      color: '#047857',
                                      fontWeight: 600,
                                      marginTop: 2,
                                      background: '#DCFCE7',
                                      borderRadius: 4,
                                      padding: '1px 4px',
                                      display: 'inline-block',
                                    }}
                                  >
                                    {item.shiftTime}
                                  </div>
                                )}
                              </div>

                              {isMenuOpen && menuPosition && (
                                <ScheduleItemContextMenu
                                  item={item}
                                  headerTitle={item.employeeName}
                                  headerTime={item.shiftTime || sh.startTime}
                                  position={menuPosition}
                                  isEmployeeRole={isEmployeeRole}
                                  isMyShift={isMyShift}
                                  onClose={() => onSetOpenMenuScheduleId(null)}
                                  onCreateRequest={onOpenCreateRequest}
                                  onOpenHistory={onOpenHistory}
                                  onEditAssignment={onEditAssignment}
                                />
                              )}
                            </div>
                          );
                        })}
                        {assignedEmps.length === 0 && (
                          <span style={{ fontSize: 11, color: '#CBD5E1', fontStyle: 'italic' }}>
                            Trống ca
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <TablePagination
        currentPage={shiftCurrentPage}
        pageSize={shiftPageSize}
        totalItems={filteredShiftsCount}
        pageSizeOptions={[10, 20, 50]}
        onPageChange={onShiftPageChange}
        onPageSizeChange={onShiftPageSizeChange}
        itemLabel="ca làm việc"
        isLoading={isLoading}
      />
    </div>
  );
};
