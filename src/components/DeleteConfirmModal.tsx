import React, { useEffect } from 'react';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';

export function DeleteConfirmModal({
  itemType = 'listing',
  itemTitle,
  deleting = false,
  onConfirm,
  onCancel,
}: {
  itemType?: 'listing' | 'service' | 'company page' | 'vacancy';
  itemTitle: string;
  deleting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, deleting]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => {
        if (!deleting) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-title"
      aria-describedby="delete-confirm-desc"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="success-popup-card w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
          <AlertTriangle className="h-7 w-7 stroke-[2.2]" />
        </div>

        <h2
          id="delete-confirm-title"
          className="text-center font-display text-xl font-bold text-[#1c1e21]"
        >
          Are you sure you want to delete this {itemType}?
        </h2>

        <p
          id="delete-confirm-desc"
          className="mt-2.5 text-center text-sm leading-relaxed text-[#65676b]"
        >
          You are about to permanently remove{' '}
          <span className="font-semibold text-[#1c1e21]">&ldquo;{itemTitle}&rdquo;</span> from
          NewGiGs. This action cannot be undone.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="flex-1 rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-50"
          >
            No, keep {itemType}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Yes, delete permanently
          </button>
        </div>
      </div>
    </div>
  );
}
