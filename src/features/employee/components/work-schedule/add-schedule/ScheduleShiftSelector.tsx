/**
 * Section 1 của `AddScheduleModal`: Dropdown chọn ca làm việc có ô tìm kiếm nhanh
 * và hiển thị chi nhánh áp dụng + tổng số giờ của từng ca mẫu.
 */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, Check, Clock, ChevronDown } from 'lucide-react';
import type { WorkShiftDefinition } from '../../../types';

interface ScheduleShiftSelectorProps {
  activeShifts: WorkShiftDefinition[];
  selectedShiftId: string;
  currentSelectedShift?: WorkShiftDefinition;
  isLoadingShifts: boolean;
  onSelectShift: (shiftId: string) => void;
}

export const ScheduleShiftSelector: React.FC<ScheduleShiftSelectorProps> = ({
  activeShifts,
  selectedShiftId,
  currentSelectedShift,
  isLoadingShifts,
  onSelectShift,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const filteredShifts = useMemo(
    () =>
      activeShifts.filter(
        (s) =>
          s.name.toLowerCase().includes(searchKeyword.toLowerCase()) ||
          s.startTime.includes(searchKeyword) ||
          s.endTime.includes(searchKeyword)
      ),
    [activeShifts, searchKeyword]
  );

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 8 }}>
        Chọn ca làm việc
      </div>

      <div ref={dropdownRef} style={{ position: 'relative' }}>
        <div
          onClick={() => setIsOpen((prev) => !prev)}
          style={{
            height: 42,
            padding: '6px 14px',
            border: `1px solid ${isOpen ? '#0F766E' : '#CBD5E1'}`,
            borderRadius: 8,
            background: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            transition: 'all 0.15s ease',
            boxShadow: isOpen ? '0 0 0 3px rgba(15, 118, 110, 0.15)' : 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden', flex: 1 }}>
            <Clock size={16} color="#64748B" style={{ flexShrink: 0 }} />
            {currentSelectedShift ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>
                  {currentSelectedShift.name}
                </span>
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  ({currentSelectedShift.startTime} - {currentSelectedShift.endTime})
                </span>
              </div>
            ) : (
              <span style={{ color: '#94A3B8', fontSize: 13 }}>Chọn ca làm việc...</span>
            )}
          </div>

          <ChevronDown
            size={16}
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s ease',
              color: '#64748B',
              flexShrink: 0,
            }}
          />
        </div>

        {isOpen && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: 6,
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
              zIndex: 1000,
              overflow: 'hidden',
            }}
          >
            {/* Thanh tìm kiếm */}
            <div style={{ padding: '8px 10px', borderBottom: '1px solid #F1F5F9' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: 6,
                  padding: '5px 10px',
                }}
              >
                <Search size={14} color="#94A3B8" />
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="Tìm kiếm ca làm việc..."
                  style={{
                    border: 'none',
                    background: 'transparent',
                    outline: 'none',
                    width: '100%',
                    fontSize: 13,
                    color: '#1E293B',
                  }}
                  autoFocus
                />
                {searchKeyword && (
                  <button
                    type="button"
                    onClick={() => setSearchKeyword('')}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      color: '#94A3B8',
                      padding: 0,
                      display: 'flex',
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Trạng thái & số lượng */}
            <div
              style={{
                padding: '6px 12px',
                background: '#F8FAFC',
                borderBottom: '1px solid #F1F5F9',
                fontSize: 12,
                color: '#64748B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>Tìm thấy {filteredShifts.length} ca làm việc</span>
              {isLoadingShifts && (
                <span style={{ fontSize: 11, color: '#0F766E', fontWeight: 500 }}>
                  Đang đồng bộ ShiftConfig...
                </span>
              )}
            </div>

            {/* Danh sách ca */}
            <div style={{ maxHeight: 220, overflowY: 'auto', padding: '4px 0' }}>
              {isLoadingShifts && filteredShifts.length === 0 && (
                <div style={{ padding: '16px 12px', textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                  Đang tải danh sách ca từ ShiftConfig...
                </div>
              )}

              {filteredShifts.map((sh) => {
                const isSelected = selectedShiftId === sh.id;
                return (
                  <div
                    key={sh.id}
                    onClick={() => {
                      onSelectShift(sh.id);
                      setIsOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      cursor: 'pointer',
                      background: isSelected ? '#F0FDFA' : 'transparent',
                      transition: 'background 0.12s ease',
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = '#F8FAFC';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: isSelected ? 700 : 600,
                          color: isSelected ? '#0F766E' : '#1E293B',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <span>{sh.name}</span>
                        {sh.branchNames && sh.branchNames.length > 1 ? (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              background: '#F1F5F9',
                              color: '#475569',
                              borderRadius: 4,
                              fontWeight: 500,
                            }}
                          >
                            {sh.branchNames.length} chi nhánh
                          </span>
                        ) : sh.branchNames?.[0] || sh.branchName ? (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '1px 6px',
                              background: '#F1F5F9',
                              color: '#475569',
                              borderRadius: 4,
                              fontWeight: 500,
                            }}
                          >
                            {sh.branchNames?.[0] || sh.branchName}
                          </span>
                        ) : null}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
                        {sh.startTime} - {sh.endTime} ({sh.totalHours}h)
                      </div>
                    </div>

                    {isSelected && <Check size={16} color="#0F766E" />}
                  </div>
                );
              })}

              {!filteredShifts.length && (
                <div style={{ padding: '16px 12px', textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>
                  Không tìm thấy ca làm việc nào phù hợp
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
