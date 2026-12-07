/**
 * Dropdown chọn nhiều chi nhánh áp dụng dạng chips, có ô tìm kiếm không dấu,
 * nút Chọn tất cả / Bỏ chọn tất cả và tự đóng khi click ra ngoài.
 */
import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { Branch } from '../../../types';
import { matchesAnyVietnameseSearch } from '../../../lib/vietnamTime';
import '../../../css/components/BranchMultiSelectDropdown.css';

interface BranchMultiSelectDropdownProps {
  branches: Branch[];
  selectedBranchIds: string[];
  onToggleBranch: (branchId: string) => void;
  onRemoveBranch: (e: React.MouseEvent, branchId: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onInteract?: () => void;
  error?: string | null;
  showError?: boolean;
}

/**
 * Component dropdown chọn nhiều chi nhánh áp dụng dạng chips, hỗ trợ tìm kiếm không dấu
 * và thao tác chọn/bỏ chọn toàn bộ.
 */
export const BranchMultiSelectDropdown: React.FC<BranchMultiSelectDropdownProps> = ({
  branches,
  selectedBranchIds,
  onToggleBranch,
  onRemoveBranch,
  onSelectAll,
  onClearAll,
  onInteract,
  error,
  showError = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [branchSearch, setBranchSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Đóng menu dropdown khi người dùng click ra ngoài vùng chứa component. */
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const filteredBranches = branches.filter((b) =>
    matchesAnyVietnameseSearch([b.name], branchSearch)
  );
  const hasVisibleError = Boolean(showError && error);

  return (
    <div ref={containerRef} className="bmsd-root">
      <div
        onClick={() => {
          setIsOpen((prev) => !prev);
          onInteract?.();
        }}
        className={`bmsd-trigger${hasVisibleError ? ' bmsd-trigger--error' : isOpen ? ' bmsd-trigger--open' : ''}`}
      >
        {selectedBranchIds.length === 0 ? (
          <span className="bmsd-placeholder">
            Chọn chi nhánh áp dụng...
          </span>
        ) : (
          selectedBranchIds.map((bId) => {
            const branch = branches.find((b) => b.id === bId);
            const name = branch ? branch.name : 'Chi nhánh';
            return (
              <span key={bId} className="bmsd-chip">
                <span>{name}</span>
                <span
                  onClick={(e) => onRemoveBranch(e, bId)}
                  className="bmsd-chip-remove"
                  title="Xóa chi nhánh"
                >
                  ✕
                </span>
              </span>
            );
          })
        )}

        <div className="bmsd-chevron-wrap">
          <ChevronDown
            size={16}
            className={`bmsd-chevron${isOpen ? ' bmsd-chevron--open' : ''}`}
          />
        </div>
      </div>

      {hasVisibleError && (
        <div className="bmsd-error">
          <span>•</span>
          <span>{error}</span>
        </div>
      )}

      {isOpen && (
        <div className="bmsd-menu">
          <div className="bmsd-search-wrap">
            <input
              type="text"
              placeholder="Tìm chi nhánh..."
              value={branchSearch}
              maxLength={50}
              onChange={(e) => setBranchSearch(e.target.value)}
              className="bmsd-search-input"
              autoFocus
            />
            <span
              className={`bmsd-char-count${branchSearch.length >= 50 ? ' bmsd-char-count--limit' : ''}`}
            >
              {branchSearch.length}/50
            </span>
          </div>

          <div className="bmsd-actions">
            <button
              type="button"
              onClick={onSelectAll}
              className="bmsd-action-select-all"
            >
              Chọn tất cả ({branches.length})
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="bmsd-action-clear"
            >
              Bỏ chọn tất cả
            </button>
          </div>

          <div className="bmsd-list">
            {filteredBranches.map((b) => {
              const isChecked = selectedBranchIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  onClick={() => onToggleBranch(b.id)}
                  className={`bmsd-option${isChecked ? ' bmsd-option--selected' : ''}`}
                >
                  <label className="bmsd-option-label">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}}
                      className="bmsd-option-checkbox"
                    />
                    <span
                      className={`bmsd-option-name${isChecked ? ' bmsd-option-name--selected' : ''}`}
                    >
                      {b.name}
                    </span>
                  </label>
                  {isChecked && <Check size={14} color="var(--blue-primary, #0F766E)" />}
                </div>
              );
            })}
          </div>

          <div className="bmsd-footer">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="bmsd-done-btn"
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
