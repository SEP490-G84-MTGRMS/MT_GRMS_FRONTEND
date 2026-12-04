import React, { useState, useEffect, useMemo } from 'react';
import { employeeApi } from '../../../api/employeeApi';
import {
  validateDisplayName,
  validateUsername,
  validatePassword,
  validateConfirmPassword,
} from './createUserValidators';
import type { CreateUserModalProps } from './CreateUserModal';

/**
 * Custom hook quản lý state, validate realtime và luồng cấp / cập nhật tài khoản đăng nhập (Identity)
 * cho nhân viên trong `CreateUserModal` (hỗ trợ cả gọi API trực tiếp lẫn chế độ lưu tạm `deferSave`).
 */
export function useCreateUserForm({
  isOpen,
  onClose,
  employeeId,
  employeeName,
  phone,
  initialUsername,
  deferSave,
  onSuccess,
}: CreateUserModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isUpdateMode = Boolean(initialUsername && initialUsername.trim());

  /** Đánh dấu trường đã tương tác để kích hoạt hiển thị lỗi inline */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  useEffect(() => {
    if (!isOpen) return;

    setDisplayName(employeeName || '');

    if (initialUsername && initialUsername.trim()) {
      setUsername(initialUsername.trim());
    } else if (phone && phone.trim()) {
      setUsername(phone.trim().replace(/[^0-9+]/g, ''));
    } else {
      setUsername('');
    }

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

  const displayNameError = useMemo(() => validateDisplayName(displayName), [displayName]);
  const usernameError = useMemo(() => validateUsername(username), [username]);
  const passwordError = useMemo(() => validatePassword(password, isUpdateMode), [password, isUpdateMode]);
  const confirmPasswordError = useMemo(
    () => validateConfirmPassword(password, confirmPassword, isUpdateMode),
    [password, confirmPassword, isUpdateMode]
  );

  /** Kiểm tra tuần tự 4 trường (Tên hiển thị, Tên đăng nhập, Mật khẩu, Xác nhận mật khẩu) trước khi gửi */
  const validate = (): boolean => {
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
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);
    if (!validate()) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const trimmedUsername = username.trim().toLowerCase();
      const trimmedDisplayName = displayName.trim();
      const defaultRole = 'STAFF';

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

  return {
    displayName,
    setDisplayName,
    username,
    setUsername,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    isSubmitting,
    errorMessage,
    setErrorMessage,
    successMessage,
    touched,
    hasSubmitted,
    isUpdateMode,
    markTouched,
    displayNameError,
    usernameError,
    passwordError,
    confirmPasswordError,
    handleSubmit,
  };
}
