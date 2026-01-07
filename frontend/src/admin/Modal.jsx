import { useEffect } from "react";

export default function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-4xl rounded-lg border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="text-base font-semibold">{title}</div>
            <button className="rounded border px-3 py-1.5 text-sm" onClick={onClose}>
              Close
            </button>
          </div>

          <div className="max-h-[75vh] overflow-y-auto p-4">{children}</div>

          {footer ? <div className="border-t px-4 py-3">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
