/**
 * Bảng hiển thị danh sách cấu hình ca làm việc (7 cột) kèm trạng thái Loading/Empty,
 * công tắc bật/tắt hoạt động trực tiếp trên dòng, nút Sửa/Xóa và thanh phân trang.
 */
import React from 'react';
import { Clock, Edit2, Trash2, RotateCw, Plus } from 'lucide-react';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { TablePagination } from '../../../../../components/common';
import { calculateShiftDuration, formatTimeHHmm } from '../shared/shiftTimeUtils';

interface ShiftConfigTableProps {
  shifts: ShiftConfigDto[];
  isLoading: boolean;
  currentPage: number;
  pageSize: number;
  totalItems: number;
  getBranchNamesDisplay: (shift: ShiftConfigDto) => string[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (newSize: number) => void;
  onOpenCreate: () => void;
  onOpenEdit: (shift: ShiftConfigDto) => void;
  onToggleStatus: (shift: ShiftConfigDto) => void;
  onRequestDelete: (shift: ShiftConfigDto) => void;
}

export const ShiftConfigTable: React.FC<ShiftConfigTableProps> = ({
  shifts,
  isLoading,
  currentPage,
  pageSize,
  totalItems,
  getBranchNamesDisplay,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onOpenEdit,
  onToggleStatus,
  onRequestDelete,
}) => {
  return (
    <div className="emp-table-container">
      {isLoading ? (
        <div style={{ padding: '60px 0', textAlign: 'center', color: '#64748B' }}>
          <RotateCw size={32} className="spin-icon" style={{ margin: '0 auto 12px', opacity: 0.6 }} />
          <div>Đang tải danh sách ca làm việc...</div>
        </div>
      ) : totalItems === 0 ? (
        <div className="emp-empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <Clock size={48} color="#94A3B8" style={{ margin: '0 auto 12px', strokeWidth: 1.5 }} />
          <h4 style={{ margin: '0 0 6px', color: '#1E293B', fontSize: 16 }}>
            Không tìm thấy ca làm việc nào
          </h4>
          <button
            type="button"
            className="emp-btn emp-btn-primary"
            onClick={onOpenCreate}
            style={{
              marginTop: 12,
              background: 'var(--blue-primary, #0F766E)',
              borderColor: 'var(--blue-primary, #0F766E)',
            }}
          >
            <Plus size={16} />
            <span>Thêm ca làm việc</span>
          </button>
        </div>
      ) : (
        <table className="emp-table">
          <thead>
            <tr>
              <th style={{ width: 60, textAlign: 'center' }}>STT</th>
              <th style={{ minWidth: 150 }}>Ca làm việc</th>
              <th style={{ width: 160 }}>Thời gian</th>
              <th style={{ width: 140 }}>Tổng giờ làm việc</th>
              <th style={{ width: 500, maxWidth: 500 }}>Chi nhánh làm việc</th>
              <th style={{ width: 120, textAlign: 'center' }}>Hoạt động</th>
              <th className="align-right" style={{ width: 110 }}>
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((s, index) => {
              const stt = (currentPage - 1) * pageSize + index + 1;
              const branchNames = getBranchNamesDisplay(s);
              const durText = `${s.durationHours || calculateShiftDuration(s.startTime, s.endTime).hours}h`;

              return (
                <tr key={s.id} onClick={() => onOpenEdit(s)}>
                  {/* 1. STT */}
                  <td style={{ textAlign: 'center', color: '#64748B', fontWeight: 500 }}>{stt}</td>

                  {/* 2. Ca làm việc */}
                  <td>
                    <span style={{ fontWeight: 600, color: '#0F172A', fontSize: 14 }}>
                      {s.shiftName}
                    </span>
                  </td>

                  {/* 3. Thời gian */}
                  <td>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontWeight: 500,
                        color: '#0F172A',
                        fontSize: 13,
                      }}
                    >
                      <Clock size={14} color="#64748B" />
                      <span>
                        {formatTimeHHmm(s.startTime)} - {formatTimeHHmm(s.endTime)}
                      </span>
                    </div>
                  </td>

                  {/* 4. Tổng giờ làm việc */}
                  <td>
                    <span style={{ fontWeight: 600, color: '#0F172A', fontSize: 13 }}>{durText}</span>
                  </td>

                  {/* 5. Chi nhánh làm việc */}
                  <td style={{ maxWidth: 260 }}>
                    <span
                      title={branchNames.join(', ')}
                      style={{
                        display: 'block',
                        maxWidth: 260,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: 13,
                        color: '#334155',
                        fontWeight: 500,
                      }}
                    >
                      {branchNames.length > 0 ? branchNames.join(', ') : '---'}
                    </span>
                  </td>

                  {/* 6. Hoạt động (Switch / Toggle) */}
                  <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <label
                      style={{
                        position: 'relative',
                        display: 'inline-block',
                        width: 38,
                        height: 22,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={s.isActive}
                        onChange={() => onToggleStatus(s)}
                        style={{ opacity: 0, width: 0, height: 0 }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          cursor: 'pointer',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          backgroundColor: s.isActive ? 'var(--blue-primary, #0F766E)' : '#CBD5E1',
                          transition: '0.2s',
                          borderRadius: 22,
                        }}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            content: '""',
                            height: 16,
                            width: 16,
                            left: s.isActive ? 19 : 3,
                            bottom: 3,
                            backgroundColor: '#FFFFFF',
                            transition: '0.2s',
                            borderRadius: '50%',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                          }}
                        />
                      </span>
                    </label>
                  </td>

                  {/* 7. Thao tác */}
                  <td className="align-right" onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => onOpenEdit(s)}
                        style={{
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          borderRadius: 6,
                          padding: '5px 8px',
                          cursor: 'pointer',
                          color: 'var(--blue-primary, #0F766E)',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                        title="Chỉnh sửa ca"
                      >
                        <Edit2 size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRequestDelete(s)}
                        style={{
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          borderRadius: 6,
                          padding: '5px 8px',
                          cursor: 'pointer',
                          color: '#DC2626',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                        title="Xóa ca"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Phân trang */}
      {!isLoading && totalItems > 0 && (
        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          itemLabel="ca làm việc"
          isLoading={isLoading}
        />
      )}
    </div>
  );
};
