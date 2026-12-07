const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const intFormatter = new Intl.NumberFormat('vi-VN');

const shortDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
});

const hourFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Formats a numeric amount as Vietnamese currency without decimals. */
export function formatDashboardVnd(value: number): string {
  return vndFormatter.format(value);
}

/** Formats a numeric value using Vietnamese grouping separators. */
export function formatDashboardNumber(value: number): string {
  return intFormatter.format(value);
}

/** Formats an ISO timestamp as dd/MM in Vietnam timezone (UTC+7). */
export function formatDashboardShortDate(value: string): string {
  return shortDateFormatter.format(new Date(value));
}

/** Formats an ISO timestamp as HH:mm in Vietnam timezone (UTC+7). */
export function formatDashboardHour(value: string): string {
  return hourFormatter.format(new Date(value));
}
