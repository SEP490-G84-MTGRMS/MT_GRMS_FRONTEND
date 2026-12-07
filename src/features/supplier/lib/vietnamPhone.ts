/** Chuẩn hóa SĐT về đầu 0 để FE và backend nhận diện cùng một số, kể cả dạng +84. */
export function normalizeVietnamPhone(value: string): string {
  const compact = value.trim().replace(/[\s.()\-]/g, '');
  return compact.startsWith('+84') ? `0${compact.slice(3)}` : compact;
}

/** Kiểm tra cấu trúc số di động/cố định Việt Nam; không xác minh số đó đã được nhà mạng cấp hay chưa. */
export function isVietnamPhone(value: string): boolean {
  return /^(0[35789][0-9]{8}|02[0-9]{9})$/.test(normalizeVietnamPhone(value));
}

export const VIETNAM_PHONE_ERROR = 'SĐT Việt Nam phải là di động 10 số (03, 05, 07, 08, 09) hoặc cố định 11 số bắt đầu 02; có thể dùng +84.';
