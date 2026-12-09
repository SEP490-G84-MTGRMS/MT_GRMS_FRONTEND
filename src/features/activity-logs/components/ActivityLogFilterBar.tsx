import type { FC, FormEvent } from 'react';
import { RotateCcw, Search } from 'lucide-react';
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
  const actorOptions = [
    { value: 'ALL', label: 'Tất cả (Tôi & nhân viên)' },
    ...options.actors.map((a) => {
      let label = a.name;
      if (a.isCurrentUser) {
        label = `${a.name} (Tôi)`;
      } else if (a.roleLabel) {
        label = `${a.name} (${a.roleLabel})`;
      }
      return { value: a.id, label };
    }),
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
            gap: 12,
            flexWrap: 'wrap',
            flex: 1,
            minWidth: 0,
          }}
        >
          {/* Hoạt động bởi */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
              Hoạt động bởi:
            </span>
            <SelectDropdown
              ariaLabel="Lọc theo người dùng"
              value={draft.actorId}
              options={actorOptions}
              minWidth={210}
              active={draft.actorId !== 'ALL'}
              onChange={(val) => onChange({ actorId: val })}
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
              minWidth={155}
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
