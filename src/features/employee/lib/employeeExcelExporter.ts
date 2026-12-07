import ExcelJS from 'exceljs';
import dayjs from 'dayjs';
import type { Employee, PayslipDetailedRecord } from '../types';

// =========================================================================
// CONSTANTS — Định dạng, màu sắc và chỉ số cột tường minh (không magic number)
// =========================================================================

const EXCEL_FONT_FAMILY = 'Calibri';

const EXCEL_FORMAT = {
  INTEGER: '#,##0',
  DECIMAL_2: '0.00',
  DATE_VN: 'DD/MM/YYYY',
  DATETIME_VN: 'DD/MM/YYYY HH:mm',
  FILE_TIMESTAMP: 'YYYYMMDD_HHmm',
  MIME_XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;

const EXCEL_COLOR = {
  HEADER_BG: 'FF0F766E',
  HEADER_TEXT: 'FFFFFFFF',
  TITLE_TEXT: 'FF0F172A',
  SUBTITLE_TEXT: 'FF475569',
  DATA_TEXT: 'FF1E293B',
  BORDER_GRAY: 'FFD1D5DB',
  SUMMARY_LABEL_BG: 'FFF1F5F9',
  SUMMARY_VALUE_TEXT: 'FF0F766E',
  TOTAL_ROW_BG: 'FFE2E8F0',
} as const;

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: EXCEL_COLOR.BORDER_GRAY } },
  bottom: { style: 'thin', color: { argb: EXCEL_COLOR.BORDER_GRAY } },
  left: { style: 'thin', color: { argb: EXCEL_COLOR.BORDER_GRAY } },
  right: { style: 'thin', color: { argb: EXCEL_COLOR.BORDER_GRAY } },
};

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: EXCEL_COLOR.HEADER_BG },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: EXCEL_FONT_FAMILY,
  size: 11,
  bold: true,
  color: { argb: EXCEL_COLOR.HEADER_TEXT },
};

const DATA_FONT: Partial<ExcelJS.Font> = {
  name: EXCEL_FONT_FAMILY,
  size: 11,
  color: { argb: EXCEL_COLOR.DATA_TEXT },
};

const BOLD_LABEL_FONT: Partial<ExcelJS.Font> = {
  name: EXCEL_FONT_FAMILY,
  size: 11,
  bold: true,
  color: { argb: EXCEL_COLOR.TITLE_TEXT },
};

const SUMMARY_LABEL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: EXCEL_COLOR.SUMMARY_LABEL_BG },
};

const TOTAL_ROW_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: EXCEL_COLOR.TOTAL_ROW_BG },
};

// Chỉ số cột (1-based) — Sheet Danh sách nhân viên
const EMPLOYEE_COL = {
  STT: 1,
  EMPLOYEE_CODE: 2,
  FULL_NAME: 3,
  PHONE: 4,
  CITIZEN_ID: 5,
  DATE_OF_BIRTH: 6,
  GENDER: 7,
  WORKING_BRANCHES: 8,
  START_DATE: 9,
  USERNAME: 10,
  ADDRESS: 11,
} as const;

const EMPLOYEE_LAST_COL_LETTER = 'K';
const EMPLOYEE_HEADER_ROW = 4;
const EMPLOYEE_DATA_START_ROW = 5;

const EMPLOYEE_HEADERS: readonly string[] = [
  'STT',
  'Mã nhân viên',
  'Tên nhân viên',
  'Số điện thoại',
  'Số CMND/CCCD',
  'Ngày sinh',
  'Giới tính',
  'Chi nhánh làm việc',
  'Ngày bắt đầu làm việc',
  'Tài khoản đăng nhập',
  'Địa chỉ',
];

const EMPLOYEE_COL_WIDTHS: readonly number[] = [7, 16, 26, 16, 18, 14, 12, 28, 20, 24, 34];

const EMPLOYEE_CENTER_COLUMNS = new Set<number>([
  EMPLOYEE_COL.STT,
  EMPLOYEE_COL.DATE_OF_BIRTH,
  EMPLOYEE_COL.GENDER,
  EMPLOYEE_COL.START_DATE,
]);

// Chỉ số cột (1-based) — Sheet Bảng lương
const PAYSLIP_COL = {
  STT: 1,
  EMPLOYEE_CODE: 2,
  EMPLOYEE_NAME: 3,
  BRANCH_NAME: 4,
  SALARY_TYPE: 5,
  STANDARD_DAYS: 6,
  ACTUAL_WORK_SUMMARY: 7,
  PAID_LEAVE_DAYS: 8,
  LATE_MINUTES: 9,
  EARLY_LEAVE_MINUTES: 10,
  BASE_SALARY_EARNED: 11,
  OVERTIME_PAY: 12,
  TOTAL_ALLOWANCE: 13,
  TOTAL_EARNINGS: 14,
  SOCIAL_INSURANCE: 15,
  ADVANCE_DEDUCTION: 16,
  NET_SALARY: 17,
  PAYMENT_STATUS: 18,
  PAYMENT_METHOD: 19,
  PAID_AT: 20,
} as const;

const PAYSLIP_LAST_COL_LETTER = 'T';
const PAYSLIP_TOTAL_COLUMNS = 20;
const PAYSLIP_SUMMARY_START_ROW = 4;
const PAYSLIP_HEADER_ROW = 9;
const PAYSLIP_DATA_START_ROW = 10;

const PAYSLIP_HEADERS: readonly string[] = [
  'STT',
  'Mã NV',
  'Họ và tên',
  'Chi nhánh',
  'Loại lương',
  'Ngày công chuẩn',
  'Công thực tế / Số ca / Giờ làm',
  'Nghỉ phép có lương',
  'Đi muộn (phút)',
  'Về sớm (phút)',
  'Lương cơ bản thực nhận',
  'Lương OT',
  'Tổng phụ cấp',
  'Tổng thu nhập',
  'BHXH (10.5%)',
  'Khấu trừ tạm ứng',
  'Thực nhận',
  'Trạng thái thanh toán',
  'Phương thức thanh toán',
  'Ngày thanh toán',
];

const PAYSLIP_COL_WIDTHS: readonly number[] = [
  6, 14, 24, 22, 14, 16, 26, 18, 15, 15, 22, 16, 16, 18, 16, 18, 18, 20, 22, 18,
];

const PAYSLIP_MONEY_COLUMNS = new Set<number>([
  PAYSLIP_COL.BASE_SALARY_EARNED,
  PAYSLIP_COL.OVERTIME_PAY,
  PAYSLIP_COL.TOTAL_ALLOWANCE,
  PAYSLIP_COL.TOTAL_EARNINGS,
  PAYSLIP_COL.SOCIAL_INSURANCE,
  PAYSLIP_COL.ADVANCE_DEDUCTION,
  PAYSLIP_COL.NET_SALARY,
]);

const PAYSLIP_DECIMAL_COLUMNS = new Set<number>([
  PAYSLIP_COL.STANDARD_DAYS,
  PAYSLIP_COL.PAID_LEAVE_DAYS,
]);

const PAYSLIP_INTEGER_COLUMNS = new Set<number>([
  PAYSLIP_COL.LATE_MINUTES,
  PAYSLIP_COL.EARLY_LEAVE_MINUTES,
]);

const PAYSLIP_CENTER_COLUMNS = new Set<number>([
  PAYSLIP_COL.STT,
  PAYSLIP_COL.PAYMENT_STATUS,
  PAYSLIP_COL.PAYMENT_METHOD,
  PAYSLIP_COL.PAID_AT,
]);

interface PayslipTotalColumnDef {
  columnIndex: number;
  columnLetter: string;
  extractValue: (record: PayslipDetailedRecord) => number;
}

const PAYSLIP_TOTAL_COLUMNS_SPEC: readonly PayslipTotalColumnDef[] = [
  { columnIndex: PAYSLIP_COL.BASE_SALARY_EARNED, columnLetter: 'K', extractValue: (p) => Math.round(p.baseSalaryEarned || 0) },
  { columnIndex: PAYSLIP_COL.OVERTIME_PAY, columnLetter: 'L', extractValue: (p) => Math.round(p.overtimePay || 0) },
  { columnIndex: PAYSLIP_COL.TOTAL_ALLOWANCE, columnLetter: 'M', extractValue: (p) => Math.round(p.totalAllowance ?? 0) },
  { columnIndex: PAYSLIP_COL.TOTAL_EARNINGS, columnLetter: 'N', extractValue: (p) => Math.round(p.totalEarnings || 0) },
  { columnIndex: PAYSLIP_COL.SOCIAL_INSURANCE, columnLetter: 'O', extractValue: (p) => Math.round(p.socialInsurance || 0) },
  { columnIndex: PAYSLIP_COL.ADVANCE_DEDUCTION, columnLetter: 'P', extractValue: (p) => Math.round(p.advanceDeduction || 0) },
  { columnIndex: PAYSLIP_COL.NET_SALARY, columnLetter: 'Q', extractValue: (p) => Math.round(p.netSalary || 0) },
];

// =========================================================================
// FORMATTERS & SHARED EXCEL HELPERS
// =========================================================================

/**
 * Định dạng chuỗi ngày ISO sang chuẩn Việt Nam `DD/MM/YYYY` (trả về chuỗi rỗng nếu không hợp lệ).
 */
function formatDateVN(iso?: string | null): string {
  if (!iso) return '';
  const parsed = dayjs(iso);
  return parsed.isValid() ? parsed.format(EXCEL_FORMAT.DATE_VN) : '';
}

/**
 * Định dạng chuỗi ngày giờ ISO sang chuẩn Việt Nam `DD/MM/YYYY HH:mm` (trả về chuỗi rỗng nếu không hợp lệ).
 */
function formatDateTimeVN(iso?: string | null): string {
  if (!iso) return '';
  const parsed = dayjs(iso);
  return parsed.isValid() ? parsed.format(EXCEL_FORMAT.DATETIME_VN) : '';
}

/**
 * Chuyển chuỗi kỳ lương `YYYY-MM` sang nhãn hiển thị tiếng Việt dạng `Tháng MM/YYYY`.
 */
function formatPeriodLabel(periodMonth?: string): string {
  if (!periodMonth) return '';
  const parts = periodMonth.split('-');
  if (parts.length === 2) {
    return `Tháng ${parts[1]}/${parts[0]}`;
  }
  return periodMonth;
}

/**
 * Chuyển mã giới tính (`'male' | 'female'`) sang nhãn tiếng Việt (`'Nam'` / `'Nữ'`).
 */
function formatGenderVN(gender?: string): string {
  if (gender === 'male') return 'Nam';
  if (gender === 'female') return 'Nữ';
  return '';
}

/**
 * Chuyển mã loại lương (`MONTHLY`, `HOURLY`, `SHIFT`) sang nhãn tiếng Việt tương ứng.
 */
function formatSalaryTypeVN(salaryType?: string): string {
  switch ((salaryType || '').toUpperCase()) {
    case 'MONTHLY':
      return 'Lương tháng';
    case 'HOURLY':
      return 'Lương giờ';
    case 'SHIFT':
      return 'Lương ca';
    default:
      return salaryType || '';
  }
}

/**
 * Tạo chuỗi tóm tắt công thực tế / số ca / giờ làm phù hợp theo từng loại lương của phiếu lương.
 */
function formatActualWorkSummary(payslip: PayslipDetailedRecord): string {
  const normalizedType = (payslip.salaryType || '').toUpperCase();
  if (normalizedType === 'HOURLY') {
    return `${Number(payslip.totalWorkHours || 0)} giờ`;
  }
  if (normalizedType === 'SHIFT') {
    const shiftCount = payslip.totalShifts ?? payslip.workedDays ?? 0;
    return `${shiftCount} ca (${payslip.workedDays} công)`;
  }
  return `${payslip.workedDays} công (${Number(payslip.totalWorkHours || 0)} giờ)`;
}

/**
 * Khởi tạo đối tượng ExcelJS Workbook cơ bản với metadata người tạo và ngày tạo mặc định.
 */
function createBaseWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MT_GRMS';
  workbook.created = new Date();
  return workbook;
}

/**
 * Ghi tiêu đề chính (dòng 1) và phụ đề bộ lọc/thời gian xuất (dòng 2) vào sheet Excel.
 */
function writeSheetTitleAndSubtitle(
  sheet: ExcelJS.Worksheet,
  lastColumnLetter: string,
  title: string,
  subtitle: string
): void {
  sheet.mergeCells(`A1:${lastColumnLetter}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: EXCEL_FONT_FAMILY, size: 15, bold: true, color: { argb: EXCEL_COLOR.TITLE_TEXT } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells(`A2:${lastColumnLetter}2`);
  const subtitleCell = sheet.getCell('A2');
  subtitleCell.value = subtitle;
  subtitleCell.font = { name: EXCEL_FONT_FAMILY, size: 10, italic: true, color: { argb: EXCEL_COLOR.SUBTITLE_TEXT } };
  subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;
}

/**
 * Ghi dòng tiêu đề bảng với định dạng nền, font chữ, căn lề và đường viền chuẩn.
 */
function writeTableHeaders(
  sheet: ExcelJS.Worksheet,
  headerRowNumber: number,
  rowHeight: number,
  headers: readonly string[],
  centerAllHeaders: boolean
): void {
  const headerRow = sheet.getRow(headerRowNumber);
  headerRow.height = rowHeight;

  headers.forEach((headerText, index) => {
    const colIndex = index + 1;
    const cell = headerRow.getCell(colIndex);
    cell.value = headerText;
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = {
      horizontal: centerAllHeaders || colIndex === 1 ? 'center' : 'left',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });
}

/**
 * Thiết lập độ rộng cho từng cột trên sheet Excel theo danh sách độ rộng cấu hình sẵn.
 */
function applyColumnWidths(sheet: ExcelJS.Worksheet, widths: readonly number[]): void {
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
}

/**
 * Xuất workbook ExcelJS ra buffer XLSX và kích hoạt trình duyệt tải file về máy.
 */
async function triggerWorkbookDownload(workbook: ExcelJS.Workbook, fileName: string): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: EXCEL_FORMAT.MIME_XLSX });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// =========================================================================
// EXPORT DANH SÁCH NHÂN VIÊN
// =========================================================================

export interface ExportEmployeesOptions {
  branchName?: string;
  statusLabel?: string;
}

/**
 * Ghi một dòng dữ liệu nhân viên vào sheet Danh sách nhân viên kèm định dạng căn lề và viền.
 */
function writeEmployeeDataRow(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  serialNumber: number,
  employee: Employee
): void {
  const row = sheet.getRow(rowNumber);
  row.height = 20;

  const branchNames =
    employee.workingBranchNames && employee.workingBranchNames.length > 0
      ? employee.workingBranchNames.join(', ')
      : employee.salaryBranchName || '';

  const cellValues: Record<number, ExcelJS.CellValue> = {
    [EMPLOYEE_COL.STT]: serialNumber,
    [EMPLOYEE_COL.EMPLOYEE_CODE]: employee.employeeCode || '',
    [EMPLOYEE_COL.FULL_NAME]: employee.fullName || '',
    [EMPLOYEE_COL.PHONE]: employee.phone || '',
    [EMPLOYEE_COL.CITIZEN_ID]: employee.citizenId || '',
    [EMPLOYEE_COL.DATE_OF_BIRTH]: formatDateVN(employee.dateOfBirth),
    [EMPLOYEE_COL.GENDER]: formatGenderVN(employee.gender),
    [EMPLOYEE_COL.WORKING_BRANCHES]: branchNames,
    [EMPLOYEE_COL.START_DATE]: formatDateVN(employee.startDate),
    [EMPLOYEE_COL.USERNAME]: employee.userName || employee.email || '',
    [EMPLOYEE_COL.ADDRESS]: employee.address || '',
  };

  for (let colIndex = 1; colIndex <= EMPLOYEE_HEADERS.length; colIndex++) {
    const cell = row.getCell(colIndex);
    cell.value = cellValues[colIndex];
    cell.font = DATA_FONT;
    cell.alignment = {
      horizontal: EMPLOYEE_CENTER_COLUMNS.has(colIndex) ? 'center' : 'left',
      vertical: 'middle',
    };
    cell.border = THIN_BORDER;
  }
}

/**
 * Xây dựng ExcelJS Workbook chứa danh sách nhân viên cùng tiêu đề bộ lọc và định dạng chuẩn.
 */
export async function buildEmployeesWorkbook(
  employees: Employee[],
  options?: ExportEmployeesOptions
): Promise<ExcelJS.Workbook> {
  const workbook = createBaseWorkbook();
  const sheet = workbook.addWorksheet('Danh sách nhân viên');

  const branchText = options?.branchName || 'Tất cả chi nhánh';
  const statusText = options?.statusLabel || 'Tất cả trạng thái';
  const subtitle = `Chi nhánh: ${branchText} | Trạng thái: ${statusText} | Ngày xuất: ${dayjs().format(EXCEL_FORMAT.DATETIME_VN)}`;

  writeSheetTitleAndSubtitle(sheet, EMPLOYEE_LAST_COL_LETTER, 'DANH SÁCH NHÂN VIÊN', subtitle);
  writeTableHeaders(sheet, EMPLOYEE_HEADER_ROW, 24, EMPLOYEE_HEADERS, false);

  employees.forEach((employee, index) => {
    writeEmployeeDataRow(sheet, EMPLOYEE_DATA_START_ROW + index, index + 1, employee);
  });

  applyColumnWidths(sheet, EMPLOYEE_COL_WIDTHS);
  return workbook;
}

/**
 * Tạo và tải xuống file Excel (`.xlsx`) danh sách nhân viên theo bộ lọc hiện tại.
 */
export async function exportEmployeesToExcel(
  employees: Employee[],
  options?: ExportEmployeesOptions
): Promise<void> {
  const workbook = await buildEmployeesWorkbook(employees, options);
  const fileName = `Danh_sach_nhan_vien_${dayjs().format(EXCEL_FORMAT.FILE_TIMESTAMP)}.xlsx`;
  await triggerWorkbookDownload(workbook, fileName);
}

// =========================================================================
// EXPORT BẢNG LƯƠNG NHÂN VIÊN
// =========================================================================

export interface ExportPayslipsOptions {
  periodMonth: string;
  branchName?: string;
}

interface PayslipSummaryRowSpec {
  label: string;
  value: ExcelJS.CellValue;
  extraLabel?: string;
  extraValue?: ExcelJS.CellValue;
}

/**
 * Ghi khối thống kê tổng hợp quỹ lương (tổng nhân viên, tổng phải trả, đã/chưa thanh toán) bằng công thức Excel.
 */
function buildPayslipSummarySection(
  sheet: ExcelJS.Worksheet,
  payslips: PayslipDetailedRecord[],
  dataEndRow: number
): void {
  const hasData = payslips.length > 0;
  let totalNet = 0;
  let totalPaid = 0;
  let totalUnpaid = 0;
  let paidCount = 0;
  let unpaidCount = 0;

  for (const payslip of payslips) {
    const netAmount = payslip.netSalary || 0;
    totalNet += netAmount;
    if (payslip.status === 'PAID') {
      totalPaid += netAmount;
      paidCount += 1;
    } else {
      totalUnpaid += netAmount;
      unpaidCount += 1;
    }
  }

  const employeeCodeRange = `B${PAYSLIP_DATA_START_ROW}:B${dataEndRow}`;
  const netSalaryRange = `Q${PAYSLIP_DATA_START_ROW}:Q${dataEndRow}`;
  const statusRange = `R${PAYSLIP_DATA_START_ROW}:R${dataEndRow}`;

  const summarySpecs: PayslipSummaryRowSpec[] = [
    {
      label: 'Tổng số nhân viên (phiếu lương):',
      value: hasData ? { formula: `COUNTA(${employeeCodeRange})`, result: payslips.length } : 0,
    },
    {
      label: 'Tổng quỹ lương phải trả (NetSalary):',
      value: hasData ? { formula: `SUM(${netSalaryRange})`, result: totalNet } : 0,
    },
    {
      label: 'Tổng tiền đã thanh toán:',
      value: hasData ? { formula: `SUMIF(${statusRange},"Đã thanh toán",${netSalaryRange})`, result: totalPaid } : 0,
      extraLabel: 'Số phiếu đã thanh toán:',
      extraValue: hasData ? { formula: `COUNTIF(${statusRange},"Đã thanh toán")`, result: paidCount } : 0,
    },
    {
      label: 'Tổng tiền chưa thanh toán:',
      value: hasData ? { formula: `SUMIF(${statusRange},"Chưa thanh toán",${netSalaryRange})`, result: totalUnpaid } : 0,
      extraLabel: 'Số phiếu chưa thanh toán:',
      extraValue: hasData ? { formula: `COUNTIF(${statusRange},"Chưa thanh toán")`, result: unpaidCount } : 0,
    },
  ];

  summarySpecs.forEach((spec, index) => {
    const rowNumber = PAYSLIP_SUMMARY_START_ROW + index;
    const row = sheet.getRow(rowNumber);
    row.height = 20;

    // Cột B:C — Nhãn thống kê chính
    sheet.mergeCells(`B${rowNumber}:C${rowNumber}`);
    const labelCell = row.getCell(PAYSLIP_COL.EMPLOYEE_CODE);
    labelCell.value = spec.label;
    labelCell.font = BOLD_LABEL_FONT;
    labelCell.fill = SUMMARY_LABEL_FILL;
    labelCell.border = THIN_BORDER;
    row.getCell(PAYSLIP_COL.EMPLOYEE_NAME).border = THIN_BORDER;

    // Cột D — Giá trị thống kê chính
    const valueCell = row.getCell(PAYSLIP_COL.BRANCH_NAME);
    valueCell.value = spec.value;
    valueCell.font = { name: EXCEL_FONT_FAMILY, size: 11, bold: true, color: { argb: EXCEL_COLOR.SUMMARY_VALUE_TEXT } };
    valueCell.alignment = { horizontal: 'right', vertical: 'middle' };
    valueCell.numFmt = EXCEL_FORMAT.INTEGER;
    valueCell.border = THIN_BORDER;

    if (spec.extraLabel !== undefined) {
      // Cột F:G — Nhãn phụ
      sheet.mergeCells(`F${rowNumber}:G${rowNumber}`);
      const extraLabelCell = row.getCell(PAYSLIP_COL.STANDARD_DAYS);
      extraLabelCell.value = spec.extraLabel;
      extraLabelCell.font = BOLD_LABEL_FONT;
      extraLabelCell.fill = SUMMARY_LABEL_FILL;
      extraLabelCell.border = THIN_BORDER;
      row.getCell(PAYSLIP_COL.ACTUAL_WORK_SUMMARY).border = THIN_BORDER;

      // Cột H — Giá trị phụ
      const extraValueCell = row.getCell(PAYSLIP_COL.PAID_LEAVE_DAYS);
      extraValueCell.value = spec.extraValue;
      extraValueCell.font = { name: EXCEL_FONT_FAMILY, size: 11, bold: true, color: { argb: EXCEL_COLOR.DATA_TEXT } };
      extraValueCell.alignment = { horizontal: 'right', vertical: 'middle' };
      extraValueCell.numFmt = EXCEL_FORMAT.INTEGER;
      extraValueCell.border = THIN_BORDER;
    }
  });
}

/**
 * Ghi một dòng dữ liệu chi tiết phiếu lương vào sheet Bảng lương kèm định dạng số tiền, số thập phân và căn lề.
 */
function writePayslipDataRow(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  serialNumber: number,
  payslip: PayslipDetailedRecord
): void {
  const row = sheet.getRow(rowNumber);
  row.height = 20;

  const paymentStatusLabel = payslip.status === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán';
  const cellValues: Record<number, ExcelJS.CellValue> = {
    [PAYSLIP_COL.STT]: serialNumber,
    [PAYSLIP_COL.EMPLOYEE_CODE]: payslip.employeeCode || '',
    [PAYSLIP_COL.EMPLOYEE_NAME]: payslip.employeeName || '',
    [PAYSLIP_COL.BRANCH_NAME]: payslip.branchName || '',
    [PAYSLIP_COL.SALARY_TYPE]: formatSalaryTypeVN(payslip.salaryType),
    [PAYSLIP_COL.STANDARD_DAYS]: Number(payslip.standardDays || 0),
    [PAYSLIP_COL.ACTUAL_WORK_SUMMARY]: formatActualWorkSummary(payslip),
    [PAYSLIP_COL.PAID_LEAVE_DAYS]: Number(payslip.paidLeaveDays || 0),
    [PAYSLIP_COL.LATE_MINUTES]: Number(payslip.totalLateMinutes || 0),
    [PAYSLIP_COL.EARLY_LEAVE_MINUTES]: Number(payslip.totalEarlyLeaveMinutes || 0),
    [PAYSLIP_COL.BASE_SALARY_EARNED]: Math.round(payslip.baseSalaryEarned || 0),
    [PAYSLIP_COL.OVERTIME_PAY]: Math.round(payslip.overtimePay || 0),
    [PAYSLIP_COL.TOTAL_ALLOWANCE]: Math.round(payslip.totalAllowance ?? 0),
    [PAYSLIP_COL.TOTAL_EARNINGS]: Math.round(payslip.totalEarnings || 0),
    [PAYSLIP_COL.SOCIAL_INSURANCE]: Math.round(payslip.socialInsurance || 0),
    [PAYSLIP_COL.ADVANCE_DEDUCTION]: Math.round(payslip.advanceDeduction || 0),
    [PAYSLIP_COL.NET_SALARY]: Math.round(payslip.netSalary || 0),
    [PAYSLIP_COL.PAYMENT_STATUS]: paymentStatusLabel,
    [PAYSLIP_COL.PAYMENT_METHOD]: payslip.paymentMethod || '',
    [PAYSLIP_COL.PAID_AT]: formatDateTimeVN(payslip.paidAt),
  };

  for (let colIndex = 1; colIndex <= PAYSLIP_TOTAL_COLUMNS; colIndex++) {
    const cell = row.getCell(colIndex);
    cell.value = cellValues[colIndex];
    cell.font = DATA_FONT;
    cell.border = THIN_BORDER;

    if (PAYSLIP_MONEY_COLUMNS.has(colIndex) || PAYSLIP_INTEGER_COLUMNS.has(colIndex)) {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = EXCEL_FORMAT.INTEGER;
    } else if (PAYSLIP_DECIMAL_COLUMNS.has(colIndex)) {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = EXCEL_FORMAT.DECIMAL_2;
    } else if (PAYSLIP_CENTER_COLUMNS.has(colIndex)) {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
}

/**
 * Ghi dòng TỔNG CỘNG cuối bảng lương với công thức `SUM` cho các cột thu nhập, khấu trừ và thực nhận.
 */
function writePayslipTotalRow(
  sheet: ExcelJS.Worksheet,
  payslips: PayslipDetailedRecord[],
  dataEndRow: number
): void {
  const totalRowNumber = dataEndRow + 1;
  const totalRow = sheet.getRow(totalRowNumber);
  totalRow.height = 24;

  sheet.mergeCells(`A${totalRowNumber}:J${totalRowNumber}`);
  const totalLabelCell = totalRow.getCell(PAYSLIP_COL.STT);
  totalLabelCell.value = 'TỔNG CỘNG';
  totalLabelCell.font = BOLD_LABEL_FONT;
  totalLabelCell.alignment = { horizontal: 'right', vertical: 'middle' };

  for (let colIndex = 1; colIndex <= PAYSLIP_TOTAL_COLUMNS; colIndex++) {
    const cell = totalRow.getCell(colIndex);
    cell.fill = TOTAL_ROW_FILL;
    cell.border = THIN_BORDER;
  }

  for (const colDef of PAYSLIP_TOTAL_COLUMNS_SPEC) {
    const columnSum = payslips.reduce((acc, record) => acc + colDef.extractValue(record), 0);
    const cell = totalRow.getCell(colDef.columnIndex);
    cell.value = {
      formula: `SUM(${colDef.columnLetter}${PAYSLIP_DATA_START_ROW}:${colDef.columnLetter}${dataEndRow})`,
      result: columnSum,
    };
    cell.font = BOLD_LABEL_FONT;
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    cell.numFmt = EXCEL_FORMAT.INTEGER;
  }
}

/**
 * Xây dựng ExcelJS Workbook bảng lương nhân viên đầy đủ tiêu đề, khối tổng hợp, chi tiết phiếu lương và dòng tổng cộng.
 */
export async function buildPayslipsWorkbook(
  payslips: PayslipDetailedRecord[],
  options: ExportPayslipsOptions
): Promise<ExcelJS.Workbook> {
  const workbook = createBaseWorkbook();
  const sheet = workbook.addWorksheet('Bảng lương');

  const periodLabel = formatPeriodLabel(options.periodMonth);
  const title = `BẢNG LƯƠNG NHÂN VIÊN — ${periodLabel.toUpperCase()}`;
  const subtitle = `Kỳ lương: ${periodLabel} | Chi nhánh: ${options.branchName || 'Tất cả chi nhánh'} | Ngày xuất báo cáo: ${dayjs().format(EXCEL_FORMAT.DATETIME_VN)}`;
  const dataEndRow = payslips.length > 0 ? PAYSLIP_DATA_START_ROW + payslips.length - 1 : PAYSLIP_DATA_START_ROW;

  writeSheetTitleAndSubtitle(sheet, PAYSLIP_LAST_COL_LETTER, title, subtitle);
  buildPayslipSummarySection(sheet, payslips, dataEndRow);
  writeTableHeaders(sheet, PAYSLIP_HEADER_ROW, 28, PAYSLIP_HEADERS, true);

  payslips.forEach((payslip, index) => {
    writePayslipDataRow(sheet, PAYSLIP_DATA_START_ROW + index, index + 1, payslip);
  });

  if (payslips.length > 0) {
    writePayslipTotalRow(sheet, payslips, dataEndRow);
  }

  applyColumnWidths(sheet, PAYSLIP_COL_WIDTHS);
  return workbook;
}

/**
 * Tạo và tải xuống file Excel (`.xlsx`) bảng lương nhân viên cho kỳ lương chỉ định.
 */
export async function exportPayslipsToExcel(
  payslips: PayslipDetailedRecord[],
  options: ExportPayslipsOptions
): Promise<void> {
  const workbook = await buildPayslipsWorkbook(payslips, options);
  const periodSegment = options.periodMonth || dayjs().format('YYYY-MM');
  const fileName = `Bang_luong_${periodSegment}_${dayjs().format(EXCEL_FORMAT.FILE_TIMESTAMP)}.xlsx`;
  await triggerWorkbookDownload(workbook, fileName);
}
