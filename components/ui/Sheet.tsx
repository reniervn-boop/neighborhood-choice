'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { CloseIcon } from '@/components/icons';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Hides the visible title but keeps it as the accessible name. */
  hideTitle?: boolean;
  children: ReactNode;
  /** Sticky footer, for a primary action. */
  footer?: ReactNode;
}

/**
 * Bottom sheet.
 *
 * The app had no sheet at all, which is why thirteen of its nineteen routes
 * were reachable on a phone only by going Home and scrolling a grid of tiles.
 *
 * Deliberately dependency-free: it is a fixed overlay, not a portal. That is
 * fine here because the only things above it in the stacking order are the
 * bottom nav (z-50) and this (z-[60]).
 */
export default function Sheet({ open, onClose, title, hideTitle, children, footer }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  /* Escape closes. Keyboard users have no other way out of a modal. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  /* Stop the page behind the sheet from scrolling when the sheet is dragged. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  /* Move focus into the sheet so a screen reader lands on the title, not on
     whatever was behind it. */
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-scrim sx-sheet-backdrop"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="absolute bottom-0 left-0 right-0 max-h-[85dvh] flex flex-col bg-surface-card rounded-t-sheet shadow-lifted outline-none sx-sheet-panel"
      >
        {/* Grab handle — signals "this drags/dismisses" without a label. */}
        <div className="pt-2.5 pb-1 flex justify-center flex-shrink-0">
          <span className="block w-10 h-1 rounded-chip bg-hairline" />
        </div>

        <div className="flex items-center justify-between px-4 pb-2 flex-shrink-0">
          {hideTitle ? (
            <span className="sr-only">{title}</span>
          ) : (
            <h2 className="text-base font-extrabold text-strong">{title}</h2>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-h-tap min-w-tap -mr-2 flex items-center justify-center rounded-chip text-muted hover:bg-surface-sunken"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 pb-4 flex-1">{children}</div>

        {footer ? (
          <div className="flex-shrink-0 border-t border-hairline px-4 py-3 sheet-safe">
            {footer}
          </div>
        ) : (
          <div className="flex-shrink-0 sheet-safe" />
        )}
      </div>
    </div>
  );
}
