/**
 * Lightbox phóng to ảnh minh chứng đính kèm theo phiếu yêu cầu (hỗ trợ chuyển nhiều ảnh thumbnail).
 */
import React from 'react';
import { X } from 'lucide-react';
import '../../../css/components/EvidenceLightboxModal.css';

export interface EvidenceLightboxModalProps {
  isOpen: boolean;
  images: string[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
}

/**
 * Modal lightbox hiển thị ảnh minh chứng phóng to và thanh thumbnail để chuyển nhanh giữa nhiều ảnh.
 */
export const EvidenceLightboxModal: React.FC<EvidenceLightboxModalProps> = ({
  isOpen,
  images,
  activeIndex,
  onSelectIndex,
  onClose,
}) => {
  if (!isOpen || images.length === 0) return null;

  return (
    <div className="elm-overlay" onClick={onClose}>
      <div className="elm-content" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="elm-close-btn" onClick={onClose}>
          <X size={20} /> Đóng
        </button>

        <img
          src={images[activeIndex]}
          alt="Minh chứng chi tiết"
          className="elm-image"
        />

        {images.length > 1 && (
          <div className="elm-thumbs">
            {images.map((img, idx) => (
              <img
                key={`${img}-${idx}`}
                src={img}
                alt={`Thumb ${idx + 1}`}
                onClick={() => onSelectIndex(idx)}
                className={`elm-thumb${idx === activeIndex ? ' elm-thumb--active' : ''}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
