import type { FC, FormEvent } from 'react';
import { RotateCcw, Search, X } from 'lucide-react';
import { SelectDropdown } from '../../../components/common';
import type {
  ActivityDateRange,
  ActivityLogFilterOptions,
  ActivityLogFilterState,
} from '../types/activityLog.types';

interface ActivityLogFilterBarProps {
  draft: ActivityLogFilterState;
  options: ActivityLogFilterOptions;
  onChange: (patch: Partial<ActivityLogFilterState>) => void;
  onSubmit: () => void;
  onReset: () => void;
}

const DATE_RANGE_OPTIONS: Array<{ value: ActivityDateRange; label: string }> = [
  { value: 'all', label: 'Toàn bộ thời gian' },
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày gần nhất' },
  { value: '30d', label: '30 ngày gần nhất' },
];

export const ActivityLogFilterBar: FC<ActivityLogFilterBarProps> = ({
  draft,
  options,
  onChange,
  onSubmit,
  onReset,
}) => {
  const branchOptions = [
    { value: 'ALL', label: 'Tất cả chi nhánh' },
    ...options.branches.map((b) => ({ value: b.id, label: b.name })),
  ];

  const actorOptions = [
    { value: 'ALL', label: 'Tất cả nhân viên' },
    ...options.actors.map((a) => ({
      value: a.id,
      label: a.roleLabel ? `${a.name} (${a.roleLabel})` : a.name,
    })),
  ];

  const moduleOptions = [
    { value: 'ALL', label: 'Tất cả chức năng' },
    ...options.modules.map((m) => ({ value: m.value, label: m.label })),
  ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className="so-list-filter">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            flex: 1,
            minWidth: 0,
          }}
        >
          {/* Từ khóa */}
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320, minWidth: 180 }}>
            <Search
              size={14}
              color="#64748b"
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              aria-label="Tìm lịch sử thao tác"
              value={draft.keyword}
              onChange={(e) => onChange({ keyword: e.target.value })}
              placeholder="Tìm nội dung, mã phiếu, nhân viên..."
              style={{
                width: '100%',
                height: 32,
                padding: draft.keyword ? '0 28px 0 30px' : '0 10px 0 30px',
                borderRadius: 6,
                border: draft.keyword ? '1px solid #0d9488' : '1px solid #cbd5e1',
                backgroundColor: draft.keyword ? '#f0fdfa' : '#ffffff',
                fontSize: 12.5,
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {draft.keyword && (
              <button
                type="button"
                onClick={() => onChange({ keyword: '' })}
                title="Xóa từ khóa"
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 18,
                  height: 18,
                  border: 'none',
                  background: 'transparent',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Chi nhánh */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Chi nhánh:
            </span>
            <SelectDropdown
              ariaLabel="Lọc theo chi nhánh"
              value={draft.branchId}
              options={branchOptions}
              minWidth={158}
              active={draft.branchId !== 'ALL'}
              onChange={(val) => onChange({ branchId: val })}
            />
          </div>

          {/* Nhân viên */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Nhân viên:
            </span>
            <SelectDropdown
              ariaLabel="Lọc theo nhân viên"
              value={draft.actorId}
              options={actorOptions}
              minWidth={165}
              active={draft.actorId !== 'ALL'}
              onChange={(val) => onChange({ actorId: val })}
            />
          </div>

          {/* Chức năng */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Chức năng:
            </span>
            <SelectDropdown
              ariaLabel="Lọc theo chức năng"
              value={draft.module}
              options={moduleOptions}
              minWidth={160}
              active={draft.module !== 'ALL'}
              onChange={(val) => onChange({ module: val })}
            />
          </div>

          {/* Thời gian */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Thời gian:
            </span>
            <SelectDropdown
              ariaLabel="Lọc theo thời gian"
              value={draft.dateRange}
              options={DATE_RANGE_OPTIONS}
              minWidth={148}
              active={draft.dateRange !== 'all'}
              onChange={(val) => onChange({ dateRange: val as ActivityDateRange })}
            />
          </div>
        </div>

        <div
          className="so-list-filter-actions"
          style={{
            justifyContent: 'flex-end',
            alignItems: 'center',
            flexWrap: 'nowrap',
            gap: 8,
            marginLeft: 0,
          }}
        >
          <button type="submit" className="so-list-filter-search" style={{ flexShrink: 0 }}>
            <Search size={14} />
            <span>Tìm kiếm</span>
          </button>
          <button type="button" className="so-list-filter-reset" onClick={onReset} style={{ flexShrink: 0 }}>
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
        </div>
      </div>
    </form>
  );
};
