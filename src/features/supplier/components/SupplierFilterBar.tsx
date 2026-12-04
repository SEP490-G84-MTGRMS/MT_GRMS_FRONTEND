import { useEffect, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Download, RotateCcw, Search } from 'lucide-react';
import type { SupplierFilterState } from '../types/supplier.types';

interface Props {
  filters: SupplierFilterState;
  onSearch: (filters: SupplierFilterState) => void;
  onReset: () => void;
  onExportExcel?: () => void;
  excelBusy?: boolean;
}

type FilterDraft = {
  code: string;
  name: string;
  phone: string;
  status: string;
};

const EMPTY_DRAFT: FilterDraft = { code: '', name: '', phone: '', status: '' };

/** Lấy giá trị đang áp dụng để hiển thị vào các ô nhập thông thường. */
function toDraft(filters: SupplierFilterState): FilterDraft {
  return {
    code: filters.code || '',
    name: filters.name || '',
    phone: filters.phone || '',
    status: filters.status || '',
  };
}

/** Thanh lọc NCC: nhập mã, tên, SĐT và chọn trạng thái; chỉ áp dụng khi tìm kiếm hoặc nhấn Enter. */
export const SupplierFilterBar: FC<Props> = ({ filters, onSearch, onReset, onExportExcel, excelBusy = false }) => {
  const [draft, setDraft] = useState<FilterDraft>(() => toDraft(filters));

  /** Đồng bộ các ô nhập khi trang cha đổi hoặc đặt lại bộ lọc. */
  useEffect(() => {
    setDraft(toDraft(filters));
  }, [filters]);

  /** Gửi các giá trị đơn đã trim cho trang cha, bỏ bộ lọc thẻ cũ và tìm lại từ trang 1. */
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch({
      ...filters,
      code: draft.code.trim(),
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      status: draft.status,
      branchId: filters.branchId,
      searchTerm: '',
      contactPerson: '',
      codes: [],
      names: [],
      phones: [],
      contactPersons: [],
      supplierIds: undefined,
      productIds: undefined,
      tags: [],
      pageIndex: 1,
    });
  };

  /** Xóa ngay dữ liệu đang nhập và yêu cầu trang cha tải lại danh sách với bộ lọc mặc định. */
  const handleReset = () => {
    setDraft({ ...EMPTY_DRAFT });
    onReset();
  };

  return (
    <form className="so-list-filter supplier-simple-filter" onSubmit={handleSubmit} aria-label="Bộ lọc nhà cung cấp">
      <div className="supplier-simple-filter-grid">
        <div className="supplier-simple-filter-field">
          <label htmlFor="supplier-filter-code">Mã NCC:</label>
          <input id="supplier-filter-code" type="text" placeholder="Nhập mã nhà cung cấp"
            value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} />
        </div>
        <div className="supplier-simple-filter-field">
          <label htmlFor="supplier-filter-name">Tên NCC:</label>
          <input id="supplier-filter-name" type="text" placeholder="Nhập tên nhà cung cấp"
            value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </div>
        <div className="supplier-simple-filter-field">
          <label htmlFor="supplier-filter-phone">SĐT:</label>
          <input id="supplier-filter-phone" type="text" inputMode="tel" placeholder="Nhập số điện thoại"
            value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
        </div>
        <div className="supplier-simple-filter-field">
          <label htmlFor="supplier-filter-status">Trạng thái:</label>
          <select id="supplier-filter-status" value={draft.status}
            onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            <option value="Active">Đang hợp tác</option>
            <option value="Inactive">Ngừng hợp tác</option>
          </select>
        </div>
        <div className="so-list-filter-actions supplier-simple-filter-actions">
          {onExportExcel && (
            <button type="button" className="so-list-filter-reset" onClick={onExportExcel} disabled={excelBusy}>
              <Download size={13} />
              <span>{excelBusy ? 'Đang xuất...' : 'Xuất Excel'}</span>
            </button>
          )}
          <button type="submit" className="so-list-filter-search">
            <Search size={14} /><span>Tìm kiếm</span>
          </button>
          <button type="button" className="so-list-filter-reset" onClick={handleReset}>
            <RotateCcw size={13} /><span>Đặt lại</span>
          </button>
        </div>
      </div>
    </form>
  );
};
