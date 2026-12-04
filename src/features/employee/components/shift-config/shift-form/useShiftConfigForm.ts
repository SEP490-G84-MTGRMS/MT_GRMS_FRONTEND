/**
 * Custom hook quản lý state, validation realtime và luồng submit (Tạo mới / Cập nhật)
 * cho modal cấu hình ca làm việc (`ShiftConfigModal`).
 */
import { useState, useEffect, useMemo } from 'react';
import {
  shiftConfigApi,
  type ShiftConfigResponse,
  type CreateShiftConfigRequest,
  type UpdateShiftConfigRequest,
} from '../../../api/shiftConfigApi';
import { employeeApi } from '../../../api/employeeApi';
import type { Branch } from '../../../types';
import {
  calculateShiftDuration,
  formatTimeHHmm,
  toTimeSpanString,
} from '../shared/shiftTimeUtils';
import {
  getFirstShiftConfigError,
  validateShiftConfigForm,
} from './shiftConfigValidators';

export interface UseShiftConfigFormParams {
  isOpen: boolean;
  onClose: () => void;
  branchId?: string;
  branches?: Branch[];
  shiftToEdit?: ShiftConfigResponse | null;
  existingShifts?: ShiftConfigResponse[];
  onSaved?: (savedShift?: ShiftConfigResponse) => void;
}

export function useShiftConfigForm({
  isOpen,
  onClose,
  branchId,
  branches: passedBranches,
  shiftToEdit,
  existingShifts = [],
  onSaved,
}: UseShiftConfigFormParams) {
  const [allBranches, setAllBranches] = useState<Branch[]>(passedBranches || []);
  const [shiftCode, setShiftCode] = useState('');
  const [shiftName, setShiftName] = useState('Tối');
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('21:00');
  const [description, setDescription] = useState('');
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /** Đánh dấu trường đã được người dùng chạm tới để bật hiển thị lỗi inline */
  const markTouched = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  useEffect(() => {
    if (passedBranches && passedBranches.length > 0) {
      setAllBranches(passedBranches);
    } else {
      employeeApi.getBranches().then((list) => {
        setAllBranches(list || []);
      });
    }
  }, [passedBranches]);

  useEffect(() => {
    if (!isOpen) return;

    if (shiftToEdit) {
      setShiftCode(shiftToEdit.shiftCode || '');
      setShiftName(shiftToEdit.shiftName || '');
      setStartTime(formatTimeHHmm(shiftToEdit.startTime, '17:00'));
      setEndTime(formatTimeHHmm(shiftToEdit.endTime, '21:00'));
      setDescription(shiftToEdit.description || '');
      setIsActive(shiftToEdit.isActive ?? true);

      if (shiftToEdit.branchIds && shiftToEdit.branchIds.length > 0) {
        setSelectedBranchIds(shiftToEdit.branchIds);
      } else if (shiftToEdit.branchId) {
        setSelectedBranchIds([shiftToEdit.branchId]);
      } else {
        setSelectedBranchIds([]);
      }
    } else {
      setShiftCode('');
      setShiftName('');
      setStartTime('17:00');
      setEndTime('21:00');
      setDescription('');
      setIsActive(true);
      if (branchId) {
        setSelectedBranchIds([branchId]);
      } else if (allBranches.length > 0) {
        setSelectedBranchIds([allBranches[0].id]);
      } else {
        setSelectedBranchIds([]);
      }
    }

    setErrorMessage(null);
    setTouched({});
    setHasSubmitted(false);
  }, [isOpen, shiftToEdit, branchId, allBranches.length]);

  const durationInfo = useMemo(
    () => calculateShiftDuration(startTime, endTime),
    [startTime, endTime]
  );

  const errors = useMemo(
    () =>
      validateShiftConfigForm(
        {
          shiftName,
          shiftCode,
          startTime,
          endTime,
          selectedBranchIds,
          description,
        },
        existingShifts,
        shiftToEdit?.id
      ),
    [shiftName, shiftCode, startTime, endTime, selectedBranchIds, description, existingShifts, shiftToEdit?.id]
  );

  /** Bật/tắt chọn một chi nhánh áp dụng cho ca mẫu */
  const handleToggleBranch = (bId: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(bId) ? prev.filter((id) => id !== bId) : [...prev, bId]
    );
    if (!touched.branches) markTouched('branches');
  };

  /** Gỡ nhanh một chip chi nhánh đã chọn (chặn nổi bọt để không mở/đóng dropdown) */
  const handleRemoveBranch = (e: React.MouseEvent, bId: string) => {
    e.stopPropagation();
    setSelectedBranchIds((prev) => prev.filter((id) => id !== bId));
    if (!touched.branches) markTouched('branches');
  };

  /** Chọn toàn bộ danh sách chi nhánh áp dụng */
  const handleSelectAllBranches = () => {
    setSelectedBranchIds(allBranches.map((b) => b.id));
    if (!touched.branches) markTouched('branches');
  };

  /** Bỏ chọn toàn bộ chi nhánh áp dụng */
  const handleClearAllBranches = () => {
    setSelectedBranchIds([]);
    if (!touched.branches) markTouched('branches');
  };

  /** Validate 5 nhóm trường (tên, mã, khung giờ/trùng ca, chi nhánh, mô tả) và gọi `createShiftConfig` / `updateShiftConfig` */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);
    setErrorMessage(null);

    const firstError = getFirstShiftConfigError(errors);
    if (firstError) {
      setErrorMessage(firstError);
      return;
    }

    try {
      setSubmitting(true);
      const normalizedCode = shiftCode.trim() ? shiftCode.trim().toUpperCase() : undefined;
      const normalizedDesc = description.trim() ? description.trim() : undefined;

      const commonPayload = {
        shiftCode: normalizedCode,
        shiftName: shiftName.trim(),
        startTime: toTimeSpanString(startTime),
        endTime: toTimeSpanString(endTime),
        durationHours: durationInfo.hours,
        isCheckInNextDay: durationInfo.isNextDay,
        branchIds: selectedBranchIds,
        branchId: selectedBranchIds[0],
        description: normalizedDesc,
        isActive,
      };

      const savedShift = shiftToEdit
        ? await shiftConfigApi.updateShiftConfig(
            shiftToEdit.id,
            commonPayload as UpdateShiftConfigRequest
          )
        : await shiftConfigApi.createShiftConfig(commonPayload as CreateShiftConfigRequest);

      onSaved?.(savedShift);
      onClose();
    } catch (err: any) {
      console.error('Lỗi lưu ca làm việc:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi lưu ca làm việc.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return {
    allBranches,
    shiftCode,
    setShiftCode,
    shiftName,
    setShiftName,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    description,
    setDescription,
    selectedBranchIds,
    durationInfo,
    touched,
    hasSubmitted,
    markTouched,
    errors,
    submitting,
    errorMessage,
    handleToggleBranch,
    handleRemoveBranch,
    handleSelectAllBranches,
    handleClearAllBranches,
    handleSubmit,
  };
}
