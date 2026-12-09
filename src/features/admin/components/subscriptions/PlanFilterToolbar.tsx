import type { FC, FormEvent } from 'react';
import type { PlanStatus } from '../../types/plan.types';
import { Search } from 'lucide-react';
import { SelectDropdown, type SelectDropdownOption } from '../../../../components/common/SelectDropdown';

interface PlanFilterToolbarProps {
  keyword: string;
  onKeywordChange: (val: string) => void;
  statusFilter: 'all' | PlanStatus;
  onStatusFilterChange: (val: 'all' | PlanStatus) => void;
  onSubmitSearch: () => void;
  isLoading?: boolean;
}

const STATUS_OPTIONS: SelectDropdownOption[] = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'Active', label: 'Đang mở bán' },
  { value: 'Inactive', label: 'Tạm ngừng bán' },
];

export const PlanFilterToolbar: FC<PlanFilterToolbarProps> = ({
  keyword,
  onKeywordChange,
  statusFilter,
  onStatusFilterChange,
  onSubmitSearch,
  isLoading = false,
}) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmitSearch();
  };

  return (
    <form className="plans-toolbar" aria-label="Bộ lọc gói dịch vụ" onSubmit={handleSubmit}>
      <div className="plans-search" style={{ borderRadius: 8 }}>
        <Search size={16} />
        <input
          aria-label="Tìm gói dịch vụ"
          value={keyword}
          onChange={(event) => onKeywordChange(event.target.value)}
          placeholder="Tìm theo tên hoặc mã gói..."
        />
      </div>

      <SelectDropdown
        ariaLabel="Trạng thái mở bán"
        value={statusFilter}
        options={STATUS_OPTIONS}
        onChange={(value) => onStatusFilterChange(value as 'all' | PlanStatus)}
        minWidth={170}
        triggerStyle={{ height: 38, borderRadius: 8 }}
      />

      <div className="plans-toolbar-actions">
        <button
          type="submit"
          className="admin-btn admin-btn-primary admin-btn-square"
          disabled={isLoading}
          style={{ height: 38, padding: '0 18px' }}
        >
          <Search size={14} />
          <span>Tìm kiếm</span>
        </button>
      </div>
    </form>
  );
};
