'use client';
import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from './button';
interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
  side?: boolean;
}
export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  busy = false,
  side = false,
}: ModalProps) {
  const panel = useRef<HTMLElement>(null);
  const id = useId();
  const latest = useRef({ onClose, busy });
  useEffect(() => {
    latest.current = { onClose, busy };
  }, [onClose, busy]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const elements = () =>
      Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ) ?? [],
      ).filter((element) => !element.closest('[hidden]'));
    if (!panel.current?.contains(document.activeElement)) (elements()[0] ?? panel.current)?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!latest.current.busy) latest.current.onClose();
      }
      if (event.key !== 'Tab') return;
      const list = elements(),
        first = list[0],
        last = list[list.length - 1];
      if (!first || !last) {
        event.preventDefault();
        panel.current?.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = oldOverflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-sm ${side ? 'justify-end' : 'items-end justify-center p-0 sm:items-center sm:p-6'}`}
      role="presentation"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={panel}
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        role="dialog"
        className={
          side
            ? 'h-[100dvh] w-full max-w-lg overflow-y-auto bg-white p-5 shadow-2xl sm:p-6'
            : 'max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-6'
        }
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id={id} className="text-xl font-bold text-slate-950">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
          <Button
            aria-label="Close dialog"
            onClick={onClose}
            disabled={busy}
            size="sm"
            variant="ghost"
          >
            <X className="h-5 w-5" />
          </Button>
        </header>
        {children}
      </section>
    </div>
  );
}
