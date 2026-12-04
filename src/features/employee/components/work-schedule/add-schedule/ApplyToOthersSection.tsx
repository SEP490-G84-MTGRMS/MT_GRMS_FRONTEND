/**
 * Section 3 của `AddScheduleModal`: Bật/tắt và chọn thêm nhiều nhân viên cùng chi nhánh
 * để phân lịch làm việc tương tự trong cùng một lần lưu.
 */
import React, { useState } from 'react';
import { Search, X, Check } from 'lucide-react';
import type { Employee } from '../../../types';

interface ApplyToOthersSectionProps {
  currentEmp?: Employee;
  employees: Employee[];
  applyToOthers: boolean;
  otherEmployeeSearch: string;
  selectedOtherEmpIds: string[];
  candidateOtherEmployees: Employee[];
  onToggleApplyToOthers: (checked: boolean) => void;
  onChangeSearch: (value: string) => void;
  onToggleOtherEmp: (empId: string) => void;
  onRemoveOtherEmp: (empId: string) => void;
}

export const ApplyToOthersSection: React.FC<ApplyToOthersSectionProps> = ({
  currentEmp,
  employees,
  applyToOthers,
  otherEmployeeSearch,
  selectedOtherEmpIds,
  candidateOtherEmployees,
  onToggleApplyToOthers,
  onChangeSearch,
  onToggleOtherEmp,
  onRemoveOtherEmp,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  return (
    <div style={{ borderTop: '1px solid #F1F5F9', paddingTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
          Thêm lịch tương tự cho nhân viên khác
        </div>
        <label style={{ position: 'relative', display: 'inline-block', width: 38, height: 22, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={applyToOthers}
            onChange={(e) => onToggleApplyToOthers(e.target.checked)}
            style={{ opacity: 0, width: 0, height: 0 }}
          />
          <span
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: applyToOthers ? '#0F766E' : '#CBD5E1',
              borderRadius: 22,
              transition: '0.2s',
            }}
          />
          <span
            style={{
              position: 'absolute',
              height: 16,
              width: 16,
              left: applyToOthers ? 19 : 3,
              bottom: 3,
              background: '#FFFFFF',
              borderRadius: '50%',
              transition: '0.2s',
            }}
          />
        </label>
      </div>

      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
        {currentEmp?.workingBranchNames?.[0] || currentEmp?.salaryBranchName ? (
          <span>
            Chỉ áp dụng cho các nhân viên cùng chi nhánh (
            <strong style={{ color: '#0F766E' }}>
              {currentEmp?.workingBranchNames?.[0] || currentEmp?.salaryBranchName}
            </strong>
            )
          </span>
        ) : (
          'Lịch làm việc sẽ được áp dụng cho các nhân viên cùng chi nhánh'
        )}
      </div>

      {applyToOthers && (
        <div style={{ marginTop: 12, position: 'relative' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: '1px solid #CBD5E1',
              borderRadius: 6,
              padding: '6px 12px',
              background: '#FFFFFF',
            }}
          >
            <Search size={15} color="#94A3B8" />
            <input
              type="text"
              placeholder="Tìm kiếm nhân viên cùng chi nhánh..."
              value={otherEmployeeSearch}
              onChange={(e) => {
                onChangeSearch(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              style={{
                border: 'none',
                outline: 'none',
                width: '100%',
                fontSize: 13,
                color: '#1E293B',
              }}
            />
          </div>

          {selectedOtherEmpIds.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {selectedOtherEmpIds.map((id) => {
                const emp = employees.find((e) => e.id === id);
                if (!emp) return null;
                return (
                  <span
                    key={id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: '#F0FDFA',
                      color: '#0F766E',
                      border: '1px solid #99F6E4',
                      borderRadius: 4,
                      padding: '2px 8px',
                      fontSize: 12,
                      fontWeight: 500,
                    }}
                  >
                    <span>{emp.fullName}</span>
                    <span
                      onClick={() => onRemoveOtherEmp(id)}
                      style={{ cursor: 'pointer', display: 'flex' }}
                      title="Bỏ chọn"
                    >
                      <X size={12} />
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {isDropdownOpen && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: 4,
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 8,
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                maxHeight: 180,
                overflowY: 'auto',
                zIndex: 100,
              }}
            >
              {candidateOtherEmployees.length ? (
                candidateOtherEmployees.map((e) => {
                  const isChecked = selectedOtherEmpIds.includes(e.id);
                  return (
                    <div
                      key={e.id}
                      onClick={() => onToggleOtherEmp(e.id)}
                      style={{
                        padding: '8px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        background: isChecked ? '#F0FDFA' : '#FFFFFF',
                        borderBottom: '1px solid #F1F5F9',
                      }}
                    >
                      <div style={{ fontSize: 13, color: isChecked ? '#0F766E' : '#1E293B' }}>
                        <span style={{ fontWeight: 600 }}>{e.fullName}</span>{' '}
                        <span style={{ color: '#64748B' }}>({e.employeeCode})</span>
                      </div>
                      {isChecked && <Check size={14} color="#0F766E" />}
                    </div>
                  );
                })
              ) : (
                <div style={{ padding: 12, textAlign: 'center', color: '#94A3B8', fontSize: 12 }}>
                  Không tìm thấy nhân viên cùng chi nhánh nào phù hợp
                </div>
              )}
              <div
                style={{
                  padding: '6px 12px',
                  background: '#F8FAFC',
                  textAlign: 'right',
                  borderTop: '1px solid #E2E8F0',
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(false)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#0F766E',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Đóng
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
