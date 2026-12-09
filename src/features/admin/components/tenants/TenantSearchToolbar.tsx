import { Search } from 'lucide-react';
import type { FC, FormEvent } from 'react';
import type { TenantStatus } from '../../types/admin.types';
import { SelectDropdown, type SelectDropdownOption } from '../../../../components/common/SelectDropdown';

export type FilterStatusType = 'all' | TenantStatus;

interface TenantSearchToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedStatus: FilterStatusType;
  onStatusChange: (status: FilterStatusType) => void;
  selectedPlan: string;
  onPlanChange: (planCode: string) => void;
  planOptions: SelectDropdownOption[];
  onSubmitSearch: () => void;
  isLoading?: boolean;
}

const STATUS_OPTIONS: SelectDropdownOption[] = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Hoạt động' },
  { value: 'expiring', label: 'Sắp hết hạn' },
  { value: 'grace', label: 'Ân hạn' },
  { value: 'pending', label: 'Chờ kích hoạt' },
  { value: 'locked', label: 'Bị khóa' },
];

export const TenantSearchToolbar: FC<TenantSearchToolbarProps> = ({
  searchQuery,
  onSearchChange,
  selectedStatus,
  onStatusChange,
  selectedPlan,
  onPlanChange,
  planOptions,
  onSubmitSearch,
  isLoading = false,
}) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmitSearch();
  };

  const allPlanOptions: SelectDropdownOption[] = [
    { value: 'all', label: 'Tất cả gói dịch vụ' },
    ...planOptions,
  ];

  return (
    <form
      className="plans-toolbar tenant-list-toolbar"
      aria-label="Bộ lọc khách hàng"
      onSubmit={handleSubmit}
    >
      <div className="plans-search" style={{ borderRadius: 8 }}>
        <Search size={16} />
        <input
          aria-label="Tìm khách hàng thuê"
          placeholder="Tìm tên cửa hàng, subdomain, email, mã số thuế..."
          value={searchQuery}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>

      <SelectDropdown
        ariaLabel="Trạng thái khách hàng"
        value={selectedStatus}
        options={STATUS_OPTIONS}
        onChange={(value) => onStatusChange(value as FilterStatusType)}
        minWidth={165}
        triggerStyle={{ height: 38, borderRadius: 8 }}
      />

      <SelectDropdown
        ariaLabel="Gói dịch vụ"
        value={selectedPlan}
        options={allPlanOptions}
        onChange={onPlanChange}
        minWidth={175}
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
