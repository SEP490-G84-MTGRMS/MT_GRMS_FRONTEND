/**
 * Các hàm thuần hỗ trợ đối soát ngân hàng Napas 247 (VietQR), định dạng nội dung chuyển khoản,
 * định dạng tiền tệ/thời gian cục bộ và validate số tiền chi trả / tạm ứng phiếu lương.
 */
import { VIETNAM_BANKS } from '../../../../supplier/lib/vietQrHelper';

/**
 * Kiểm tra xem tên/mã/BIN ngân hàng lưu trong hồ sơ nhân viên có khớp với danh sách
 * ngân hàng Napas 247 (`VIETNAM_BANKS`) để tự động tạo mã VietQR hay không.
 * Hỗ trợ khớp chính xác theo `code`/`bin`/`shortName`/`name`, khớp chuỗi con và khớp theo từ tách.
 *
 * @param bankNameInput Chuỗi tên hoặc mã ngân hàng từ hồ sơ nhân viên / phiếu lương.
 * @returns `true` nếu nhận diện được ngân hàng hợp lệ trong `VIETNAM_BANKS`, ngược lại `false`.
 */
export function isBankMatchedInVietnamBanks(bankNameInput?: string): boolean {
  if (!bankNameInput || !bankNameInput.trim()) return false;
  const input = bankNameInput.trim().toLowerCase();
  if (
    VIETNAM_BANKS.some(
      (b) =>
        b.code.toLowerCase() === input ||
        b.bin === input ||
        b.shortName.toLowerCase() === input ||
        b.name.toLowerCase() === input
    )
  ) {
    return true;
  }
  if (
    VIETNAM_BANKS.some(
      (b) =>
        input.includes(b.shortName.toLowerCase()) ||
        b.shortName.toLowerCase().includes(input) ||
        input.includes(b.name.toLowerCase()) ||
        b.name.toLowerCase().includes(input)
    )
  ) {
    return true;
  }
  const words = input.split(/[\s\-_,.]+/);
  return VIETNAM_BANKS.some((b) => words.includes(b.code.toLowerCase()));
}

/**
 * Chuẩn hóa nội dung chuyển khoản VietQR theo chuẩn Napas 247:
 * bỏ dấu tiếng Việt, thay ký tự `đ`/`Đ`, loại bỏ ký tự đặc biệt ngoài chữ-số-khoảng trắng,
 * gom khoảng trắng thừa và giới hạn tối đa 50 ký tự.
 *
 * @param raw Chuỗi nội dung chuyển khoản gốc.
 * @returns Chuỗi không dấu an toàn để nhúng vào payload VietQR.
 */
export function formatVietQrDescription(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

/**
 * Tạo chuỗi thời gian hiện tại theo múi giờ cục bộ định dạng `YYYY-MM-DDTHH:mm`
 * để gán làm giá trị mặc định cho input `<input type="datetime-local" />`.
 *
 * @returns Chuỗi datetime cục bộ tương thích với HTML `datetime-local`.
 */
export function getLocalDateTimeInputValue(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Giới hạn tối đa cho input `datetime-local` (hiện tại + 1 ngày) để tránh lập phiếu chi ở tương lai.
 */
export function getMaxLocalDateTimeInputValue(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MAX_ADVANCE_AMOUNT = 1_000_000_000;
const MIN_ALLOWED_PAID_AT_MS = new Date('2020-01-01T00:00:00Z').getTime();

/**
 * Định dạng số tiền thanh toán đã làm tròn sang chuỗi có dấu phẩy phân tách hàng nghìn.
 *
 * @param num Số tiền cần định dạng (mặc định `0` nếu `undefined`).
 * @returns Chuỗi tiền tệ theo chuẩn `en-US` (vd: `5,000,000`).
 */
export function formatPaymentAmount(num?: number): string {
  return Math.round(num || 0).toLocaleString('en-US');
}

/**
 * Kiểm tra tính hợp lệ của số tiền, thời gian và ghi chú chi trả / tạm ứng lương trước khi gửi API:
 * - Chế độ tạm ứng (`isAdvanceMode`): bắt buộc `0 < parsedAmount <= currentPayable` và `<= 1,000,000,000đ`.
 * - Chế độ thanh toán tất toán (`!isAdvanceMode`): cho phép chốt `PAID` cả khi `currentPayable === 0`;
 *   nếu `currentPayable > 0` thì bắt buộc thanh toán đúng `currentPayable`.
 * - Thời gian lập phiếu chi không được ở tương lai (> hiện tại + 1 ngày) hoặc trước 01/01/2020.
 * - Ghi chú tối đa 500 ký tự.
 */
export function validatePayslipPayment(params: {
  isAdvanceMode: boolean;
  parsedAmount: number;
  currentPayable: number;
  paymentTime?: string;
  notes?: string;
}): string | null {
  const { isAdvanceMode, parsedAmount, currentPayable, paymentTime, notes } = params;

  if (notes && notes.trim().length > 500) {
    return 'Ghi chú không được vượt quá 500 ký tự.';
  }

  if (paymentTime) {
    const parsedTime = new Date(paymentTime).getTime();
    const maxAllowedMs = Date.now() + 24 * 60 * 60 * 1000;
    if (Number.isNaN(parsedTime) || parsedTime < MIN_ALLOWED_PAID_AT_MS || parsedTime > maxAllowedMs) {
      return 'Thời gian lập phiếu chi không hợp lệ hoặc không được ở tương lai.';
    }
  }

  if (isAdvanceMode) {
    if (parsedAmount <= 0) {
      return 'Vui lòng nhập số tiền tạm ứng lớn hơn 0.';
    }
    if (parsedAmount > MAX_ADVANCE_AMOUNT) {
      return 'Số tiền tạm ứng không được vượt quá 1,000,000,000 VNĐ.';
    }
    if (currentPayable <= 0) {
      return 'Nhân viên chưa có tiền lương đã làm được khả dụng để tạm ứng.';
    }
    if (parsedAmount > currentPayable) {
      return `Số tiền tạm ứng (${formatPaymentAmount(parsedAmount)}đ) không được vượt quá tiền lương đã làm được còn lại (${formatPaymentAmount(currentPayable)}đ).`;
    }
    return null;
  }

  if (currentPayable <= 0) {
    return null;
  }

  if (parsedAmount <= 0) {
    return 'Vui lòng nhập số tiền chi lớn hơn 0.';
  }

  const roundedPayable = Math.round(currentPayable);
  if (parsedAmount !== roundedPayable) {
    return `Số tiền thanh toán phải bằng đúng số tiền thực nhận của phiếu lương (${formatPaymentAmount(roundedPayable)}đ).`;
  }

  return null;
}
