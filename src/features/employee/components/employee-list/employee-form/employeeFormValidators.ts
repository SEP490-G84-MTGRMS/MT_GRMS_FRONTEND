/**
 * Bộ hàm kiểm tra dữ liệu đầu vào (Pure Validators) và tiện ích hỗ trợ cho `EmployeeFormModal`.
 * - Không phụ thuộc React state hay gọi API để dễ đọc, tái sử dụng và viết unit test độc lập.
 * - Quy ước trả về: `null` nếu hợp lệ, hoặc chuỗi thông báo lỗi tiếng Việt để hiển thị inline.
 */
import type { Employee, AllowanceItem, SalaryType } from '../../../types';
import { getVietnamToday, normalizeVietnameseComparison } from '../../../lib/vietnamTime';

/** Danh sách ngân hàng phổ biến tại Việt Nam hiển thị sẵn trong dropdown chọn ngân hàng */
export const PREDEFINED_BANKS = [
  { value: 'Techcombank', label: 'Techcombank (TCB)' },
  { value: 'Vietcombank', label: 'Vietcombank (VCB)' },
  { value: 'MB Bank', label: 'MB Bank (MB)' },
  { value: 'BIDV', label: 'BIDV' },
  { value: 'VietinBank', label: 'VietinBank (CTG)' },
  { value: 'Agribank', label: 'Agribank' },
  { value: 'ACB', label: 'ACB' },
  { value: 'VPBank', label: 'VPBank' },
  { value: 'TPBank', label: 'TPBank' },
  { value: 'Sacombank', label: 'Sacombank' },
  { value: 'HDBank', label: 'HDBank' },
  { value: 'VIB', label: 'VIB' },
  { value: 'SHB', label: 'SHB' },
  { value: 'MSB', label: 'MSB' },
  { value: 'OCB', label: 'OCB' },
  { value: 'SeABank', label: 'SeABank' },
];

/**
 * Đọc một tệp ảnh (`File`) thành chuỗi DataURL (base64) bằng `FileReader`
 * để hiển thị xem trước avatar / ảnh mẫu FaceID và trích xuất đặc trưng khuôn mặt.
 */
export const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc dữ liệu ảnh.'));
      }
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });

/**
 * Kiểm tra Họ và tên nhân viên:
 * bắt buộc nhập, độ dài từ 2–100 ký tự, chỉ chứa chữ cái Unicode, khoảng trắng, dấu nháy đơn, chấm hoặc gạch ngang.
 */
export function validateFullName(fullName: string): string | null {
  const trimmed = fullName.trim();
  if (!trimmed) return 'Họ và tên nhân viên không được để trống.';
  if (trimmed.length < 2) return 'Họ và tên phải từ 2 đến 100 ký tự.';
  if (fullName.length > 100) return 'Họ và tên không vượt quá 100 ký tự.';
  if (!/^[\p{L}\s'.\-]+$/u.test(trimmed)) {
    return 'Họ và tên không được chứa chữ số hoặc ký tự đặc biệt.';
  }
  return null;
}

/**
 * Kiểm tra Số điện thoại di động Việt Nam:
 * bắt buộc nhập, tự chuẩn hóa tiền tố `+84` → `0`, gồm đúng 10 chữ số bắt đầu bằng `03`, `05`, `07`, `08`, `09`.
 */
export function validatePhone(phone: string): string | null {
  const trimmed = phone.trim().replace(/^\+84/, '0');
  if (!trimmed) return 'Số điện thoại không được để trống.';
  if (!/^(0[3|5|7|8|9])[0-9]{8}$/.test(trimmed)) {
    return 'Số điện thoại không đúng định dạng Việt Nam (10 số, bắt đầu bằng 03, 05, 07, 08, 09).';
  }
  return null;
}

/**
 * Kiểm tra cảnh báo mềm khi Họ và tên trùng (không phân biệt dấu tiếng Việt và chữ hoa/thường)
 * với một nhân viên khác đã tồn tại trong danh sách (chỉ cảnh báo, không chặn lưu).
 */
export function findDuplicateNameWarning(
  fullName: string,
  existingEmployees: Employee[],
  currentEmployeeId?: string
): string | null {
  const normalizedInput = normalizeVietnameseComparison(fullName);
  if (!normalizedInput || normalizedInput.length < 2 || existingEmployees.length === 0) return null;
  const matched = existingEmployees.find(
    (emp) =>
      emp.id !== currentEmployeeId &&
      normalizeVietnameseComparison(emp.fullName) === normalizedInput
  );
  if (matched) {
    return `Lưu ý: Tên nhân viên trùng (hoặc tương đương không dấu/hoa-thường) với "${matched.fullName}" (${matched.employeeCode}).`;
  }
  return null;
}

/**
 * Kiểm tra ràng buộc Ngày sinh và Ngày bắt đầu làm việc theo quy định lao động (múi giờ Việt Nam UTC+7):
 * - Nhân viên phải trong độ tuổi từ 15 đến 75 tuổi.
 * - Nếu có ngày bắt đầu làm việc, ngày đó phải lớn hơn hoặc bằng mốc đủ 15 tuổi.
 */
export function validateDateOfBirthAndStartDate(dateOfBirth: string, startDate: string): string | null {
  if (dateOfBirth) {
    const dob = new Date(dateOfBirth);
    if (!isNaN(dob.getTime())) {
      const vnToday = getVietnamToday();
      const minAgeDate = new Date(vnToday.getFullYear() - 15, vnToday.getMonth(), vnToday.getDate());
      const maxAgeDate = new Date(vnToday.getFullYear() - 75, vnToday.getMonth(), vnToday.getDate());
      if (dob > minAgeDate || dob < maxAgeDate) {
        return 'Nhân viên phải đủ từ 15 tuổi đến 75 tuổi theo quy định lao động (tính theo múi giờ UTC+7).';
      }
      if (startDate) {
        const start = new Date(startDate);
        const minWorkDate = new Date(dob.getFullYear() + 15, dob.getMonth(), dob.getDate());
        if (!isNaN(start.getTime()) && start < minWorkDate) {
          return 'Ngày bắt đầu làm việc không hợp lệ so với ngày sinh (phải đủ 15 tuổi).';
        }
      }
    }
  }
  return null;
}

/**
 * Kiểm tra danh sách khoản phụ cấp đang được bật (`enabled = true`):
 * tên không được trống, <= 100 ký tự, không trùng lặp tên không dấu và số tiền trong khoảng `0..500.000.000đ`.
 */
export function validateAllowances(enableAllowance: boolean, allowances: AllowanceItem[]): string | null {
  if (!enableAllowance || allowances.length === 0) return null;
  const enabledList = allowances.filter((a) => a.enabled);
  const seenNames = new Map<string, string>();
  for (const item of enabledList) {
    const trimmedName = (item.name || '').trim();
    if (!trimmedName) {
      return 'Tên khoản phụ cấp không được để trống.';
    }
    if (trimmedName.length > 100) {
      return 'Tên khoản phụ cấp không vượt quá 100 ký tự.';
    }
    const normalizedName = normalizeVietnameseComparison(trimmedName);
    if (seenNames.has(normalizedName)) {
      const existingOriginal = seenNames.get(normalizedName);
      return `Tên khoản phụ cấp "${trimmedName}" bị trùng lặp với "${existingOriginal}" (so sánh không phân biệt dấu tiếng Việt và chữ HOA/thường).`;
    }
    seenNames.set(normalizedName, trimmedName);
    const amountNum = Number(item.amount) || 0;
    if (amountNum < 0 || amountNum > 500000000) {
      return 'Mức phụ cấp phải nằm trong khoảng từ 0 đến 500.000.000 đ.';
    }
  }
  return null;
}

/**
 * Kiểm tra số CMND / CCCD:
 * bắt buộc nhập, gồm đúng 12 chữ số với 3 chữ số đầu thuộc mã tỉnh/thành hợp lệ (`001`–`096`).
 */
export function validateCitizenId(citizenId: string): string | null {
  const trimmed = citizenId.trim();
  if (!trimmed) return 'Số CMND / CCCD không được để trống.';
  if (!/^(00[1-9]|0[1-8][0-9]|09[0-6])[0-9]{9}$/.test(trimmed)) {
    return 'Số CCCD phải gồm đúng 12 chữ số hợp lệ (3 số đầu thuộc mã tỉnh/thành 001–096).';
  }
  return null;
}

/**
 * Kiểm tra Mã nhân viên (tùy chọn — bỏ trống hệ thống tự sinh `NVxxxx`):
 * nếu nhập thì tối đa 30 ký tự, chỉ gồm chữ không dấu, chữ số, gạch ngang `-` hoặc gạch dưới `_`.
 */
export function validateEmployeeCode(employeeCode: string): string | null {
  const trimmed = employeeCode.trim();
  if (!trimmed) return null;
  if (trimmed.length > 30) return 'Mã nhân viên không vượt quá 30 ký tự.';
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return 'Mã nhân viên chỉ gồm chữ cái không dấu, số, gạch ngang/dưới và tối đa 30 ký tự.';
  }
  return null;
}

/** Kiểm tra định dạng Email (tùy chọn): nếu có nhập phải <= 100 ký tự và đúng cú pháp `user@domain.tld` */
export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return null;
  if (trimmed.length > 100) return 'Email không vượt quá 100 ký tự.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Địa chỉ email không đúng định dạng (Ví dụ: nguyenvana@gmail.com hoặc nhanvien@mtmart.vn).';
  }
  return null;
}

/** Kiểm tra Mức lương cơ bản: không được âm và không vượt quá `1.000.000.000đ` */
export function validateBaseSalary(baseSalary: number | ''): string | null {
  if (baseSalary === '' || baseSalary === undefined) return null;
  const num = Number(baseSalary);
  if (isNaN(num) || num < 0) return 'Mức lương cơ bản không được âm.';
  if (num > 1000000000) return 'Mức lương cơ bản không được vượt quá 1.000.000.000 đ.';
  return null;
}

/**
 * Kiểm tra Mức lương căn cứ đóng bảo hiểm (chỉ áp dụng khi `salaryType === 'monthly'` và có hợp đồng lao động):
 * bắt buộc `> 0` và `<= 1.000.000.000đ` (nếu bỏ trống sẽ tự lấy theo `baseSalary`).
 */
export function validateInsuranceBaseSalary(
  salaryType: SalaryType,
  hasLaborContract: boolean,
  insuranceBaseSalary: number | '',
  baseSalary: number | ''
): string | null {
  if (salaryType !== 'monthly' || !hasLaborContract) return null;
  const effective =
    insuranceBaseSalary === '' || insuranceBaseSalary === undefined
      ? Number(baseSalary) || 0
      : Number(insuranceBaseSalary);
  if (isNaN(effective) || effective <= 0) {
    return 'Mức lương đóng bảo hiểm phải lớn hơn 0 khi có hợp đồng lao động.';
  }
  if (effective > 1000000000) {
    return 'Mức lương đóng bảo hiểm không được vượt quá 1.000.000.000 đ.';
  }
  return null;
}

/** Kiểm tra hệ số tăng ca ngày thường: nếu nhập phải `>= 100%` */
export function validateOtWeekday(otWeekday: string): string | null {
  if (!otWeekday) return null;
  const num = parseInt(otWeekday.replace('%', ''), 10);
  if (isNaN(num) || num < 100) {
    return 'Hệ số OT ngày thường không được nhỏ hơn 100%.';
  }
  return null;
}

/** Kiểm tra hệ số tăng ca Chủ nhật / Ngày nghỉ tuần: nếu nhập phải `>= 100%` */
export function validateOtSunday(otSunday: string): string | null {
  if (!otSunday) return null;
  const num = parseInt(otSunday.replace('%', ''), 10);
  if (isNaN(num) || num < 100) {
    return 'Hệ số OT Chủ nhật / Nghỉ tuần không được nhỏ hơn 100%.';
  }
  return null;
}

/** Kiểm tra Ghi chú nhân sự: tối đa 500 ký tự */
export function validateNote(note: string): string | null {
  if (note && note.length > 500) return 'Ghi chú không vượt quá 500 ký tự.';
  return null;
}

/** Kiểm tra Địa chỉ liên hệ: tối đa 255 ký tự */
export function validateAddress(address: string): string | null {
  if (address && address.length > 255) return 'Địa chỉ không vượt quá 255 ký tự.';
  return null;
}

/**
 * Kiểm tra Số tài khoản ngân hàng (tùy chọn):
 * tối đa 30 ký tự, viết liền không khoảng trắng, chỉ chứa chữ cái ASCII không dấu (`A-Z`) và chữ số (`0-9`).
 */
export function validateBankAccountNumber(bankAccountNumber: string): string | null {
  const trimmed = bankAccountNumber.trim();
  if (!trimmed) return null;
  if (trimmed.length > 30) return 'Số tài khoản ngân hàng không vượt quá 30 ký tự.';
  if (/[^\x00-\x7F]/.test(trimmed)) {
    return 'Số tài khoản ngân hàng chỉ được nhập chữ cái tiếng Việt không dấu (A-Z) và chữ số (0-9), không được nhập chữ có dấu.';
  }
  if (/\s/.test(trimmed)) {
    return 'Số tài khoản ngân hàng phải viết liền không khoảng trắng (chỉ gồm chữ cái không dấu A-Z và chữ số 0-9).';
  }
  if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
    return 'Số tài khoản ngân hàng không hợp lệ: chỉ gồm chữ cái không dấu (A-Z) và chữ số (0-9), không chứa ký tự đặc biệt (Ví dụ: 19036688999012).';
  }
  return null;
}

/** Kiểm tra Tên chủ tài khoản ngân hàng (tùy chọn): tối đa 100 ký tự */
export function validateBankAccountHolder(bankAccountHolder: string): string | null {
  if (bankAccountHolder && bankAccountHolder.length > 100) {
    return 'Chủ tài khoản ngân hàng không vượt quá 100 ký tự.';
  }
  return null;
}
