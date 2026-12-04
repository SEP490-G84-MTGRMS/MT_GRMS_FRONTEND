/**
 * Khu vực chọn, xem trước (thumbnail) và xóa ảnh minh chứng đính kèm trong form tạo/sửa phiếu yêu cầu.
 */
import React from 'react';
import { X, Loader2, AlertTriangle, Paperclip, Plus } from 'lucide-react';
import { MAX_EVIDENCE_IMAGES } from './scheduleRequestValidators';

export interface EvidenceUploadSectionProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  evidenceImageUrls: string[];
  uploadingImage: boolean;
  uploadError: string | null;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (index: number) => void;
}

export const EvidenceUploadSection: React.FC<EvidenceUploadSectionProps> = ({
  fileInputRef,
  evidenceImageUrls,
  uploadingImage,
  uploadError,
  onFileChange,
  onRemoveImage,
}) => {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 6,
        }}
      >
        <label
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Paperclip size={14} color="#0F766E" />
          <span>
            Ảnh chứng cứ / Tệp đính kèm ({evidenceImageUrls.length}/{MAX_EVIDENCE_IMAGES})
          </span>
        </label>
        {evidenceImageUrls.length > 0 && (
          <span style={{ fontSize: 11, color: '#64748B' }}>
            Đã chọn {evidenceImageUrls.length} ảnh
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/jpg"
        onChange={onFileChange}
        style={{ display: 'none' }}
      />

      {uploadError && (
        <div
          style={{
            padding: '6px 10px',
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: 6,
            color: '#DC2626',
            fontSize: 12,
            marginBottom: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <AlertTriangle size={13} style={{ flexShrink: 0 }} />
          <span>{uploadError}</span>
        </div>
      )}

      {uploadingImage ? (
        <div
          style={{
            padding: '14px',
            borderRadius: 8,
            border: '1px dashed #0F766E',
            background: '#F0FDFA',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            color: '#0F766E',
            fontSize: 13,
          }}
        >
          <Loader2 size={16} className="emp-spin-icon" />
          <span>Đang tải ảnh lên Cloudinary...</span>
        </div>
      ) : evidenceImageUrls.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {evidenceImageUrls.map((url, idx) => (
            <div
              key={idx}
              style={{
                position: 'relative',
                width: 64,
                height: 64,
                borderRadius: 8,
                border: '1px solid #CBD5E1',
                overflow: 'hidden',
                background: '#F1F5F9',
                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
              }}
            >
              <a href={url} target="_blank" rel="noreferrer" title="Xem ảnh lớn">
                <img
                  src={url}
                  alt={`Minh chứng ${idx + 1}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </a>
              <button
                type="button"
                onClick={() => onRemoveImage(idx)}
                title="Xóa ảnh này"
                style={{
                  position: 'absolute',
                  top: 2,
                  right: 2,
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: 'rgba(15, 23, 42, 0.75)',
                  color: '#FFFFFF',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >
                <X size={11} />
              </button>
            </div>
          ))}

          {evidenceImageUrls.length < MAX_EVIDENCE_IMAGES && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage}
              style={{
                width: 64,
                height: 64,
                borderRadius: 8,
                border: '1px dashed #0F766E',
                background: '#F0FDFA',
                color: '#0F766E',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <Plus size={16} />
              <span>Thêm</span>
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{
            width: '100%',
            padding: '12px 14px',
            borderRadius: 8,
            border: '1px dashed #CBD5E1',
            background: '#F8FAFC',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            color: '#475569',
            fontSize: 13,
          }}
        >
          <Paperclip size={15} color="#0F766E" />
          <span>Chọn một hoặc nhiều ảnh từ thiết bị</span>
          <span style={{ fontSize: 11, color: '#94A3B8' }}>
            (Tối đa {MAX_EVIDENCE_IMAGES} ảnh, mỗi ảnh ≤ 5MB)
          </span>
        </button>
      )}
    </div>
  );
};
