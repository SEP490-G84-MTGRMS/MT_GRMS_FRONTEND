/**
 * Modal cấp mới và cập nhật tài khoản đăng nhập hệ thống (Identity) cho nhân viên.
 * Hỗ trợ hai chế độ hoạt động:
 * - Gọi API trực tiếp (`employeeId` đã tồn tại và `deferSave` không bật) để tạo/cập nhật tài khoản Identity.
 * - Lưu tạm (`deferSave = true` hoặc chưa có `employeeId`) để trả thông tin về form tạo nhân viên xử lý sau.
 */
import React, { useState, useEffect, useMemo } from 'react';
import { X, Eye, EyeOff, User, AlertCircle, CheckCircle2, Loader2, Info } from 'lucide-react';
import { employeeApi } from '../../../api/employeeApi';
import {
  validateDisplayName,
  validateUsername,
  validatePassword,
  validateConfirmPassword,
} from './createUserValidators';
import '../../../css/components/CreateUserModal.css';

/**
 * Props đầu vào cho component `CreateUserModal`.
 */
export interface CreateUserModalProps {
  /** Trạng thái đóng/mở của modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** ID nhân viên trong CSDL (nếu chưa có nghĩa là nhân viên đang tạo mới) */
  employeeId?: string;
  /** Họ và tên nhân viên dùng để hiển thị banner và điền sẵn tên hiển thị */
  employeeName?: string;
  /** Mã nhân viên hiển thị trên banner thông tin */
  employeeCode?: string;
  /** Số điện thoại nhân viên dùng để gợi ý tên đăng nhập khi cấp mới */
  phone?: string;
  /** Tên đăng nhập hiện có; nếu có giá trị thì modal tự chuyển sang chế độ cập nhật */
  initialUsername?: string;
  /** Tên chi nhánh làm việc hiển thị trên banner thông tin */
  branchName?: string;
  /** Khi bật (`true`), không gọi API ngay mà trả dữ liệu tài khoản tạm qua `onSuccess` */
  deferSave?: boolean;
  /** Callback trả về thông tin tài khoản sau khi cấp mới/cập nhật (hoặc lưu tạm) thành công */
  onSuccess: (user: { id: string; username: string; role: string; displayName?: string; password?: string }) => void;
}

/**
 * Component Modal quản lý toàn bộ state, kiểm tra hợp lệ theo thời gian thực và luồng submit
 * cấp mới / cập nhật tài khoản đăng nhập (Identity) cho nhân viên.
 */
export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  isOpen,
  onClose,
  employeeId,
  employeeName,
  employeeCode,
  phone,
  initialUsername,
  branchName,
  deferSave,
  onSuccess,
}) => {
  // === Trạng thái các trường nhập liệu và điều khiển hiển thị ===
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // === Trạng thái gửi form, thông báo phản hồi và theo dõi tương tác ===
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  /** Xác định chế độ cập nhật khi nhân viên đã có sẵn `initialUsername` */
  const isUpdateMode = Boolean(initialUsername && initialUsername.trim());

  /**
   * Đánh dấu một trường đã được người dùng tương tác để kích hoạt hiển thị lỗi inline.
   *
   * @param field Tên trường cần đánh dấu (`displayName`, `username`, `password`, `confirmPassword`).
   */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  /**
   * Khởi tạo lại toàn bộ state của biểu mẫu mỗi khi modal được mở lại
   * hoặc thông tin nhân viên đầu vào thay đổi.
   */
  useEffect(() => {
    if (!isOpen) return;

    // Bước 1: Nạp tên hiển thị và gợi ý tên đăng nhập từ tài khoản hiện có hoặc số điện thoại
    setDisplayName(employeeName || '');

    if (initialUsername && initialUsername.trim()) {
      setUsername(initialUsername.trim());
    } else if (phone && phone.trim()) {
      setUsername(phone.trim().replace(/[^0-9+]/g, ''));
    } else {
      setUsername('');
    }

    // Bước 2: Reset mật khẩu, trạng thái ẩn/hiện mật khẩu, thông báo và cờ validation
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(false);
    setTouched({});
    setHasSubmitted(false);
  }, [isOpen, employeeName, phone, initialUsername]);

  // === Tính toán lỗi kiểm tra hợp lệ realtime cho từng trường ===
  /** Lỗi hợp lệ của tên hiển thị */
  const displayNameError = useMemo(() => validateDisplayName(displayName), [displayName]);
  /** Lỗi hợp lệ của tên đăng nhập */
  const usernameError = useMemo(() => validateUsername(username), [username]);
  /** Lỗi hợp lệ của mật khẩu (phụ thuộc chế độ cấp mới / cập nhật) */
  const passwordError = useMemo(() => validatePassword(password, isUpdateMode), [password, isUpdateMode]);
  /** Lỗi hợp lệ của trường xác nhận mật khẩu */
  const confirmPasswordError = useMemo(
    () => validateConfirmPassword(password, confirmPassword, isUpdateMode),
    [password, confirmPassword, isUpdateMode]
  );

  /**
   * Kiểm tra tuần tự 4 trường (Tên hiển thị, Tên đăng nhập, Mật khẩu, Xác nhận mật khẩu) trước khi gửi.
   * Nếu có lỗi đầu tiên, cập nhật `errorMessage` và dừng submit.
   *
   * @returns `true` nếu toàn bộ dữ liệu hợp lệ, ngược lại `false`.
   */
  const validate = (): boolean => {
    // Bước 1: Kiểm tra tuần tự 4 trường bắt buộc và dừng ngay tại lỗi đầu tiên
    if (displayNameError) {
      setErrorMessage(displayNameError);
      return false;
    }
    if (usernameError) {
      setErrorMessage(usernameError);
      return false;
    }
    if (passwordError) {
      setErrorMessage(passwordError);
      return false;
    }
    if (confirmPasswordError) {
      setErrorMessage(confirmPasswordError);
      return false;
    }
    return true;
  };

  /**
   * Xử lý submit cấp mới hoặc cập nhật tài khoản Identity:
   * - Khi đã có `employeeId` và `!deferSave`: gọi `updateIdentityAccount` (fallback sang `createIdentityAccount` nếu chưa tồn tại) hoặc `createIdentityAccount`.
   * - Khi `deferSave = true` (đang tạo mới NV chưa lưu DB): trả thông tin tài khoản tạm về `EmployeeFormModal` để cấp sau khi tạo hồ sơ.
   * - Chuẩn hóa mã lỗi trùng tên đăng nhập (`DUPLICATE_USERNAME`) / xung đột (`CONFLICT`) để hiển thị rõ trên form.
   *
   * @param e Sự kiện submit của thẻ `<form>`.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    // Bước 1: Chặn reload trang và kiểm tra hợp lệ toàn bộ dữ liệu biểu mẫu
    e.preventDefault();
    setHasSubmitted(true);
    if (!validate()) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      // Bước 2: Chuẩn hóa tên đăng nhập (chữ thường), tên hiển thị và vai trò mặc định STAFF
      const trimmedUsername = username.trim().toLowerCase();
      const trimmedDisplayName = displayName.trim();
      const defaultRole = 'STAFF';

      // Bước 3: Nếu nhân viên đã tồn tại và không hoãn lưu, gọi API cập nhật/cấp mới tài khoản trực tiếp
      if (employeeId && !deferSave) {
        let res: { userId: string; username: string; role: string };

        if (isUpdateMode) {
          try {
            res = await employeeApi.updateIdentityAccount(employeeId, {
              username: trimmedUsername,
              password,
              role: 'STAFF',
              displayName: trimmedDisplayName,
            });
          } catch {
            res = await employeeApi.createIdentityAccount(employeeId, {
              username: trimmedUsername,
              password: password || 'Staff@123456',
              role: 'STAFF',
              displayName: trimmedDisplayName,
            });
          }
        } else {
          res = await employeeApi.createIdentityAccount(employeeId, {
            username: trimmedUsername,
            password,
            role: 'STAFF',
            displayName: trimmedDisplayName,
          });
        }

        setSuccessMessage(isUpdateMode ? 'Cập nhật tài khoản thành công!' : 'Cấp tài khoản đăng nhập thành công!');
        setTimeout(() => {
          onSuccess({
            id: res.userId,
            username: res.username || trimmedUsername,
            role: defaultRole,
            displayName: trimmedDisplayName,
            password,
          });
          onClose();
        }, 600);
      } else {
        // Bước 4: Chế độ lưu tạm (nhân viên chưa tạo trong DB) — trả thông tin tài khoản về form cha
        setSuccessMessage(isUpdateMode ? 'Cập nhật tài khoản thành công!' : 'Cấp tài khoản thành công!');
        setTimeout(() => {
          onSuccess({
            id: `temp_${Date.now()}`,
            username: trimmedUsername,
            role: defaultRole,
            displayName: trimmedDisplayName,
            password,
          });
          onClose();
        }, 400);
      }
    } catch (err: any) {
      // Bước 5: Chuẩn hóa các mã lỗi nghiệp vụ (trùng username, đã cấp tài khoản, lỗi validation) để hiển thị
      console.error('Lỗi khi thao tác tài khoản Identity cho nhân viên:', err);
      const code = err?.response?.data?.errorCode;
      let msg = err?.response?.data?.message || err?.message || 'Thao tác tài khoản đăng nhập thất bại.';

      if (code === 'DUPLICATE_USERNAME') {
        msg = `Tên đăng nhập '${username.trim()}' đã có người sử dụng. Vui lòng chọn tên khác!`;
      } else if (code === 'CONFLICT') {
        msg = 'Nhân viên này đã được cấp tài khoản đăng nhập trước đó.';
      } else if (err?.response?.data?.errors) {
        const errorEntries = Object.entries(err.response.data.errors);
        if (errorEntries.length > 0) {
          const firstErr: any = errorEntries[0][1];
          msg = Array.isArray(firstErr) ? firstErr[0] : String(firstErr);
        }
      }

      setErrorMessage(msg);
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="emp-modal-overlay cum-overlay"
      onClick={onClose}
    >
      <div
        className="emp-modal-card cum-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Phần tiêu đề Modal */}
        <div className="cum-header">
          <div className="cum-header-left">
            <div className="cum-header-icon">
              <User size={20} />
            </div>
            <div>
              <h3 className="cum-header-title">
                {isUpdateMode ? 'Cập nhật tài khoản đăng nhập' : 'Cấp tài khoản đăng nhập'}
              </h3>
              <p className="cum-header-subtitle">
                {isUpdateMode
                  ? 'Thay đổi thông tin tài khoản hoặc đặt lại mật khẩu cho nhân viên'
                  : 'Tạo thông tin đăng nhập hệ thống MT-GRMS cho nhân viên'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="cum-close-btn"
          >
            <X size={18} />
          </button>
        </div>

        {/* Nội dung biểu mẫu nhập thông tin tài khoản */}
        <form onSubmit={handleSubmit} className="cum-form">
          <div className="cum-body">
            {/* Banner Thông tin nhân viên */}
            {(employeeName || employeeCode || branchName) && (
              <div className="cum-employee-banner">
                <div>
                  <span className="cum-employee-name">{employeeName || 'Nhân viên'}</span>
                  {employeeCode && <span className="cum-employee-code">({employeeCode})</span>}
                </div>
                {branchName && <div className="cum-employee-branch">{branchName}</div>}
              </div>
            )}

            {/* Thông báo lỗi */}
            {errorMessage && (
              <div className="cum-alert cum-alert--error">
                <AlertCircle size={16} className="cum-alert-icon cum-alert-icon--top" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Thông báo thành công */}
            {successMessage && (
              <div className="cum-alert cum-alert--success">
                <CheckCircle2 size={16} className="cum-alert-icon" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Lưu ý nếu nhân viên chưa lưu */}
            {!employeeId && (
              <div className="cum-alert cum-alert--warning">
                <Info size={15} className="cum-alert-icon cum-alert-icon--top" />
                <span>
                  Nhân viên đang tạo mới. Tên tài khoản sẽ được tạm lưu và cấp chính thức sau khi bạn lưu hồ sơ nhân viên.
                </span>
              </div>
            )}

            {/* Trường nhập Tên hiển thị */}
            <div>
              <div className="cum-field-header">
                <label className="cum-field-label">
                  Tên hiển thị <span className="cum-required">*</span>
                </label>
                <span className={`cum-char-count ${displayName.length > 100 ? 'cum-char-count--over' : ''}`}>
                  {displayName.length}/100
                </span>
              </div>
              <div className="cum-input-wrap">
                <input
                  type="text"
                  placeholder="VD: Nguyễn Văn A"
                  value={displayName}
                  maxLength={100}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (!touched.displayName) markTouched('displayName');
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onBlur={() => {
                    setDisplayName((prev) => prev.replace(/\s+/g, ' ').trim());
                    markTouched('displayName');
                  }}
                  disabled={isSubmitting}
                  required
                  className={`cum-input ${(touched.displayName || hasSubmitted) && displayNameError ? 'cum-input--error' : ''}`}
                />
              </div>
              {(touched.displayName || hasSubmitted) && displayNameError && (
                <div className="cum-field-error">
                  <span>•</span> {displayNameError}
                </div>
              )}
            </div>

            {/* Trường nhập Tên đăng nhập */}
            <div>
              <div className="cum-field-header">
                <label className="cum-field-label">
                  Tên đăng nhập <span className="cum-required">*</span>
                </label>
                <span className={`cum-char-count ${username.length > 50 ? 'cum-char-count--over' : ''}`}>
                  {username.length}/50
                </span>
              </div>
              <div className="cum-input-wrap">
                <input
                  type="text"
                  placeholder="VD: cashier_lan hoặc nv001"
                  value={username}
                  maxLength={50}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase());
                    if (!touched.username) markTouched('username');
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onBlur={() => markTouched('username')}
                  disabled={isSubmitting}
                  required
                  className={`cum-input ${(touched.username || hasSubmitted) && usernameError ? 'cum-input--error' : ''}`}
                />
              </div>
              {(touched.username || hasSubmitted) && usernameError ? (
                <div className="cum-field-error">
                  <span>•</span> {usernameError}
                </div>
              ) : (
                <span className="cum-field-hint">
                  Từ 3 - 50 ký tự, chỉ gồm chữ cái không dấu (a-z), chữ số (0-9), dấu chấm, gạch dưới/ngang.
                </span>
              )}
            </div>

            {/* Trường nhập Mật khẩu */}
            <div>
              <div className="cum-field-header">
                <label className="cum-field-label">
                  {isUpdateMode ? 'Mật khẩu mới' : 'Mật khẩu khởi tạo'}{' '}
                  {!isUpdateMode ? (
                    <span className="cum-required">*</span>
                  ) : (
                    <span className="cum-label-hint">(Để trống nếu không đổi)</span>
                  )}
                </label>
                <span className={`cum-char-count ${password.length > 64 ? 'cum-char-count--over' : ''}`}>
                  {password.length}/64
                </span>
              </div>
              <div className="cum-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={
                    isUpdateMode
                      ? 'Nhập mật khẩu mới nếu muốn thay đổi'
                      : '8–64 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt'
                  }
                  value={password}
                  maxLength={64}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (!touched.password) markTouched('password');
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onBlur={() => markTouched('password')}
                  disabled={isSubmitting}
                  required={!isUpdateMode}
                  className={`cum-input cum-input--password ${(touched.password || hasSubmitted) && passwordError ? 'cum-input--error' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="cum-password-toggle"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {(touched.password || hasSubmitted) && passwordError ? (
                <div className="cum-field-error">
                  <span>•</span> {passwordError}
                </div>
              ) : (
                <span className="cum-field-hint">
                  8–64 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt và không có khoảng trắng.
                </span>
              )}
            </div>

            {/* Trường nhập Xác nhận mật khẩu */}
            <div>
              <div className="cum-field-header">
                <label className="cum-field-label">
                  {isUpdateMode ? 'Xác nhận mật khẩu mới' : 'Xác nhận mật khẩu'}{' '}
                  {!isUpdateMode && <span className="cum-required">*</span>}
                </label>
                <span className={`cum-char-count ${confirmPassword.length > 64 ? 'cum-char-count--over' : ''}`}>
                  {confirmPassword.length}/64
                </span>
              </div>
              <div className="cum-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder={isUpdateMode ? 'Nhập lại mật khẩu mới nếu thay đổi' : 'Nhập lại mật khẩu khởi tạo'}
                  value={confirmPassword}
                  maxLength={64}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (!touched.confirmPassword) markTouched('confirmPassword');
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onBlur={() => markTouched('confirmPassword')}
                  disabled={isSubmitting}
                  required={!isUpdateMode}
                  className={`cum-input cum-input--password ${(touched.confirmPassword || hasSubmitted) && confirmPasswordError ? 'cum-input--error' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="cum-password-toggle"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {(touched.confirmPassword || hasSubmitted) && confirmPasswordError && (
                <div className="cum-field-error">
                  <span>•</span> {confirmPasswordError}
                </div>
              )}
            </div>
          </div>

          {/* Chân trang chứa nút Hủy và nút Xác nhận lưu */}
          <div className="cum-footer">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="cum-btn-cancel"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cum-btn-submit"
            >
              {isSubmitting && <Loader2 size={15} className="animate-spin" />}
              <span>
                {isSubmitting
                  ? (isUpdateMode ? 'Đang cập nhật...' : 'Đang cấp tài khoản...')
                  : (isUpdateMode ? 'Lưu thay đổi' : 'Cấp tài khoản')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
