/**
 * Lightbox phóng to ảnh minh chứng đính kèm theo phiếu yêu cầu (hỗ trợ chuyển nhiều ảnh thumbnail).
 */
import React from 'react';
import { X } from 'lucide-react';

export interface EvidenceLightboxModalProps {
  isOpen: boolean;
  images: string[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
}

export const EvidenceLightboxModal: React.FC<EvidenceLightboxModalProps> = ({
  isOpen,
  images,
  activeIndex,
  onSelectIndex,
  onClose,
}) => {
  if (!isOpen || images.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1250,
        background: 'rgba(0, 0, 0, 0.85)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative',
          maxWidth: '90vw',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: -40,
            right: 0,
            background: 'none',
            border: 'none',
            color: '#FFFFFF',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 14,
          }}
        >
          <X size={20} /> Đóng
        </button>

        <img
          src={images[activeIndex]}
          alt="Minh chứng chi tiết"
          style={{
            maxWidth: '100%',
            maxHeight: '75vh',
            borderRadius: 8,
            objectFit: 'contain',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          }}
        />

        {images.length > 1 && (
          <div
            style={{
              display: 'flex',
              gap: 8,
              marginTop: 16,
              overflowX: 'auto',
              padding: 4,
            }}
          >
            {images.map((img, idx) => (
              <img
                key={`${img}-${idx}`}
                src={img}
                alt={`Thumb ${idx + 1}`}
                onClick={() => onSelectIndex(idx)}
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 6,
                  objectFit: 'cover',
                  cursor: 'pointer',
                  border: idx === activeIndex ? '2px solid #14B8A6' : '2px solid transparent',
                  opacity: idx === activeIndex ? 1 : 0.6,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
