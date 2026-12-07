import React, { useState } from 'react';
import { Pencil, Loader2 } from 'lucide-react';
import type { Employee } from '../../../types';
import { employeeApi } from '../../../api/employeeApi';
import { CreateUserModal } from '../identity-account/CreateUserModal';
import '../../../css/components/EmployeeDetailModal.css';

interface EmployeeDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  onEdit?: (employee: Employee) => void;
  onToggleStatus: (employeeId: string) => void;
  onDelete?: (employeeId: string) => void;
  initialTab?: 'info' | 'schedule' | 'salary' | 'payslip' | 'debt';
}

/**
 * Modal hiển thị chi tiết hồ sơ nhân viên (Thông tin cá nhân, công việc, ngân hàng và thiết lập lương).
 * Hỗ trợ đồng bộ dữ liệu mới nhất từ API, cấp tài khoản đăng nhập, đổi trạng thái làm việc và chỉnh sửa/xóa hồ sơ.
 */
export const EmployeeDetailModal: React.FC<EmployeeDetailModalProps> = ({
  isOpen,
  onClose,
  employee: initialEmployee,
  onEdit,
  onToggleStatus,
  onDelete,
  initialTab = 'info',
}) => {
  const [detail, setDetail] = useState<Employee | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** Tải thông tin chi tiết đầy đủ của nhân viên (`GET /api/employees/{id}`) để đồng bộ modal 360° */
  const fetchDetail = React.useCallback(async (id: string) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await employeeApi.getEmployeeById(id);
      setDetail(data);
    } catch (err: any) {
      console.error('Lỗi khi tải chi tiết nhân viên từ backend:', err);
      setLoadError(err?.message || 'Không thể tải thông tin chi tiết từ hệ thống.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isOpen && initialEmployee?.id) {
      setDetail(initialEmployee);
      fetchDetail(initialEmployee.id);
    } else if (!isOpen) {
      setDetail(null);
      setLoadError(null);
    }
  }, [isOpen, initialEmployee?.id, fetchDetail]);

  /** Đồng bộ lại trạng thái làm việc trong modal khi danh sách cha cập nhật (Ngừng làm việc / Kích hoạt lại) */
  React.useEffect(() => {
    if (!isOpen || !initialEmployee) return;
    setDetail((prev) => {
      if (!prev || prev.id !== initialEmployee.id || prev.status === initialEmployee.status) {
        return prev;
      }
      return { ...prev, status: initialEmployee.status };
    });
  }, [isOpen, initialEmployee?.id, initialEmployee?.status]);

  const employee = detail || initialEmployee;

  const [activeTab, setActiveTab] = useState<'info' | 'salary'>(
    initialTab === 'salary' ? 'salary' : 'info'
  );

  React.useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab === 'salary' ? 'salary' : 'info');
    }
  }, [isOpen, initialTab]);
  const [showCreateUser, setShowCreateUser] = useState(false);

  if (!isOpen || !employee) return null;

  /** Định dạng số tiền sang chuỗi VNĐ */
  const formatVND = (num?: number) => {
    if (num === undefined || num === null) return '0 ₫';
    return `${num.toLocaleString('vi-VN')} ₫`;
  };

  /** Chuyển chuỗi ngày ISO (`yyyy-MM-dd`) sang định dạng hiển thị `dd/MM/yyyy` */
  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return 'Chưa cập nhật';
    try {
      const clean = dateStr.split('T')[0];
      const parts = clean.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  return (
    <>
      <div className="emp-modal-overlay">
        <div className="emp-modal-card">
          {/* Header Bar */}
          <div className="emp-modal-header edm-header">
            <div className="edm-header-profile">
              <div className="emp-avatar-cell edm-avatar">
                {employee.avatarUrl ? (
                  <img src={employee.avatarUrl} alt={employee.fullName} />
                ) : (
                  <span>{employee.fullName.charAt(0)}</span>
                )}
              </div>
              <div>
                <div className="edm-name-row">
                  <h3 className="edm-name-title">{employee.fullName}</h3>
                  <span
                    className={`emp-status-pill ${employee.status === 'active' ? 'active' : 'inactive'}`}
                  >
                    {employee.status === 'active' ? 'Đang làm việc' : 'Đã nghỉ'}
                  </span>
                </div>
                <div className="edm-meta-row">
                  <span>Mã NV: <b>{employee.employeeCode}</b></span>
                  <span>&bull;</span>
                  <span>SĐT: <b>{employee.phone}</b></span>
                  <span>&bull;</span>
                  <span>Chi nhánh: <b>{employee.workingBranchNames?.join(', ') || 'Chưa phân bổ'}</b></span>
                  {isLoading && (
                    <span className="edm-sync-indicator">
                      <Loader2 size={13} className="animate-spin" /> Đang đồng bộ từ hệ thống...
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="edm-header-right">
              <div className="edm-debt-summary">
                <div className="edm-debt-label">NỢ & TẠM ỨNG</div>
                <div className={`emp-debt-value edm-debt-value ${employee.debtAmount === 0 ? 'zero' : ''}`}>
                  {formatVND(employee.debtAmount)}
                </div>
              </div>
              <button type="button" className="emp-modal-close-btn" onClick={onClose}>
                &times;
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="emp-modal-tabs">
            <button
              type="button"
              className={`emp-modal-tab-btn ${activeTab === 'info' ? 'active' : ''}`}
              onClick={() => setActiveTab('info')}
            >
              Thông tin
            </button>
            <button
              type="button"
              className={`emp-modal-tab-btn ${activeTab === 'salary' ? 'active' : ''}`}
              onClick={() => setActiveTab('salary')}
            >
              Thiết lập lương
            </button>
          </div>

          {/* Body Content */}
          <div className="emp-modal-body">
            {loadError && (
              <div className="edm-load-error">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => initialEmployee?.id && fetchDetail(initialEmployee.id)}
                  className="edm-retry-btn"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* TAB 1: THÔNG TIN */}
            {activeTab === 'info' && (
              <div className="emp-grid-3">
                {/* Cột 1: Liên hệ & Cá nhân */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin liên hệ & Cá nhân</div>
                  <div className="edm-info-list">
                    <div>
                      <span className="edm-field-label">Số điện thoại:</span>
                      <div className="edm-field-value">{employee.phone}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">Email:</span>
                      <div className="edm-field-value">{employee.email || 'Chưa cập nhật'}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">Giới tính:</span>
                      <div className="edm-field-value">
                        {employee.gender === 'female' ? 'Nữ' : employee.gender === 'male' ? 'Nam' : 'Chưa cập nhật'}
                      </div>
                    </div>
                    <div>
                      <span className="edm-field-label">Ngày sinh:</span>
                      <div className="edm-field-value">{formatDateDisplay(employee.dateOfBirth)}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">CMND / CCCD:</span>
                      <div className="edm-field-value">{employee.citizenId || 'Chưa cập nhật'}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">Địa chỉ thường trú:</span>
                      <div className="edm-field-value">
                        {employee.address || 'Chưa cập nhật'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cột 2: Công việc */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin công việc</div>
                  <div className="edm-info-list">
                    <div>
                      <span className="edm-field-label">Chi nhánh làm việc:</span>
                      <div className="edm-field-value">
                        {employee.workingBranchNames?.join(', ') || 'Chưa phân bổ'}
                      </div>
                    </div>
                    <div>
                      <span className="edm-field-label">Ngày bắt đầu làm:</span>
                      <div className="edm-field-value">{formatDateDisplay(employee.startDate)}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">Tài khoản phần mềm:</span>
                      <div className="edm-account-row">
                        <span className="edm-field-value">{employee.userName || 'Chưa cấp tài khoản'}</span>
                        {!employee.userName && (
                          <button
                            type="button"
                            onClick={() => setShowCreateUser(true)}
                            className="edm-create-account-btn"
                          >
                            + Cấp tài khoản
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cột 3: Ngân hàng & Ghi chú */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Tài khoản thanh toán & Ghi chú</div>
                  <div className="edm-info-list">
                    <div>
                      <span className="edm-field-label">Số tài khoản:</span>
                      <div className="edm-field-value edm-field-value--spaced">
                        {employee.bankAccountNumber || 'Chưa cập nhật'}
                      </div>
                    </div>
                    <div>
                      <span className="edm-field-label">Ngân hàng:</span>
                      <div className="edm-field-value">{employee.bankName || 'Chưa cập nhật'}</div>
                    </div>
                    <div>
                      <span className="edm-field-label">Chủ tài khoản:</span>
                      <div className="edm-field-value">{employee.bankAccountHolder || employee.fullName}</div>
                    </div>
                    <div className="edm-note-block">
                      <span className="edm-field-label">Ghi chú nhân sự:</span>
                      <div className={`edm-note-text ${employee.note ? '' : 'edm-note-text--empty'}`}>
                        {employee.note || 'Không có ghi chú.'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: THIẾT LẬP LƯƠNG */}
            {activeTab === 'salary' && (
              <div>
                <div className="emp-section-card">
                  <div className="emp-section-title">
                    <span>Mức lương chính hiện hành</span>
                    {onEdit && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-outline-teal edm-adjust-salary-btn"
                        onClick={() => onEdit(employee)}
                      >
                        <Pencil size={13} />
                        <span>Điều chỉnh mức lương</span>
                      </button>
                    )}
                  </div>
                  <div className="emp-grid-2 edm-salary-grid">
                    <div>
                      <span className="edm-field-label">Hình thức tính lương:</span>
                      <div className="edm-salary-value">
                        {employee.salaryConfig?.salaryType === 'monthly'
                          ? 'Cố định hàng tháng'
                          : employee.salaryConfig?.salaryType === 'hourly'
                            ? 'Theo giờ làm việc'
                            : 'Theo ca làm việc'}
                      </div>
                    </div>
                    <div>
                      <span className="edm-field-label">Mức lương cơ bản:</span>
                      <div className="edm-salary-highlight">
                        {formatVND(employee.salaryConfig?.baseSalary)}
                      </div>
                    </div>
                  </div>
                  {employee.salaryConfig?.salaryType === 'monthly' && (
                    <div className="emp-grid-2 edm-insurance-grid">
                      <div>
                        <span className="edm-field-label">Hợp đồng lao động (BHXH/BHYT/BHTN):</span>
                        <div className="edm-salary-value">
                          {employee.salaryConfig?.hasLaborContract ? 'Có tham gia (10.5%)' : 'Không tham gia'}
                        </div>
                      </div>
                      {employee.salaryConfig?.hasLaborContract && (
                        <div>
                          <span className="edm-field-label">Mức lương đóng bảo hiểm:</span>
                          <div className="edm-insurance-value">
                            {formatVND(employee.salaryConfig?.insuranceBaseSalary ?? employee.salaryConfig?.baseSalary)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="emp-section-card">
                  <div className="emp-section-title">Hệ số làm thêm giờ (OT)</div>
                  <div className="emp-grid-2">
                    <div>
                      <span className="edm-field-label edm-field-label--sm">Ngày thường:</span>
                      <div className="edm-field-value">{employee.salaryConfig?.otWeekday || '150%'}</div>
                    </div>
                    <div>
                      <span className="edm-field-label edm-field-label--sm">Chủ nhật / Nghỉ tuần:</span>
                      <div className="edm-field-value">{employee.salaryConfig?.otSunday || '200%'}</div>
                    </div>
                  </div>
                </div>

                <div className="emp-section-card">
                  <div className="emp-section-title edm-section-title--between">
                    <span>Các khoản phụ cấp áp dụng</span>
                    <span className="edm-allowance-total">
                      Tổng:{' '}
                      {formatVND(
                        (employee.salaryConfig?.allowances || [])
                          .filter((a) => a.enabled)
                          .reduce((sum, a) => sum + (Number(a.amount) || 0), 0)
                      )}{' '}
                      đ
                    </span>
                  </div>
                  <table className="emp-table edm-allowance-table">
                    <thead>
                      <tr>
                        <th>Tên phụ cấp</th>
                        <th className="align-right edm-allowance-col-amount">Mức phụ cấp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {employee.salaryConfig?.allowances?.filter((a) => a.enabled).length ? (
                        employee.salaryConfig.allowances
                          .filter((a) => a.enabled)
                          .map((a, idx) => (
                            <tr key={a.id || idx}>
                              <td className="edm-allowance-name">{a.name}</td>
                              <td className="align-right edm-allowance-amount">
                                {formatVND(a.amount)} đ
                              </td>
                            </tr>
                          ))
                      ) : (
                        <tr>
                          <td colSpan={2} className="edm-allowance-empty">
                            Không có phụ cấp nào đang áp dụng cho nhân viên này
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="emp-modal-footer">
            {onDelete && (
              <button
                type="button"
                className="emp-btn emp-btn-danger-outline edm-delete-btn"
                onClick={() => {
                  onDelete(employee.id);
                }}
              >
                Xóa nhân viên
              </button>
            )}
            <button
              type="button"
              className={`emp-btn ${employee.status === 'active' ? 'emp-btn-danger-outline' : 'emp-btn-secondary'
                }`}
              onClick={() => onToggleStatus(employee.id)}
            >
              {employee.status === 'active' ? 'Ngừng làm việc' : 'Kích hoạt lại'}
            </button>
            {onEdit && (
              <button
                type="button"
                className="emp-btn emp-btn-outline-teal"
                onClick={() => onEdit(employee)}
              >
                Cập nhật
              </button>
            )}
            <button type="button" className="emp-btn emp-btn-secondary" onClick={onClose}>
              Đóng chi tiết
            </button>
          </div>
        </div>
      </div>

      {employee && (
        <CreateUserModal
          isOpen={showCreateUser}
          onClose={() => setShowCreateUser(false)}
          employeeId={employee.id}
          employeeName={employee.fullName}
          employeeCode={employee.employeeCode}
          phone={employee.phone}
          initialUsername={employee.userName}
          branchName={employee.salaryBranchName}
          onSuccess={(u) => {
            setDetail((prev) => (prev ? { ...prev, userId: u.id, userName: u.username } : prev));
            setShowCreateUser(false);
          }}
        />
      )}
    </>
  );
};
