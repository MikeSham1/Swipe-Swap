import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";

export default function Modal({
  title,
  children,
  onClose,
  onConfirm,
  confirmText = "Confirm",
  confirmDisabled = false,
  cancelText = "Cancel",
  reverseButtons = false,
  confirmClassName = "btn btn-secondary",
}) {
  const portalTarget = useMemo(() => {
    if (typeof document === "undefined") return null;
    return document.body;
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const modalUi = (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer">
          {reverseButtons && onConfirm ? (
            <>
              <button
                className={confirmClassName}
                onClick={onConfirm}
                disabled={confirmDisabled}
              >
                {confirmText}
              </button>
              <button className="btn btn-primary" onClick={onClose}>
                {cancelText}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-primary" onClick={onClose}>
                {cancelText}
              </button>
              {onConfirm && (
                <button
                  className={confirmClassName}
                  onClick={onConfirm}
                  disabled={confirmDisabled}
                >
                  {confirmText}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (!portalTarget) return modalUi;
  return createPortal(modalUi, portalTarget);
}
