/**
 * Tập hợp các hàm kiểm tra hợp lệ (validator) cho biểu mẫu cấp mới / cập nhật
 * tài khoản đăng nhập (Identity) của nhân viên trong `CreateUserModal`.
 */
import { getRegistrationPasswordStrength } from '../../../../auth/authValidation';

/**
 * Kiểm tra tính hợp lệ của tên hiển thị tài khoản nhân viên.
 * - Bắt buộc nhập, độ dài từ 2 đến 100 ký tự.
 * - Chỉ chấp nhận chữ cái (hỗ trợ Unicode/tiếng Việt), khoảng trắng, dấu nháy đơn (`'`), dấu chấm (`.`) và gạch ngang (`-`).
 *
 * @param displayName Giá trị tên hiển thị người dùng nhập vào.
 * @returns Chuỗi thông báo lỗi tiếng Việt nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validateDisplayName(displayName: string): string | null {
  const trimmed = displayName.trim();
  if (!trimmed) return 'Tên hiển thị không được để trống.';
  if (trimmed.length < 2) return 'Tên hiển thị phải từ 2 đến 100 ký tự.';
  if (displayName.length > 100) return 'Tên hiển thị không vượt quá 100 ký tự.';
  if (!/^[\p{L}\s'.\-]+$/u.test(trimmed)) {
    return 'Tên hiển thị không được chứa chữ số hoặc ký tự đặc biệt.';
  }
  return null;
}

/**
 * Kiểm tra tính hợp lệ của tên đăng nhập hệ thống (username).
 * - Bắt buộc nhập, độ dài từ 3 đến 50 ký tự, không chứa khoảng trắng hay ký tự có dấu.
 * - Chỉ gồm chữ cái Latin không dấu (`a-z`), chữ số (`0-9`), dấu chấm (`.`), gạch dưới (`_`) hoặc gạch ngang (`-`).
 *
 * @param username Giá trị tên đăng nhập cần kiểm tra.
 * @returns Chuỗi thông báo lỗi tiếng Việt nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (!trimmed) return 'Tên đăng nhập không được để trống.';
  if (trimmed.length < 3) return 'Tên đăng nhập phải từ 3 đến 50 ký tự.';
  if (trimmed.length > 50) return 'Tên đăng nhập không vượt quá 50 ký tự.';
  if (/\s/.test(trimmed)) return 'Tên đăng nhập không được chứa khoảng trắng.';
  if (/[^\x00-\x7F]/.test(trimmed)) {
    return 'Tên đăng nhập chỉ được nhập chữ cái tiếng Việt không dấu (a-z) và chữ số (0-9).';
  }
  if (!/^[a-z0-9._-]+$/i.test(trimmed)) {
    return 'Tên đăng nhập chỉ gồm chữ cái không dấu (a-z), chữ số (0-9), dấu chấm, gạch dưới (_) hoặc gạch ngang (-).';
  }
  return null;
}

/**
 * Kiểm tra độ mạnh và tính hợp lệ của mật khẩu tài khoản đăng nhập.
 * - Ở chế độ cấp mới (`isUpdateMode = false`): bắt buộc phải nhập mật khẩu.
 * - Ở chế độ cập nhật (`isUpdateMode = true`): cho phép để trống nếu không đổi mật khẩu.
 * - Khi có nhập mật khẩu: phải đạt mức độ mạnh cao nhất (`getRegistrationPasswordStrength === 3`),
 *   tức 8–64 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt và không chứa khoảng trắng.
 *
 * @param password Mật khẩu cần kiểm tra.
 * @param isUpdateMode Cờ xác định đang ở chế độ cập nhật tài khoản hay cấp mới.
 * @returns Chuỗi thông báo lỗi tiếng Việt nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validatePassword(password: string, isUpdateMode: boolean): string | null {
  if (!isUpdateMode && !password) return 'Mật khẩu khởi tạo không được để trống.';
  if (password && getRegistrationPasswordStrength(password) !== 3) {
    return 'Mật khẩu phải có 8–64 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt và không có khoảng trắng.';
  }
  return null;
}

/**
 * Kiểm tra tính khớp nhau của trường xác nhận mật khẩu so với mật khẩu chính.
 * - Ở chế độ cấp mới (`isUpdateMode = false`): bắt buộc phải nhập xác nhận mật khẩu.
 * - Nếu một trong hai trường `password` hoặc `confirmPassword` có giá trị: hai chuỗi phải trùng khớp tuyệt đối.
 *
 * @param password Mật khẩu chính đã nhập.
 * @param confirmPassword Mật khẩu nhập lại để xác nhận.
 * @param isUpdateMode Cờ xác định đang ở chế độ cập nhật tài khoản hay cấp mới.
 * @returns Chuỗi thông báo lỗi tiếng Việt nếu không khớp/thiếu, hoặc `null` nếu hợp lệ.
 */
export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
  isUpdateMode: boolean
): string | null {
  if (!isUpdateMode && !confirmPassword) return 'Vui lòng nhập xác nhận mật khẩu.';
  if ((password || confirmPassword) && password !== confirmPassword) {
    return 'Xác nhận mật khẩu không trùng khớp với mật khẩu đã nhập.';
  }
  return null;
}
