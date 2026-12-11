import { useEffect } from 'react';
import Icon from '../AppIcon';
import Button from '../ui/Button';

const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
  showCloseButton = true,
  closeOnOverlayClick = true,
  className = ''
}) => {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getSizeClasses = () => {
    switch (size) {
      case 'sm':
        return 'max-w-md';
      case 'lg':
        return 'max-w-4xl';
      case 'xl':
        return 'max-w-6xl';
      case 'full':
        return 'max-w-[95vw] max-h-[95vh]';
      default:
        return 'max-w-2xl';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A241B]/35 p-4 backdrop-blur-sm">
      <div 
        className="fixed inset-0" 
        onClick={closeOnOverlayClick ? onClose : undefined}
      />
      
      <div className={`relative w-full overflow-hidden rounded-[28px] border border-[#E6DFD3] bg-white shadow-lift max-h-[90vh] ${getSizeClasses()} ${className}`}>
        {title && (
          <div className="flex items-center justify-between border-b border-[#EFE8DD] px-6 py-5">
            <h2 className="text-xl font-semibold tracking-tight text-[#111111]">{title}</h2>
            {showCloseButton && (
              <button
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DFD3] text-[#5F574B] transition-colors hover:bg-[#F5F0E7]"
              >
                <Icon name="X" size={18} />
              </button>
            )}
          </div>
        )}
        
        <div className="overflow-y-auto max-h-[calc(90vh-80px)]">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;
