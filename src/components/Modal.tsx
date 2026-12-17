import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}

export function Modal({ open, onClose, title, children, wide }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  // rendered at the end of <body>, so a moving or transformed parent (a tip card, another dialog) can't trap it
  return createPortal(
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-white/60 p-4 backdrop-blur-[2px] dark:bg-black/60"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`animate-slide-up relative max-h-[90vh] w-full overflow-y-auto rounded-lg border border-rule bg-white p-6 shadow-2xl dark:border-rule-dark dark:bg-night-2 ${wide ? 'max-w-xl' : 'max-w-md'}`}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-full p-1 text-neutral-500 hover:bg-neutral-100 hover:text-ink dark:hover:bg-neutral-800 dark:hover:text-white"
          aria-label="Close"
        >
          <X size={22} />
        </button>
        {title && <h2 className="mb-4 pr-8 font-serif text-2xl font-black">{title}</h2>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
