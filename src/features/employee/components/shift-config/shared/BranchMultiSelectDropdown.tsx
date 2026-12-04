/**
 * Dropdown chọn nhiều chi nhánh áp dụng dạng chips, có ô tìm kiếm không dấu,
 * nút Chọn tất cả / Bỏ chọn tất cả và tự đóng khi click ra ngoài.
 */
import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { Branch } from '../../../types';
import { matchesAnyVietnameseSearch } from '../../../lib/vietnamTime';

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
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <div
        onClick={() => {
          setIsOpen((prev) => !prev);
          onInteract?.();
        }}
        style={{
          minHeight: 42,
          padding: '4px 8px',
          borderRadius: 8,
          border: `1px solid ${
            hasVisibleError ? '#EF4444' : isOpen ? 'var(--blue-primary, #0F766E)' : '#CBD5E1'
          }`,
          boxShadow: hasVisibleError
            ? '0 0 0 2px rgba(239, 68, 68, 0.15)'
            : isOpen
              ? '0 0 0 3px rgba(15, 118, 110, 0.15)'
              : 'none',
          background: '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          transition: 'all 0.15s ease',
        }}
      >
        {selectedBranchIds.length === 0 ? (
          <span style={{ color: '#94A3B8', fontSize: 13, padding: '4px 6px' }}>
            Chọn chi nhánh áp dụng...
          </span>
        ) : (
          selectedBranchIds.map((bId) => {
            const branch = branches.find((b) => b.id === bId);
            const name = branch ? branch.name : 'Chi nhánh';
            return (
              <span
                key={bId}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: 'var(--blue-primary, #0F766E)',
                  color: '#FFFFFF',
                  fontSize: 13,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: 8,
                }}
              >
                <span>{name}</span>
                <span
                  onClick={(e) => onRemoveBranch(e, bId)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    borderRadius: '50%',
                    width: 16,
                    height: 16,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                  title="Xóa chi nhánh"
                >
                  ✕
                </span>
              </span>
            );
          })
        )}

        <div style={{ marginLeft: 'auto', paddingRight: 4, color: '#94A3B8' }}>
          <ChevronDown
            size={16}
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s ease',
            }}
          />
        </div>
      </div>

      {hasVisibleError && (
        <div
          style={{
            color: '#DC2626',
            fontSize: 12,
            marginTop: 4,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <span>•</span>
          <span>{error}</span>
        </div>
      )}

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 10,
            boxShadow:
              '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 4px 10px -4px rgba(0, 0, 0, 0.08)',
            zIndex: 2000,
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #F1F5F9', position: 'relative' }}>
            <input
              type="text"
              placeholder="Tìm chi nhánh..."
              value={branchSearch}
              maxLength={50}
              onChange={(e) => setBranchSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 45px 6px 10px',
                border: '1px solid #CBD5E1',
                borderRadius: 6,
                fontSize: 12,
                outline: 'none',
              }}
              autoFocus
            />
            <span
              style={{
                position: 'absolute',
                right: 18,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 10.5,
                color: branchSearch.length >= 50 ? '#EF4444' : '#94A3B8',
                pointerEvents: 'none',
              }}
            >
              {branchSearch.length}/50
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '6px 12px',
              background: '#F8FAFC',
              borderBottom: '1px solid #F1F5F9',
              fontSize: 12,
            }}
          >
            <button
              type="button"
              onClick={onSelectAll}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--blue-primary, #0F766E)',
                fontWeight: 600,
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Chọn tất cả ({branches.length})
            </button>
            <button
              type="button"
              onClick={onClearAll}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#64748B',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Bỏ chọn tất cả
            </button>
          </div>

          <div style={{ maxHeight: 180, overflowY: 'auto' }}>
            {filteredBranches.map((b) => {
              const isChecked = selectedBranchIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  onClick={() => onToggleBranch(b.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    cursor: 'pointer',
                    background: isChecked ? 'var(--blue-light, #F0FDFA)' : 'transparent',
                    fontSize: 13,
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}}
                      style={{ accentColor: 'var(--blue-primary, #0F766E)', width: 15, height: 15 }}
                    />
                    <span style={{ fontWeight: isChecked ? 600 : 400, color: '#1E293B' }}>
                      {b.name}
                    </span>
                  </label>
                  {isChecked && <Check size={14} color="var(--blue-primary, #0F766E)" />}
                </div>
              );
            })}
          </div>

          <div
            style={{
              padding: '6px 12px',
              background: '#F8FAFC',
              borderTop: '1px solid #F1F5F9',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                padding: '4px 12px',
                fontSize: 12,
                background: 'var(--blue-primary, #0F766E)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
