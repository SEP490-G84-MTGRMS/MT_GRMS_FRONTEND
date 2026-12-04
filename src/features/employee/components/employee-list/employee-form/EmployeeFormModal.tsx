/**
 * Modal Thêm mới / Cập nhật hồ sơ nhân viên (`EmployeeFormModal`).
 * - Gộp trực tiếp toàn bộ state, đồng bộ dữ liệu, tải ảnh đại diện / mẫu FaceID (vector 128 chiều),
 *   quản lý chi nhánh làm việc, thiết lập lương / OT / phụ cấp và luồng submit gọi API tạo/cập nhật nhân viên.
 * - Toàn bộ quy tắc kiểm tra dữ liệu thuần (16 hàm validate) được tách riêng tại `employeeFormValidators.ts`.
 * - Gồm 2 tab giao diện:
 *   1. Tab `Thông tin`: Thông tin khởi tạo + Upload Avatar & Mẫu FaceID, Thông tin công việc, Ngân hàng, Thông tin cá nhân.
 *   2. Tab `Thiết lập lương`: Hình thức trả lương, Mức lương chính, Hợp đồng đóng bảo hiểm 10.5%, Hệ số OT và Bảng phụ cấp.
 */
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  ChevronDown,
  Plus,
  RotateCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Employee, Branch, AllowanceItem, SalaryType } from '../../../types';
import { employeeApi } from '../../../api/employeeApi';
import { mapFormToCreatePayload } from '../../../lib/employeeMapper';
import { extractDescriptorFromImage } from '../../../lib/faceIdService';
import { getVietnamTodayIso } from '../../../lib/vietnamTime';
import { CreateUserModal } from '../identity-account/CreateUserModal';
import {
  PREDEFINED_BANKS,
  readFileAsDataUrl,
  validateFullName,
  validatePhone,
  findDuplicateNameWarning,
  validateDateOfBirthAndStartDate,
  validateAllowances,
  validateCitizenId,
  validateEmployeeCode,
  validateEmail,
  validateBaseSalary,
  validateInsuranceBaseSalary,
  validateOtWeekday,
  validateOtSunday,
  validateNote,
  validateAddress,
  validateBankAccountNumber,
  validateBankAccountHolder,
} from './employeeFormValidators';
import './EmployeeFormModal.css';

interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee?: Employee | null;
  onSave: (employee: Employee, isAddNew?: boolean, warning?: string) => void;
  branches: Branch[];
  existingEmployees?: Employee[];
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  isOpen,
  onClose,
  employee,
  onSave,
  branches,
  existingEmployees = [],
}) => {
  // ─── 1. TRẠNG THÁI CHUNG CỦA MODAL & SUB-MODAL ───
  const [activeTab, setActiveTab] = useState<'info' | 'salary'>('info');
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // ─── 2. TRẠNG THÁI TAB 1: THÔNG TIN CƠ BẢN, AVATAR & FACEID ───
  const [fullName, setFullName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [faceDescriptor, setFaceDescriptor] = useState<string | null>(null);
  const [faceImageUrls, setFaceImageUrls] = useState<string[]>([]);
  const [faceDescriptorsList, setFaceDescriptorsList] = useState<number[][]>([]);
  const [faceScanStatus, setFaceScanStatus] = useState<'idle' | 'scanning' | 'success' | 'warning'>('idle');
  const [faceScanMessage, setFaceScanMessage] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const trainingInputRef = useRef<HTMLInputElement>(null);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [citizenId, setCitizenId] = useState('');
  const [address, setAddress] = useState('');

  // Thông tin công việc & tài khoản liên kết
  const [startDate, setStartDate] = useState('');
  const [workingBranchId, setWorkingBranchId] = useState<string>('');
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [note, setNote] = useState('');

  // Thông tin ngân hàng nhận lương
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankSelect, setBankSelect] = useState('Techcombank');
  const [customBankName, setCustomBankName] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');

  // ─── 3. TRẠNG THÁI TAB 2: THIẾT LẬP LƯƠNG, BẢO HIỂM, OT & PHỤ CẤP ───
  const [salaryType, setSalaryType] = useState<SalaryType>('monthly');
  const [baseSalary, setBaseSalary] = useState<number | ''>('');
  const [hasLaborContract, setHasLaborContract] = useState<boolean>(false);
  const [insuranceBaseSalary, setInsuranceBaseSalary] = useState<number | ''>('');
  const [otWeekday, setOtWeekday] = useState('');
  const [otSunday, setOtSunday] = useState('');
  const [otDayOff, setOtDayOff] = useState('');
  const [otHoliday, setOtHoliday] = useState('300%');
  const [enableAllowance, setEnableAllowance] = useState(false);
  const [allowances, setAllowances] = useState<AllowanceItem[]>([]);

  // Trạng thái inline validation
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  /** Đánh dấu trường đã được người dùng tương tác (blur/change) để bật hiển thị lỗi inline */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  /**
   * Đồng bộ dữ liệu vào form mỗi khi mở modal hoặc thay đổi nhân viên đang chỉnh sửa:
   * - Chế độ Sửa: nạp thông tin cá nhân, parse mảng `faceImageUrls` và vector `faceDescriptor` (hỗ trợ cả mảng 1D/2D),
   *   tự nhận diện ngân hàng thuộc danh sách có sẵn hay `OTHER`, và nạp cấu hình lương/OT/phụ cấp.
   * - Chế độ Tạo mới: reset toàn bộ trường về giá trị mặc định (ngày bắt đầu = hôm nay theo giờ VN).
   */
  useEffect(() => {
    if (employee) {
      setFullName(employee.fullName || '');
      setEmployeeCode(employee.employeeCode || '');
      setPhone(employee.phone || '');
      setEmail(employee.email || '');
      setAvatarUrl(employee.avatarUrl || '');
      setFaceDescriptor(employee.faceDescriptor || null);

      let initialImages: string[] = [];
      if (employee.faceImageUrls) {
        try {
          if (Array.isArray(employee.faceImageUrls)) {
            initialImages = employee.faceImageUrls;
          } else if (typeof employee.faceImageUrls === 'string') {
            if (employee.faceImageUrls.startsWith('[')) {
              initialImages = JSON.parse(employee.faceImageUrls);
            } else {
              initialImages = [employee.faceImageUrls];
            }
          }
        } catch {
          initialImages = [];
        }
      }
      if (initialImages.length === 0 && employee.avatarUrl) {
        initialImages = [employee.avatarUrl];
      }
      setFaceImageUrls(initialImages);

      let initialDescriptors: number[][] = [];
      if (employee.faceDescriptor) {
        try {
          const parsed = JSON.parse(employee.faceDescriptor);
          if (Array.isArray(parsed)) {
            if (parsed.length > 0 && Array.isArray(parsed[0])) {
              initialDescriptors = parsed as number[][];
            } else if (parsed.length === 128 && typeof parsed[0] === 'number') {
              initialDescriptors = [parsed as number[]];
            }
          }
        } catch {
          initialDescriptors = [];
        }
      }
      setFaceDescriptorsList(initialDescriptors);

      if (initialDescriptors.length > 0) {
        setFaceScanStatus('success');
        setFaceScanMessage(`Đã kích hoạt FaceID (${initialDescriptors.length} mẫu khuôn mặt)`);
      } else {
        setFaceScanStatus('idle');
        setFaceScanMessage(null);
      }

      setGender(employee.gender || 'male');
      setDateOfBirth(employee.dateOfBirth || '');
      setCitizenId(employee.citizenId || '');
      setAddress(employee.address || '');

      setStartDate(employee.startDate || '');
      const initBranchId =
        employee.salaryBranchId ||
        (employee.workingBranchIds && employee.workingBranchIds[0]) ||
        (branches[0]?.id || '');
      setWorkingBranchId(initBranchId);
      setUserId(employee.userId || '');
      setUserName(employee.userName || '');
      setUserPassword('');
      setNote(employee.note || '');

      setBankAccountNumber(employee.bankAccountNumber || '');
      const empBank = employee.bankName || '';
      if (empBank && PREDEFINED_BANKS.some((b) => b.value === empBank)) {
        setBankSelect(empBank);
        setCustomBankName('');
      } else if (empBank) {
        setBankSelect('OTHER');
        setCustomBankName(empBank);
      } else {
        setBankSelect('Techcombank');
        setCustomBankName('');
      }
      setBankAccountHolder(employee.bankAccountHolder || '');

      if (employee.salaryConfig) {
        setSalaryType(employee.salaryConfig.salaryType);
        setBaseSalary(employee.salaryConfig.baseSalary ?? '');
        setHasLaborContract(Boolean(employee.salaryConfig.hasLaborContract));
        setInsuranceBaseSalary(employee.salaryConfig.insuranceBaseSalary ?? '');
        setOtWeekday(employee.salaryConfig.otWeekday || '');
        setOtSunday(employee.salaryConfig.otSunday || '');
        setOtDayOff(employee.salaryConfig.otDayOff || '');
        setOtHoliday(employee.salaryConfig.otHoliday);
        const empAllowances = employee.salaryConfig.allowances || [];
        setAllowances(empAllowances);
        setEnableAllowance(empAllowances.length > 0);
      }
    } else {
      setFullName('');
      setEmployeeCode('');
      setPhone('');
      setEmail('');
      setAvatarUrl('');
      setFaceDescriptor(null);
      setFaceImageUrls([]);
      setFaceDescriptorsList([]);
      setFaceScanStatus('idle');
      setFaceScanMessage(null);
      setGender('male');
      setDateOfBirth('');
      setCitizenId('');
      setAddress('');

      setStartDate(getVietnamTodayIso());
      setWorkingBranchId(branches[0]?.id || '');
      setUserId('');
      setUserName('');
      setUserPassword('');
      setNote('');

      setBankAccountNumber('');
      setBankSelect('Techcombank');
      setCustomBankName('');
      setBankAccountHolder('');

      setSalaryType('monthly');
      setBaseSalary('');
      setHasLaborContract(false);
      setInsuranceBaseSalary('');
      setOtWeekday('');
      setOtSunday('');
      setOtDayOff('');
      setAllowances([]);
      setEnableAllowance(false);
    }
    setFormError(null);
    setIsSubmitting(false);
    setTouched({});
    setHasSubmitted(false);
  }, [employee, branches, isOpen]);

  // ─── 4. TÍNH TOÁN LỖI VALIDATION REALTIME (TỪ employeeFormValidators.ts) ───
  const fullNameError = useMemo(() => validateFullName(fullName), [fullName]);
  const phoneError = useMemo(() => validatePhone(phone), [phone]);
  const duplicateNameWarning = useMemo(
    () => findDuplicateNameWarning(fullName, existingEmployees, employee?.id),
    [fullName, existingEmployees, employee?.id]
  );
  const dateOfBirthAndStartDateError = useMemo(
    () => validateDateOfBirthAndStartDate(dateOfBirth, startDate),
    [dateOfBirth, startDate]
  );
  const allowancesError = useMemo(
    () => validateAllowances(enableAllowance, allowances),
    [enableAllowance, allowances]
  );
  const citizenIdError = useMemo(() => validateCitizenId(citizenId), [citizenId]);
  const employeeCodeError = useMemo(() => validateEmployeeCode(employeeCode), [employeeCode]);
  const emailError = useMemo(() => validateEmail(email), [email]);
  const baseSalaryError = useMemo(() => validateBaseSalary(baseSalary), [baseSalary]);
  const insuranceBaseSalaryError = useMemo(
    () => validateInsuranceBaseSalary(salaryType, hasLaborContract, insuranceBaseSalary, baseSalary),
    [salaryType, hasLaborContract, insuranceBaseSalary, baseSalary]
  );
  const otWeekdayError = useMemo(() => validateOtWeekday(otWeekday), [otWeekday]);
  const otSundayError = useMemo(() => validateOtSunday(otSunday), [otSunday]);
  const noteError = useMemo(() => validateNote(note), [note]);
  const addressError = useMemo(() => validateAddress(address), [address]);
  const bankAccountNumberError = useMemo(
    () => validateBankAccountNumber(bankAccountNumber),
    [bankAccountNumber]
  );
  const bankAccountHolderError = useMemo(
    () => validateBankAccountHolder(bankAccountHolder),
    [bankAccountHolder]
  );

  // ─── 5. DROPDOWN CHỌN CHI NHÁNH LÀM VIỆC (CÓ TÌM KIẾM) ───
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [branchSearchKeyword, setBranchSearchKeyword] = useState('');
  const branchDropdownRef = useRef<HTMLDivElement>(null);

  /** Tự đóng dropdown chọn chi nhánh khi người dùng bấm chuột ra bên ngoài */
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(event.target as Node)) {
        setIsBranchDropdownOpen(false);
      }
    };

    if (isBranchDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isBranchDropdownOpen]);

  const filteredBranches = branches.filter((b) =>
    b.name.toLowerCase().includes(branchSearchKeyword.trim().toLowerCase())
  );

  /** Chọn chi nhánh làm việc từ dropdown, đóng menu và xóa từ khóa tìm kiếm chi nhánh */
  const handleSelectBranch = (branchId: string) => {
    setWorkingBranchId(branchId);
    setIsBranchDropdownOpen(false);
    setBranchSearchKeyword('');
  };

  // ─── 6. CÁC HÀM XỬ LÝ ẢNH ĐẠI DIỆN & MẪU KHUÔN MẶT FACEID ───

  /**
   * Tải ảnh đại diện (giới hạn 5MB), đọc DataURL hiển thị ngay và chạy AI `extractDescriptorFromImage`
   * trích xuất vector FaceID 128 chiều để lưu vào danh sách mẫu khuôn mặt (tối đa 4 mẫu).
   */
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setFormError('Kích thước ảnh đại diện không được vượt quá 5MB.');
      return;
    }

    try {
      setIsUploadingAvatar(true);
      setFormError(null);
      setFaceScanStatus('scanning');
      setFaceScanMessage('Đang đọc ảnh và trích xuất vector khuôn mặt...');
      const localDataUrl = await readFileAsDataUrl(file);
      setAvatarUrl(localDataUrl);

      try {
        const img = new Image();
        img.src = localDataUrl;
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });

        const descriptor = await extractDescriptorFromImage(img);
        if (descriptor && descriptor.length === 128) {
          const remainingUrls = faceImageUrls.filter((u) => u !== localDataUrl);
          const newUrls = [localDataUrl, ...remainingUrls].slice(0, 4);
          const newDescriptors = [descriptor, ...faceDescriptorsList.slice(1)].slice(0, 4);

          setFaceImageUrls(newUrls);
          setFaceDescriptorsList(newDescriptors);
          setFaceDescriptor(JSON.stringify(newDescriptors));
          setFaceScanStatus('success');
          setFaceScanMessage(`Đã nhận diện FaceID thành công (${newDescriptors.length} mẫu khuôn mặt).`);
        } else {
          setFaceScanStatus('warning');
          setFaceScanMessage('Không phát hiện khuôn mặt rõ ràng trong ảnh đại diện. Vui lòng chọn ảnh chụp thẳng, rõ nét.');
        }
      } catch (scanErr) {
        console.warn('Lỗi trích xuất khuôn mặt từ avatar:', scanErr);
        setFaceScanStatus('warning');
        setFaceScanMessage('Không thể trích xuất FaceID từ ảnh này.');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Không thể đọc ảnh đại diện. Vui lòng thử lại.');
      setFaceScanStatus('idle');
      setFaceScanMessage(null);
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  /**
   * Thêm ảnh mẫu huấn luyện FaceID (tối đa 4 ảnh, mỗi ảnh <= 5MB), trích xuất vector 128 chiều
   * và tự gán làm ảnh đại diện nếu nhân viên chưa có avatar.
   */
  const handleTrainingImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (faceImageUrls.length >= 4) {
      setFormError('Hệ thống chỉ hỗ trợ tối đa 4 ảnh mẫu huấn luyện FaceID.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError('Kích thước ảnh không được vượt quá 5MB.');
      return;
    }

    try {
      setIsUploadingAvatar(true);
      setFormError(null);
      setFaceScanStatus('scanning');
      setFaceScanMessage('Đang đọc ảnh mẫu và trích xuất vector khuôn mặt...');
      const localDataUrl = await readFileAsDataUrl(file);

      try {
        const img = new Image();
        img.src = localDataUrl;
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });

        const descriptor = await extractDescriptorFromImage(img);
        if (descriptor && descriptor.length === 128) {
          const newUrls = [...faceImageUrls, localDataUrl].slice(0, 4);
          const newDescriptors = [...faceDescriptorsList, descriptor].slice(0, 4);
          if (!avatarUrl) {
            setAvatarUrl(localDataUrl);
          }
          setFaceImageUrls(newUrls);
          setFaceDescriptorsList(newDescriptors);
          setFaceDescriptor(JSON.stringify(newDescriptors));
          setFaceScanStatus('success');
          setFaceScanMessage(`Đã thêm mẫu FaceID thành công (${newDescriptors.length}/4 mẫu).`);
        } else {
          setFormError('Không phát hiện khuôn mặt rõ nét trong ảnh mẫu này. Vui lòng chọn góc mặt rõ ràng hơn.');
          setFaceScanStatus('warning');
          setFaceScanMessage('Ảnh mẫu không nhận diện được khuôn mặt.');
        }
      } catch (scanErr) {
        console.warn('Lỗi trích xuất khuôn mặt từ ảnh mẫu:', scanErr);
        setFormError('Không thể trích xuất đặc trưng khuôn mặt từ ảnh này.');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Không thể đọc ảnh mẫu.');
    } finally {
      setIsUploadingAvatar(false);
      if (trainingInputRef.current) {
        trainingInputRef.current.value = '';
      }
    }
  };

  /** Xóa một ảnh mẫu FaceID theo chỉ số và đồng bộ lại mảng vector `faceDescriptor` + avatar dự phòng */
  const handleRemoveTrainingImage = (index: number) => {
    const removedUrl = faceImageUrls[index];
    const newUrls = faceImageUrls.filter((_, i) => i !== index);
    const newDescriptors = faceDescriptorsList.filter((_, i) => i !== index);

    setFaceImageUrls(newUrls);
    setFaceDescriptorsList(newDescriptors);

    if (avatarUrl === removedUrl) {
      setAvatarUrl(newUrls.length > 0 ? newUrls[0] : '');
    }

    if (newDescriptors.length > 0) {
      setFaceDescriptor(JSON.stringify(newDescriptors));
      setFaceScanStatus('success');
      setFaceScanMessage(`Còn lại ${newDescriptors.length} mẫu khuôn mặt FaceID`);
    } else {
      setFaceDescriptor(null);
      setFaceScanStatus('idle');
      setFaceScanMessage(null);
    }
  };

  /** Xóa ảnh đại diện hiện tại (nếu còn nhiều mẫu FaceID thì đẩy mẫu kế tiếp lên thay thế) */
  const handleRemoveAvatar = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (faceImageUrls.length > 1) {
      handleRemoveTrainingImage(0);
    } else {
      setAvatarUrl('');
      setFaceDescriptor(null);
      setFaceImageUrls([]);
      setFaceDescriptorsList([]);
      setFaceScanStatus('idle');
      setFaceScanMessage(null);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  // ─── 7. CÁC HÀM QUẢN LÝ DANH SÁCH PHỤ CẤP LƯƠNG ───

  /** Cập nhật tên của một dòng phụ cấp theo `id` */
  const handleAllowanceNameChange = (id: string, name: string) => {
    setAllowances(allowances.map((item) => (item.id === id ? { ...item, name } : item)));
  };

  /** Cập nhật số tiền của một dòng phụ cấp theo `id` */
  const handleAllowanceAmountChange = (id: string, amount: number) => {
    setAllowances(allowances.map((item) => (item.id === id ? { ...item, amount } : item)));
  };

  /** Bật/tắt áp dụng một khoản phụ cấp theo `id` */
  const handleAllowanceToggle = (id: string) => {
    setAllowances(
      allowances.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  };

  /** Xóa một dòng phụ cấp khỏi danh sách */
  const handleDeleteAllowance = (id: string) => {
    setAllowances(allowances.filter((item) => item.id !== id));
  };

  /** Thêm một dòng phụ cấp trống mới và tự bật công tắc áp dụng phụ cấp */
  const handleAddAllowanceRow = () => {
    setEnableAllowance(true);
    const newAl: AllowanceItem = {
      id: `al_${Date.now()}`,
      name: '',
      type: 'monthly',
      amount: 0,
      enabled: true,
    };
    setAllowances((prev) => [...prev, newAl]);
  };

  /** Tổng tiền phụ cấp của các khoản đang được bật (`enabled = true`) */
  const totalAllowances = enableAllowance
    ? allowances
        .filter((a) => a.enabled)
        .reduce((sum, a) => sum + (Number(a.amount) || 0), 0)
    : 0;

  // ─── 8. CẤP TÀI KHOẢN & SUBMIT LƯU HỒ SƠ NHÂN VIÊN ───

  /** Nhận thông tin tài khoản đăng nhập từ `CreateUserModal` để gắn vào hồ sơ nhân viên */
  const handleCreateUserSuccess = (user: { id: string; username: string; password?: string }) => {
    setUserId(user.id);
    setUserName(user.username);
    if (user.password) {
      setUserPassword(user.password);
    }
  };

  /**
   * Luồng submit lưu hồ sơ nhân viên (Tạo mới / Cập nhật):
   * 1. Chặn gửi khi đang xử lý ảnh; kiểm tra toàn bộ lỗi Tab Thông tin & Tab Lương (tự chuyển sang tab lỗi).
   * 2. Chuẩn hóa SĐT (`+84`/`84` -> `0`), CCCD, dữ liệu FaceID và map sang payload API (`mapFormToCreatePayload`).
   * 3. Gọi `updateEmployee` hoặc `createEmployee`; nếu tạo mới có kèm `userName` thì tự động gọi `createIdentityAccount`.
   * 4. Báo kết quả qua `onSave`; đóng modal hoặc giữ modal và reset các trường chính nếu `isAddNew = true`.
   */
  const handleSave = async (isAddNew: boolean = false) => {
    setHasSubmitted(true);
    setFormError(null);

    if (isUploadingAvatar) {
      setFormError('Ảnh đại diện đang được xử lý, vui lòng chờ trong giây lát!');
      return;
    }

    const infoErrors: Array<string | null> = [
      fullNameError,
      phoneError,
      citizenIdError,
      employeeCodeError,
      emailError,
      addressError,
      noteError,
      bankAccountNumberError,
      bankAccountHolderError,
      bankSelect === 'OTHER' && !customBankName.trim() ? 'Vui lòng nhập tên ngân hàng khác!' : null,
      dateOfBirthAndStartDateError,
    ];
    const firstInfoError = infoErrors.find(Boolean);
    if (firstInfoError) {
      setFormError(firstInfoError);
      setActiveTab('info');
      return;
    }

    const salaryErrors: Array<string | null> = [
      baseSalaryError,
      insuranceBaseSalaryError,
      otWeekdayError,
      otSundayError,
      allowancesError,
    ];
    const firstSalaryError = salaryErrors.find(Boolean);
    if (firstSalaryError) {
      setFormError(firstSalaryError);
      setActiveTab('salary');
      return;
    }

    const effectiveBankName = bankSelect === 'OTHER' ? customBankName.trim() : bankSelect;

    const targetBranchId = workingBranchId || (branches[0] ? branches[0].id : '');
    if (!targetBranchId) {
      setFormError('Vui lòng chọn chi nhánh làm việc!');
      return;
    }

    const effectiveAvatar = avatarUrl || (faceImageUrls.length > 0 ? faceImageUrls[0] : undefined);
    const effectiveFaceDesc =
      faceDescriptorsList.length > 0 ? JSON.stringify(faceDescriptorsList) : faceDescriptor;
    const effectiveFaceUrls =
      faceImageUrls.length > 0
        ? JSON.stringify(faceImageUrls)
        : effectiveAvatar
          ? JSON.stringify([effectiveAvatar])
          : undefined;

    const normalizedPhone = phone
      .trim()
      .replace(/[\s.\-]/g, '')
      .replace(/^\+84/, '0')
      .replace(/^84(?=[0-9]{9}$)/, '0');
    const normalizedCitizenId = citizenId.trim().replace(/\s+/g, '');

    const payload = mapFormToCreatePayload(
      {
        employeeCode: !employee ? employeeCode : undefined,
        fullName: fullName.replace(/\s+/g, ' ').trim(),
        citizenId: normalizedCitizenId,
        phone: normalizedPhone,
        email,
        address,
        startDate,
        note,
        gender,
        dateOfBirth,
        bankAccountNumber,
        bankName: effectiveBankName,
        bankAccountHolder,
        avatarUrl: effectiveAvatar,
        faceDescriptor: effectiveFaceDesc,
        faceImageUrls: effectiveFaceUrls,
        salaryBranchId: targetBranchId,
        userId: userId && !userId.startsWith('temp_') ? userId : undefined,
        userName: userName.trim() || undefined,
        password: userPassword.trim() || undefined,
        role: 'STAFF',
      },
      {
        salaryType,
        baseSalary: Number(baseSalary) || 0,
        hasLaborContract: salaryType === 'monthly' && hasLaborContract,
        insuranceBaseSalary:
          salaryType === 'monthly' && hasLaborContract
            ? insuranceBaseSalary === ''
              ? Number(baseSalary) || 0
              : Number(insuranceBaseSalary)
            : undefined,
        otWeekday: otWeekday || '150%',
        otSunday: otSunday || '200%',
        otDayOff: otDayOff || '200%',
        otHoliday,
        allowances: enableAllowance ? allowances : [],
      },
      targetBranchId
    );

    setIsSubmitting(true);
    try {
      let savedEmp: Employee;
      let accountWarning: string | undefined;
      if (employee?.id) {
        savedEmp = await employeeApi.updateEmployee(employee.id, payload);
      } else {
        savedEmp = await employeeApi.createEmployee(payload);
        if (savedEmp.id && userName && !savedEmp.userName) {
          try {
            const accRes = await employeeApi.createIdentityAccount(savedEmp.id, {
              username: userName.trim(),
              password: userPassword.trim() || 'Staff@123456',
              role: 'STAFF',
              displayName: fullName,
            });
            savedEmp = {
              ...savedEmp,
              userId: accRes.userId,
              userName: accRes.username || userName,
            };
          } catch (accountErr: any) {
            console.error('Lỗi khi tự động cấp tài khoản cho nhân viên mới:', accountErr);
            accountWarning =
              accountErr?.response?.data?.message ||
              accountErr?.message ||
              'Không thể tự động cấp tài khoản đăng nhập.';
          }
        }
      }

      onSave(savedEmp, isAddNew, accountWarning);
      if (!isAddNew) {
        onClose();
      } else {
        setFullName('');
        setEmployeeCode('');
        setPhone('');
        setEmail('');
        setCitizenId('');
        setDateOfBirth('');
        setAvatarUrl('');
        setFaceDescriptor(null);
        setFaceImageUrls([]);
        setFaceDescriptorsList([]);
        setFaceScanStatus('idle');
        setFaceScanMessage(null);
        setUserId('');
        setUserName('');
        setUserPassword('');
        setFormError(null);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Lưu thông tin thất bại. Vui lòng kiểm tra lại.';
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const currentBranch = branches.find((b) => b.id === workingBranchId);

  return (
    <>
      <div className="emp-modal-overlay">
        <div className="emp-modal-card">
          {/* Header */}
          <div className="emp-modal-header">
            <h3>{employee ? `Cập nhật nhân viên: ${employee.fullName}` : 'Thêm mới nhân viên'}</h3>
            <button
              type="button"
              className="emp-modal-close-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              &times;
            </button>
          </div>

          {formError && (
            <div className="efm-form-error">
              <AlertTriangle size={16} />
              <span>{formError}</span>
            </div>
          )}

          {/* Thanh chuyển Tab Thông tin / Thiết lập lương */}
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

          {/* Nội dung chính */}
          <div className="emp-modal-body">
            {/* ══════════════════ TAB 1: THÔNG TIN NHÂN VIÊN ══════════════════ */}
            {activeTab === 'info' && (
              <div>
                {/* 1. THÔNG TIN KHỞI TẠO + AVATAR & MẪU FACEID */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin khởi tạo</div>
                  <div className="efm-init-layout">
                    <div className="efm-init-fields">
                      <div className="emp-form-group">
                        <div className="efm-field-header">
                          <label className="emp-form-label efm-label--compact">
                            Tên nhân viên <span className="required">*</span>
                          </label>
                          <span className={`efm-char-count ${fullName.length > 100 ? 'efm-char-count--error' : ''}`}>
                            {fullName.length}/100
                          </span>
                        </div>
                        <input
                          type="text"
                          className={`emp-form-input ${(touched.fullName || hasSubmitted) && fullNameError ? 'efm-input--error' : ''}`}
                          placeholder="Nhập họ và tên đầy đủ"
                          value={fullName}
                          maxLength={100}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            if (!touched.fullName) markTouched('fullName');
                          }}
                          onBlur={() => {
                            setFullName((prev) => prev.replace(/\s+/g, ' ').trim());
                            markTouched('fullName');
                          }}
                          required
                        />
                        {(touched.fullName || hasSubmitted) && fullNameError && (
                          <div className="efm-field-error">
                            <span>•</span> {fullNameError}
                          </div>
                        )}
                        {!fullNameError && duplicateNameWarning && (
                          <div className="efm-field-warning">
                            <AlertTriangle size={13} className="efm-icon-shrink-0" />
                            <span>{duplicateNameWarning}</span>
                          </div>
                        )}
                      </div>

                      <div className="emp-grid-2">
                        <div className="emp-form-group">
                          <div className="efm-field-header">
                            <label className="emp-form-label efm-label--compact">
                              Mã nhân viên {employee && <span className="efm-label-note">(Cố định)</span>}
                            </label>
                            {!employee && (
                              <span className={`efm-char-count ${employeeCode.length > 30 ? 'efm-char-count--error' : ''}`}>
                                {employeeCode.length}/30
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            className={`emp-form-input ${(touched.employeeCode || hasSubmitted) && employeeCodeError ? 'efm-input--error' : ''} ${employee ? 'efm-input--disabled' : ''}`}
                            placeholder={employee ? employee.employeeCode : 'Tự sinh nếu bỏ trống (NV000001)'}
                            value={employeeCode}
                            disabled={!!employee}
                            maxLength={30}
                            onChange={(e) => {
                              setEmployeeCode(e.target.value.toUpperCase());
                              if (!touched.employeeCode) markTouched('employeeCode');
                            }}
                            onBlur={() => markTouched('employeeCode')}
                          />
                          {(touched.employeeCode || hasSubmitted) && employeeCodeError && (
                            <div className="efm-field-error">
                              <span>•</span> {employeeCodeError}
                            </div>
                          )}
                        </div>

                        <div className="emp-form-group">
                          <div className="efm-field-header">
                            <label className="emp-form-label efm-label--compact">
                              Số điện thoại <span className="required">*</span>
                            </label>
                            <span className={`efm-char-count ${phone.length > 20 ? 'efm-char-count--error' : ''}`}>
                              {phone.length}/20
                            </span>
                          </div>
                          <input
                            type="tel"
                            className={`emp-form-input ${(touched.phone || hasSubmitted) && phoneError ? 'efm-input--error' : ''}`}
                            placeholder="03x, 05x, 07x, 08x, 09x..."
                            value={phone}
                            maxLength={20}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              if (!touched.phone) markTouched('phone');
                            }}
                            onBlur={() => {
                              setPhone((prev) => prev.trim().replace(/^\+84/, '0'));
                              markTouched('phone');
                            }}
                            required
                          />
                          {(touched.phone || hasSubmitted) && phoneError && (
                            <div className="efm-field-error">
                              <span>•</span> {phoneError}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="emp-form-group">
                        <div className="efm-field-header">
                          <label className="emp-form-label efm-label--compact">Email</label>
                          <span className={`efm-char-count ${email.length > 100 ? 'efm-char-count--error' : ''}`}>
                            {email.length}/100
                          </span>
                        </div>
                        <input
                          type="email"
                          className={`emp-form-input ${(touched.email || hasSubmitted) && emailError ? 'efm-input--error' : ''}`}
                          placeholder="Ví dụ: nguyenvana@gmail.com hoặc nhanvien@mtmart.vn"
                          value={email}
                          maxLength={100}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (!touched.email) markTouched('email');
                          }}
                          onBlur={() => markTouched('email')}
                        />
                        {(touched.email || hasSubmitted) && emailError && (
                          <div className="efm-field-error">
                            <span>•</span> {emailError}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Khối tải ảnh đại diện chính & Thư viện tối đa 4 ảnh mẫu FaceID */}
                    <div className="efm-avatar-col">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        className="efm-hidden-input"
                        onChange={handleAvatarUpload}
                      />
                      <input
                        ref={trainingInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        className="efm-hidden-input"
                        onChange={handleTrainingImageUpload}
                      />

                      <div
                        className="emp-avatar-upload-box"
                        onClick={() => !isUploadingAvatar && avatarInputRef.current?.click()}
                        title={avatarUrl ? 'Nhấn để thay đổi ảnh đại diện chính' : 'Nhấn để tải ảnh đại diện lên'}
                      >
                        {isUploadingAvatar ? (
                          <div className="efm-avatar-state-box">
                            <RotateCw size={24} className="spin-icon efm-avatar-spin" color="#0F766E" />
                            <span className="efm-avatar-uploading-text">
                              Đang tải lên...
                            </span>
                          </div>
                        ) : avatarUrl ? (
                          <>
                            <img src={avatarUrl} alt="Avatar" />
                            <button
                              type="button"
                              onClick={handleRemoveAvatar}
                              className="efm-avatar-remove-btn"
                              title="Xóa ảnh đại diện"
                            >
                              <X size={13} />
                            </button>
                            <div className="efm-avatar-overlay-label">
                              Đổi ảnh chính
                            </div>
                          </>
                        ) : (
                          <div className="efm-avatar-state-box">
                            <div className="efm-avatar-camera-wrap">
                              <Camera size={26} color="#94A3B8" />
                            </div>
                            <span className="efm-avatar-upload-text">Tải ảnh đại diện</span>
                          </div>
                        )}
                      </div>
                      <small className="efm-avatar-caption">
                        Ảnh đại diện chính
                      </small>

                      {/* Thư viện ảnh mẫu huấn luyện FaceID */}
                      <div className="efm-faceid-box">
                        <div className="efm-faceid-header">
                          <span className="efm-faceid-title">
                            Mẫu FaceID ({faceImageUrls.length}/4)
                          </span>
                          {faceImageUrls.length < 4 && (
                            <button
                              type="button"
                              onClick={() => !isUploadingAvatar && trainingInputRef.current?.click()}
                              className="efm-faceid-add-btn"
                              title="Tải thêm ảnh mẫu khuôn mặt khác để nhận diện chuẩn hơn (ngưỡng 65%)"
                            >
                              <Plus size={11} /> Thêm ảnh
                            </button>
                          )}
                        </div>

                        {faceImageUrls.length > 0 ? (
                          <div className="efm-faceid-grid">
                            {faceImageUrls.map((imgUrl, idx) => (
                              <div
                                key={idx}
                                onClick={() => setAvatarUrl(imgUrl)}
                                className={`efm-faceid-thumb ${imgUrl === avatarUrl ? 'efm-faceid-thumb--active' : ''}`}
                                title={`Mẫu ${idx + 1}${imgUrl === avatarUrl ? ' (Đang là avatar chính)' : ' (Bấm để chọn làm avatar)'}`}
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Sample ${idx + 1}`}
                                  className="efm-faceid-thumb-img"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTrainingImage(idx);
                                  }}
                                  className="efm-faceid-thumb-remove"
                                  title="Xóa mẫu ảnh này"
                                >
                                  <X size={8} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="efm-faceid-empty">
                            Chưa có dữ liệu mẫu
                          </div>
                        )}
                      </div>

                      {faceScanStatus === 'scanning' && (
                        <span className="efm-faceid-status efm-faceid-status--scanning">
                          {faceScanMessage || 'Đang trích xuất FaceID...'}
                        </span>
                      )}
                      {faceScanStatus === 'success' && (
                        <span className="efm-faceid-status efm-faceid-status--success">
                          ✓ {faceScanMessage || 'Đã kích hoạt FaceID'}
                        </span>
                      )}
                      {faceScanStatus === 'warning' && (
                        <span className="efm-faceid-status efm-faceid-status--warning" title={faceScanMessage || ''}>
                          ⚠ {faceScanMessage || 'Chưa nhận diện được mặt'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. THÔNG TIN CÔNG VIỆC */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin công việc</div>
                  <div className="emp-form-group">
                    <label className="emp-form-label">Ngày bắt đầu làm việc</label>
                    <input
                      type="date"
                      className="emp-form-input"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>

                  {/* Chi nhánh làm việc - Dropdown tìm kiếm chọn 1 */}
                  <div className="emp-form-group efm-group--relative" ref={branchDropdownRef}>
                    <label className="emp-form-label">
                      Chi nhánh làm việc <span className="required">*</span>
                    </label>

                    <div
                      onClick={() => setIsBranchDropdownOpen((prev) => !prev)}
                      className={`efm-branch-trigger ${isBranchDropdownOpen ? 'efm-branch-trigger--open' : ''} ${hasSubmitted && !workingBranchId ? 'efm-branch-trigger--error' : ''}`}
                    >
                      <div className="efm-branch-trigger-content">
                        <Building2 size={16} color="#64748B" className="efm-icon-shrink-0" />

                        {!currentBranch ? (
                          <span className="efm-branch-placeholder">Chọn chi nhánh làm việc...</span>
                        ) : (
                          <div className="efm-branch-selected-wrap">
                            <span className="efm-branch-selected-name">
                              {currentBranch.name}
                            </span>
                            {currentBranch.isMain && (
                              <span className="efm-branch-main-badge">
                                Trụ sở
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="efm-branch-chevron-wrap">
                        <ChevronDown
                          size={16}
                          className={`efm-branch-chevron ${isBranchDropdownOpen ? 'efm-branch-chevron--open' : ''}`}
                        />
                      </div>
                    </div>

                    {isBranchDropdownOpen && (
                      <div className="efm-branch-menu">
                        <div className="efm-branch-search-wrap">
                          <div className="efm-branch-search-box">
                            <Search size={14} color="#94A3B8" />
                            <input
                              type="text"
                              value={branchSearchKeyword}
                              onChange={(e) => setBranchSearchKeyword(e.target.value)}
                              placeholder="Tìm kiếm chi nhánh theo tên..."
                              className="efm-branch-search-input"
                              autoFocus
                            />
                            {branchSearchKeyword && (
                              <button
                                type="button"
                                onClick={() => setBranchSearchKeyword('')}
                                className="efm-branch-search-clear"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="efm-branch-list">
                          {filteredBranches.length ? (
                            filteredBranches.map((b) => {
                              const isSelected = workingBranchId === b.id;
                              return (
                                <div
                                  key={b.id}
                                  onClick={() => handleSelectBranch(b.id)}
                                  className={`efm-branch-option ${isSelected ? 'efm-branch-option--selected' : ''}`}
                                >
                                  <div className="efm-branch-option-left">
                                    <span
                                      className={`efm-branch-option-name ${isSelected ? 'efm-branch-option-name--selected' : ''}`}
                                    >
                                      {b.name}
                                    </span>
                                    {b.isMain && (
                                      <span className="efm-branch-main-badge">
                                        Trụ sở
                                      </span>
                                    )}
                                  </div>

                                  {isSelected && <Check size={16} color="#0F766E" />}
                                </div>
                              );
                            })
                          ) : (
                            <div className="efm-branch-empty">
                              Không tìm thấy chi nhánh nào phù hợp
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {hasSubmitted && !workingBranchId && (
                      <div className="efm-field-error">
                        <span>•</span> Chi nhánh làm việc bắt buộc phải được chọn.
                      </div>
                    )}
                  </div>

                  <div className="emp-grid-2">
                    <div className="emp-form-group">
                      <div className="efm-field-header--flush">
                        <label className="emp-form-label">Tài khoản đăng nhập</label>
                        {!userName && (
                          <button
                            type="button"
                            className="efm-create-user-btn"
                            onClick={() => setShowCreateUser(true)}
                          >
                            + Tạo tài khoản
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        className="emp-form-input efm-input--readonly-clickable"
                        placeholder="Chưa liên kết tài khoản"
                        value={userName || (userId ? `ID: ${userId}` : '')}
                        readOnly
                        onClick={() => setShowCreateUser(true)}
                        title={userName ? 'Nhấn để cập nhật thông tin tài khoản' : 'Nhấn để tạo tài khoản'}
                      />
                    </div>

                    <div className="emp-form-group">
                      <div className="efm-field-header">
                        <label className="emp-form-label efm-label--compact">Ghi chú</label>
                        <span className={`efm-char-count ${note.length > 500 ? 'efm-char-count--error' : ''}`}>
                          {note.length}/500
                        </span>
                      </div>
                      <input
                        type="text"
                        className={`emp-form-input ${(touched.note || hasSubmitted) && noteError ? 'efm-input--error' : ''}`}
                        placeholder="Ghi chú nhân sự..."
                        value={note}
                        maxLength={500}
                        onChange={(e) => {
                          setNote(e.target.value);
                          if (!touched.note) markTouched('note');
                        }}
                        onBlur={() => markTouched('note')}
                      />
                      {(touched.note || hasSubmitted) && noteError && (
                        <div className="efm-field-error">
                          <span>•</span> {noteError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. THÔNG TIN TÀI KHOẢN NGÂN HÀNG */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin tài khoản ngân hàng</div>
                  <div className="emp-grid-2">
                    <div className="emp-form-group">
                      <div className="efm-field-header">
                        <label className="emp-form-label efm-label--compact">Số tài khoản</label>
                        <span className={`efm-char-count ${bankAccountNumber.length > 30 ? 'efm-char-count--error' : ''}`}>
                          {bankAccountNumber.length}/30
                        </span>
                      </div>
                      <input
                        type="text"
                        className={`emp-form-input ${(touched.bankAccountNumber || hasSubmitted) && bankAccountNumberError ? 'efm-input--error' : ''}`}
                        placeholder="Chữ không dấu và số, viết liền (VD: 19036688999012)"
                        value={bankAccountNumber}
                        maxLength={30}
                        onChange={(e) => {
                          setBankAccountNumber(e.target.value);
                          if (!touched.bankAccountNumber) markTouched('bankAccountNumber');
                        }}
                        onBlur={() => markTouched('bankAccountNumber')}
                      />
                      {(touched.bankAccountNumber || hasSubmitted) && bankAccountNumberError && (
                        <div className="efm-field-error">
                          <span>•</span> {bankAccountNumberError}
                        </div>
                      )}
                    </div>

                    <div className="emp-form-group">
                      <label className="emp-form-label">Ngân hàng</label>
                      <select
                        className="emp-form-select"
                        value={bankSelect}
                        onChange={(e) => setBankSelect(e.target.value)}
                      >
                        {PREDEFINED_BANKS.map((b) => (
                          <option key={b.value} value={b.value}>
                            {b.label}
                          </option>
                        ))}
                        <option value="OTHER">Ngân hàng khác...</option>
                      </select>
                    </div>
                  </div>

                  {bankSelect === 'OTHER' && (
                    <div className="emp-form-group efm-group--mt12">
                      <label className="emp-form-label efm-label--custom-bank">
                        Tên ngân hàng khác <span className="efm-required-star">*</span>
                      </label>
                      <input
                        type="text"
                        className={`emp-form-input ${hasSubmitted && !customBankName.trim() ? 'efm-input--error' : ''}`}
                        placeholder="Nhập tên ngân hàng (VD: Shinhan Bank, Woori Bank...)"
                        value={customBankName}
                        onChange={(e) => setCustomBankName(e.target.value)}
                        autoFocus
                      />
                      {hasSubmitted && !customBankName.trim() && (
                        <div className="efm-field-error">
                          <span>•</span> Vui lòng nhập tên ngân hàng khác!
                        </div>
                      )}
                    </div>
                  )}

                  <div className="emp-form-group efm-group--mt12">
                    <div className="efm-field-header">
                      <label className="emp-form-label efm-label--compact">Tên chủ tài khoản</label>
                      <span className={`efm-char-count ${bankAccountHolder.length > 100 ? 'efm-char-count--error' : ''}`}>
                        {bankAccountHolder.length}/100
                      </span>
                    </div>
                    <input
                      type="text"
                      className={`emp-form-input ${(touched.bankAccountHolder || hasSubmitted) && bankAccountHolderError ? 'efm-input--error' : ''}`}
                      placeholder="VD: NGUYEN VAN A (Tự in hoa)"
                      value={bankAccountHolder}
                      maxLength={100}
                      onChange={(e) => {
                        setBankAccountHolder(e.target.value.toUpperCase());
                        if (!touched.bankAccountHolder) markTouched('bankAccountHolder');
                      }}
                      onBlur={() => markTouched('bankAccountHolder')}
                    />
                    {(touched.bankAccountHolder || hasSubmitted) && bankAccountHolderError && (
                      <div className="efm-field-error">
                        <span>•</span> {bankAccountHolderError}
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. THÔNG TIN CÁ NHÂN */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Thông tin cá nhân</div>
                  <div className="emp-grid-3">
                    <div className="emp-form-group">
                      <div className="efm-field-header">
                        <label className="emp-form-label efm-label--compact">
                          Số CMND / CCCD <span className="required">*</span>
                        </label>
                        <span className={`efm-char-count ${citizenId.length !== 12 && citizenId.length > 0 ? 'efm-char-count--error' : ''}`}>
                          {citizenId.length}/12
                        </span>
                      </div>
                      <input
                        type="text"
                        className={`emp-form-input ${(touched.citizenId || hasSubmitted) && citizenIdError ? 'efm-input--error' : ''}`}
                        placeholder="Đúng 12 chữ số CCCD"
                        value={citizenId}
                        maxLength={12}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9]/g, '');
                          setCitizenId(val);
                          if (!touched.citizenId) markTouched('citizenId');
                        }}
                        onBlur={() => markTouched('citizenId')}
                      />
                      {(touched.citizenId || hasSubmitted) && citizenIdError && (
                        <div className="efm-field-error">
                          <span>•</span> {citizenIdError}
                        </div>
                      )}
                    </div>

                    <div className="emp-form-group">
                      <label className="emp-form-label">Ngày sinh</label>
                      <input
                        type="date"
                        className={`emp-form-input ${(touched.dateOfBirth || hasSubmitted) && dateOfBirthAndStartDateError ? 'efm-input--error' : ''}`}
                        value={dateOfBirth}
                        onChange={(e) => {
                          setDateOfBirth(e.target.value);
                          if (!touched.dateOfBirth) markTouched('dateOfBirth');
                        }}
                        onBlur={() => markTouched('dateOfBirth')}
                      />
                      {(touched.dateOfBirth || hasSubmitted) && dateOfBirthAndStartDateError && (
                        <div className="efm-field-error">
                          <span>•</span> {dateOfBirthAndStartDateError}
                        </div>
                      )}
                    </div>

                    <div className="emp-form-group">
                      <label className="emp-form-label">Giới tính</label>
                      <div className="efm-gender-group">
                        <label className="efm-gender-option">
                          <input
                            type="radio"
                            name="gender"
                            checked={gender === 'male'}
                            onChange={() => setGender('male')}
                            className="efm-accent-control"
                          />
                          <span>Nam</span>
                        </label>
                        <label className="efm-gender-option">
                          <input
                            type="radio"
                            name="gender"
                            checked={gender === 'female'}
                            onChange={() => setGender('female')}
                            className="efm-accent-control"
                          />
                          <span>Nữ</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="emp-form-group efm-group--mt12">
                    <div className="efm-field-header">
                      <label className="emp-form-label efm-label--compact">Địa chỉ</label>
                      <span className={`efm-char-count ${address.length > 255 ? 'efm-char-count--error' : ''}`}>
                        {address.length}/255
                      </span>
                    </div>
                    <input
                      type="text"
                      className={`emp-form-input ${(touched.address || hasSubmitted) && addressError ? 'efm-input--error' : ''}`}
                      placeholder="Số nhà, đường phố, phường/xã, quận/huyện, tỉnh/thành..."
                      value={address}
                      maxLength={255}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (!touched.address) markTouched('address');
                      }}
                      onBlur={() => markTouched('address')}
                    />
                    {(touched.address || hasSubmitted) && addressError && (
                      <div className="efm-field-error">
                        <span>•</span> {addressError}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ══════════════════ TAB 2: THIẾT LẬP LƯƠNG & PHỤ CẤP ══════════════════ */}
            {activeTab === 'salary' && (
              <div>
                {/* 1. HÌNH THỨC, MỨC LƯƠNG CHÍNH & HỢP ĐỒNG BẢO HIỂM */}
                <div className="emp-section-card">
                  <div className="emp-section-title">Hình thức & Mức lương chính</div>
                  <div className="emp-grid-2">
                    <div className="emp-form-group">
                      <label className="emp-form-label">Hình thức trả lương</label>
                      <select
                        className="emp-form-select"
                        value={salaryType}
                        onChange={(e) => setSalaryType(e.target.value as SalaryType)}
                      >
                        <option value="monthly">Lương cố định theo tháng</option>
                        <option value="hourly">Lương theo giờ làm việc</option>
                        <option value="shift">Lương theo ca làm việc</option>
                      </select>
                    </div>

                    <div className="emp-form-group">
                      <div className="efm-field-header">
                        <label className="emp-form-label efm-label--compact">
                          {salaryType === 'monthly'
                            ? 'Mức lương chính (VNĐ/tháng)'
                            : salaryType === 'hourly'
                              ? 'Mức lương chính (VNĐ/giờ)'
                              : 'Mức lương chính (VNĐ/ca)'}
                        </label>
                        {baseSalary !== '' && !isNaN(Number(baseSalary)) && (
                          <span className="efm-salary-preview">
                            {Number(baseSalary).toLocaleString('vi-VN')} đ
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        step="50000"
                        min="0"
                        max="1000000000"
                        className={`emp-form-input ${(touched.baseSalary || hasSubmitted) && baseSalaryError ? 'efm-input--error' : ''}`}
                        placeholder={
                          salaryType === 'monthly'
                            ? 'VD: 7,500,000'
                            : salaryType === 'hourly'
                              ? 'VD: 30,000'
                              : 'VD: 250,000'
                        }
                        value={baseSalary === '' ? '' : baseSalary}
                        onChange={(e) => {
                          setBaseSalary(e.target.value === '' ? '' : Number(e.target.value));
                          if (!touched.baseSalary) markTouched('baseSalary');
                        }}
                        onBlur={() => markTouched('baseSalary')}
                      />
                      {(touched.baseSalary || hasSubmitted) && baseSalaryError && (
                        <div className="efm-field-error">
                          <span>•</span> {baseSalaryError}
                        </div>
                      )}
                    </div>
                  </div>

                  {salaryType === 'monthly' && (
                    <div className="efm-insurance-section">
                      <label className="efm-contract-label">
                        <input
                          type="checkbox"
                          checked={hasLaborContract}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setHasLaborContract(checked);
                            if (checked && insuranceBaseSalary === '' && baseSalary !== '') {
                              setInsuranceBaseSalary(baseSalary);
                            }
                            if (!touched.insuranceBaseSalary) markTouched('insuranceBaseSalary');
                          }}
                          className="efm-contract-checkbox"
                        />
                        <span>Có hợp đồng lao động (Trích đóng BHXH 8% + BHYT 1.5% + BHTN 1% = 10.5%)</span>
                      </label>

                      {hasLaborContract && (
                        <div className="emp-form-group efm-insurance-group">
                          <div className="efm-field-header">
                            <label className="emp-form-label efm-label--compact">
                              Mức lương đóng bảo hiểm (VNĐ/tháng) <span className="emp-required">*</span>
                            </label>
                            {insuranceBaseSalary !== '' && !isNaN(Number(insuranceBaseSalary)) && (
                              <span className="efm-salary-preview">
                                {Number(insuranceBaseSalary).toLocaleString('vi-VN')} đ
                              </span>
                            )}
                          </div>
                          <input
                            type="number"
                            step="50000"
                            min="0"
                            max="1000000000"
                            className={`emp-form-input ${(touched.insuranceBaseSalary || hasSubmitted) && insuranceBaseSalaryError ? 'efm-input--error' : ''}`}
                            placeholder="VD: 5,000,000"
                            value={insuranceBaseSalary === '' ? '' : insuranceBaseSalary}
                            onChange={(e) => {
                              setInsuranceBaseSalary(e.target.value === '' ? '' : Number(e.target.value));
                              if (!touched.insuranceBaseSalary) markTouched('insuranceBaseSalary');
                            }}
                            onBlur={() => markTouched('insuranceBaseSalary')}
                          />
                          <div className="efm-insurance-hint">
                            Dự kiến trích đóng 10.5%:{' '}
                            <strong>
                              {Math.round(
                                (insuranceBaseSalary === '' ? Number(baseSalary) || 0 : Number(insuranceBaseSalary) || 0) *
                                  0.105
                              ).toLocaleString('vi-VN')}{' '}
                              đ/tháng
                            </strong>
                          </div>
                          {(touched.insuranceBaseSalary || hasSubmitted) && insuranceBaseSalaryError && (
                            <div className="efm-field-error">
                              <span>•</span> {insuranceBaseSalaryError}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. HỆ SỐ LÀM THÊM GIỜ (OT) */}
                <div className="emp-section-card">
                  <div className="efm-ot-header">
                    <div>
                      <div className="emp-section-title efm-section-title--tight">Hệ số làm thêm giờ (OT)</div>
                    </div>
                  </div>

                  <div className="emp-grid-2">
                    {/* Tăng ca ngày thường */}
                    <div className="emp-form-group">
                      <div className="efm-field-header efm-field-header--ot">
                        <label className="emp-form-label efm-label--compact">Ngày thường</label>
                        {otWeekday && (
                          <span className="efm-salary-preview">
                            x{((parseInt(otWeekday.replace('%', '')) || 0) / 100).toFixed(1)} lương/giờ
                          </span>
                        )}
                      </div>
                      <div className="efm-ot-input-wrap">
                        <input
                          type="number"
                          min={100}
                          max={500}
                          step={10}
                          className={`emp-form-input efm-input--ot ${(touched.otWeekday || hasSubmitted) && otWeekdayError ? 'efm-input--error' : ''}`}
                          value={otWeekday ? otWeekday.replace('%', '') : ''}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            setOtWeekday(val ? `${val}%` : '');
                            if (!touched.otWeekday) markTouched('otWeekday');
                          }}
                          onBlur={() => markTouched('otWeekday')}
                          placeholder="150"
                        />
                        <span className="efm-ot-suffix">
                          %
                        </span>
                      </div>
                      {(touched.otWeekday || hasSubmitted) && otWeekdayError && (
                        <div className="efm-field-error">
                          <span>•</span> {otWeekdayError}
                        </div>
                      )}
                    </div>

                    {/* Tăng ca Chủ nhật / Nghỉ tuần */}
                    <div className="emp-form-group">
                      <div className="efm-field-header efm-field-header--ot">
                        <label className="emp-form-label efm-label--compact">Chủ nhật / Nghỉ tuần</label>
                        {otSunday && (
                          <span className="efm-salary-preview">
                            x{((parseInt(otSunday.replace('%', '')) || 0) / 100).toFixed(1)} lương/giờ
                          </span>
                        )}
                      </div>
                      <div className="efm-ot-input-wrap">
                        <input
                          type="number"
                          min={100}
                          max={500}
                          step={10}
                          className={`emp-form-input efm-input--ot ${(touched.otSunday || hasSubmitted) && otSundayError ? 'efm-input--error' : ''}`}
                          value={otSunday ? otSunday.replace('%', '') : ''}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            setOtSunday(val ? `${val}%` : '');
                            setOtDayOff(val ? `${val}%` : '');
                            if (!touched.otSunday) markTouched('otSunday');
                          }}
                          onBlur={() => markTouched('otSunday')}
                          placeholder="200"
                        />
                        <span className="efm-ot-suffix">
                          %
                        </span>
                      </div>
                      {(touched.otSunday || hasSubmitted) && otSundayError && (
                        <div className="efm-field-error">
                          <span>•</span> {otSundayError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. BẢNG PHỤ CẤP LƯƠNG */}
                <div className="emp-section-card">
                  <div className="emp-section-title efm-section-title--between">
                    <div className="efm-allowance-title-left">
                      <span>Phụ cấp lương</span>
                      <label className="efm-allowance-toggle-label">
                        <input
                          type="checkbox"
                          checked={enableAllowance}
                          onChange={(e) => setEnableAllowance(e.target.checked)}
                          className="efm-accent-control"
                        />
                        <span>Áp dụng phụ cấp</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      className="efm-add-allowance-btn"
                      onClick={handleAddAllowanceRow}
                    >
                      + Thêm khoản phụ cấp
                    </button>
                  </div>

                  {enableAllowance && (
                    <>
                      <table className="emp-table efm-allowance-table">
                        <thead>
                          <tr>
                            <th className="efm-col-narrow-center">Bật</th>
                            <th>Tên khoản phụ cấp</th>
                            <th className="efm-col-amount">Số tiền (VNĐ)</th>
                            <th className="efm-col-narrow-center"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {allowances.length > 0 ? (
                            allowances.map((al) => (
                              <tr key={al.id}>
                                <td className="efm-cell-center">
                                  <input
                                    type="checkbox"
                                    checked={al.enabled}
                                    onChange={() => handleAllowanceToggle(al.id)}
                                    className="efm-accent-control"
                                  />
                                </td>
                                <td>
                                  <input
                                    type="text"
                                    className="emp-form-input efm-input--compact"
                                    placeholder="Tên khoản phụ cấp (VD: Ăn trưa, xăng xe, trách nhiệm...)"
                                    value={al.name}
                                    onChange={(e) => handleAllowanceNameChange(al.id, e.target.value)}
                                    disabled={!al.enabled}
                                  />
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    className="emp-form-input efm-input--compact"
                                    step="10000"
                                    min="0"
                                    placeholder="Số tiền (VD: 500,000)"
                                    value={!al.amount ? '' : al.amount}
                                    onChange={(e) =>
                                      handleAllowanceAmountChange(
                                        al.id,
                                        e.target.value === '' ? 0 : Math.max(0, Number(e.target.value))
                                      )
                                    }
                                    disabled={!al.enabled}
                                  />
                                </td>
                                <td className="efm-cell-center">
                                  <button
                                    type="button"
                                    className="efm-allowance-delete-btn"
                                    onClick={() => handleDeleteAllowance(al.id)}
                                    title="Xóa phụ cấp này"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="efm-allowance-empty">
                                Chưa có khoản phụ cấp nào. Bấm "+ Thêm khoản phụ cấp" để tạo mới.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      {allowancesError && (
                        <div className="efm-field-error efm-field-error--mt6">
                          <span>•</span> {allowancesError}
                        </div>
                      )}

                      <div className="efm-allowance-summary">
                        <span>Tổng phụ cấp đang áp dụng:</span>
                        <span className="efm-allowance-summary-value">
                          {totalAllowances.toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="emp-modal-footer">
            <button
              type="button"
              className="emp-btn emp-btn-secondary"
              onClick={onClose}
              disabled={isSubmitting || isUploadingAvatar}
            >
              Bỏ qua
            </button>
            {!employee && (
              <button
                type="button"
                className="emp-btn emp-btn-outline-teal"
                onClick={() => handleSave(true)}
                disabled={isSubmitting || isUploadingAvatar}
              >
                {isSubmitting ? 'Đang lưu...' : 'Lưu & Thêm mới'}
              </button>
            )}
            <button
              type="button"
              className="emp-btn emp-btn-primary"
              onClick={() => handleSave(false)}
              disabled={isSubmitting || isUploadingAvatar}
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </div>
        </div>
      </div>

      {/* Sub-modal tạo / cập nhật tài khoản đăng nhập liên kết */}
      <CreateUserModal
        isOpen={showCreateUser}
        onClose={() => setShowCreateUser(false)}
        employeeId={employee?.id}
        employeeName={employee?.fullName || fullName}
        employeeCode={employee?.employeeCode}
        phone={phone}
        initialUsername={userName}
        branchName={branches.find((b) => b.id === workingBranchId)?.name}
        deferSave={true}
        onSuccess={handleCreateUserSuccess}
      />
    </>
  );
};
