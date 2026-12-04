import type { SupplierStatus } from './supplier.types';

/** Dữ liệu backend trả về cho màn hình danh sách và hồ sơ nhà cung cấp. */
export interface SupplierResponseDto {
  branchId?: string | null; // Chi nhánh sở hữu NCC; có thể trống với hồ sơ cũ.
  branchName?: string | null; // Tên chi nhánh hiển thị trên hồ sơ.
  id: string; // ID định danh của bản ghi.
  code: string; // Mã NCC; request thêm mới có thể bỏ trống để backend tự sinh.
  name: string; // Tên nhà cung cấp.
  tradeName?: string | null; // Tên thương mại của nhà cung cấp; có thể để trống.
  status: 1 | 2 | SupplierStatus; // Trạng thái nhà cung cấp: 1 = hoạt động, 2 = ngừng giao dịch.
  contactPerson: string; // Tên người liên hệ của nhà cung cấp.
  phone: string; // Số điện thoại liên hệ.
  email?: string | null; // Email liên hệ; API tạo và cập nhật hiện yêu cầu email hợp lệ.
  address?: string | null; // Địa chỉ nhà cung cấp.
  currentDebt: number; // Dư nợ hiện tại tính từ tổng Amount nhân Direction của lịch sử công nợ; không lưu trên Supplier.
  overdueDebt: number; // Phần dư nợ quá hạn tính theo lịch sử và ngày đến hạn của phiếu nhập.

  taxCode?: string | null; // Mã số thuế; khi nhập phải đúng định dạng 10 hoặc 13 chữ số theo validator.
  companyName?: string | null; // Tên công ty dùng khi xuất hóa đơn VAT.
  invoiceAddress?: string | null; // Địa chỉ dùng khi xuất hóa đơn VAT.
  bankName?: string | null; // Tên ngân hàng của nhà cung cấp.
  bankAccountNumber?: string | null; // Số tài khoản ngân hàng; tên trường dùng trong contract API.
  bankAccountHolder?: string | null; // Tên chủ tài khoản ngân hàng; tên trường dùng trong contract API.
  notes?: string | null; // Ghi chú về nhà cung cấp; tên trường dùng trong contract API.
  createdAt: string; // Thời điểm tạo bản ghi, sử dụng giờ UTC.
}

/** Dữ liệu gửi lên API thêm NCC; tên trường khớp CreateSupplierCommand của backend. */
export interface CreateSupplierRequestDto {
  branchId?: string; // Bắt buộc chọn chi nhánh khi gửi yêu cầu tạo mới.
  code?: string; // Mã NCC; request thêm mới có thể bỏ trống để backend tự sinh.
  name: string; // Tên nhà cung cấp.
  tradeName?: string; // Tên thương mại của nhà cung cấp; có thể để trống.

  status: number; // Trạng thái nhà cung cấp: 1 = hoạt động, 2 = ngừng giao dịch.
  contactPerson: string; // Tên người liên hệ của nhà cung cấp.
  phone: string; // Số điện thoại liên hệ.
  email?: string; // Email liên hệ; API tạo và cập nhật hiện yêu cầu email hợp lệ.
  taxCode?: string; // Mã số thuế; khi nhập phải đúng định dạng 10 hoặc 13 chữ số theo validator.
  address?: string; // Địa chỉ nhà cung cấp.
  bankName?: string; // Tên ngân hàng của nhà cung cấp.
  bankAccountNumber?: string; // Số tài khoản ngân hàng; tên trường dùng trong contract API.
  bankAccountHolder?: string; // Tên chủ tài khoản ngân hàng; tên trường dùng trong contract API.
  notes?: string; // Ghi chú về nhà cung cấp; tên trường dùng trong contract API.

}
